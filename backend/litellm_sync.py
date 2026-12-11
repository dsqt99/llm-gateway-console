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

KNOWN_CONTAINER_MACHINES: Dict[str, Dict[str, Any]] = {
    "qwen": {
        "name": "rtx3090-tp2-qwen",
        "machine_type": "vllm",
        "gpu_indices": [0, 2],
        "max_slots": 16,
        "color": "#16a34a",
        "notes": "Primary LLM · 2x RTX 3090 (TP=2) · Qwen4-35B-A3B-FP8",
    },
    "z-image-turbo": {
        "name": "rtx3090-gpu1-omni",
        "machine_type": "vllm-omni",
        "gpu_indices": [1],
        "max_slots": 4,
        "color": "#3b82f6",
        "notes": "Image Generation · RTX 3090 GPU 1 · Z-Image-Turbo",
    },
    "qwen-embedding": {
        "name": "rtx3090-gpu3-embed",
        "machine_type": "vllm",
        "gpu_indices": [3],
        "max_slots": 16,
        "color": "#7c5ce7",
        "notes": "Pooling Embeddings · RTX 3090 GPU 3 · Qwen3-Embedding-0.6B",
    },
    "bge-reranker": {
        "name": "rtx3090-gpu3-rerank",
        "machine_type": "vllm",
        "gpu_indices": [3],
        "max_slots": 16,
        "color": "#c2410c",
        "notes": "Reranker · RTX 3090 GPU 3 · BAAI/bge-reranker-v2-m3",
    },
    "senocr-vi": {
        "name": "rtx3090-gpu3-ocr",
        "machine_type": "vllm",
        "gpu_indices": [3],
        "max_slots": 8,
        "color": "#be123c",
        "notes": "Vietnamese OCR · RTX 3090 GPU 3 · SenOCR-Vi",
    },
    "hunyuan-ocr": {
        "name": "rtx3090-gpu3-hunyuan",
        "machine_type": "vllm",
        "gpu_indices": [3],
        "max_slots": 8,
        "color": "#0891b2",
        "notes": "OCR · RTX 3090 GPU 3 · HunyuanOCR",
    },
    "clef-decision": {
        "name": "rtx3090-gpu3-decision",
        "machine_type": "vllm",
        "gpu_indices": [3],
        "max_slots": 16,
        "color": "#6d28d9",
        "notes": "Decision / Fast LLM · RTX 3090 GPU 3",
    },
}

PALETTE = ["#16a34a", "#3b82f6", "#7c5ce7", "#c2410c", "#be123c", "#0891b2", "#0f766e", "#9333ea"]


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

        host_to_machine_id: Dict[str, int] = {}
        color_idx = 0

        for idx, item in enumerate(model_list):
            if not isinstance(item, dict):
                continue
            lp = item.get("litellm_params") or {}
            mi = item.get("model_info") or {}
            model_name = str(item.get("model_name") or "").strip()
            upstream_model = str(lp.get("model") or model_name).strip()
            api_base = str(lp.get("api_base") or "").strip().rstrip("/")
            if not model_name or not api_base:
                continue

            parsed = urlparse(api_base)
            hostname = (parsed.hostname or f"host-{idx}").lower()
            root_url = _base_root_url(api_base)

            if root_url not in host_to_machine_id:
                preset = KNOWN_CONTAINER_MACHINES.get(hostname)
                if preset:
                    m_name = preset["name"]
                    m_type = preset["machine_type"]
                    gpu_indices = preset["gpu_indices"]
                    max_slots = int(lp.get("max_parallel_requests") or preset["max_slots"])
                    color = preset["color"]
                    container = hostname
                    notes = preset["notes"]
                else:
                    m_name = hostname
                    m_type = "vllm"
                    gpu_indices = []
                    max_slots = int(lp.get("max_parallel_requests") or 16)
                    color = PALETTE[color_idx % len(PALETTE)]
                    color_idx += 1
                    container = hostname if "." not in hostname and hostname not in ("localhost", "127.0.0.1") else ""
                    notes = f"Discovered from litellm_config.yaml ({root_url})"

                conn.execute(
                    """
                    INSERT OR IGNORE INTO machines
                    (name, host, machine_type, metrics_url, health_url, docker_container, gpu_indices_json, max_slots, color, enabled, notes, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
                    """,
                    (
                        m_name,
                        root_url,
                        m_type,
                        f"{root_url}/metrics",
                        f"{root_url}/health",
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

            machine_id = host_to_machine_id.get(root_url)
            mode = str(mi.get("mode") or ("embedding" if "embedding" in model_name.lower() else "rerank" if "rerank" in model_name.lower() else "chat"))
            conn.execute(
                """
                INSERT INTO upstreams
                (model_name, upstream_model, api_base, machine_id, mode, max_parallel_requests, weight, priority, enabled,
                 supports_vision, supports_tools, supports_reasoning, max_input_tokens, max_output_tokens, created_at)
                VALUES (?, ?, ?, ?, ?, ?, 1.0, 100, 1, ?, ?, ?, ?, ?, ?)
                """,
                (
                    model_name,
                    upstream_model,
                    api_base,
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

        # Seed default routing rules for aliases so Live Map displays routing rules out of the box
        seed_rules = [
            {
                "name": "Default Alias -> Qwen4 TP2",
                "match_model": "default",
                "strategy": "primary-with-fallback",
                "targets": ["rtx3090-tp2-qwen"],
                "fallback": ["rtx3090-gpu3-decision"],
                "priority": 10,
                "description": "Routes default model alias to primary 2x RTX 3090 Qwen4 engine.",
            },
            {
                "name": "Qwen4 Alias -> RTX3090 TP2",
                "match_model": "qwen-4-35b-a3b",
                "strategy": "least-busy",
                "targets": ["rtx3090-tp2-qwen"],
                "fallback": [],
                "priority": 20,
                "description": "Maps short qwen-4-35b-a3b alias to primary 2x RTX 3090 node.",
            },
            {
                "name": "Fast Decision -> GPU3",
                "match_model": "qwen-3.5-9b",
                "strategy": "simple-shuffle",
                "targets": ["rtx3090-gpu3-decision"],
                "fallback": ["rtx3090-tp2-qwen"],
                "priority": 30,
                "description": "Routes fast 9B decision calls to auxiliary GPU 3 with TP2 fallback.",
            },
        ]
        for r in seed_rules:
            conn.execute(
                """
                INSERT OR IGNORE INTO routing_rules
                (name, match_model, strategy, targets_json, fallback_chain_json, priority, enabled, description, created_at)
                VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
                """,
                (
                    r["name"],
                    r["match_model"],
                    r["strategy"],
                    json.dumps(r["targets"]),
                    json.dumps(r["fallback"]),
                    r["priority"],
                    r["description"],
                    now,
                ),
            )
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
        entry: Dict[str, Any] = {
            "model_name": u["model_name"],
            "litellm_params": {
                "model": u["upstream_model"],
                "api_base": u["api_base"],
                "api_key": "EMPTY",
            },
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
