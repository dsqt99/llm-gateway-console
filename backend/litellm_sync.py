import json
import logging
import os
import shutil
from pathlib import Path
from typing import Any, Dict, List
from urllib.parse import urlparse

import yaml

from config import GATEWAY_KEYS_SYNC_PATH, LITELLM_CONFIG_PATH
from db import db_session, utc_now_iso

logger = logging.getLogger("gateway-console.litellm_sync")

PALETTE = ["#16a34a", "#3b82f6", "#7c5ce7", "#c2410c", "#be123c", "#0891b2", "#0f766e", "#9333ea"]
ALLOWED_STRATEGIES = {
    "simple-shuffle",
    "least-busy",
    "latency-based-routing",
    "usage-based-routing-v2",
    "primary-with-fallback",
}


def _infer_machine_type(api_base: str, upstream_model: str, mode: str, hostname: str) -> str:
    lower_model = upstream_model.lower()
    lower_host = hostname.lower()
    parsed = urlparse(api_base) if api_base else None
    if lower_model.startswith("anthropic/"):
        if api_base and "api.anthropic.com" not in lower_host:
            return "anthropic-compatible"
        return "anthropic"
    if "anthropic" in lower_host:
        return "anthropic" if "api.anthropic.com" in lower_host else "anthropic-compatible"
    if lower_model.startswith("gemini/") or "generativelanguage.googleapis" in lower_host:
        return "gemini"
    if "ollama" in lower_model or "ollama" in lower_host or (parsed and parsed.port == 11434):
        return "ollama"
    if mode == "image_generation":
        return "vllm-omni"
    if "sglang" in lower_model or "sglang" in lower_host:
        return "sglang"
    if lower_model.startswith("openai/") and not api_base:
        return "openai"
    if "vllm" in lower_model or (lower_host and "." not in lower_host and lower_host not in ("localhost", "127.0.0.1")):
        return "vllm"
    return "openai"


def _default_health_metrics(root_url: str, machine_type: str) -> tuple[str, str]:
    if machine_type == "ollama":
        return f"{root_url}/api/tags", ""
    if machine_type in ("openai", "anthropic", "anthropic-compatible", "gemini", "custom"):
        if root_url.endswith("/v1"):
            return f"{root_url}/models", ""
        return f"{root_url}/v1/models", ""
    return f"{root_url}/health", f"{root_url}/metrics"


def _base_root_url(api_base: str) -> str:
    parsed = urlparse(api_base)
    if not parsed.scheme or not parsed.netloc:
        return api_base.rstrip("/")
    return f"{parsed.scheme}://{parsed.netloc}"


def load_litellm_yaml() -> Dict[str, Any]:
    if not LITELLM_CONFIG_PATH.exists():
        return {"model_list": []}
    with open(LITELLM_CONFIG_PATH, "r", encoding="utf-8") as f:
        data = yaml.safe_load(f) or {}
    return data if isinstance(data, dict) else {"model_list": []}


def bootstrap_from_litellm_and_docker() -> None:
    """Auto-populate machines, upstreams, and baseline routing rules on first startup."""
    with db_session() as conn:
        machine_count = conn.execute("SELECT COUNT(*) FROM machines").fetchone()[0]
        upstream_count = conn.execute("SELECT COUNT(*) FROM upstreams").fetchone()[0]
        if machine_count > 0 or upstream_count > 0:
            return

        cfg = load_litellm_yaml()
        model_list = cfg.get("model_list") or []
        now = utc_now_iso()

        try:
            from collector import _inspect_docker_containers

            docker_map = _inspect_docker_containers()
        except Exception:
            docker_map = {}

        host_to_machine_id: Dict[str, int] = {}
        host_to_machine_name: Dict[str, str] = {}
        used_machine_names: set[str] = set()
        model_to_machines: Dict[str, List[str]] = {}
        model_is_alias: Dict[str, bool] = {}
        color_idx = 0

        for idx, item in enumerate(model_list):
            if not isinstance(item, dict):
                continue
            lp = item.get("litellm_params") or {}
            mi = item.get("model_info") or {}
            model_name = str(item.get("model_name") or "").strip()
            upstream_model = str(lp.get("model") or model_name).strip()
            api_base = str(lp.get("api_base") or "").strip().rstrip("/")
            api_key_ref = str(lp.get("api_key") or "").strip()
            if not model_name:
                continue

            mode = str(mi.get("mode") or ("embedding" if "embedding" in model_name.lower() else "rerank" if "rerank" in model_name.lower() else "chat"))
            machine_id = None
            machine_name = None

            if api_base:
                parsed = urlparse(api_base)
                hostname = (parsed.hostname or f"host-{idx}").lower()
                root_url = _base_root_url(api_base)

                if root_url not in host_to_machine_id:
                    container = hostname if hostname in docker_map else (hostname if "." not in hostname and hostname not in ("localhost", "127.0.0.1") else "")
                    dinfo = docker_map.get(container) or {}

                    m_name = hostname
                    if m_name in used_machine_names:
                        port_suffix = f"-{parsed.port}" if parsed.port else f"-{idx}"
                        m_name = f"{hostname}{port_suffix}"
                    used_machine_names.add(m_name)

                    m_type = _infer_machine_type(api_base, upstream_model, mode, hostname)
                    dep_mode = "online" if m_type in ("openai", "anthropic", "anthropic-compatible", "gemini") else "offline"
                    health_url, metrics_url = _default_health_metrics(root_url, m_type)
                    gpu_indices = dinfo.get("gpu_indices") or []
                    max_slots = int(dinfo.get("vllm_max_num_seqs") or lp.get("max_parallel_requests") or 16)
                    color = PALETTE[color_idx % len(PALETTE)]
                    color_idx += 1
                    notes = f"Auto-discovered from litellm_config.yaml ({root_url})"

                    conn.execute(
                        """
                        INSERT OR IGNORE INTO machines
                        (name, host, machine_type, deployment_mode, metrics_url, health_url, api_key_ref, docker_container, gpu_indices_json, max_slots, color, enabled, notes, created_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
                        """,
                        (
                            m_name,
                            root_url,
                            m_type,
                            dep_mode,
                            metrics_url,
                            health_url,
                            api_key_ref,
                            container,
                            json.dumps(gpu_indices),
                            max_slots,
                            color,
                            notes,
                            now,
                        ),
                    )
                    row = conn.execute("SELECT id FROM machines WHERE name = ?", (m_name,)).fetchone()
                    if row:
                        host_to_machine_id[root_url] = row["id"]
                        host_to_machine_name[root_url] = m_name

                machine_id = host_to_machine_id.get(root_url)
                machine_name = host_to_machine_name.get(root_url)
                if machine_name:
                    targets = model_to_machines.setdefault(model_name, [])
                    if machine_name not in targets:
                        targets.append(machine_name)

            raw_upstream_tail = upstream_model.split("/", 1)[-1]
            if model_name == "default" or (raw_upstream_tail and model_name != raw_upstream_tail):
                model_is_alias[model_name] = True

            conn.execute(
                """
                INSERT INTO upstreams
                (model_name, upstream_model, api_base, api_key_ref, machine_id, mode, max_parallel_requests, weight, priority, enabled,
                 supports_vision, supports_tools, supports_reasoning, max_input_tokens, max_output_tokens, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, 1.0, 100, 1, ?, ?, ?, ?, ?, ?)
                """,
                (
                    model_name,
                    upstream_model,
                    api_base,
                    api_key_ref,
                    machine_id,
                    mode,
                    int(lp.get("max_parallel_requests") or 16),
                    1 if mi.get("supports_vision") else 0,
                    1 if mi.get("supports_function_calling") else 0,
                    1 if mi.get("supports_reasoning") else 0,
                    mi.get("max_input_tokens"),
                    mi.get("max_output_tokens"),
                    now,
                ),
            )

        # Dynamically seed routing rules from router_settings & discovered aliases in litellm_config.yaml
        router_settings = cfg.get("router_settings") or {}
        raw_strategy = str(router_settings.get("routing_strategy") or "least-busy")
        default_strategy = raw_strategy if raw_strategy in ALLOWED_STRATEGIES else "least-busy"
        fallback_map: Dict[str, List[str]] = {}
        for fb_entry in router_settings.get("fallbacks") or []:
            if isinstance(fb_entry, dict):
                for src_model, fb_targets in fb_entry.items():
                    if isinstance(fb_targets, list):
                        fallback_map[str(src_model)] = [str(x) for x in fb_targets if x]

        rule_idx = 1
        for m_name, targets in model_to_machines.items():
            fallbacks = fallback_map.get(m_name, [])
            if len(targets) <= 1 and not model_is_alias.get(m_name) and not fallbacks:
                continue
            strategy = "primary-with-fallback" if fallbacks else default_strategy
            conn.execute(
                """
                INSERT OR IGNORE INTO routing_rules
                (name, match_model, strategy, targets_json, fallback_chain_json, priority, enabled, description, created_at)
                VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
                """,
                (
                    f"Route: {m_name}",
                    m_name,
                    strategy,
                    json.dumps(targets),
                    json.dumps(fallbacks),
                    rule_idx * 10,
                    f"Auto-discovered route from litellm_config.yaml for {m_name}.",
                    now,
                ),
            )
            rule_idx += 1
    logger.info("Bootstrapped machines, upstreams, and routing rules from litellm_config.yaml")


def sync_to_litellm_config() -> Dict[str, Any]:
    """Non-destructively sync enabled upstreams & routing rules to litellm_config.yaml."""
    cfg = load_litellm_yaml()
    with db_session() as conn:
        upstreams = conn.execute(
            """
            SELECT u.*, m.name AS machine_name
            FROM upstreams u
            LEFT JOIN machines m ON m.id = u.machine_id
            WHERE u.enabled = 1
            ORDER BY u.priority ASC, u.id ASC
            """
        ).fetchall()
        rules = conn.execute(
            "SELECT * FROM routing_rules WHERE enabled = 1 ORDER BY priority ASC, id ASC"
        ).fetchall()

    new_model_list: List[Dict[str, Any]] = []
    for u in upstreams:
        api_base = str(u["api_base"] or "").strip()
        api_key_ref = str(u["api_key_ref"] or "").strip()
        litellm_params: Dict[str, Any] = {
            "model": u["upstream_model"],
        }
        if api_base:
            litellm_params["api_base"] = api_base
        if api_key_ref:
            litellm_params["api_key"] = api_key_ref
        elif api_base:
            litellm_params["api_key"] = "EMPTY"

        entry: Dict[str, Any] = {
            "model_name": u["model_name"],
            "litellm_params": litellm_params,
        }
        if u["max_parallel_requests"]:
            entry["litellm_params"]["max_parallel_requests"] = int(u["max_parallel_requests"])
        if u["weight"] and float(u["weight"]) != 1.0:
            entry["litellm_params"]["weight"] = float(u["weight"])

        model_info: Dict[str, Any] = {}
        if u["supports_tools"]:
            model_info["supports_function_calling"] = True
        if u["supports_vision"]:
            model_info["supports_vision"] = True
        if u["supports_reasoning"]:
            model_info["supports_reasoning"] = True
        if u["max_input_tokens"]:
            model_info["max_input_tokens"] = int(u["max_input_tokens"])
        if u["max_output_tokens"]:
            model_info["max_output_tokens"] = int(u["max_output_tokens"])
            model_info["max_tokens"] = int(u["max_output_tokens"])
        if u["mode"] and u["mode"] not in ("chat", ""):
            model_info["mode"] = u["mode"]
        if model_info:
            entry["model_info"] = model_info

        new_model_list.append(entry)

    cfg["model_list"] = new_model_list

    # Preserve existing general_settings & litellm_settings; add/update router_settings if rules define strategy/fallbacks
    router_settings = dict(cfg.get("router_settings") or {})
    if rules:
        primary_strategy = rules[0]["strategy"]
        if primary_strategy in ("simple-shuffle", "least-busy", "latency-based-routing", "usage-based-routing-v2"):
            router_settings["routing_strategy"] = primary_strategy
        fallbacks = []
        for r in rules:
            fb = json.loads(r["fallback_chain_json"] or "[]")
            if fb:
                fallbacks.append({r["match_model"]: fb})
        if fallbacks:
            router_settings["fallbacks"] = fallbacks
    if router_settings:
        cfg["router_settings"] = router_settings

    # Backup and atomic write
    if LITELLM_CONFIG_PATH.exists():
        backup_path = Path(str(LITELLM_CONFIG_PATH) + ".bak")
        shutil.copy2(LITELLM_CONFIG_PATH, backup_path)

    tmp_path = Path(str(LITELLM_CONFIG_PATH) + ".tmp")
    with open(tmp_path, "w", encoding="utf-8") as f:
        yaml.safe_dump(cfg, f, sort_keys=False, allow_unicode=True)
    os.replace(tmp_path, LITELLM_CONFIG_PATH)

    return {
        "synced_models": len(new_model_list),
        "synced_rules": len(rules),
        "config_path": str(LITELLM_CONFIG_PATH),
    }


def sync_virtual_keys_file() -> int:
    """Atomically write virtual key metadata (hashes only, never plaintext) for LiteLLM custom auth."""
    with db_session() as conn:
        rows = conn.execute(
            "SELECT name, key_prefix, key_hash, allowed_models_json, rpm_limit, tpm_limit, active, created_at FROM api_keys ORDER BY id ASC"
        ).fetchall()

    keys_payload = []
    for r in rows:
        keys_payload.append(
            {
                "name": r["name"],
                "key_prefix": r["key_prefix"],
                "key_hash": r["key_hash"],
                "allowed_models": json.loads(r["allowed_models_json"] or "[]"),
                "rpm_limit": r["rpm_limit"],
                "tpm_limit": r["tpm_limit"],
                "active": bool(r["active"]),
                "created_at": r["created_at"],
            }
        )

    GATEWAY_KEYS_SYNC_PATH.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = Path(str(GATEWAY_KEYS_SYNC_PATH) + ".tmp")
    with open(tmp_path, "w", encoding="utf-8") as f:
        json.dump({"updated_at": utc_now_iso(), "keys": keys_payload}, f, indent=2)
    os.chmod(tmp_path, 0o640)
    os.replace(tmp_path, GATEWAY_KEYS_SYNC_PATH)
    return len(keys_payload)
