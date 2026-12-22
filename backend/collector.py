import asyncio
import json
import logging
import os
import re
import subprocess
import time
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import urlparse

import httpx

from config import (
    AUDIT_LOG_FILE,
    ENABLE_LOCAL_DOCKER,
    ENABLE_LOCAL_NVIDIA_SMI,
    LITELLM_API_BASE,
    POLL_INTERVAL_SEC,
    TAIL_STARTUP_BYTES,
    TAIL_STARTUP_MAX_LINES,
)
from db import db_session, prune_old_requests, utc_now_iso
from live_state import live_state

logger = logging.getLogger("gateway-console.collector")

PROM_LINE_RE = re.compile(r'^([a-zA-Z_:][a-zA-Z0-9_:]*)(\{[^}]*\})?\s+([-+]?[0-9]*\.?[0-9]+(?:[eE][-+]?[0-9]+)?|NaN|Inf|-Inf)$')


def _parse_iso_epoch(ts: str) -> float:
    try:
        return datetime.fromisoformat(ts.replace("Z", "+00:00")).timestamp()
    except Exception:
        return 0.0


def parse_prometheus_metrics(text: str) -> Dict[str, float]:
    """Parse key vLLM Prometheus metrics from /metrics text exposition."""
    metrics: Dict[str, float] = {}
    for line in text.splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        m = PROM_LINE_RE.match(line)
        if not m:
            continue
        name = m.group(1)
        val_str = m.group(3)
        try:
            val = float(val_str)
        except ValueError:
            continue
        if name in (
            "vllm:num_requests_running",
            "vllm:num_requests_waiting",
            "vllm:kv_cache_usage_perc",
            "vllm:gpu_cache_usage_perc",
            "vllm:generation_tokens_total",
            "vllm:prompt_tokens_total",
            "vllm:time_to_first_token_seconds_sum",
            "vllm:time_to_first_token_seconds_count",
            "vllm:e2e_request_latency_seconds_sum",
            "vllm:e2e_request_latency_seconds_count",
        ):
            metrics[name] = metrics.get(name, 0.0) + val
    return metrics


PROM_LABEL_RE = re.compile(r'([a-zA-Z_][a-zA-Z0-9_]*)="((?:\\.|[^"\\])*)"')


def resolve_api_key_ref(ref: str) -> str:
    """Resolve os.environ/VAR_NAME reference or return raw key. Returns '' for empty/EMPTY."""
    val = (ref or "").strip()
    if not val or val.upper() == "EMPTY":
        return ""
    if val.startswith("os.environ/"):
        env_name = val.split("/", 1)[1].strip()
        return os.environ.get(env_name, "").strip()
    return val


def build_probe_headers(machine_type: str, api_key: str) -> Dict[str, str]:
    """Build provider-appropriate auth headers for health/model/metrics probes."""
    if not api_key:
        return {}
    mtype = (machine_type or "vllm").lower()
    if mtype in ("anthropic", "anthropic-compatible"):
        return {"x-api-key": api_key, "anthropic-version": "2023-06-01"}
    if mtype == "gemini":
        return {"x-goog-api-key": api_key}
    return {"Authorization": f"Bearer {api_key}"}


def parse_remote_gpu_metrics(
    text: str, machine_id: Optional[int] = None, machine_name: str = ""
) -> List[Dict[str, Any]]:
    """Parse GPU telemetry from DCGM Exporter (:9400/metrics) or nvidia_gpu_exporter (:9835/metrics)."""
    by_gpu: Dict[str, Dict[str, Any]] = {}

    def _entry(key: str, idx: int, uuid: str = "", name: str = "") -> Dict[str, Any]:
        item = by_gpu.setdefault(
            key,
            {
                "index": idx,
                "name": name or f"GPU {idx}",
                "uuid": uuid or f"{machine_name or machine_id or 'remote'}-gpu-{idx}",
                "memory_total_mb": 0,
                "memory_used_mb": 0,
                "memory_free_mb": 0,
                "memory_percent": 0.0,
                "temperature_c": 0,
                "power_draw_w": 0.0,
                "power_limit_w": 0.0,
                "utilization_percent": 0,
                "machine_id": machine_id,
                "machine_name": machine_name,
            },
        )
        if uuid and (not item["uuid"] or item["uuid"].endswith(f"-gpu-{idx}")):
            item["uuid"] = uuid
        if name and item["name"] == f"GPU {idx}":
            item["name"] = name
        return item

    for line in text.splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        m = PROM_LINE_RE.match(line)
        if not m:
            continue
        metric = m.group(1)
        if not (metric.startswith("DCGM_FI_DEV_") or metric.startswith("nvidia_smi_")):
            continue
        raw_labels = m.group(2) or ""
        try:
            val = float(m.group(3))
        except ValueError:
            continue
        if val != val:  # NaN
            continue

        labels = {k: v for k, v in PROM_LABEL_RE.findall(raw_labels)}
        if metric.startswith("DCGM_FI_DEV_"):
            raw_idx = labels.get("gpu", "0")
            idx = int(raw_idx) if raw_idx.isdigit() else 0
            uuid = labels.get("UUID", "")
            gname = labels.get("modelName", "")
            key = uuid or f"dcgm-{idx}"
            item = _entry(key, idx, uuid, gname)
            if metric == "DCGM_FI_DEV_FB_USED":
                item["memory_used_mb"] = int(round(val))
            elif metric == "DCGM_FI_DEV_FB_FREE":
                item["memory_free_mb"] = int(round(val))
            elif metric == "DCGM_FI_DEV_GPU_TEMP":
                item["temperature_c"] = int(round(val))
            elif metric == "DCGM_FI_DEV_POWER_USAGE":
                item["power_draw_w"] = round(val, 1)
            elif metric == "DCGM_FI_DEV_GPU_UTIL":
                item["utilization_percent"] = int(round(val))
        else:
            raw_idx = labels.get("index", labels.get("gpu", "0"))
            idx = int(raw_idx) if raw_idx.isdigit() else 0
            uuid = labels.get("uuid", labels.get("UUID", ""))
            gname = labels.get("name", labels.get("modelName", ""))
            key = uuid or f"nsmi-{idx}"
            item = _entry(key, idx, uuid, gname)
            if metric == "nvidia_smi_memory_used_bytes":
                item["memory_used_mb"] = int(round(val / (1024 * 1024)))
            elif metric == "nvidia_smi_memory_total_bytes":
                item["memory_total_mb"] = int(round(val / (1024 * 1024)))
            elif metric == "nvidia_smi_memory_free_bytes":
                item["memory_free_mb"] = int(round(val / (1024 * 1024)))
            elif metric == "nvidia_smi_temperature_gpu":
                item["temperature_c"] = int(round(val))
            elif metric == "nvidia_smi_power_draw_watts":
                item["power_draw_w"] = round(val, 1)
            elif metric == "nvidia_smi_power_limit_watts":
                item["power_limit_w"] = round(val, 1)
            elif metric == "nvidia_smi_utilization_gpu_ratio":
                pct = val * 100.0 if val <= 1.0 else val
                item["utilization_percent"] = int(round(pct))

    out: List[Dict[str, Any]] = []
    for item in by_gpu.values():
        if item["memory_total_mb"] <= 0 and (item["memory_used_mb"] > 0 or item["memory_free_mb"] > 0):
            item["memory_total_mb"] = item["memory_used_mb"] + item["memory_free_mb"]
        elif item["memory_free_mb"] <= 0 and item["memory_total_mb"] > item["memory_used_mb"]:
            item["memory_free_mb"] = item["memory_total_mb"] - item["memory_used_mb"]
        if item["memory_total_mb"] > 0:
            item["memory_percent"] = round((item["memory_used_mb"] / item["memory_total_mb"]) * 100.0, 1)
        out.append(item)
    out.sort(key=lambda g: g["index"])
    return out


def _inspect_docker_containers() -> Dict[str, Dict[str, Any]]:
    """Inspect local Docker containers when ENABLE_LOCAL_DOCKER is enabled."""
    if not ENABLE_LOCAL_DOCKER:
        return {}
    result: Dict[str, Dict[str, Any]] = {}
    try:
        ps = subprocess.run(
            ["docker", "ps", "-a", "--format", "{{.Names}}"],
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            text=True,
            timeout=3,
            check=False,
        )
        names = [n.strip() for n in ps.stdout.splitlines() if n.strip()]
        if not names:
            return result

        insp = subprocess.run(
            ["docker", "inspect", *names],
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            text=True,
            timeout=4,
            check=False,
        )
        items = json.loads(insp.stdout or "[]")
        for item in items:
            cname = str(item.get("Name") or "").lstrip("/")
            state = item.get("State") or {}
            status = str(state.get("Status") or "unknown")
            health = str((state.get("Health") or {}).get("Status") or "")
            nets = (item.get("NetworkSettings") or {}).get("Networks") or {}
            ip_addr = ""
            for net_info in nets.values():
                if net_info.get("IPAddress"):
                    ip_addr = net_info["IPAddress"]
                    break
            ports = (item.get("NetworkSettings") or {}).get("Ports") or {}
            host_port = None
            known_ports = ("8000/", "8001/", "8080/", "11434/", "30000/")
            for container_port, bindings in ports.items():
                if container_port.startswith(known_ports) and bindings:
                    host_port = bindings[0].get("HostPort")
                    break
            if host_port is None:
                for container_port, bindings in ports.items():
                    if container_port.endswith("/tcp") and bindings:
                        host_port = bindings[0].get("HostPort")
                        break
            cmd_tokens = (item.get("Config") or {}).get("Cmd") or item.get("Args") or []
            cmd_str = " ".join(str(x) for x in cmd_tokens) if isinstance(cmd_tokens, list) else str(cmd_tokens)
            max_seqs_match = re.search(r"--max-num-seqs(?:=|\s+)(\d+)", cmd_str)
            vllm_max_num_seqs = int(max_seqs_match.group(1)) if max_seqs_match else None

            gpu_indices: List[int] = []
            for req in (item.get("HostConfig") or {}).get("DeviceRequests") or []:
                for dev_id in (req.get("DeviceIDs") or []):
                    if str(dev_id).isdigit():
                        idx = int(dev_id)
                        if idx not in gpu_indices:
                            gpu_indices.append(idx)
            if not gpu_indices:
                env_list = (item.get("Config") or {}).get("Env") or []
                for env_var in env_list:
                    if not isinstance(env_var, str):
                        continue
                    if env_var.startswith(("CUDA_VISIBLE_DEVICES=", "NVIDIA_VISIBLE_DEVICES=")):
                        raw_val = env_var.split("=", 1)[1].strip()
                        for tok in raw_val.split(","):
                            tok = tok.strip()
                            if tok.isdigit():
                                idx = int(tok)
                                if idx not in gpu_indices:
                                    gpu_indices.append(idx)
                        if gpu_indices:
                            break

            result[cname] = {
                "status": status,
                "health": health,
                "ip": ip_addr,
                "host_port": host_port,
                "vllm_max_num_seqs": vllm_max_num_seqs,
                "gpu_indices": gpu_indices,
            }
    except Exception:
        pass
    return result


def _query_nvidia_smi() -> List[Dict[str, Any]]:
    if not ENABLE_LOCAL_NVIDIA_SMI:
        return []
    cmd = [
        "nvidia-smi",
        "--query-gpu=index,name,uuid,memory.total,memory.used,memory.free,temperature.gpu,power.draw,power.limit,utilization.gpu",
        "--format=csv,noheader,nounits",
    ]
    gpus: List[Dict[str, Any]] = []
    try:
        res = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True, timeout=3, check=False)
        for line in res.stdout.splitlines():
            parts = [p.strip() for p in line.split(",")]
            if len(parts) < 10:
                continue
            try:
                idx = int(parts[0])
                total_mb = float(parts[3])
                used_mb = float(parts[4])
                free_mb = float(parts[5])
                temp = int(float(parts[6])) if parts[6] not in ("N/A", "[N/A]", "") else 0
                pwr_draw = round(float(parts[7]), 1) if parts[7] not in ("N/A", "[N/A]", "") else 0.0
                pwr_lim = round(float(parts[8]), 1) if parts[8] not in ("N/A", "[N/A]", "") else 0.0
                util = int(float(parts[9])) if parts[9] not in ("N/A", "[N/A]", "") else 0
                gpus.append({
                    "index": idx,
                    "name": parts[1],
                    "uuid": parts[2],
                    "memory_total_mb": int(total_mb),
                    "memory_used_mb": int(used_mb),
                    "memory_free_mb": int(free_mb),
                    "memory_percent": round((used_mb / total_mb * 100.0), 1) if total_mb > 0 else 0.0,
                    "temperature_c": temp,
                    "power_draw_w": pwr_draw,
                    "power_limit_w": pwr_lim,
                    "utilization_percent": util,
                })
            except Exception:
                continue
    except Exception:
        pass
    return gpus


def default_probe_urls(host: str, machine_type: str) -> Tuple[str, str]:
    """Return sensible default (health_url, metrics_url) per inference engine/provider."""
    base = (host or "").rstrip("/")
    if not base:
        return "", ""
    mtype = (machine_type or "vllm").lower()
    if mtype == "ollama":
        return f"{base}/api/tags", ""
    if mtype in ("openai", "anthropic", "anthropic-compatible", "gemini", "custom"):
        if base.endswith("/v1"):
            return f"{base}/models", ""
        return f"{base}/v1/models", ""
    return f"{base}/health", f"{base}/metrics"


def resolve_machine_urls(
    machine: Dict[str, Any], docker_map: Dict[str, Dict[str, Any]]
) -> Tuple[str, str, str]:
    """Resolve reachable (base_url, health_url, metrics_url) both inside Docker and on host."""
    raw_host = (machine.get("host") or "").rstrip("/")
    machine_type = (machine.get("machine_type") or "vllm").lower()
    container = (machine.get("docker_container") or "").strip()
    in_docker = os.path.exists("/.dockerenv")

    base_url = raw_host
    if not in_docker and container and container in docker_map:
        dinfo = docker_map[container]
        if dinfo.get("host_port"):
            base_url = f"http://127.0.0.1:{dinfo['host_port']}"
        elif dinfo.get("ip"):
            parsed = urlparse(raw_host)
            default_port = 11434 if machine_type == "ollama" else 8000
            port = parsed.port or default_port
            base_url = f"http://{dinfo['ip']}:{port}"

    default_health, default_metrics = default_probe_urls(base_url, machine_type)
    health_url = (machine.get("health_url") or "").strip()
    metrics_url = (machine.get("metrics_url") or "").strip()

    if base_url != raw_host:
        health_url = default_health
        metrics_url = default_metrics
    else:
        if not health_url and base_url:
            health_url = default_health
        if not metrics_url and base_url and machine_type in ("vllm", "vllm-omni", "sglang", "litellm"):
            metrics_url = default_metrics

    return base_url, health_url, metrics_url


class AuditLogTailer:
    """Safely tails large audit.log files without ever scanning from byte 0."""

    def __init__(self) -> None:
        self.offset: int = 0
        self.initialized: bool = False
        self._recent_real_error_ts: Dict[int, float] = {}

    def _build_lookup(self) -> Tuple[Dict[str, int], Dict[str, int], Dict[str, str]]:
        model_to_mid: Dict[str, int] = {}
        host_to_mid: Dict[str, int] = {}
        model_to_rule: Dict[str, str] = {}
        with db_session() as conn:
            for m in conn.execute("SELECT id, host FROM machines").fetchall():
                host_to_mid[m["host"].rstrip("/")] = m["id"]
            for u in conn.execute("SELECT model_name, machine_id FROM upstreams WHERE machine_id IS NOT NULL ORDER BY id ASC").fetchall():
                model_to_mid.setdefault(u["model_name"], u["machine_id"])
            for r in conn.execute("SELECT name, match_model FROM routing_rules WHERE enabled = 1 ORDER BY priority ASC").fetchall():
                model_to_rule.setdefault(r["match_model"], r["name"])
        return model_to_mid, host_to_mid, model_to_rule

    def _parse_and_insert(self, lines: List[str]) -> int:
        if not lines:
            return 0
        model_to_mid, host_to_mid, model_to_rule = self._build_lookup()
        rows_to_insert = []

        for raw in lines:
            raw = raw.strip()
            if not raw or not raw.startswith("{"):
                continue
            try:
                ev = json.loads(raw)
            except Exception:
                continue

            ts = str(ev.get("timestamp") or utc_now_iso())
            call_id = str(ev.get("id") or "")
            if not call_id:
                continue
            requested_model = str(ev.get("requested_model") or ev.get("model") or "unknown")
            resolved_model = str(ev.get("resolved_model") or ev.get("model") or "unknown")
            api_base = str(ev.get("api_base") or "").rstrip("/")
            api_key_alias = str(ev.get("api_key_alias") or "master-key")
            status = str(ev.get("status") or "success")
            status_code = int(ev.get("status_code") or (200 if status == "success" else 500))
            latency_ms = float(ev.get("latency_ms") or 0.0)
            ttft_ms = ev.get("ttft_ms")
            decode_tok_s = ev.get("decode_tok_s")

            usage = ev.get("usage") or {}
            ptok = int(usage.get("prompt_tokens") or 0)
            ctok = int(usage.get("completion_tokens") or 0)
            ttok = int(usage.get("total_tokens") or (ptok + ctok))

            if decode_tok_s is None and status == "success" and ctok > 0 and latency_ms > 0:
                decode_tok_s = round(ctok / max(0.05, latency_ms / 1000.0), 1)

            mid = None
            if api_base:
                for h_url, h_mid in host_to_mid.items():
                    if api_base.startswith(h_url):
                        mid = h_mid
                        break
            if mid is None:
                mid = model_to_mid.get(requested_model) or model_to_mid.get(resolved_model)

            rule_name = model_to_rule.get(requested_model, "")
            routing_mode = str(ev.get("routing_mode") or ("rule" if (rule_name or requested_model != resolved_model) else "direct"))

            err = ev.get("error") or {}
            err_cat = str(err.get("category") or "") if isinstance(err, dict) else ""
            err_msg = str(err.get("message") or "")[:600] if isinstance(err, dict) else ""
            err_cause = str(err.get("cause") or "")[:400] if isinstance(err, dict) else ""
            err_action = str(err.get("suggested_action") or "")[:400] if isinstance(err, dict) else ""

            msgs = ev.get("messages")
            msg_prev = ""
            if isinstance(msgs, list) and msgs:
                last_m = msgs[-1]
                if isinstance(last_m, dict):
                    c = last_m.get("content", "")
                    msg_prev = c[:400] if isinstance(c, str) else json.dumps(c, ensure_ascii=False)[:400]
            resp_prev = str(ev.get("response") or "")[:400]

            # Filter out legacy double-logged 0ms ghost errors from async_post_call_failure_hook
            if status == "error":
                ev_epoch = _parse_iso_epoch(ts)
                if mid is not None and latency_ms == 0.0 and len(call_id) == 8:
                    prev_err_ts = self._recent_real_error_ts.get(mid)
                    if prev_err_ts and abs(ev_epoch - prev_err_ts) <= 10.0:
                        continue
                elif mid is not None and latency_ms > 0.0 and ev_epoch > 0.0:
                    self._recent_real_error_ts[mid] = ev_epoch

            rows_to_insert.append((
                call_id, ts, api_key_alias, requested_model, resolved_model, mid, api_base, routing_mode, rule_name,
                status, status_code, latency_ms, ttft_ms, decode_tok_s, ptok, ctok, ttok,
                err_cat, err_msg, err_cause, err_action, msg_prev, resp_prev,
            ))

        if not rows_to_insert:
            return 0

        with db_session() as conn:
            conn.executemany(
                """
                INSERT OR IGNORE INTO requests (
                    call_id, timestamp, api_key_alias, requested_model, resolved_model, machine_id, api_base,
                    routing_mode, routing_rule_name, status, status_code, latency_ms, ttft_ms, decode_tok_s,
                    prompt_tokens, completion_tokens, total_tokens, error_category, error_message,
                    error_cause, suggested_action, messages_preview, response_preview
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                rows_to_insert,
            )
        return len(rows_to_insert)

    def tick(self) -> int:
        if not AUDIT_LOG_FILE.exists():
            return 0
        try:
            file_size = AUDIT_LOG_FILE.stat().st_size
            if not self.initialized:
                start_pos = max(0, file_size - TAIL_STARTUP_BYTES)
                with open(AUDIT_LOG_FILE, "rb") as f:
                    f.seek(start_pos)
                    raw_bytes = f.read()
                    self.offset = f.tell()
                text = raw_bytes.decode("utf-8", errors="ignore")
                lines = text.splitlines()
                if start_pos > 0 and lines:
                    lines = lines[1:]  # Drop potentially truncated first line
                if len(lines) > TAIL_STARTUP_MAX_LINES:
                    lines = lines[-TAIL_STARTUP_MAX_LINES:]
                self.initialized = True
                return self._parse_and_insert(lines)

            if file_size < self.offset:
                self.offset = 0  # Log rotated/truncated

            if file_size == self.offset:
                return 0

            with open(AUDIT_LOG_FILE, "rb") as f:
                f.seek(self.offset)
                raw_bytes = f.read(1024 * 1024)  # Cap 1MB per tick
                self.offset = f.tell()
            text = raw_bytes.decode("utf-8", errors="ignore")
            return self._parse_and_insert(text.splitlines())
        except Exception as exc:
            logger.warning("Audit log tail error: %s", exc)
            return 0


class TelemetryCollector:
    """Background loop collecting vLLM metrics, Docker container states, GPU stats, and audit logs."""

    def __init__(self) -> None:
        self._task: Optional[asyncio.Task] = None
        self._stop_event = asyncio.Event()
        self._prev_counters: Dict[int, Dict[str, float]] = {}
        self._last_prune_epoch: float = 0.0
        self.tailer = AuditLogTailer()

    async def start(self) -> None:
        self._stop_event.clear()
        # Run initial audit tail in threadpool so startup is non-blocking
        await asyncio.to_thread(self.tailer.tick)
        await asyncio.to_thread(normalize_existing_requests)
        self._task = asyncio.create_task(self._run_loop())

    async def stop(self) -> None:
        self._stop_event.set()
        if self._task:
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass

    async def _probe_machine(
        self, client: httpx.AsyncClient, machine: Dict[str, Any], docker_map: Dict[str, Dict[str, Any]]
    ) -> Tuple[int, Dict[str, Any]]:
        mid = machine["id"]
        machine_name = str(machine.get("name") or "")
        machine_type = (machine.get("machine_type") or "vllm").lower()
        cname = (machine.get("docker_container") or "").strip()
        dinfo = docker_map.get(cname, {})
        docker_status = dinfo.get("status", "")
        docker_health = dinfo.get("health", "")

        base_url, health_url, metrics_url = resolve_machine_urls(machine, docker_map)
        gpu_metrics_url = (machine.get("gpu_metrics_url") or "").strip()
        probe_headers = build_probe_headers(machine_type, resolve_api_key_ref(machine.get("api_key_ref") or ""))
        models_url = f"{base_url}/models" if base_url.endswith("/v1") else (f"{base_url}/v1/models" if base_url else "")

        status = "Offline"
        probe_latency_ms = None
        loaded_models: List[str] = []
        parsed_metrics: Dict[str, float] = {}
        remote_gpus: List[Dict[str, Any]] = []
        is_cloud_or_api = machine_type in ("openai", "anthropic", "anthropic-compatible", "gemini", "custom")
        messages_url = f"{base_url.removesuffix('/v1')}/v1/messages" if base_url else ""

        if cname and dinfo and docker_status != "running":
            status = "Offline"
        elif health_url:
            t0 = time.perf_counter()
            try:
                r_health = await client.get(health_url, headers=probe_headers, timeout=2.5)
                probe_latency_ms = round((time.perf_counter() - t0) * 1000, 1)
                if r_health.status_code < 400:
                    status = "Healthy"
                    if machine_type == "ollama" and "/api/tags" in health_url:
                        try:
                            tags_models = r_health.json().get("models") or []
                            loaded_models = [str(x.get("name")) for x in tags_models if x.get("name")]
                        except Exception:
                            pass
                    elif is_cloud_or_api and health_url.endswith("/models"):
                        try:
                            mdata = r_health.json().get("data") or []
                            loaded_models = [str(x.get("id")) for x in mdata if x.get("id")]
                        except Exception:
                            pass
                elif is_cloud_or_api and r_health.status_code in (401, 403):
                    # Reachable cloud/API endpoint requiring authentication
                    status = "Healthy"
                elif r_health.status_code == 404 and machine_type in ("anthropic", "anthropic-compatible") and messages_url:
                    r_fb = await client.get(messages_url, headers=probe_headers, timeout=2.5)
                    probe_latency_ms = round((time.perf_counter() - t0) * 1000, 1)
                    if r_fb.status_code < 400 or r_fb.status_code in (401, 403, 405):
                        status = "Healthy"
                    else:
                        status = "Degraded"
                elif r_health.status_code == 404 and models_url and health_url != models_url:
                    # Fallback for OpenAI-compatible servers that expose /v1/models without /health
                    r_fb = await client.get(models_url, headers=probe_headers, timeout=2.5)
                    probe_latency_ms = round((time.perf_counter() - t0) * 1000, 1)
                    if r_fb.status_code < 400:
                        status = "Healthy"
                        try:
                            mdata = r_fb.json().get("data") or []
                            loaded_models = [str(x.get("id")) for x in mdata if x.get("id")]
                        except Exception:
                            pass
                    elif r_fb.status_code in (401, 403):
                        status = "Healthy"
                    else:
                        status = "Degraded"
                else:
                    status = "Degraded"
            except Exception:
                if docker_status == "running" and docker_health == "starting":
                    status = "Starting"
                else:
                    status = "Offline"

            if status in ("Healthy", "Degraded"):
                if not loaded_models and models_url and not is_cloud_or_api:
                    try:
                        r_models = await client.get(models_url, headers=probe_headers, timeout=2.0)
                        if r_models.status_code == 200:
                            mdata = r_models.json().get("data") or []
                            loaded_models = [str(x.get("id")) for x in mdata if x.get("id")]
                    except Exception:
                        pass

                if metrics_url and machine_type in ("vllm", "vllm-omni", "sglang", "litellm"):
                    try:
                        r_met = await client.get(metrics_url, headers=probe_headers, timeout=2.0)
                        if r_met.status_code == 200:
                            parsed_metrics = parse_prometheus_metrics(r_met.text)
                    except Exception:
                        pass

        if gpu_metrics_url and status != "Offline":
            try:
                r_gpu = await client.get(gpu_metrics_url, headers=probe_headers, timeout=2.5)
                if r_gpu.status_code == 200:
                    remote_gpus = parse_remote_gpu_metrics(r_gpu.text, machine_id=mid, machine_name=machine_name)
            except Exception:
                pass

        # Compute live decode_tok_s delta from vllm:generation_tokens_total
        now_ts = time.time()
        gen_total = parsed_metrics.get("vllm:generation_tokens_total", 0.0)
        decode_tok_s = None
        prev = self._prev_counters.get(mid)
        if prev and gen_total >= prev["gen_total"]:
            dt = max(0.2, now_ts - prev["ts"])
            delta_tok = gen_total - prev["gen_total"]
            if delta_tok > 0:
                decode_tok_s = round(delta_tok / dt, 1)
        if parsed_metrics:
            self._prev_counters[mid] = {"ts": now_ts, "gen_total": gen_total}

        kv_raw = parsed_metrics.get("vllm:kv_cache_usage_perc")
        if kv_raw is None:
            kv_raw = parsed_metrics.get("vllm:gpu_cache_usage_perc", 0.0)
        kv_pct = round(kv_raw * 100.0, 1) if kv_raw <= 1.0 else round(kv_raw, 1)

        return mid, {
            "status": status,
            "docker_status": docker_status or status.lower(),
            "docker_exists": bool(cname and cname in docker_map),
            "vllm_max_num_seqs": dinfo.get("vllm_max_num_seqs"),
            "probe_latency_ms": probe_latency_ms,
            "loaded_models": loaded_models,
            "num_requests_running": int(parsed_metrics.get("vllm:num_requests_running", 0)),
            "num_requests_waiting": int(parsed_metrics.get("vllm:num_requests_waiting", 0)),
            "kv_cache_pct": kv_pct,
            "decode_tok_s": decode_tok_s,
            "gpus": remote_gpus,
            "resolved_url": base_url,
            "updated_at": utc_now_iso(),
        }

    async def collect_once(self) -> None:
        with db_session() as conn:
            machines = [dict(r) for r in conn.execute("SELECT * FROM machines WHERE enabled = 1").fetchall()]

        docker_map, gpus, _ = await asyncio.gather(
            asyncio.to_thread(_inspect_docker_containers),
            asyncio.to_thread(_query_nvidia_smi),
            asyncio.to_thread(self.tailer.tick),
        )
        live_state.gpu_telemetry = gpus

        async with httpx.AsyncClient() as client:
            # Probe LiteLLM liveliness
            try:
                r_litellm = await client.get(f"{LITELLM_API_BASE}/health/liveliness", timeout=1.5)
                live_state.litellm_healthy = r_litellm.status_code == 200
            except Exception:
                live_state.litellm_healthy = False

            tasks = [self._probe_machine(client, m, docker_map) for m in machines]
            results = await asyncio.gather(*tasks, return_exceptions=True)

        slot_updates: List[Tuple[int, int]] = []
        machines_by_id = {m["id"]: m for m in machines}
        for res in results:
            if isinstance(res, tuple):
                mid, tel = res
                live_state.machine_telemetry[mid] = tel
                max_seqs = tel.get("vllm_max_num_seqs")
                if max_seqs and mid in machines_by_id and machines_by_id[mid]["max_slots"] != max_seqs:
                    if machines_by_id[mid]["max_slots"] > max_seqs:
                        slot_updates.append((max_seqs, mid))

        if slot_updates:
            with db_session() as conn:
                conn.executemany("UPDATE machines SET max_slots = ? WHERE id = ?", slot_updates)

        await live_state.broadcast_snapshot()

    async def _run_loop(self) -> None:
        while not self._stop_event.is_set():
            try:
                await self.collect_once()
                now_epoch = time.time()
                if now_epoch - self._last_prune_epoch >= 3600.0:
                    self._last_prune_epoch = now_epoch
                    try:
                        deleted, days, _ = await asyncio.to_thread(prune_old_requests)
                        if deleted > 0:
                            logger.info("Retention prune removed %d request rows older than %d days.", deleted, days)
                    except Exception as exc:
                        logger.warning("Retention prune error: %s", exc)
            except Exception as exc:
                logger.warning("Telemetry collect loop error: %s", exc)
            try:
                await asyncio.wait_for(self._stop_event.wait(), timeout=POLL_INTERVAL_SEC)
            except asyncio.TimeoutError:
                pass


def normalize_existing_requests() -> None:
    """Backfill fallback decode_tok_s and remove legacy 0ms duplicate ghost errors."""
    with db_session() as conn:
        conn.execute(
            """
            UPDATE requests
            SET decode_tok_s = ROUND(completion_tokens / MAX(0.05, latency_ms / 1000.0), 1)
            WHERE status = 'success'
              AND decode_tok_s IS NULL
              AND completion_tokens > 0
              AND latency_ms > 0
            """
        )
        conn.execute(
            """
            DELETE FROM requests
            WHERE status = 'error'
              AND latency_ms = 0
              AND LENGTH(call_id) = 8
              AND machine_id IS NOT NULL
              AND EXISTS (
                  SELECT 1 FROM requests r2
                  WHERE r2.id != requests.id
                    AND r2.status = 'error'
                    AND r2.machine_id = requests.machine_id
                    AND r2.latency_ms > 0
                    AND ABS(julianday(r2.timestamp) - julianday(requests.timestamp)) * 86400.0 <= 10.0
              )
            """
        )


collector = TelemetryCollector()
