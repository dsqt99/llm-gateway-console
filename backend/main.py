import asyncio
import csv
import io
import json
import logging
import os
import secrets
import subprocess
import time
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Literal, Optional

import httpx
from fastapi import BackgroundTasks, Depends, FastAPI, HTTPException, Query, Request, Response, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from benchmark_runner import run_benchmark_job
from collector import (
    _inspect_docker_containers,
    build_probe_headers,
    collector,
    default_probe_urls,
    parse_remote_gpu_metrics,
    resolve_api_key_ref,
    resolve_machine_urls,
)
from config import (
    COOKIE_SECURE,
    CORS_ORIGINS,
    DATA_DIR,
    DB_PATH,
    ENABLE_LOCAL_DOCKER,
    ENABLE_LOCAL_NVIDIA_SMI,
    FRONTEND_DIST_DIR,
    GATEWAY_ADMIN_USER,
    GATEWAY_HOST,
    GATEWAY_PORT,
    LITELLM_API_BASE,
    LITELLM_PUBLIC_BASE_URL,
    LOG_LEVEL,
    POLL_INTERVAL_SEC,
    SESSION_IDLE_MINUTES,
    SESSION_TTL_HOURS,
    get_bootstrap_admin_password,
    get_ingest_secret,
    get_litellm_master_key,
)
from db import db_session, get_setting_value, init_db, prune_old_requests, utc_now_iso
from litellm_sync import bootstrap_from_litellm_and_docker, sync_to_litellm_config, sync_virtual_keys_file
from live_state import live_state
from security import (
    CSRF_COOKIE_NAME,
    SESSION_COOKIE_NAME,
    clear_auth_cookies,
    create_session,
    get_session_user,
    hash_password,
    hash_token,
    record_audit,
    require_role,
    require_user,
    security_middleware,
    set_auth_cookies,
    validate_container_name,
    validate_http_url,
    validate_password_strength,
    verify_ingest_secret,
    verify_password,
)

logging.basicConfig(
    level=getattr(logging, LOG_LEVEL, logging.INFO),
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("gateway-console")

RANGE_MINUTES = {
    "15m": 15,
    "1h": 60,
    "6h": 360,
    "24h": 1440,
    "7d": 10080,
    "30d": 43200,
}


def _bootstrap_admin_user() -> None:
    env_pw = os.environ.get("GATEWAY_ADMIN_PASSWORD", "").strip()
    with db_session() as conn:
        if env_pw:
            if validate_password_strength(env_pw):
                logger.error("GATEWAY_ADMIN_PASSWORD in environment does not meet minimum length (8 chars).")
            else:
                existing = conn.execute(
                    "SELECT id FROM users WHERE username = ?", (GATEWAY_ADMIN_USER,)
                ).fetchone()
                pw_hash = hash_password(env_pw)
                if existing:
                    conn.execute(
                        "UPDATE users SET password_hash = ?, role = 'admin', active = 1 WHERE id = ?",
                        (pw_hash, existing["id"]),
                    )
                else:
                    conn.execute(
                        """
                        INSERT INTO users (username, display_name, email, role, password_hash, active, created_at)
                        VALUES (?, ?, ?, 'admin', ?, 1, ?)
                        """,
                        (GATEWAY_ADMIN_USER, "Gateway Admin", "admin@localhost", pw_hash, utc_now_iso()),
                    )
                return

        count = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]
        if count > 0:
            return
        password, was_generated = get_bootstrap_admin_password()
        conn.execute(
            """
            INSERT INTO users (username, display_name, email, role, password_hash, active, created_at)
            VALUES (?, ?, ?, 'admin', ?, 1, ?)
            """,
            (GATEWAY_ADMIN_USER, "Gateway Admin", "admin@localhost", hash_password(password), utc_now_iso()),
        )
        if was_generated:
            notice_file = DATA_DIR / ".bootstrap_credentials"
            notice_file.write_text(f"username={GATEWAY_ADMIN_USER}\npassword={password}\n", encoding="utf-8")
            os.chmod(notice_file, 0o600)
            logger.warning(
                "Initialized default '%s' user with generated password (saved to %s). Change it after first login.",
                GATEWAY_ADMIN_USER,
                notice_file,
            )


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    _bootstrap_admin_user()
    bootstrap_from_litellm_and_docker()
    sync_virtual_keys_file()
    _ = get_ingest_secret()  # ensure secret exists
    await collector.start()
    yield
    await collector.stop()


app = FastAPI(title="Gateway Monitor Console", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "X-CSRF-Token", "X-Gateway-Ingest-Secret"],
)
app.middleware("http")(security_middleware)


def _client_ip(request: Request) -> str:
    return request.client.host if request.client else "unknown"


def _cutoff_iso(range_key: str, default_minutes: int = 60) -> str:
    mins = RANGE_MINUTES.get(range_key, default_minutes)
    dt = datetime.now(timezone.utc) - timedelta(minutes=mins)
    return dt.strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"


def _csv_safe(val: Any) -> str:
    s = str(val or "")
    if s and s[0] in ("=", "+", "-", "@"):
        return "'" + s
    return s


# ----------------- Schemas -----------------
class LoginRequest(BaseModel):
    username: str = Field(..., min_length=1, max_length=64)
    password: str = Field(..., min_length=1, max_length=128)


class MachineCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=64)
    host: str = Field(..., min_length=5, max_length=255)
    machine_type: str = Field("vllm", pattern="^(vllm|vllm-omni|ollama|sglang|openai|anthropic|anthropic-compatible|gemini|litellm|custom)$")
    deployment_mode: Optional[Literal["offline", "online"]] = None
    metrics_url: str = Field("", max_length=255)
    health_url: str = Field("", max_length=255)
    gpu_metrics_url: str = Field("", max_length=255)
    api_key_ref: str = Field("", max_length=255)
    docker_container: str = Field("", max_length=100)
    gpu_indices: List[int] = Field(default_factory=list)
    max_slots: int = Field(16, ge=1, le=256)
    color: str = Field("#16a34a", pattern="^#[0-9a-fA-F]{6}$")
    enabled: bool = True
    notes: str = Field("", max_length=300)


class GpuPushItem(BaseModel):
    index: int = Field(..., ge=0, le=64)
    name: str = Field("", max_length=120)
    uuid: str = Field("", max_length=120)
    memory_total_mb: int = Field(0, ge=0)
    memory_used_mb: int = Field(0, ge=0)
    memory_free_mb: int = Field(0, ge=0)
    memory_percent: float = Field(0.0, ge=0.0, le=100.0)
    temperature_c: int = Field(0, ge=0, le=150)
    power_draw_w: float = Field(0.0, ge=0.0)
    power_limit_w: float = Field(0.0, ge=0.0)
    utilization_percent: int = Field(0, ge=0, le=100)


class GpuIngestRequest(BaseModel):
    machine_id: Optional[int] = None
    machine_name: Optional[str] = Field(None, max_length=64)
    gpus: List[GpuPushItem] = Field(default_factory=list, max_length=64)


class MachineActionRequest(BaseModel):
    action: Literal["start", "stop", "restart"]


class MachinePatch(BaseModel):
    enabled: Optional[bool] = None


class UpstreamCreate(BaseModel):
    model_name: str = Field(..., min_length=1, max_length=140)
    upstream_model: str = Field(..., min_length=1, max_length=160)
    api_base: str = Field("", max_length=255)
    api_key_ref: str = Field("", max_length=255)
    machine_id: Optional[int] = None
    mode: str = Field("chat", pattern="^(chat|embedding|rerank|image_generation|audio)$")
    max_parallel_requests: int = Field(16, ge=1, le=256)
    weight: float = Field(1.0, ge=0.1, le=100.0)
    priority: int = Field(100, ge=1, le=1000)
    enabled: bool = True
    supports_vision: bool = False
    supports_tools: bool = False
    supports_reasoning: bool = False
    max_input_tokens: Optional[int] = Field(None, ge=128, le=2097152)
    max_output_tokens: Optional[int] = Field(None, ge=64, le=524288)


class RoutingRuleCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    match_model: str = Field(..., min_length=1, max_length=140)
    strategy: str = Field("least-busy", pattern="^(simple-shuffle|least-busy|latency-based-routing|usage-based-routing-v2|primary-with-fallback)$")
    targets: List[str] = Field(default_factory=list)
    fallback_chain: List[str] = Field(default_factory=list)
    priority: int = Field(100, ge=1, le=1000)
    enabled: bool = True
    description: str = Field("", max_length=300)


class ApiKeyCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=64, pattern="^[a-zA-Z0-9_.-]+$")
    allowed_models: List[str] = Field(default_factory=list)
    rpm_limit: Optional[int] = Field(None, ge=1, le=100000)
    tpm_limit: Optional[int] = Field(None, ge=100, le=100000000)


class ApiKeyUpdate(BaseModel):
    active: Optional[bool] = None
    allowed_models: Optional[List[str]] = None
    rpm_limit: Optional[int] = Field(None, ge=1, le=100000)
    tpm_limit: Optional[int] = Field(None, ge=100, le=100000000)


class BenchmarkRunRequest(BaseModel):
    name: str = Field("Quick Latency & Throughput Check", min_length=1, max_length=100)
    target_type: Literal["litellm", "machine"] = "litellm"
    model_name: str = Field(..., min_length=1, max_length=140)
    machine_id: Optional[int] = None
    prompt_tokens: int = Field(64, ge=16, le=4096)
    max_tokens: int = Field(64, ge=8, le=2048)
    concurrency: int = Field(2, ge=1, le=16)
    num_requests: int = Field(4, ge=1, le=50)


class UserCreate(BaseModel):
    username: str = Field(..., min_length=2, max_length=64, pattern="^[a-zA-Z0-9_.-]+$")
    display_name: str = Field(..., min_length=1, max_length=80)
    email: str = Field("", max_length=120)
    role: Literal["admin", "operator", "viewer"] = "viewer"
    password: str = Field(..., min_length=8, max_length=128)


class UserUpdate(BaseModel):
    display_name: Optional[str] = Field(None, min_length=1, max_length=80)
    email: Optional[str] = Field(None, max_length=120)
    role: Optional[Literal["admin", "operator", "viewer"]] = None
    active: Optional[bool] = None
    new_password: Optional[str] = Field(None, min_length=8, max_length=128)


class PasswordChangeRequest(BaseModel):
    current_password: str = Field(..., min_length=1, max_length=128)
    new_password: str = Field(..., min_length=8, max_length=128)


class ConnectProbeRequest(BaseModel):
    model: str = Field(..., min_length=1, max_length=140)
    prompt: str = Field("Reply with OK in one word.", min_length=1, max_length=2000)
    api_key_alias: str = Field("console-probe", min_length=1, max_length=64)
    api_key: Optional[str] = Field(None, max_length=300)


class SettingsUpdateRequest(BaseModel):
    settings: Dict[str, Any]


# ----------------- Health & Auth -----------------
@app.get("/api/health")
async def api_health():
    return {"status": "ok", "litellm_healthy": live_state.litellm_healthy, "timestamp": utc_now_iso()}


@app.get("/api/auth/csrf")
async def get_csrf(request: Request, response: Response):
    token = request.cookies.get(CSRF_COOKIE_NAME) or secrets.token_urlsafe(24)
    response.set_cookie(
        key=CSRF_COOKIE_NAME,
        value=token,
        max_age=86400,
        httponly=False,
        secure=COOKIE_SECURE,
        samesite="lax",
        path="/",
    )
    return {"csrf_token": token}


@app.post("/api/auth/login")
async def login(payload: LoginRequest, request: Request, response: Response):
    with db_session() as conn:
        user = conn.execute("SELECT * FROM users WHERE username = ?", (payload.username.strip(),)).fetchone()
        if not user or not user["active"] or not verify_password(payload.password, user["password_hash"]):
            record_audit(payload.username, "anonymous", "login_failed", "user", payload.username, _client_ip(request))
            raise HTTPException(status_code=401, detail="Invalid username or password.")

        raw_token, csrf_token, exp_iso = create_session(
            user["id"], _client_ip(request), request.headers.get("User-Agent", "")
        )
        conn.execute("UPDATE users SET last_login_at = ? WHERE id = ?", (utc_now_iso(), user["id"]))

    set_auth_cookies(response, raw_token, csrf_token)
    record_audit(user["username"], user["role"], "login_success", "user", str(user["id"]), _client_ip(request))
    return {
        "user": {
            "id": user["id"],
            "username": user["username"],
            "display_name": user["display_name"],
            "email": user["email"],
            "role": user["role"],
        },
        "csrf_token": csrf_token,
        "expires_at": exp_iso,
    }


@app.post("/api/auth/logout")
async def logout(request: Request, response: Response, user: Dict[str, Any] = Depends(require_user)):
    raw_token = request.cookies.get(SESSION_COOKIE_NAME, "")
    if raw_token:
        with db_session() as conn:
            conn.execute("DELETE FROM sessions WHERE token_hash = ?", (hash_token(raw_token),))
    clear_auth_cookies(response)
    record_audit(user["username"], user["role"], "logout", "user", str(user["user_id"]), _client_ip(request))
    return {"ok": True}


@app.get("/api/auth/me")
async def auth_me(user: Dict[str, Any] = Depends(require_user)):
    return {
        "user": {
            "id": user["user_id"],
            "username": user["username"],
            "display_name": user["display_name"],
            "email": user["email"],
            "role": user["role"],
        },
        "csrf_token": user["csrf_token"],
    }


# ----------------- Real-time Ingest & Live Map -----------------
@app.post("/api/ingest/event")
async def ingest_event(request: Request, _auth: None = Depends(verify_ingest_secret)):
    try:
        payload = await request.json()
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid JSON payload.")
    if not isinstance(payload, dict):
        raise HTTPException(status_code=400, detail="Payload must be an object.")

    live_state.handle_ingest_event(payload)
    if payload.get("type") == "request_end":
        with db_session() as conn:
            mid = payload.get("machine_id")
            api_base = str(payload.get("api_base") or "").rstrip("/")
            if not mid and api_base:
                for m in conn.execute("SELECT id, host FROM machines").fetchall():
                    if api_base.startswith(m["host"].rstrip("/")):
                        mid = m["id"]
                        break
            if not mid and payload.get("model"):
                u = conn.execute(
                    "SELECT machine_id FROM upstreams WHERE model_name = ? AND machine_id IS NOT NULL LIMIT 1",
                    (str(payload.get("model")),),
                ).fetchone()
                if u:
                    mid = u["machine_id"]
            usage = payload.get("usage") or {}
            conn.execute(
                """
                INSERT OR IGNORE INTO requests (
                    call_id, timestamp, api_key_alias, requested_model, resolved_model, machine_id,
                    api_base, routing_mode, routing_rule_name, status, status_code, latency_ms,
                    ttft_ms, decode_tok_s, prompt_tokens, completion_tokens, total_tokens,
                    error_category, error_message
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    str(payload.get("call_id") or secrets.token_hex(4)),
                    str(payload.get("timestamp") or utc_now_iso()),
                    str(payload.get("api_key_alias") or "master-key"),
                    str(payload.get("model") or "unknown"),
                    str(payload.get("model") or "unknown"),
                    mid,
                    api_base,
                    str(payload.get("routing_mode") or "direct"),
                    str(payload.get("routing_rule_name") or ""),
                    str(payload.get("status") or "success"),
                    int(payload.get("status_code") or 200),
                    float(payload.get("latency_ms") or 0.0),
                    payload.get("ttft_ms"),
                    payload.get("decode_tok_s"),
                    int(usage.get("prompt_tokens") or 0),
                    int(usage.get("completion_tokens") or 0),
                    int(usage.get("total_tokens") or 0),
                    str(payload.get("error_category") or ""),
                    str(payload.get("error_message") or "")[:500],
                ),
            )
    await live_state.broadcast_snapshot()
    return {"ok": True}


@app.get("/api/live/snapshot")
async def get_live_snapshot(
    window: Literal["now", "15m"] = "now",
    _user: Dict[str, Any] = Depends(require_user),
):
    return live_state.get_snapshot(window=window)


@app.websocket("/ws/live")
async def ws_live(websocket: WebSocket):
    raw_token = websocket.cookies.get(SESSION_COOKIE_NAME, "")
    if not raw_token:
        await websocket.close(code=1008)
        return
    token_hash = hash_token(raw_token)
    with db_session() as conn:
        row = conn.execute(
            "SELECT s.id, u.active FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?",
            (token_hash,),
        ).fetchone()
        if not row or not row["active"]:
            await websocket.close(code=1008)
            return

    await websocket.accept()
    live_state.ws_clients.add(websocket)
    try:
        await websocket.send_text(json.dumps({"type": "snapshot", "data": live_state.get_snapshot("now")}))
        while True:
            msg = await websocket.receive_text()
            if msg == "ping":
                await websocket.send_text(json.dumps({"type": "pong"}))
    except WebSocketDisconnect:
        pass
    finally:
        live_state.ws_clients.discard(websocket)


# ----------------- Overview, Performance, Usage -----------------
@app.get("/api/overview")
async def get_overview(_user: Dict[str, Any] = Depends(require_user)):
    snap = live_state.get_snapshot("15m")
    cutoff_15m = _cutoff_iso("15m")
    cutoff_24h = _cutoff_iso("24h")
    with db_session() as conn:
        agg15 = conn.execute(
            """
            SELECT COUNT(*) AS total,
                   SUM(CASE WHEN status != 'success' THEN 1 ELSE 0 END) AS errors,
                   AVG(latency_ms) AS avg_lat,
                   AVG(decode_tok_s) AS avg_tok_s,
                   SUM(total_tokens) AS tokens
            FROM requests WHERE timestamp >= ?
            """,
            (cutoff_15m,),
        ).fetchone()
        agg24 = conn.execute(
            "SELECT COUNT(*) AS total, SUM(total_tokens) AS tokens FROM requests WHERE timestamp >= ?",
            (cutoff_24h,),
        ).fetchone()
        recent_errors = conn.execute(
            """
            SELECT id, call_id, timestamp, requested_model, api_key_alias, status_code, error_category, error_message, error_cause
            FROM requests WHERE status != 'success' ORDER BY timestamp DESC LIMIT 8
            """
        ).fetchall()
        err_thresh = float(get_setting_value(conn, "alert_error_rate_pct", 10))
        vram_thresh = float(get_setting_value(conn, "alert_vram_pct", 90))

    all_gpus = live_state.get_all_gpus()
    total_vram = sum(g["memory_total_mb"] for g in all_gpus)
    used_vram = sum(g["memory_used_mb"] for g in all_gpus)
    machines = snap["machines"]
    healthy_count = sum(1 for m in machines if m["status"] == "Healthy")

    total_15 = int(agg15["total"] or 0)
    errors_15 = int(agg15["errors"] or 0)
    return {
        "kpis": {
            "in_flight": snap["summary"]["in_flight"],
            "waiting": snap["summary"]["waiting"],
            "calls_per_min": snap["summary"]["calls_per_min"],
            "calls_15m": total_15,
            "calls_24h": int(agg24["total"] or 0),
            "tokens_24h": int(agg24["tokens"] or 0),
            "error_rate_15m": round((errors_15 / total_15 * 100.0), 1) if total_15 > 0 else 0.0,
            "avg_latency_ms": round(float(agg15["avg_lat"] or 0.0), 1),
            "avg_decode_tok_s": round(float(agg15["avg_tok_s"] or 0.0), 1),
            "healthy_machines": healthy_count,
            "total_machines": len(machines),
            "vram_used_gb": round(used_vram / 1024.0, 1),
            "vram_total_gb": round(total_vram / 1024.0, 1),
            "litellm_healthy": live_state.litellm_healthy,
        },
        "machines": machines,
        "calls_per_minute": snap["calls_per_minute"],
        "recent_errors": [dict(r) for r in recent_errors],
        "gpus": all_gpus,
        "alerts": {
            "error_rate_pct": err_thresh,
            "vram_pct": vram_thresh,
        },
    }


@app.get("/api/performance")
async def get_performance(
    range: Literal["15m", "1h", "6h", "24h"] = "1h",
    _user: Dict[str, Any] = Depends(require_user),
):
    cutoff = _cutoff_iso(range, 60)
    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT r.timestamp, r.requested_model, r.machine_id, m.name AS machine_name,
                   r.status, r.latency_ms, r.ttft_ms, r.decode_tok_s, r.completion_tokens
            FROM requests r
            LEFT JOIN machines m ON m.id = r.machine_id
            WHERE r.timestamp >= ?
            ORDER BY r.timestamp ASC
            LIMIT 4000
            """,
            (cutoff,),
        ).fetchall()

    lats = sorted(float(r["latency_ms"]) for r in rows if r["latency_ms"] is not None)
    ttfts = sorted(float(r["ttft_ms"]) for r in rows if r["ttft_ms"] is not None)
    toks = [float(r["decode_tok_s"]) for r in rows if r["decode_tok_s"] is not None]

    def _pct(arr: List[float], p: float) -> float:
        if not arr:
            return 0.0
        idx = min(len(arr) - 1, int(p * len(arr)))
        return round(arr[idx], 1)

    buckets: Dict[str, Dict[str, Any]] = {}
    by_model: Dict[str, Dict[str, Any]] = {}
    by_machine: Dict[str, Dict[str, Any]] = {}

    for r in rows:
        bkey = r["timestamp"][11:16]
        b = buckets.setdefault(bkey, {"time": bkey, "lat_sum": 0.0, "tok_sum": 0.0, "tok_n": 0, "count": 0, "errors": 0})
        b["count"] += 1
        b["lat_sum"] += float(r["latency_ms"] or 0.0)
        if r["decode_tok_s"]:
            b["tok_sum"] += float(r["decode_tok_s"])
            b["tok_n"] += 1
        if r["status"] != "success":
            b["errors"] += 1

        mn = r["requested_model"]
        ms = by_model.setdefault(mn, {"model": mn, "calls": 0, "errors": 0, "lats": [], "ttfts": [], "toks": []})
        ms["calls"] += 1
        if r["status"] != "success":
            ms["errors"] += 1
        if r["latency_ms"] is not None:
            ms["lats"].append(float(r["latency_ms"]))
        if r["ttft_ms"] is not None:
            ms["ttfts"].append(float(r["ttft_ms"]))
        if r["decode_tok_s"] is not None:
            ms["toks"].append(float(r["decode_tok_s"]))

        mname = r["machine_name"] or "unassigned"
        mcs = by_machine.setdefault(mname, {"machine": mname, "machine_id": r["machine_id"], "calls": 0, "lats": [], "toks": []})
        mcs["calls"] += 1
        if r["latency_ms"] is not None:
            mcs["lats"].append(float(r["latency_ms"]))
        if r["decode_tok_s"] is not None:
            mcs["toks"].append(float(r["decode_tok_s"]))

    series = [
        {
            "time": k,
            "avg_latency_ms": round(v["lat_sum"] / v["count"], 1) if v["count"] else 0.0,
            "avg_decode_tok_s": round(v["tok_sum"] / v["tok_n"], 1) if v["tok_n"] else 0.0,
            "calls": v["count"],
            "errors": v["errors"],
        }
        for k, v in sorted(buckets.items())
    ]

    model_rows = []
    for v in by_model.values():
        sl = sorted(v["lats"])
        model_rows.append({
            "model": v["model"],
            "calls": v["calls"],
            "error_rate": round(v["errors"] / v["calls"] * 100.0, 1) if v["calls"] else 0.0,
            "p50_ms": _pct(sl, 0.50),
            "p95_ms": _pct(sl, 0.95),
            "avg_ttft_ms": round(sum(v["ttfts"]) / len(v["ttfts"]), 1) if v["ttfts"] else 0.0,
            "avg_decode_tok_s": round(sum(v["toks"]) / len(v["toks"]), 1) if v["toks"] else 0.0,
        })

    machine_rows = []
    for v in by_machine.values():
        tel = live_state.machine_telemetry.get(v["machine_id"] or -1, {})
        sl = sorted(v["lats"])
        machine_rows.append({
            "machine": v["machine"],
            "calls": v["calls"],
            "p50_ms": _pct(sl, 0.50),
            "p95_ms": _pct(sl, 0.95),
            "avg_decode_tok_s": round(sum(v["toks"]) / len(v["toks"]), 1) if v["toks"] else 0.0,
            "kv_cache_pct": tel.get("kv_cache_pct", 0.0),
            "status": tel.get("status", "Healthy" if v["machine"] != "unassigned" else "Unknown"),
        })

    return {
        "range": range,
        "summary": {
            "total_calls": len(rows),
            "p50_latency_ms": _pct(lats, 0.50),
            "p95_latency_ms": _pct(lats, 0.95),
            "p99_latency_ms": _pct(lats, 0.99),
            "avg_ttft_ms": round(sum(ttfts) / len(ttfts), 1) if ttfts else 0.0,
            "avg_decode_tok_s": round(sum(toks) / len(toks), 1) if toks else 0.0,
        },
        "series": series[-60:],
        "by_model": sorted(model_rows, key=lambda x: x["calls"], reverse=True),
        "by_machine": sorted(machine_rows, key=lambda x: x["calls"], reverse=True),
    }


@app.get("/api/usage")
async def get_usage(
    range: Literal["15m", "1h", "24h", "7d", "30d"] = "24h",
    _user: Dict[str, Any] = Depends(require_user),
):
    cutoff = _cutoff_iso(range, 1440)
    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT r.timestamp, r.api_key_alias, r.requested_model, COALESCE(m.name, 'unassigned') AS machine_name,
                   r.status, r.prompt_tokens, r.completion_tokens, r.total_tokens
            FROM requests r
            LEFT JOIN machines m ON m.id = r.machine_id
            WHERE r.timestamp >= ?
            ORDER BY r.timestamp ASC
            LIMIT 8000
            """,
            (cutoff,),
        ).fetchall()

    totals = {"calls": 0, "errors": 0, "prompt_tokens": 0, "completion_tokens": 0, "total_tokens": 0}
    by_key: Dict[str, Dict[str, Any]] = {}
    by_model: Dict[str, Dict[str, Any]] = {}
    by_machine: Dict[str, Dict[str, Any]] = {}
    timeline: Dict[str, Dict[str, Any]] = {}

    slice_len = 16 if range in ("15m", "1h") else 13 if range == "24h" else 10
    for r in rows:
        ptok = int(r["prompt_tokens"] or 0)
        ctok = int(r["completion_tokens"] or 0)
        ttok = int(r["total_tokens"] or (ptok + ctok))
        is_err = 1 if r["status"] != "success" else 0

        totals["calls"] += 1
        totals["errors"] += is_err
        totals["prompt_tokens"] += ptok
        totals["completion_tokens"] += ctok
        totals["total_tokens"] += ttok

        tkey = r["timestamp"][:slice_len]
        tb = timeline.setdefault(tkey, {"bucket": tkey, "prompt_tokens": 0, "completion_tokens": 0, "calls": 0})
        tb["prompt_tokens"] += ptok
        tb["completion_tokens"] += ctok
        tb["calls"] += 1

        for grp_map, grp_val in (
            (by_key, r["api_key_alias"]),
            (by_model, r["requested_model"]),
            (by_machine, r["machine_name"]),
        ):
            g = grp_map.setdefault(grp_val, {"name": grp_val, "calls": 0, "errors": 0, "prompt_tokens": 0, "completion_tokens": 0, "total_tokens": 0})
            g["calls"] += 1
            g["errors"] += is_err
            g["prompt_tokens"] += ptok
            g["completion_tokens"] += ctok
            g["total_tokens"] += ttok

    return {
        "range": range,
        "totals": totals,
        "timeline": [v for _, v in sorted(timeline.items())][-48:],
        "by_key": sorted(by_key.values(), key=lambda x: x["calls"], reverse=True),
        "by_model": sorted(by_model.values(), key=lambda x: x["calls"], reverse=True),
        "by_machine": sorted(by_machine.values(), key=lambda x: x["calls"], reverse=True),
    }


@app.get("/api/usage/export")
async def export_usage_csv(
    range: Literal["15m", "1h", "24h", "7d", "30d"] = "24h",
    _user: Dict[str, Any] = Depends(require_user),
):
    cutoff = _cutoff_iso(range, 1440)
    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT r.timestamp, r.call_id, r.api_key_alias, r.requested_model, COALESCE(m.name, '') AS machine_name,
                   r.status, r.status_code, r.latency_ms, r.prompt_tokens, r.completion_tokens, r.total_tokens
            FROM requests r
            LEFT JOIN machines m ON m.id = r.machine_id
            WHERE r.timestamp >= ?
            ORDER BY r.timestamp DESC
            LIMIT 5000
            """,
            (cutoff,),
        ).fetchall()

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["timestamp", "call_id", "api_key_alias", "model", "machine", "status", "status_code", "latency_ms", "prompt_tokens", "completion_tokens", "total_tokens"])
    for r in rows:
        writer.writerow([_csv_safe(r[k]) for k in r.keys()])
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename=gateway_usage_{range}.csv"},
    )


# ----------------- Routing Rules -----------------
@app.get("/api/routing-rules")
async def list_routing_rules(_user: Dict[str, Any] = Depends(require_user)):
    with db_session() as conn:
        rows = conn.execute("SELECT * FROM routing_rules ORDER BY priority ASC, id ASC").fetchall()
    return {
        "rules": [
            {
                **dict(r),
                "targets": json.loads(r["targets_json"] or "[]"),
                "fallback_chain": json.loads(r["fallback_chain_json"] or "[]"),
                "enabled": bool(r["enabled"]),
            }
            for r in rows
        ]
    }


@app.post("/api/routing-rules")
async def create_routing_rule(
    payload: RoutingRuleCreate,
    request: Request,
    user: Dict[str, Any] = Depends(require_role("admin", "operator")),
):
    with db_session() as conn:
        exists = conn.execute("SELECT id FROM routing_rules WHERE name = ?", (payload.name.strip(),)).fetchone()
        if exists:
            raise HTTPException(status_code=409, detail="Routing rule with this name already exists.")
        cur = conn.execute(
            """
            INSERT INTO routing_rules (name, match_model, strategy, targets_json, fallback_chain_json, priority, enabled, description, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                payload.name.strip(),
                payload.match_model.strip(),
                payload.strategy,
                json.dumps(payload.targets),
                json.dumps(payload.fallback_chain),
                payload.priority,
                1 if payload.enabled else 0,
                payload.description.strip(),
                utc_now_iso(),
            ),
        )
        rid = cur.lastrowid
    record_audit(user["username"], user["role"], "routing_rule_create", "routing_rule", str(rid), _client_ip(request), {"name": payload.name})
    return {"id": rid}


@app.put("/api/routing-rules/{rule_id}")
async def update_routing_rule(
    rule_id: int,
    payload: RoutingRuleCreate,
    request: Request,
    user: Dict[str, Any] = Depends(require_role("admin", "operator")),
):
    with db_session() as conn:
        row = conn.execute("SELECT id FROM routing_rules WHERE id = ?", (rule_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Routing rule not found.")
        conn.execute(
            """
            UPDATE routing_rules
            SET name = ?, match_model = ?, strategy = ?, targets_json = ?, fallback_chain_json = ?,
                priority = ?, enabled = ?, description = ?
            WHERE id = ?
            """,
            (
                payload.name.strip(),
                payload.match_model.strip(),
                payload.strategy,
                json.dumps(payload.targets),
                json.dumps(payload.fallback_chain),
                payload.priority,
                1 if payload.enabled else 0,
                payload.description.strip(),
                rule_id,
            ),
        )
    record_audit(user["username"], user["role"], "routing_rule_update", "routing_rule", str(rule_id), _client_ip(request), {"name": payload.name})
    return {"ok": True}


@app.delete("/api/routing-rules/{rule_id}")
async def delete_routing_rule(
    rule_id: int,
    request: Request,
    user: Dict[str, Any] = Depends(require_role("admin", "operator")),
):
    with db_session() as conn:
        res = conn.execute("DELETE FROM routing_rules WHERE id = ?", (rule_id,))
        if res.rowcount == 0:
            raise HTTPException(status_code=404, detail="Routing rule not found.")
    record_audit(user["username"], user["role"], "routing_rule_delete", "routing_rule", str(rule_id), _client_ip(request))
    return {"ok": True}


@app.post("/api/routing-rules/sync")
async def sync_routing_and_upstreams(
    request: Request,
    user: Dict[str, Any] = Depends(require_role("admin", "operator")),
):
    info = sync_to_litellm_config()
    record_audit(user["username"], user["role"], "litellm_config_sync", "litellm", "litellm_config.yaml", _client_ip(request), info)
    return info


# ----------------- Requests -----------------
@app.get("/api/requests")
async def list_requests(
    status: Optional[str] = None,
    model: Optional[str] = None,
    api_key: Optional[str] = None,
    machine_id: Optional[int] = None,
    q: Optional[str] = None,
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    _user: Dict[str, Any] = Depends(require_user),
):
    clauses = ["1=1"]
    params: List[Any] = []
    if status and status in ("success", "error"):
        clauses.append("r.status = ?")
        params.append(status)
    if model:
        clauses.append("r.requested_model = ?")
        params.append(model)
    if api_key:
        clauses.append("r.api_key_alias = ?")
        params.append(api_key)
    if machine_id is not None:
        clauses.append("r.machine_id = ?")
        params.append(machine_id)
    if q:
        clauses.append("(r.call_id LIKE ? OR r.requested_model LIKE ? OR r.api_key_alias LIKE ? OR r.error_message LIKE ?)")
        like_q = f"%{q.strip()}%"
        params.extend([like_q, like_q, like_q, like_q])

    where_sql = " AND ".join(clauses)
    with db_session() as conn:
        total = conn.execute(f"SELECT COUNT(*) FROM requests r WHERE {where_sql}", params).fetchone()[0]
        rows = conn.execute(
            f"""
            SELECT r.*, COALESCE(m.name, '') AS machine_name
            FROM requests r
            LEFT JOIN machines m ON m.id = r.machine_id
            WHERE {where_sql}
            ORDER BY r.timestamp DESC
            LIMIT ? OFFSET ?
            """,
            [*params, limit, offset],
        ).fetchall()
    return {"total": total, "items": [dict(r) for r in rows]}


@app.get("/api/requests/{req_id}")
async def get_request_detail(req_id: int, _user: Dict[str, Any] = Depends(require_user)):
    with db_session() as conn:
        row = conn.execute(
            """
            SELECT r.*, COALESCE(m.name, '') AS machine_name
            FROM requests r
            LEFT JOIN machines m ON m.id = r.machine_id
            WHERE r.id = ?
            """,
            (req_id,),
        ).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Request record not found.")
    return dict(row)


def _mask_api_key_ref(raw: str) -> str:
    val = (raw or "").strip()
    if not val or val.upper() == "EMPTY" or val.startswith("os.environ/"):
        return val
    if len(val) > 6:
        return f"••••••••{val[-4:]}"
    return "••••••••"


# ----------------- Upstreams -----------------
@app.get("/api/upstreams")
async def list_upstreams(_user: Dict[str, Any] = Depends(require_user)):
    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT u.*, COALESCE(m.name, '') AS machine_name
            FROM upstreams u
            LEFT JOIN machines m ON m.id = u.machine_id
            ORDER BY u.priority ASC, u.id ASC
            """
        ).fetchall()
    items = []
    for r in rows:
        d = dict(r)
        raw_key_ref = str(d.get("api_key_ref") or "").strip()
        tel = live_state.machine_telemetry.get(d["machine_id"] or -1, {})
        d["api_key_ref"] = _mask_api_key_ref(raw_key_ref)
        d["has_api_key"] = bool(raw_key_ref and raw_key_ref.upper() != "EMPTY")
        d["machine_status"] = tel.get("status", "Unknown")
        d["enabled"] = bool(d["enabled"])
        d["supports_vision"] = bool(d["supports_vision"])
        d["supports_tools"] = bool(d["supports_tools"])
        d["supports_reasoning"] = bool(d["supports_reasoning"])
        items.append(d)
    return {"upstreams": items}


@app.post("/api/upstreams")
async def create_upstream(
    payload: UpstreamCreate,
    request: Request,
    user: Dict[str, Any] = Depends(require_role("admin", "operator")),
):
    try:
        clean_base = validate_http_url(payload.api_base, allow_empty=True)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    clean_key_ref = payload.api_key_ref.strip()
    if clean_key_ref.startswith("••••"):
        raise HTTPException(status_code=400, detail="Invalid api_key_ref value.")

    with db_session() as conn:
        cur = conn.execute(
            """
            INSERT INTO upstreams (
                model_name, upstream_model, api_base, api_key_ref, machine_id, mode, max_parallel_requests,
                weight, priority, enabled, supports_vision, supports_tools, supports_reasoning,
                max_input_tokens, max_output_tokens, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                payload.model_name.strip(),
                payload.upstream_model.strip(),
                clean_base,
                clean_key_ref,
                payload.machine_id,
                payload.mode,
                payload.max_parallel_requests,
                payload.weight,
                payload.priority,
                1 if payload.enabled else 0,
                1 if payload.supports_vision else 0,
                1 if payload.supports_tools else 0,
                1 if payload.supports_reasoning else 0,
                payload.max_input_tokens,
                payload.max_output_tokens,
                utc_now_iso(),
            ),
        )
        uid = cur.lastrowid
    record_audit(user["username"], user["role"], "upstream_create", "upstream", str(uid), _client_ip(request), {"model_name": payload.model_name})
    return {"id": uid}


@app.put("/api/upstreams/{upstream_id}")
async def update_upstream(
    upstream_id: int,
    payload: UpstreamCreate,
    request: Request,
    user: Dict[str, Any] = Depends(require_role("admin", "operator")),
):
    try:
        clean_base = validate_http_url(payload.api_base, allow_empty=True)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    with db_session() as conn:
        row = conn.execute("SELECT id, api_key_ref FROM upstreams WHERE id = ?", (upstream_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Upstream not found.")
        incoming_key_ref = payload.api_key_ref.strip()
        if incoming_key_ref.startswith("••••"):
            clean_key_ref = str(row["api_key_ref"] or "")
        else:
            clean_key_ref = incoming_key_ref
        conn.execute(
            """
            UPDATE upstreams
            SET model_name = ?, upstream_model = ?, api_base = ?, api_key_ref = ?, machine_id = ?, mode = ?,
                max_parallel_requests = ?, weight = ?, priority = ?, enabled = ?,
                supports_vision = ?, supports_tools = ?, supports_reasoning = ?,
                max_input_tokens = ?, max_output_tokens = ?
            WHERE id = ?
            """,
            (
                payload.model_name.strip(),
                payload.upstream_model.strip(),
                clean_base,
                clean_key_ref,
                payload.machine_id,
                payload.mode,
                payload.max_parallel_requests,
                payload.weight,
                payload.priority,
                1 if payload.enabled else 0,
                1 if payload.supports_vision else 0,
                1 if payload.supports_tools else 0,
                1 if payload.supports_reasoning else 0,
                payload.max_input_tokens,
                payload.max_output_tokens,
                upstream_id,
            ),
        )
    record_audit(user["username"], user["role"], "upstream_update", "upstream", str(upstream_id), _client_ip(request), {"model_name": payload.model_name})
    return {"ok": True}


@app.delete("/api/upstreams/{upstream_id}")
async def delete_upstream(
    upstream_id: int,
    request: Request,
    user: Dict[str, Any] = Depends(require_role("admin", "operator")),
):
    with db_session() as conn:
        res = conn.execute("DELETE FROM upstreams WHERE id = ?", (upstream_id,))
        if res.rowcount == 0:
            raise HTTPException(status_code=404, detail="Upstream not found.")
    record_audit(user["username"], user["role"], "upstream_delete", "upstream", str(upstream_id), _client_ip(request))
    return {"ok": True}


@app.post("/api/upstreams/sync")
async def sync_upstreams(
    request: Request,
    user: Dict[str, Any] = Depends(require_role("admin", "operator")),
):
    info = sync_to_litellm_config()
    record_audit(user["username"], user["role"], "upstreams_sync", "litellm", "litellm_config.yaml", _client_ip(request), info)
    return info


# ----------------- Machines -----------------
@app.get("/api/machines")
async def list_machines(_user: Dict[str, Any] = Depends(require_user)):
    snap = live_state.get_snapshot("15m")
    docker_map = await asyncio.to_thread(_inspect_docker_containers)
    with db_session() as conn:
        all_rows = [dict(r) for r in conn.execute("SELECT * FROM machines ORDER BY id ASC").fetchall()]
    live_by_id = {m["id"]: m for m in snap["machines"]}
    out = []
    for m in all_rows:
        live_m = live_by_id.get(m["id"], {})
        cname = (m.get("docker_container") or "").strip()
        raw_key_ref = str(m.get("api_key_ref") or "").strip()
        dep_mode = m.get("deployment_mode") or (
            "online" if m.get("machine_type") in ("openai", "anthropic", "anthropic-compatible", "gemini") else "offline"
        )
        out.append({
            **m,
            "deployment_mode": dep_mode,
            "gpu_metrics_url": str(m.get("gpu_metrics_url") or ""),
            "api_key_ref": _mask_api_key_ref(raw_key_ref),
            "has_api_key": bool(raw_key_ref and raw_key_ref.upper() != "EMPTY"),
            "gpu_indices": json.loads(m["gpu_indices_json"] or "[]"),
            "enabled": bool(m["enabled"]),
            "docker_exists": bool(cname and cname in docker_map),
            "status": live_m.get("status", "Disabled" if not m["enabled"] else "Checking"),
            "busy_slots": live_m.get("busy_slots", 0),
            "total_slots": m["max_slots"],
            "waiting": live_m.get("waiting", 0),
            "calls_15m": live_m.get("calls_15m", 0),
            "failed_15m": live_m.get("failed_15m", 0),
            "decode_tok_s": live_m.get("decode_tok_s", 0.0),
            "kv_cache_pct": live_m.get("kv_cache_pct", 0.0),
            "probe_latency_ms": live_m.get("probe_latency_ms"),
            "loaded_models": live_m.get("loaded_models", []),
            "gpus": live_m.get("gpus", []),
            "docker_status": live_m.get("docker_status", ""),
        })
    return {"machines": out, "gpus": live_state.get_all_gpus()}


@app.post("/api/ingest/gpu")
async def ingest_remote_gpu_telemetry(
    payload: GpuIngestRequest,
    _auth: None = Depends(verify_ingest_secret),
):
    with db_session() as conn:
        row = None
        if payload.machine_id is not None:
            row = conn.execute("SELECT id, name FROM machines WHERE id = ?", (payload.machine_id,)).fetchone()
        elif payload.machine_name:
            row = conn.execute("SELECT id, name FROM machines WHERE name = ?", (payload.machine_name.strip(),)).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Target machine not found.")
    live_state.handle_gpu_ingest(row["id"], row["name"], [g.model_dump() for g in payload.gpus])
    return {"ok": True, "machine_id": row["id"], "gpu_count": len(payload.gpus)}


@app.post("/api/machines")
async def create_machine(
    payload: MachineCreate,
    request: Request,
    user: Dict[str, Any] = Depends(require_role("admin", "operator")),
):
    try:
        host = validate_http_url(payload.host)
        def_health, def_metrics = default_probe_urls(host, payload.machine_type)
        metrics_url = validate_http_url(payload.metrics_url, allow_empty=True) or def_metrics
        health_url = validate_http_url(payload.health_url, allow_empty=True) or def_health
        gpu_metrics_url = validate_http_url(payload.gpu_metrics_url, allow_empty=True)
        container = validate_container_name(payload.docker_container)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    clean_key_ref = payload.api_key_ref.strip()
    if clean_key_ref.startswith("••••"):
        raise HTTPException(status_code=400, detail="Invalid api_key_ref value.")
    dep_mode = payload.deployment_mode or (
        "online" if payload.machine_type in ("openai", "anthropic", "anthropic-compatible", "gemini") else "offline"
    )

    with db_session() as conn:
        exists = conn.execute("SELECT id FROM machines WHERE name = ?", (payload.name.strip(),)).fetchone()
        if exists:
            raise HTTPException(status_code=409, detail="Machine name already exists.")
        cur = conn.execute(
            """
            INSERT INTO machines (
                name, host, machine_type, deployment_mode, metrics_url, health_url,
                gpu_metrics_url, api_key_ref, docker_container, gpu_indices_json,
                max_slots, color, enabled, notes, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                payload.name.strip(),
                host,
                payload.machine_type,
                dep_mode,
                metrics_url,
                health_url,
                gpu_metrics_url,
                clean_key_ref,
                container,
                json.dumps(payload.gpu_indices),
                payload.max_slots,
                payload.color,
                1 if payload.enabled else 0,
                payload.notes.strip(),
                utc_now_iso(),
            ),
        )
        mid = cur.lastrowid
    record_audit(
        user["username"],
        user["role"],
        "machine_create",
        "machine",
        str(mid),
        _client_ip(request),
        {"name": payload.name, "host": host, "deployment_mode": dep_mode},
    )
    await collector.collect_once()
    return {"id": mid}


@app.put("/api/machines/{machine_id}")
async def update_machine(
    machine_id: int,
    payload: MachineCreate,
    request: Request,
    user: Dict[str, Any] = Depends(require_role("admin", "operator")),
):
    try:
        host = validate_http_url(payload.host)
        def_health, def_metrics = default_probe_urls(host, payload.machine_type)
        metrics_url = validate_http_url(payload.metrics_url, allow_empty=True) or def_metrics
        health_url = validate_http_url(payload.health_url, allow_empty=True) or def_health
        gpu_metrics_url = validate_http_url(payload.gpu_metrics_url, allow_empty=True)
        container = validate_container_name(payload.docker_container)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    dep_mode = payload.deployment_mode or (
        "online" if payload.machine_type in ("openai", "anthropic", "anthropic-compatible", "gemini") else "offline"
    )

    with db_session() as conn:
        row = conn.execute("SELECT id, api_key_ref FROM machines WHERE id = ?", (machine_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Machine not found.")
        incoming_key_ref = payload.api_key_ref.strip()
        clean_key_ref = str(row["api_key_ref"] or "") if incoming_key_ref.startswith("••••") else incoming_key_ref
        conn.execute(
            """
            UPDATE machines
            SET name = ?, host = ?, machine_type = ?, deployment_mode = ?, metrics_url = ?, health_url = ?,
                gpu_metrics_url = ?, api_key_ref = ?, docker_container = ?,
                gpu_indices_json = ?, max_slots = ?, color = ?, enabled = ?, notes = ?
            WHERE id = ?
            """,
            (
                payload.name.strip(),
                host,
                payload.machine_type,
                dep_mode,
                metrics_url,
                health_url,
                gpu_metrics_url,
                clean_key_ref,
                container,
                json.dumps(payload.gpu_indices),
                payload.max_slots,
                payload.color,
                1 if payload.enabled else 0,
                payload.notes.strip(),
                machine_id,
            ),
        )
    record_audit(user["username"], user["role"], "machine_update", "machine", str(machine_id), _client_ip(request), {"name": payload.name})
    await collector.collect_once()
    return {"ok": True}


@app.patch("/api/machines/{machine_id}")
async def patch_machine(
    machine_id: int,
    payload: MachinePatch,
    request: Request,
    user: Dict[str, Any] = Depends(require_role("admin", "operator")),
):
    with db_session() as conn:
        row = conn.execute("SELECT id, name, enabled FROM machines WHERE id = ?", (machine_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Machine not found.")
        new_enabled = bool(payload.enabled) if payload.enabled is not None else bool(row["enabled"])
        conn.execute(
            "UPDATE machines SET enabled = ? WHERE id = ?",
            (1 if new_enabled else 0, machine_id),
        )
    if not new_enabled:
        live_state.machine_telemetry.pop(machine_id, None)
    record_audit(
        user["username"],
        user["role"],
        "machine_toggle",
        "machine",
        str(machine_id),
        _client_ip(request),
        {"name": row["name"], "enabled": new_enabled},
    )
    await collector.collect_once()
    return {"ok": True, "enabled": new_enabled}


@app.delete("/api/machines/{machine_id}")
async def delete_machine(
    machine_id: int,
    request: Request,
    user: Dict[str, Any] = Depends(require_role("admin", "operator")),
):
    with db_session() as conn:
        res = conn.execute("DELETE FROM machines WHERE id = ?", (machine_id,))
        if res.rowcount == 0:
            raise HTTPException(status_code=404, detail="Machine not found.")
    live_state.machine_telemetry.pop(machine_id, None)
    live_state.remote_gpu_telemetry.pop(machine_id, None)
    record_audit(user["username"], user["role"], "machine_delete", "machine", str(machine_id), _client_ip(request))
    await live_state.broadcast_snapshot()
    return {"ok": True}


@app.post("/api/machines/{machine_id}/probe")
async def probe_machine_endpoint(machine_id: int, _user: Dict[str, Any] = Depends(require_user)):
    with db_session() as conn:
        row = conn.execute("SELECT * FROM machines WHERE id = ?", (machine_id,)).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Machine not found.")
    m = dict(row)
    mtype = (m.get("machine_type") or "vllm").lower()
    is_cloud_or_api = mtype in ("openai", "anthropic", "anthropic-compatible", "gemini", "custom")
    docker_map = await asyncio.to_thread(_inspect_docker_containers)
    base_url, health_url, _ = resolve_machine_urls(m, docker_map)
    gpu_metrics_url = (m.get("gpu_metrics_url") or "").strip()
    probe_headers = build_probe_headers(mtype, resolve_api_key_ref(m.get("api_key_ref") or ""))
    models_url = f"{base_url}/models" if base_url.endswith("/v1") else f"{base_url}/v1/models"
    messages_url = f"{base_url.removesuffix('/v1')}/v1/messages"
    t0 = time.perf_counter()
    try:
        async with httpx.AsyncClient(timeout=3.5) as client:
            rh = await client.get(health_url or models_url, headers=probe_headers)
            status_code = rh.status_code
            models: List[str] = []
            ok = status_code < 400 or (is_cloud_or_api and status_code in (401, 403))

            if mtype == "ollama" and "/api/tags" in (health_url or "") and status_code == 200:
                tags_models = rh.json().get("models") or []
                models = [str(x.get("name")) for x in tags_models if x.get("name")]
            elif is_cloud_or_api and (health_url or "").endswith("/models") and status_code == 200:
                models = [str(x.get("id")) for x in (rh.json().get("data") or []) if x.get("id")]
            elif status_code == 404 and mtype in ("anthropic", "anthropic-compatible"):
                rm = await client.get(messages_url, headers=probe_headers)
                status_code = rm.status_code
                ok = status_code < 400 or status_code in (401, 403, 405)
            elif status_code == 404 and health_url != models_url:
                rm = await client.get(models_url, headers=probe_headers)
                status_code = rm.status_code
                ok = status_code < 400 or status_code in (401, 403)
                if status_code == 200:
                    models = [str(x.get("id")) for x in (rm.json().get("data") or []) if x.get("id")]
            elif ok and not is_cloud_or_api:
                try:
                    rm = await client.get(models_url, headers=probe_headers)
                    if rm.status_code == 200:
                        models = [str(x.get("id")) for x in (rm.json().get("data") or []) if x.get("id")]
                except Exception:
                    pass

            gpu_count = 0
            if gpu_metrics_url:
                try:
                    rg = await client.get(gpu_metrics_url, headers=probe_headers, timeout=2.5)
                    if rg.status_code == 200:
                        parsed_g = parse_remote_gpu_metrics(rg.text, machine_id=m["id"], machine_name=m["name"])
                        gpu_count = len(parsed_g)
                except Exception:
                    pass

            return {
                "ok": ok,
                "status_code": status_code,
                "latency_ms": round((time.perf_counter() - t0) * 1000, 1),
                "models": models,
                "gpu_count": gpu_count,
            }
    except Exception as exc:
        return {"ok": False, "status_code": 0, "latency_ms": round((time.perf_counter() - t0) * 1000, 1), "error": str(exc)[:200]}


@app.post("/api/machines/{machine_id}/action")
async def machine_container_action(
    machine_id: int,
    payload: MachineActionRequest,
    request: Request,
    user: Dict[str, Any] = Depends(require_role("admin", "operator")),
):
    with db_session() as conn:
        row = conn.execute("SELECT * FROM machines WHERE id = ?", (machine_id,)).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Machine not found.")
    cname = validate_container_name(row["docker_container"])
    if not cname:
        raise HTTPException(status_code=400, detail="This machine is remote and has no local Docker container.")

    def _run_docker() -> str:
        res = subprocess.run(
            ["docker", payload.action, cname],
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            timeout=30,
            check=False,
        )
        if res.returncode != 0:
            raise RuntimeError(res.stdout.strip() or f"docker {payload.action} failed")
        return res.stdout.strip()

    try:
        out = await asyncio.to_thread(_run_docker)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Container action failed: {exc}")

    record_audit(user["username"], user["role"], f"machine_{payload.action}", "machine", cname, _client_ip(request))
    await collector.collect_once()
    return {"ok": True, "container": cname, "action": payload.action, "output": out}


# ----------------- Benchmarks -----------------
@app.get("/api/benchmarks")
async def list_benchmarks(_user: Dict[str, Any] = Depends(require_user)):
    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT b.*, COALESCE(m.name, '') AS machine_name
            FROM benchmarks b
            LEFT JOIN machines m ON m.id = b.machine_id
            ORDER BY b.id DESC LIMIT 50
            """
        ).fetchall()
    return {"benchmarks": [{**dict(r), "results": json.loads(r["results_json"] or "[]")} for r in rows]}


@app.post("/api/benchmarks/run")
async def start_benchmark(
    payload: BenchmarkRunRequest,
    background_tasks: BackgroundTasks,
    request: Request,
    user: Dict[str, Any] = Depends(require_role("admin", "operator")),
):
    with db_session() as conn:
        cur = conn.execute(
            """
            INSERT INTO benchmarks (name, target_type, model_name, machine_id, prompt_tokens, max_tokens, concurrency, num_requests, status, created_by, started_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'queued', ?, ?)
            """,
            (
                payload.name.strip(),
                payload.target_type,
                payload.model_name.strip(),
                payload.machine_id,
                payload.prompt_tokens,
                payload.max_tokens,
                payload.concurrency,
                payload.num_requests,
                user["username"],
                utc_now_iso(),
            ),
        )
        bid = cur.lastrowid
    background_tasks.add_task(run_benchmark_job, bid)
    record_audit(user["username"], user["role"], "benchmark_start", "benchmark", str(bid), _client_ip(request), {"model": payload.model_name})
    return {"id": bid, "status": "queued"}


@app.delete("/api/benchmarks/{bench_id}")
async def delete_benchmark(
    bench_id: int,
    request: Request,
    user: Dict[str, Any] = Depends(require_role("admin", "operator")),
):
    with db_session() as conn:
        res = conn.execute("DELETE FROM benchmarks WHERE id = ?", (bench_id,))
        if res.rowcount == 0:
            raise HTTPException(status_code=404, detail="Benchmark not found.")
    record_audit(user["username"], user["role"], "benchmark_delete", "benchmark", str(bench_id), _client_ip(request))
    return {"ok": True}


# ----------------- API Keys -----------------
@app.get("/api/keys")
async def list_api_keys(_user: Dict[str, Any] = Depends(require_user)):
    with db_session() as conn:
        rows = conn.execute(
            "SELECT id, name, key_prefix, allowed_models_json, rpm_limit, tpm_limit, active, created_by, created_at, last_used_at, total_calls FROM api_keys ORDER BY id DESC"
        ).fetchall()
        # Attach 15m live call counts from requests table
        counts = {
            r["api_key_alias"]: r["cnt"]
            for r in conn.execute("SELECT api_key_alias, COUNT(*) AS cnt FROM requests GROUP BY api_key_alias").fetchall()
        }
    return {
        "keys": [
            {
                "id": r["id"],
                "name": r["name"],
                "key_prefix": r["key_prefix"],
                "allowed_models": json.loads(r["allowed_models_json"] or "[]"),
                "rpm_limit": r["rpm_limit"],
                "tpm_limit": r["tpm_limit"],
                "active": bool(r["active"]),
                "created_by": r["created_by"],
                "created_at": r["created_at"],
                "last_used_at": r["last_used_at"],
                "total_calls": counts.get(r["name"], r["total_calls"]),
            }
            for r in rows
        ]
    }


@app.post("/api/keys")
async def create_api_key(
    payload: ApiKeyCreate,
    request: Request,
    user: Dict[str, Any] = Depends(require_role("admin", "operator")),
):
    raw_key = f"sk-gw-{secrets.token_urlsafe(24)}"
    key_prefix = f"{raw_key[:11]}...{raw_key[-4:]}"
    key_hash = hash_token(raw_key)
    with db_session() as conn:
        exists = conn.execute("SELECT id FROM api_keys WHERE name = ?", (payload.name.strip(),)).fetchone()
        if exists:
            raise HTTPException(status_code=409, detail="API key with this name already exists.")
        cur = conn.execute(
            """
            INSERT INTO api_keys (name, key_prefix, key_hash, allowed_models_json, rpm_limit, tpm_limit, active, created_by, created_at)
            VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
            """,
            (
                payload.name.strip(),
                key_prefix,
                key_hash,
                json.dumps(payload.allowed_models),
                payload.rpm_limit,
                payload.tpm_limit,
                user["username"],
                utc_now_iso(),
            ),
        )
        kid = cur.lastrowid
    sync_virtual_keys_file()
    record_audit(user["username"], user["role"], "api_key_create", "api_key", payload.name, _client_ip(request))
    return {"id": kid, "name": payload.name.strip(), "key_prefix": key_prefix, "raw_key": raw_key}


@app.patch("/api/keys/{key_id}")
async def update_api_key(
    key_id: int,
    payload: ApiKeyUpdate,
    request: Request,
    user: Dict[str, Any] = Depends(require_role("admin", "operator")),
):
    with db_session() as conn:
        row = conn.execute("SELECT * FROM api_keys WHERE id = ?", (key_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="API key not found.")
        fields_set = payload.model_fields_set
        active_val = (1 if payload.active else 0) if payload.active is not None else row["active"]
        allowed_val = json.dumps(payload.allowed_models) if payload.allowed_models is not None else row["allowed_models_json"]
        rpm_val = payload.rpm_limit if "rpm_limit" in fields_set else row["rpm_limit"]
        tpm_val = payload.tpm_limit if "tpm_limit" in fields_set else row["tpm_limit"]
        conn.execute(
            "UPDATE api_keys SET active = ?, allowed_models_json = ?, rpm_limit = ?, tpm_limit = ? WHERE id = ?",
            (active_val, allowed_val, rpm_val, tpm_val, key_id),
        )
    sync_virtual_keys_file()
    record_audit(user["username"], user["role"], "api_key_update", "api_key", str(key_id), _client_ip(request))
    return {"ok": True}


@app.delete("/api/keys/{key_id}")
async def delete_api_key(
    key_id: int,
    request: Request,
    user: Dict[str, Any] = Depends(require_role("admin", "operator")),
):
    with db_session() as conn:
        res = conn.execute("DELETE FROM api_keys WHERE id = ?", (key_id,))
        if res.rowcount == 0:
            raise HTTPException(status_code=404, detail="API key not found.")
    sync_virtual_keys_file()
    record_audit(user["username"], user["role"], "api_key_delete", "api_key", str(key_id), _client_ip(request))
    return {"ok": True}


# ----------------- Connect & Live Probe -----------------
@app.get("/api/connect/info")
async def get_connect_info(_user: Dict[str, Any] = Depends(require_user)):
    with db_session() as conn:
        models = [r["model_name"] for r in conn.execute("SELECT DISTINCT model_name FROM upstreams WHERE enabled = 1 ORDER BY model_name").fetchall()]
        keys = [r["name"] for r in conn.execute("SELECT name FROM api_keys WHERE active = 1 ORDER BY name").fetchall()]
    return {
        "litellm_base_url": f"{LITELLM_PUBLIC_BASE_URL}/v1",
        "litellm_healthy": live_state.litellm_healthy,
        "models": models,
        "key_aliases": keys or ["master-key"],
        "has_master_key": bool(get_litellm_master_key()),
    }


@app.post("/api/connect/probe")
async def probe_gateway_endpoint(
    payload: ConnectProbeRequest,
    request: Request,
    user: Dict[str, Any] = Depends(require_role("admin", "operator")),
):
    master_key = (payload.api_key or "").strip() or get_litellm_master_key()
    headers: Dict[str, str] = {"Content-Type": "application/json", "X-API-Key-Name": payload.api_key_alias}
    if master_key:
        headers["Authorization"] = f"Bearer {master_key}"

    is_embed = "embed" in payload.model.lower()
    if is_embed:
        url = f"{LITELLM_API_BASE}/v1/embeddings"
        body = {"model": payload.model, "input": payload.prompt}
    else:
        url = f"{LITELLM_API_BASE}/v1/chat/completions"
        body = {
            "model": payload.model,
            "messages": [{"role": "user", "content": payload.prompt}],
            "max_tokens": 64,
            "temperature": 0.2,
            "metadata": {"api_key_alias": payload.api_key_alias},
        }

    call_id = f"probe-{secrets.token_hex(4)}"
    live_state.handle_ingest_event({
        "type": "request_start",
        "call_id": call_id,
        "api_key_alias": payload.api_key_alias,
        "model": payload.model,
        "timestamp": utc_now_iso(),
    })

    t0 = time.perf_counter()
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(url, json=body, headers=headers)
        latency_ms = round((time.perf_counter() - t0) * 1000, 1)
        ok = resp.status_code < 400
        data = resp.json() if resp.headers.get("content-type", "").startswith("application/json") else {"raw": resp.text[:400]}
        preview = ""
        if ok and not is_embed:
            choices = data.get("choices") or []
            if choices:
                preview = str((choices[0].get("message") or {}).get("content") or "")[:400]
        elif ok and is_embed:
            emb_data = data.get("data") or []
            dim = len(emb_data[0].get("embedding", [])) if emb_data else 0
            preview = f"Embedding vector generated (dim={dim})"
        else:
            preview = json.dumps(data, ensure_ascii=False)[:400]

        usage = data.get("usage") or {}
        live_state.handle_ingest_event({"type": "request_end", "call_id": call_id})

        with db_session() as conn:
            u = conn.execute(
                "SELECT machine_id, api_base FROM upstreams WHERE model_name = ? LIMIT 1", (payload.model,)
            ).fetchone()
            r = conn.execute(
                "SELECT name FROM routing_rules WHERE match_model = ? AND enabled = 1 LIMIT 1", (payload.model,)
            ).fetchone()
            conn.execute(
                """
                INSERT OR IGNORE INTO requests (
                    call_id, timestamp, api_key_alias, requested_model, resolved_model, machine_id,
                    api_base, routing_mode, routing_rule_name, status, status_code, latency_ms,
                    prompt_tokens, completion_tokens, total_tokens, messages_preview, response_preview,
                    error_message
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    call_id,
                    utc_now_iso(),
                    payload.api_key_alias,
                    payload.model,
                    payload.model,
                    u["machine_id"] if u else None,
                    u["api_base"] if u else "",
                    "rule" if r else "direct",
                    r["name"] if r else "",
                    "success" if ok else "error",
                    resp.status_code,
                    latency_ms,
                    int(usage.get("prompt_tokens") or 0),
                    int(usage.get("completion_tokens") or 0),
                    int(usage.get("total_tokens") or 0),
                    payload.prompt[:300],
                    preview if ok else "",
                    "" if ok else preview,
                ),
            )
        record_audit(user["username"], user["role"], "connect_probe", "model", payload.model, _client_ip(request), {"status_code": resp.status_code})
        return {"ok": ok, "status_code": resp.status_code, "latency_ms": latency_ms, "preview": preview, "usage": usage}
    except Exception as exc:
        live_state.handle_ingest_event({"type": "request_end", "call_id": call_id})
        latency_ms = round((time.perf_counter() - t0) * 1000, 1)
        return {"ok": False, "status_code": 0, "latency_ms": latency_ms, "preview": str(exc)[:300]}


# ----------------- Users & Roles -----------------
@app.get("/api/users")
async def list_users(_user: Dict[str, Any] = Depends(require_role("admin"))):
    with db_session() as conn:
        rows = conn.execute(
            "SELECT id, username, display_name, email, role, active, created_at, last_login_at FROM users ORDER BY id ASC"
        ).fetchall()
    return {"users": [{**dict(r), "active": bool(r["active"])} for r in rows]}


@app.post("/api/users")
async def create_user(
    payload: UserCreate,
    request: Request,
    admin: Dict[str, Any] = Depends(require_role("admin")),
):
    pw_err = validate_password_strength(payload.password)
    if pw_err:
        raise HTTPException(status_code=400, detail=pw_err)
    with db_session() as conn:
        exists = conn.execute("SELECT id FROM users WHERE username = ?", (payload.username.strip(),)).fetchone()
        if exists:
            raise HTTPException(status_code=409, detail="Username already exists.")
        cur = conn.execute(
            """
            INSERT INTO users (username, display_name, email, role, password_hash, active, created_at)
            VALUES (?, ?, ?, ?, ?, 1, ?)
            """,
            (
                payload.username.strip(),
                payload.display_name.strip(),
                payload.email.strip(),
                payload.role,
                hash_password(payload.password),
                utc_now_iso(),
            ),
        )
        uid = cur.lastrowid
    record_audit(admin["username"], admin["role"], "user_create", "user", payload.username, _client_ip(request), {"role": payload.role})
    return {"id": uid}


@app.patch("/api/users/{target_id}")
async def update_user(
    target_id: int,
    payload: UserUpdate,
    request: Request,
    admin: Dict[str, Any] = Depends(require_role("admin")),
):
    with db_session() as conn:
        row = conn.execute("SELECT * FROM users WHERE id = ?", (target_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="User not found.")
        if target_id == admin["user_id"] and payload.active is False:
            raise HTTPException(status_code=400, detail="Cannot deactivate your own account.")

        disp = payload.display_name.strip() if payload.display_name is not None else row["display_name"]
        email = payload.email.strip() if payload.email is not None else row["email"]
        role = payload.role if payload.role is not None else row["role"]
        active = (1 if payload.active else 0) if payload.active is not None else row["active"]
        pw_hash = row["password_hash"]
        if payload.new_password:
            pw_err = validate_password_strength(payload.new_password)
            if pw_err:
                raise HTTPException(status_code=400, detail=pw_err)
            pw_hash = hash_password(payload.new_password)

        conn.execute(
            "UPDATE users SET display_name = ?, email = ?, role = ?, active = ?, password_hash = ? WHERE id = ?",
            (disp, email, role, active, pw_hash, target_id),
        )
        if not active or payload.new_password:
            conn.execute("DELETE FROM sessions WHERE user_id = ?", (target_id,))

    record_audit(admin["username"], admin["role"], "user_update", "user", str(target_id), _client_ip(request), {"role": role, "active": bool(active)})
    return {"ok": True}


@app.delete("/api/users/{target_id}")
async def delete_user(
    target_id: int,
    request: Request,
    admin: Dict[str, Any] = Depends(require_role("admin")),
):
    if target_id == admin["user_id"]:
        raise HTTPException(status_code=400, detail="Cannot delete your own account.")
    with db_session() as conn:
        res = conn.execute("DELETE FROM users WHERE id = ?", (target_id,))
        if res.rowcount == 0:
            raise HTTPException(status_code=404, detail="User not found.")
    record_audit(admin["username"], admin["role"], "user_delete", "user", str(target_id), _client_ip(request))
    return {"ok": True}


# ----------------- Audit Log, Account & Settings -----------------
@app.get("/api/audit-logs")
async def list_audit_logs(
    q: Optional[str] = None,
    limit: int = Query(100, ge=1, le=300),
    _user: Dict[str, Any] = Depends(require_role("admin", "operator")),
):
    with db_session() as conn:
        if q:
            like_q = f"%{q.strip()}%"
            rows = conn.execute(
                """
                SELECT * FROM audit_logs
                WHERE actor LIKE ? OR action LIKE ? OR target_id LIKE ?
                ORDER BY id DESC LIMIT ?
                """,
                (like_q, like_q, like_q, limit),
            ).fetchall()
        else:
            rows = conn.execute("SELECT * FROM audit_logs ORDER BY id DESC LIMIT ?", (limit,)).fetchall()
    return {"items": [dict(r) for r in rows]}


@app.post("/api/account/password")
async def change_own_password(
    payload: PasswordChangeRequest,
    request: Request,
    user: Dict[str, Any] = Depends(require_user),
):
    pw_err = validate_password_strength(payload.new_password)
    if pw_err:
        raise HTTPException(status_code=400, detail=pw_err)
    with db_session() as conn:
        row = conn.execute("SELECT password_hash FROM users WHERE id = ?", (user["user_id"],)).fetchone()
        if not row or not verify_password(payload.current_password, row["password_hash"]):
            raise HTTPException(status_code=400, detail="Current password is incorrect.")
        conn.execute("UPDATE users SET password_hash = ? WHERE id = ?", (hash_password(payload.new_password), user["user_id"]))
        conn.execute("DELETE FROM sessions WHERE user_id = ? AND id != ?", (user["user_id"], user["session_id"]))
    record_audit(user["username"], user["role"], "password_change", "user", str(user["user_id"]), _client_ip(request))
    return {"ok": True}


@app.get("/api/account/sessions")
async def list_own_sessions(user: Dict[str, Any] = Depends(require_user)):
    with db_session() as conn:
        rows = conn.execute(
            "SELECT id, ip_address, user_agent, created_at, expires_at, last_seen_at FROM sessions WHERE user_id = ? ORDER BY last_seen_at DESC",
            (user["user_id"],),
        ).fetchall()
    return {
        "sessions": [
            {**dict(r), "current": r["id"] == user["session_id"]}
            for r in rows
        ]
    }


@app.post("/api/account/sessions/revoke-others")
async def revoke_other_sessions(request: Request, user: Dict[str, Any] = Depends(require_user)):
    with db_session() as conn:
        conn.execute("DELETE FROM sessions WHERE user_id = ? AND id != ?", (user["user_id"], user["session_id"]))
    record_audit(user["username"], user["role"], "sessions_revoke_others", "user", str(user["user_id"]), _client_ip(request))
    return {"ok": True}


@app.get("/api/settings")
async def get_settings(_user: Dict[str, Any] = Depends(require_user)):
    with db_session() as conn:
        retention_days = int(get_setting_value(conn, "retention_days", 30))
        alert_error_rate_pct = float(get_setting_value(conn, "alert_error_rate_pct", 10))
        alert_vram_pct = float(get_setting_value(conn, "alert_vram_pct", 90))
        request_rows = int(conn.execute("SELECT COUNT(*) FROM requests").fetchone()[0])

    db_size_mb = 0.0
    try:
        total_bytes = DB_PATH.stat().st_size if DB_PATH.exists() else 0
        wal_path = Path(str(DB_PATH) + "-wal")
        if wal_path.exists():
            total_bytes += wal_path.stat().st_size
        db_size_mb = round(total_bytes / (1024 * 1024), 2)
    except OSError:
        pass

    return {
        "settings": {
            "retention_days": retention_days,
            "alert_error_rate_pct": alert_error_rate_pct,
            "alert_vram_pct": alert_vram_pct,
        },
        "runtime": {
            "litellm_api_base": LITELLM_API_BASE,
            "litellm_public_base_url": LITELLM_PUBLIC_BASE_URL,
            "has_master_key": bool(get_litellm_master_key()),
            "litellm_healthy": live_state.litellm_healthy,
            "enable_local_docker": ENABLE_LOCAL_DOCKER,
            "enable_local_nvidia_smi": ENABLE_LOCAL_NVIDIA_SMI,
            "cookie_secure": COOKIE_SECURE,
            "poll_interval_sec": POLL_INTERVAL_SEC,
            "session_ttl_hours": SESSION_TTL_HOURS,
            "session_idle_minutes": SESSION_IDLE_MINUTES,
            "request_rows": request_rows,
            "db_size_mb": db_size_mb,
        },
    }


@app.put("/api/settings")
async def update_settings(
    payload: SettingsUpdateRequest,
    request: Request,
    admin: Dict[str, Any] = Depends(require_role("admin")),
):
    validators = {
        "retention_days": (1, 365, int),
        "alert_error_rate_pct": (1, 100, float),
        "alert_vram_pct": (50, 100, float),
    }
    updates: Dict[str, Any] = {}
    for k, v in payload.settings.items():
        if k not in validators:
            continue
        lo, hi, cast_fn = validators[k]
        try:
            num = cast_fn(v)
        except (TypeError, ValueError):
            raise HTTPException(status_code=400, detail=f"Invalid numeric value for {k}.")
        if num < lo or num > hi:
            raise HTTPException(status_code=400, detail=f"{k} must be between {lo} and {hi}.")
        updates[k] = num

    now = utc_now_iso()
    with db_session() as conn:
        for k, v in updates.items():
            conn.execute(
                "INSERT INTO settings (key, value_json, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at",
                (k, json.dumps(v), now),
            )
    record_audit(admin["username"], admin["role"], "settings_update", "settings", "global", _client_ip(request), updates)
    return {"ok": True, "settings": updates}


@app.post("/api/settings/prune")
async def prune_settings_requests(
    request: Request,
    admin: Dict[str, Any] = Depends(require_role("admin")),
):
    deleted, days, remaining = await asyncio.to_thread(prune_old_requests)
    record_audit(
        admin["username"],
        admin["role"],
        "requests_prune",
        "requests",
        f">{days}d",
        _client_ip(request),
        {"deleted": deleted, "retention_days": days, "remaining": remaining},
    )
    return {"ok": True, "deleted": deleted, "retention_days": days, "remaining": remaining}


# ----------------- Static SPA Serving -----------------
if FRONTEND_DIST_DIR.exists() and (FRONTEND_DIST_DIR / "assets").exists():
    app.mount("/assets", StaticFiles(directory=str(FRONTEND_DIST_DIR / "assets")), name="assets")

PUBLIC_ROOT_FILES = {
    "favicon.svg": "image/svg+xml",
    "favicon.ico": "image/x-icon",
    "favicon-32x32.png": "image/png",
    "apple-touch-icon.png": "image/png",
    "site.webmanifest": "application/manifest+json",
}


@app.get("/{full_path:path}")
async def serve_spa(full_path: str):
    if full_path.startswith("api/") or full_path.startswith("ws/"):
        raise HTTPException(status_code=404, detail="Not found")
    if full_path in PUBLIC_ROOT_FILES:
        candidate = FRONTEND_DIST_DIR / full_path
        if candidate.is_file():
            return FileResponse(
                candidate,
                media_type=PUBLIC_ROOT_FILES[full_path],
                headers={"Cache-Control": "public, max-age=86400"},
            )
    index_file = FRONTEND_DIST_DIR / "index.html"
    if index_file.exists():
        return FileResponse(index_file)
    return JSONResponse(
        status_code=200,
        content={"message": "Gateway Console backend is running. Build frontend/dist to serve the UI."},
    )


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host=GATEWAY_HOST, port=GATEWAY_PORT, reload=False)
