import json
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from typing import Any, Iterator, Optional

from config import DB_PATH


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"


def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH), timeout=30.0, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA synchronous=NORMAL;")
    conn.execute("PRAGMA foreign_keys=ON;")
    return conn


@contextmanager
def db_session() -> Iterator[sqlite3.Connection]:
    conn = get_connection()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db() -> None:
    with db_session() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE NOT NULL,
                display_name TEXT NOT NULL,
                email TEXT DEFAULT '',
                role TEXT NOT NULL CHECK(role IN ('admin','operator','viewer')),
                password_hash TEXT NOT NULL,
                active INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL,
                last_login_at TEXT
            );

            CREATE TABLE IF NOT EXISTS sessions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                token_hash TEXT UNIQUE NOT NULL,
                csrf_token TEXT NOT NULL,
                ip_address TEXT DEFAULT '',
                user_agent TEXT DEFAULT '',
                created_at TEXT NOT NULL,
                expires_at TEXT NOT NULL,
                last_seen_at TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

            CREATE TABLE IF NOT EXISTS api_keys (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT UNIQUE NOT NULL,
                key_prefix TEXT NOT NULL,
                key_hash TEXT UNIQUE NOT NULL,
                allowed_models_json TEXT NOT NULL DEFAULT '[]',
                rpm_limit INTEGER,
                tpm_limit INTEGER,
                active INTEGER NOT NULL DEFAULT 1,
                created_by TEXT NOT NULL,
                created_at TEXT NOT NULL,
                last_used_at TEXT,
                total_calls INTEGER NOT NULL DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS machines (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT UNIQUE NOT NULL,
                host TEXT NOT NULL,
                machine_type TEXT NOT NULL DEFAULT 'vllm',
                deployment_mode TEXT NOT NULL DEFAULT 'offline',
                metrics_url TEXT DEFAULT '',
                health_url TEXT DEFAULT '',
                gpu_metrics_url TEXT NOT NULL DEFAULT '',
                api_key_ref TEXT NOT NULL DEFAULT '',
                docker_container TEXT DEFAULT '',
                gpu_indices_json TEXT NOT NULL DEFAULT '[]',
                max_slots INTEGER NOT NULL DEFAULT 16,
                color TEXT NOT NULL DEFAULT '#16a34a',
                enabled INTEGER NOT NULL DEFAULT 1,
                notes TEXT DEFAULT '',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS upstreams (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                model_name TEXT NOT NULL,
                upstream_model TEXT NOT NULL,
                api_base TEXT NOT NULL DEFAULT '',
                api_key_ref TEXT NOT NULL DEFAULT '',
                machine_id INTEGER REFERENCES machines(id) ON DELETE SET NULL,
                mode TEXT NOT NULL DEFAULT 'chat',
                max_parallel_requests INTEGER NOT NULL DEFAULT 16,
                weight REAL NOT NULL DEFAULT 1.0,
                priority INTEGER NOT NULL DEFAULT 100,
                enabled INTEGER NOT NULL DEFAULT 1,
                supports_vision INTEGER NOT NULL DEFAULT 0,
                supports_tools INTEGER NOT NULL DEFAULT 0,
                supports_reasoning INTEGER NOT NULL DEFAULT 0,
                max_input_tokens INTEGER,
                max_output_tokens INTEGER,
                created_at TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_upstreams_model ON upstreams(model_name);

            CREATE TABLE IF NOT EXISTS routing_rules (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT UNIQUE NOT NULL,
                match_model TEXT NOT NULL,
                strategy TEXT NOT NULL DEFAULT 'simple-shuffle',
                targets_json TEXT NOT NULL DEFAULT '[]',
                fallback_chain_json TEXT NOT NULL DEFAULT '[]',
                priority INTEGER NOT NULL DEFAULT 100,
                enabled INTEGER NOT NULL DEFAULT 1,
                description TEXT DEFAULT '',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS requests (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                call_id TEXT NOT NULL,
                timestamp TEXT NOT NULL,
                api_key_alias TEXT NOT NULL DEFAULT 'master-key',
                requested_model TEXT NOT NULL DEFAULT 'unknown',
                resolved_model TEXT NOT NULL DEFAULT '',
                machine_id INTEGER REFERENCES machines(id) ON DELETE SET NULL,
                api_base TEXT DEFAULT '',
                routing_mode TEXT NOT NULL DEFAULT 'direct',
                routing_rule_name TEXT DEFAULT '',
                status TEXT NOT NULL DEFAULT 'success',
                status_code INTEGER NOT NULL DEFAULT 200,
                latency_ms REAL NOT NULL DEFAULT 0,
                ttft_ms REAL,
                decode_tok_s REAL,
                prompt_tokens INTEGER NOT NULL DEFAULT 0,
                completion_tokens INTEGER NOT NULL DEFAULT 0,
                total_tokens INTEGER NOT NULL DEFAULT 0,
                error_category TEXT DEFAULT '',
                error_message TEXT DEFAULT '',
                error_cause TEXT DEFAULT '',
                suggested_action TEXT DEFAULT '',
                messages_preview TEXT DEFAULT '',
                response_preview TEXT DEFAULT ''
            );
            CREATE UNIQUE INDEX IF NOT EXISTS idx_requests_call_ts ON requests(call_id, timestamp);
            CREATE INDEX IF NOT EXISTS idx_requests_ts ON requests(timestamp DESC);
            CREATE INDEX IF NOT EXISTS idx_requests_machine_ts ON requests(machine_id, timestamp);
            CREATE INDEX IF NOT EXISTS idx_requests_key_ts ON requests(api_key_alias, timestamp);
            CREATE INDEX IF NOT EXISTS idx_requests_model_ts ON requests(requested_model, timestamp);

            CREATE TABLE IF NOT EXISTS benchmarks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                target_type TEXT NOT NULL DEFAULT 'litellm',
                model_name TEXT NOT NULL,
                machine_id INTEGER REFERENCES machines(id) ON DELETE SET NULL,
                prompt_tokens INTEGER NOT NULL DEFAULT 128,
                max_tokens INTEGER NOT NULL DEFAULT 128,
                concurrency INTEGER NOT NULL DEFAULT 2,
                num_requests INTEGER NOT NULL DEFAULT 6,
                status TEXT NOT NULL DEFAULT 'pending',
                created_by TEXT NOT NULL,
                started_at TEXT NOT NULL,
                finished_at TEXT,
                avg_ttft_ms REAL,
                p95_ttft_ms REAL,
                avg_decode_tok_s REAL,
                agg_tok_s REAL,
                avg_latency_ms REAL,
                success_count INTEGER NOT NULL DEFAULT 0,
                error_count INTEGER NOT NULL DEFAULT 0,
                results_json TEXT NOT NULL DEFAULT '[]'
            );

            CREATE TABLE IF NOT EXISTS audit_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                timestamp TEXT NOT NULL,
                actor TEXT NOT NULL,
                role TEXT NOT NULL,
                action TEXT NOT NULL,
                target_type TEXT NOT NULL DEFAULT '',
                target_id TEXT NOT NULL DEFAULT '',
                ip_address TEXT NOT NULL DEFAULT '',
                details_json TEXT NOT NULL DEFAULT '{}'
            );
            CREATE INDEX IF NOT EXISTS idx_audit_ts ON audit_logs(timestamp DESC);

            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value_json TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
            """
        )

        # Idempotent schema migrations for existing SQLite databases
        machine_cols = {
            row["name"] for row in conn.execute("PRAGMA table_info(machines)").fetchall()
        }
        if "deployment_mode" not in machine_cols:
            conn.execute(
                "ALTER TABLE machines ADD COLUMN deployment_mode TEXT NOT NULL DEFAULT 'offline'"
            )
        if "gpu_metrics_url" not in machine_cols:
            conn.execute(
                "ALTER TABLE machines ADD COLUMN gpu_metrics_url TEXT NOT NULL DEFAULT ''"
            )
        if "api_key_ref" not in machine_cols:
            conn.execute(
                "ALTER TABLE machines ADD COLUMN api_key_ref TEXT NOT NULL DEFAULT ''"
            )

        upstream_cols = {
            row["name"] for row in conn.execute("PRAGMA table_info(upstreams)").fetchall()
        }
        if "api_key_ref" not in upstream_cols:
            conn.execute(
                "ALTER TABLE upstreams ADD COLUMN api_key_ref TEXT NOT NULL DEFAULT ''"
            )

        # Ensure default operational settings rows exist (runtime URLs come from env vars)
        default_settings = {
            "gateway_name": "Router",
            "gateway_subtitle": "admin console",
            "retention_days": 30,
            "alert_error_rate_pct": 10,
            "alert_vram_pct": 90,
            "virtual_key_auth_enabled": False,
        }
        now = utc_now_iso()
        for k, v in default_settings.items():
            conn.execute(
                "INSERT OR IGNORE INTO settings (key, value_json, updated_at) VALUES (?, ?, ?)",
                (k, json.dumps(v), now),
            )


def get_setting_value(conn: sqlite3.Connection, key: str, default: Any) -> Any:
    row = conn.execute("SELECT value_json FROM settings WHERE key = ?", (key,)).fetchone()
    if not row:
        return default
    try:
        return json.loads(row["value_json"])
    except Exception:
        return default


def prune_old_requests(days: Optional[int] = None) -> tuple[int, int, int]:
    """Delete request log rows older than retention_days. Returns (deleted, retention_days, remaining)."""
    with db_session() as conn:
        raw_days = days if days is not None else get_setting_value(conn, "retention_days", 30)
        try:
            retention_days = max(1, min(365, int(raw_days)))
        except (TypeError, ValueError):
            retention_days = 30
        cutoff_iso = (datetime.now(timezone.utc) - timedelta(days=retention_days)).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"
        cur = conn.execute("DELETE FROM requests WHERE timestamp < ?", (cutoff_iso,))
        deleted = cur.rowcount or 0
        remaining = int(conn.execute("SELECT COUNT(*) FROM requests").fetchone()[0])
    return deleted, retention_days, remaining
