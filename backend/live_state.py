import asyncio
import json
import time
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Literal, Optional, Set

from fastapi import WebSocket

from db import db_session, utc_now_iso


class LiveStateManager:
    """Manages real-time in-flight request tracking, machine telemetry cache, and WebSocket clients."""

    def __init__(self) -> None:
        self.in_flight: Dict[str, Dict[str, Any]] = {}
        self.machine_telemetry: Dict[int, Dict[str, Any]] = {}
        self.remote_gpu_telemetry: Dict[int, Dict[str, Any]] = {}
        self.gpu_telemetry: List[Dict[str, Any]] = []
        self.litellm_healthy: bool = False
        self.ws_clients: Set[WebSocket] = set()
        self._lock = asyncio.Lock()

    def handle_gpu_ingest(self, machine_id: int, machine_name: str, gpus: List[Dict[str, Any]]) -> None:
        """Record pushed GPU telemetry from a remote host agent."""
        normalized: List[Dict[str, Any]] = []
        for g in gpus:
            item = dict(g)
            item["machine_id"] = machine_id
            item["machine_name"] = machine_name
            if not item.get("uuid"):
                item["uuid"] = f"{machine_name or machine_id}-gpu-{item.get('index', 0)}"
            total = int(item.get("memory_total_mb") or 0)
            used = int(item.get("memory_used_mb") or 0)
            free = int(item.get("memory_free_mb") or max(0, total - used))
            item["memory_total_mb"] = total
            item["memory_used_mb"] = used
            item["memory_free_mb"] = free
            if total > 0 and not item.get("memory_percent"):
                item["memory_percent"] = round((used / total) * 100.0, 1)
            normalized.append(item)
        self.remote_gpu_telemetry[machine_id] = {
            "updated_epoch": time.time(),
            "gpus": normalized,
        }

    def get_all_gpus(self) -> List[Dict[str, Any]]:
        """Aggregate per-machine remote GPUs (scraped or pushed within 90s) plus optional local GPUs."""
        now_epoch = time.time()
        out: List[Dict[str, Any]] = []
        seen_machines: Set[int] = set()

        for mid, tel in self.machine_telemetry.items():
            scraped = tel.get("gpus") or []
            if scraped:
                out.extend(scraped)
                seen_machines.add(mid)

        for mid, entry in list(self.remote_gpu_telemetry.items()):
            if mid in seen_machines:
                continue
            if now_epoch - entry.get("updated_epoch", 0.0) <= 90.0:
                out.extend(entry.get("gpus") or [])
                seen_machines.add(mid)

        if self.gpu_telemetry:
            out.extend(self.gpu_telemetry)
        return out

    def _prune_stale_in_flight(self) -> None:
        now = time.time()
        for cid in list(self.in_flight.keys()):
            if now - self.in_flight[cid].get("started_epoch", now) > 180:
                self.in_flight.pop(cid, None)

    def handle_ingest_event(self, event: Dict[str, Any]) -> None:
        etype = event.get("type", "")
        call_id = str(event.get("call_id") or "")
        if not call_id:
            return
        self._prune_stale_in_flight()
        now_epoch = time.time()

        if etype == "request_start":
            self.in_flight[call_id] = {
                "call_id": call_id,
                "api_key_alias": str(event.get("api_key_alias") or "master-key"),
                "model": str(event.get("model") or "unknown"),
                "api_base": str(event.get("api_base") or ""),
                "machine_id": event.get("machine_id"),
                "routing_mode": event.get("routing_mode") or "direct",
                "routing_rule_name": event.get("routing_rule_name") or "",
                "started_epoch": now_epoch,
                "timestamp": event.get("timestamp") or utc_now_iso(),
            }
        elif etype == "request_routed":
            item = self.in_flight.get(call_id)
            if not item:
                item = {
                    "call_id": call_id,
                    "api_key_alias": str(event.get("api_key_alias") or "master-key"),
                    "model": str(event.get("model") or "unknown"),
                    "started_epoch": now_epoch,
                    "timestamp": event.get("timestamp") or utc_now_iso(),
                }
                self.in_flight[call_id] = item
            if event.get("api_base"):
                item["api_base"] = str(event["api_base"])
            if event.get("machine_id") is not None:
                item["machine_id"] = event["machine_id"]
            if event.get("routing_mode"):
                item["routing_mode"] = event["routing_mode"]
            if event.get("routing_rule_name") is not None:
                item["routing_rule_name"] = event["routing_rule_name"]
        elif etype == "request_end":
            self.in_flight.pop(call_id, None)

    def get_snapshot(self, window: Literal["now", "15m"] = "now") -> Dict[str, Any]:
        self._prune_stale_in_flight()
        now = datetime.now(timezone.utc)
        cutoff_15m = (now - timedelta(minutes=15)).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"
        cutoff_30m = (now - timedelta(minutes=30)).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"
        cutoff_1m = (now - timedelta(minutes=1)).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"
        cutoff_24h = (now - timedelta(hours=24)).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"

        with db_session() as conn:
            machines_rows = conn.execute(
                "SELECT * FROM machines WHERE enabled = 1 ORDER BY id ASC"
            ).fetchall()
            upstreams_rows = conn.execute(
                "SELECT * FROM upstreams WHERE enabled = 1 ORDER BY id ASC"
            ).fetchall()
            rules_rows = conn.execute(
                "SELECT * FROM routing_rules WHERE enabled = 1 ORDER BY priority ASC"
            ).fetchall()
            recent_reqs = conn.execute(
                """
                SELECT id, call_id, timestamp, api_key_alias, requested_model, resolved_model,
                       machine_id, api_base, routing_mode, routing_rule_name, status, status_code,
                       latency_ms, ttft_ms, decode_tok_s, prompt_tokens, completion_tokens, total_tokens
                FROM requests
                WHERE timestamp >= ?
                ORDER BY timestamp DESC
                LIMIT 5000
                """,
                (cutoff_30m,),
            ).fetchall()
            registered_keys = conn.execute(
                "SELECT name FROM api_keys WHERE active = 1 ORDER BY id ASC"
            ).fetchall()
            baseline_tok_rows = conn.execute(
                """
                SELECT machine_id, ROUND(AVG(decode_tok_s), 1) AS avg_tok_s
                FROM requests
                WHERE status = 'success' AND decode_tok_s IS NOT NULL AND machine_id IS NOT NULL AND timestamp >= ?
                GROUP BY machine_id
                """,
                (cutoff_24h,),
            ).fetchall()
        baseline_tok_s = {r["machine_id"]: float(r["avg_tok_s"]) for r in baseline_tok_rows if r["avg_tok_s"]}

        machines_by_id: Dict[int, Dict[str, Any]] = {}
        machines_by_name: Dict[str, int] = {}
        machines_by_host: Dict[str, int] = {}
        for m in machines_rows:
            md = dict(m)
            machines_by_id[md["id"]] = md
            machines_by_name[md["name"]] = md["id"]
            machines_by_host[md["host"].rstrip("/")] = md["id"]

        rules_by_model: Dict[str, Dict[str, Any]] = {}
        for r in rules_rows:
            rules_by_model[r["match_model"]] = dict(r)

        model_to_machine_ids: Dict[str, List[int]] = defaultdict(list)
        machine_to_models: Dict[int, List[str]] = defaultdict(list)
        for u in upstreams_rows:
            mid = u["machine_id"]
            if mid and mid in machines_by_id:
                if mid not in model_to_machine_ids[u["model_name"]]:
                    model_to_machine_ids[u["model_name"]].append(mid)
                if u["model_name"] not in machine_to_models[mid]:
                    machine_to_models[mid].append(u["model_name"])

        # Resolve any in-flight machine_ids from model / api_base / rules
        active_flows = []
        for cid, fl in self.in_flight.items():
            mid = fl.get("machine_id")
            api_base = (fl.get("api_base") or "").rstrip("/")
            if not mid and api_base:
                for host_key, host_mid in machines_by_host.items():
                    if api_base.startswith(host_key):
                        mid = host_mid
                        break
            model_name = fl.get("model") or "unknown"
            if not mid and model_name in model_to_machine_ids:
                mid = model_to_machine_ids[model_name][0]
            rule = rules_by_model.get(model_name)
            routing_mode = fl.get("routing_mode") or ("rule" if rule else "direct")
            rule_name = fl.get("routing_rule_name") or (rule["name"] if rule else "")
            active_flows.append({
                "call_id": cid,
                "api_key_alias": fl.get("api_key_alias") or "master-key",
                "model": model_name,
                "machine_id": mid,
                "routing_mode": routing_mode,
                "routing_rule_name": rule_name,
            })

        # Aggregate 15m stats & 30m buckets
        key_stats: Dict[str, Dict[str, Any]] = {}
        model_stats: Dict[str, Dict[str, Any]] = {}
        machine_stats: Dict[int, Dict[str, Any]] = {
            mid: {"calls_15m": 0, "failed_15m": 0, "decode_tok_s_vals": [], "latency_vals": []}
            for mid in machines_by_id
        }
        km_links: Dict[tuple, Dict[str, Any]] = {}
        mm_links: Dict[tuple, Dict[str, Any]] = {}

        # Build 30 1-minute buckets ending at current minute
        now_minute = now.replace(second=0, microsecond=0)
        bucket_keys: List[str] = []
        bucket_map: Dict[str, Dict[int, int]] = {}
        for i in range(29, -1, -1):
            bdt = now_minute - timedelta(minutes=i)
            bkey = bdt.strftime("%Y-%m-%dT%H:%M")
            bucket_keys.append(bkey)
            bucket_map[bkey] = defaultdict(int)

        calls_last_1m = 0
        failed_15m_total = 0

        for req in recent_reqs:
            ts = req["timestamp"]
            bkey = ts[:16]
            mid = req["machine_id"]
            if not mid and req["requested_model"] in model_to_machine_ids:
                mid = model_to_machine_ids[req["requested_model"]][0]

            if bkey in bucket_map and mid in machines_by_id:
                bucket_map[bkey][mid] += 1

            if ts >= cutoff_1m:
                calls_last_1m += 1

            if ts >= cutoff_15m:
                k_alias = req["api_key_alias"] or "master-key"
                m_name = req["requested_model"] or "unknown"
                is_err = req["status"] != "success"
                if is_err:
                    failed_15m_total += 1

                ks = key_stats.setdefault(k_alias, {"id": k_alias, "name": k_alias, "calls_15m": 0, "in_flight": 0, "failed_15m": 0})
                ks["calls_15m"] += 1
                if is_err:
                    ks["failed_15m"] += 1

                ms = model_stats.setdefault(m_name, {"id": m_name, "name": m_name, "calls_15m": 0, "in_flight": 0, "failed_15m": 0})
                ms["calls_15m"] += 1
                if is_err:
                    ms["failed_15m"] += 1

                if mid in machine_stats:
                    machine_stats[mid]["calls_15m"] += 1
                    if is_err:
                        machine_stats[mid]["failed_15m"] += 1
                    if req["decode_tok_s"]:
                        machine_stats[mid]["decode_tok_s_vals"].append(float(req["decode_tok_s"]))
                    if req["latency_ms"]:
                        machine_stats[mid]["latency_vals"].append(float(req["latency_ms"]))

                rule = rules_by_model.get(m_name)
                r_mode = req["routing_mode"] if req["routing_mode"] == "rule" or rule else "direct"
                r_name = req["routing_rule_name"] or (rule["name"] if rule else "")

                km_key = (k_alias, m_name)
                km = km_links.setdefault(
                    km_key,
                    {
                        "source": k_alias,
                        "target": m_name,
                        "calls_15m": 0,
                        "in_flight": 0,
                        "failed_15m": 0,
                        "routing_mode": "direct",
                        "rule_name": "",
                    },
                )
                km["calls_15m"] += 1
                if is_err:
                    km["failed_15m"] += 1

                if mid in machines_by_id:
                    m_target_name = machines_by_id[mid]["name"]
                    mm_key = (m_name, m_target_name)
                    mm = mm_links.setdefault(
                        mm_key,
                        {
                            "source": m_name,
                            "target": m_target_name,
                            "machine_id": mid,
                            "calls_15m": 0,
                            "in_flight": 0,
                            "failed_15m": 0,
                            "routing_mode": r_mode,
                            "rule_name": r_name,
                            "latency_sum": 0.0,
                        },
                    )
                    mm["calls_15m"] += 1
                    mm["latency_sum"] += float(req["latency_ms"] or 0.0)
                    if is_err:
                        mm["failed_15m"] += 1
                    if r_mode == "rule":
                        mm["routing_mode"] = "rule"
                        if r_name:
                            mm["rule_name"] = r_name
                else:
                    # Unmapped gateway-level error/request (e.g., 404 model not found)
                    mm_key = (m_name, "gateway-rejected")
                    mm = mm_links.setdefault(
                        mm_key,
                        {
                            "source": m_name,
                            "target": "gateway-rejected",
                            "machine_id": -1,
                            "calls_15m": 0,
                            "in_flight": 0,
                            "failed_15m": 0,
                            "routing_mode": r_mode,
                            "rule_name": r_name,
                            "latency_sum": 0.0,
                        },
                    )
                    mm["calls_15m"] += 1
                    mm["latency_sum"] += float(req["latency_ms"] or 0.0)
                    if is_err:
                        mm["failed_15m"] += 1

        # Fold active in-flight calls into nodes and links
        for fl in active_flows:
            k_alias = fl["api_key_alias"]
            m_name = fl["model"]
            mid = fl["machine_id"]

            ks = key_stats.setdefault(k_alias, {"id": k_alias, "name": k_alias, "calls_15m": 0, "in_flight": 0, "failed_15m": 0})
            ks["in_flight"] += 1

            ms = model_stats.setdefault(m_name, {"id": m_name, "name": m_name, "calls_15m": 0, "in_flight": 0, "failed_15m": 0})
            ms["in_flight"] += 1

            km_key = (k_alias, m_name)
            km = km_links.setdefault(
                km_key,
                {
                    "source": k_alias,
                    "target": m_name,
                    "calls_15m": 0,
                    "in_flight": 0,
                    "failed_15m": 0,
                    "routing_mode": "direct",
                    "rule_name": "",
                },
            )
            km["in_flight"] += 1

            if mid in machines_by_id:
                m_target_name = machines_by_id[mid]["name"]
                mm_key = (m_name, m_target_name)
                mm = mm_links.setdefault(
                    mm_key,
                    {
                        "source": m_name,
                        "target": m_target_name,
                        "machine_id": mid,
                        "calls_15m": 0,
                        "in_flight": 0,
                        "failed_15m": 0,
                        "routing_mode": fl["routing_mode"],
                        "rule_name": fl["routing_rule_name"],
                        "latency_sum": 0.0,
                    },
                )
                mm["in_flight"] += 1
                if fl["routing_mode"] == "rule":
                    mm["routing_mode"] = "rule"
                    if fl["routing_rule_name"]:
                        mm["rule_name"] = fl["routing_rule_name"]

        # Ensure registered keys & core models appear when empty so map is informative
        if not key_stats:
            key_stats["master-key"] = {"id": "master-key", "name": "master-key", "calls_15m": 0, "in_flight": 0, "failed_15m": 0}
            for rk in registered_keys[:3]:
                key_stats.setdefault(rk["name"], {"id": rk["name"], "name": rk["name"], "calls_15m": 0, "in_flight": 0, "failed_15m": 0})

        if not model_stats:
            seen_models = set()
            for u in upstreams_rows:
                mn = u["model_name"]
                if mn not in seen_models and len(seen_models) < 6:
                    seen_models.add(mn)
                    model_stats[mn] = {"id": mn, "name": mn, "calls_15m": 0, "in_flight": 0, "failed_15m": 0}

        # Build machine entries combining live Prometheus/vLLM metrics + 15m stats
        total_vllm_running = 0
        total_vllm_waiting = 0
        gpu_by_idx = {g["index"]: g for g in self.gpu_telemetry}
        machine_list: List[Dict[str, Any]] = []

        for mid, md in machines_by_id.items():
            tel = self.machine_telemetry.get(mid, {})
            ms = machine_stats[mid]
            prom_running = int(tel.get("num_requests_running") or 0)
            prom_waiting = int(tel.get("num_requests_waiting") or 0)
            hook_in_flight = sum(1 for fl in active_flows if fl.get("machine_id") == mid)
            busy_slots = max(prom_running, hook_in_flight)
            total_slots = int(md.get("max_slots") or 16)
            total_vllm_running += busy_slots
            total_vllm_waiting += prom_waiting

            live_tok_s = tel.get("decode_tok_s")
            if not live_tok_s and ms["decode_tok_s_vals"]:
                live_tok_s = round(sum(ms["decode_tok_s_vals"]) / len(ms["decode_tok_s_vals"]), 1)
            if not live_tok_s and mid in baseline_tok_s:
                live_tok_s = baseline_tok_s[mid]

            gpu_indices = json.loads(md.get("gpu_indices_json") or "[]")
            scraped_gpus = tel.get("gpus") or []
            pushed_entry = self.remote_gpu_telemetry.get(mid)
            pushed_fresh = (
                pushed_entry["gpus"]
                if pushed_entry and (time.time() - pushed_entry.get("updated_epoch", 0.0) <= 90.0)
                else []
            )
            attached_gpus = scraped_gpus or pushed_fresh or [gpu_by_idx[gi] for gi in gpu_indices if gi in gpu_by_idx]

            deployment_mode = md.get("deployment_mode") or (
                "online" if md["machine_type"] in ("openai", "anthropic", "anthropic-compatible", "gemini") else "offline"
            )
            m_status = tel.get("status", "Checking")
            is_offline = m_status == "Offline"
            is_active_now = busy_slots > 0 or ms["calls_15m"] > 0 or (m_status == "Healthy" and len(machine_list) < 2)
            # Keep offline containers out of the Idle strip unless they actively failed in the last 15m
            machine_list.append({
                "id": mid,
                "name": md["name"],
                "host": md["host"],
                "machine_type": md["machine_type"],
                "deployment_mode": deployment_mode,
                "color": md["color"],
                "status": m_status,
                "busy_slots": busy_slots,
                "total_slots": total_slots,
                "waiting": prom_waiting,
                "in_flight": hook_in_flight or prom_running,
                "calls_15m": ms["calls_15m"],
                "failed_15m": ms["failed_15m"],
                "decode_tok_s": round(float(live_tok_s or 0.0), 1),
                "kv_cache_pct": round(float(tel.get("kv_cache_pct") or 0.0), 1),
                "probe_latency_ms": tel.get("probe_latency_ms"),
                "loaded_models": [] if is_offline else (tel.get("loaded_models") or machine_to_models.get(mid, [])),
                "gpus": attached_gpus,
                "is_idle": not is_active_now,
                "is_offline": is_offline,
                "is_virtual": False,
                "docker_status": tel.get("docker_status", ""),
                "docker_exists": bool(tel.get("docker_exists", False)),
                "notes": md.get("notes", ""),
            })

        # Add virtual gateway-rejected sink node if unmapped 15m rejections exist
        gw_rej_links = [v for v in mm_links.values() if v["target"] == "gateway-rejected"]
        if gw_rej_links:
            rej_calls = sum(v["calls_15m"] for v in gw_rej_links)
            rej_failed = sum(v["failed_15m"] for v in gw_rej_links)
            machine_list.append({
                "id": -1,
                "name": "gateway-rejected",
                "host": "litellm-router",
                "machine_type": "gateway",
                "color": "#E11D48",
                "status": "Degraded",
                "busy_slots": 0,
                "total_slots": 1,
                "waiting": 0,
                "in_flight": 0,
                "calls_15m": rej_calls,
                "failed_15m": rej_failed,
                "decode_tok_s": 0.0,
                "kv_cache_pct": 0.0,
                "probe_latency_ms": None,
                "loaded_models": [],
                "gpus": [],
                "is_idle": False,
                "is_offline": False,
                "is_virtual": True,
                "docker_status": "gateway",
                "notes": "Requests rejected by LiteLLM router before reaching a vLLM backend",
            })

        # Sort machines busiest first, healthy before offline
        machine_list.sort(
            key=lambda x: (
                0 if x["is_virtual"] else 1,
                x["busy_slots"],
                x["calls_15m"],
                1 if x["status"] == "Healthy" else 0,
                -x["id"],
            ),
            reverse=True,
        )

        # If ALL running machines are idle, promote top 2 healthy/primary machines into main column
        active_machines = [m for m in machine_list if not m["is_idle"] and not m["is_offline"]]
        if not active_machines:
            for m in [x for x in machine_list if not x["is_offline"]][:2]:
                m["is_idle"] = False

        api_keys_list = sorted(key_stats.values(), key=lambda x: (x["in_flight"], x["calls_15m"]), reverse=True)
        models_list = sorted(model_stats.values(), key=lambda x: (x["in_flight"], x["calls_15m"]), reverse=True)

        # Filter to visible top nodes for clean Sankey layout
        visible_keys = api_keys_list[:8]
        visible_models = models_list[:8]
        visible_key_names = {k["name"] for k in visible_keys}
        visible_model_names = {m["name"] for m in visible_models}
        visible_machine_names = {m["name"] for m in machine_list if not m["is_idle"] and (not m["is_offline"] or m["calls_15m"] > 0)}

        links_km_out = [
            v for v in km_links.values()
            if v["source"] in visible_key_names and v["target"] in visible_model_names
        ]
        links_mm_out = []
        for v in mm_links.values():
            if v["source"] in visible_model_names and v["target"] in visible_machine_names:
                out = dict(v)
                c = out["calls_15m"] or 0
                out["avg_latency_ms"] = round(out.pop("latency_sum", 0.0) / c, 1) if c > 0 else 0.0
                links_mm_out.append(out)

        # Ensure connected links exist even when traffic is zero so topological mapping is inspectable
        if not links_mm_out:
            for m in machine_list:
                if m["is_idle"]:
                    continue
                for mn in m["loaded_models"][:2]:
                    if mn in visible_model_names:
                        rule = rules_by_model.get(mn)
                        links_mm_out.append({
                            "source": mn,
                            "target": m["name"],
                            "machine_id": m["id"],
                            "calls_15m": 0,
                            "in_flight": 0,
                            "failed_15m": 0,
                            "routing_mode": "rule" if rule else "direct",
                            "rule_name": rule["name"] if rule else "",
                            "avg_latency_ms": 0.0,
                        })

        # Format 30-min stacked bar chart
        machine_legend = [
            {"id": m["id"], "name": m["name"], "color": m["color"]}
            for m in sorted([x for x in machine_list if not x.get("is_virtual")], key=lambda x: x["id"])
        ]
        calls_per_minute_series = []
        for bkey in bucket_keys:
            by_machine: Dict[str, int] = {}
            total_b = 0
            for m_id, cnt in bucket_map[bkey].items():
                m_name = machines_by_id[m_id]["name"]
                by_machine[m_name] = cnt
                total_b += cnt
            calls_per_minute_series.append({
                "minute": bkey[11:16],
                "timestamp": bkey + ":00Z",
                "total": total_b,
                "by_machine": by_machine,
            })

        total_in_flight = max(len(active_flows), total_vllm_running)
        return {
            "window": window,
            "summary": {
                "in_flight": total_in_flight,
                "waiting": total_vllm_waiting,
                "calls_per_min": round(calls_last_1m, 1) if calls_last_1m else round(sum(s["calls_15m"] for s in machine_stats.values()) / 15.0, 1),
                "failed_15m": failed_15m_total,
                "litellm_healthy": self.litellm_healthy,
                "updated_at": utc_now_iso(),
            },
            "api_keys": visible_keys,
            "models": visible_models,
            "machines": machine_list,
            "links_key_model": links_km_out,
            "links_model_machine": links_mm_out,
            "calls_per_minute": {
                "legend": machine_legend,
                "buckets": calls_per_minute_series,
            },
        }

    async def broadcast_snapshot(self) -> None:
        if not self.ws_clients:
            return
        payload_now = json.dumps({"type": "snapshot", "data": self.get_snapshot("now")})
        dead: List[WebSocket] = []
        for ws in list(self.ws_clients):
            try:
                await ws.send_text(payload_now)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.ws_clients.discard(ws)


live_state = LiveStateManager()
