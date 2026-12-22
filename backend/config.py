import os
import logging
import secrets
from pathlib import Path

logger = logging.getLogger("gateway-console.config")

BACKEND_DIR = Path(__file__).resolve().parent
CONSOLE_DIR = BACKEND_DIR.parent

# Resolve stack root (/workspace in Docker, ./workspace locally, or repo root fallback)
_env_root = os.environ.get("GATEWAY_PROJECT_ROOT", "").strip()
if _env_root and Path(_env_root).exists():
    PROJECT_ROOT = Path(_env_root)
elif Path("/workspace/litellm_config.yaml").exists():
    PROJECT_ROOT = Path("/workspace")
elif (CONSOLE_DIR / "workspace" / "litellm_config.yaml").exists():
    PROJECT_ROOT = CONSOLE_DIR / "workspace"
else:
    PROJECT_ROOT = CONSOLE_DIR

LITELLM_CONFIG_PATH = Path(os.environ.get("LITELLM_CONFIG_PATH", PROJECT_ROOT / "litellm_config.yaml"))
AUDIT_LOG_FILE = Path(os.environ.get("AUDIT_LOG_FILE", PROJECT_ROOT / "logs" / "audit.log"))
GATEWAY_KEYS_SYNC_PATH = Path(os.environ.get("GATEWAY_KEYS_SYNC_PATH", PROJECT_ROOT / "logs" / "gateway_keys.json"))
ENV_FILE_PATH = Path(os.environ.get("PROJECT_ENV_FILE", PROJECT_ROOT / ".env"))

DATA_DIR = Path(os.environ.get("GATEWAY_DATA_DIR", CONSOLE_DIR / "data"))
DATA_DIR.mkdir(parents=True, exist_ok=True)
DB_PATH = Path(os.environ.get("GATEWAY_DB_PATH", DATA_DIR / "gateway.db"))

FRONTEND_DIST_DIR = Path(os.environ.get("FRONTEND_DIST_DIR", CONSOLE_DIR / "frontend" / "dist"))

GATEWAY_HOST = os.environ.get("GATEWAY_HOST", "127.0.0.1")
GATEWAY_PORT = int(os.environ.get("GATEWAY_PORT", "8060"))

LITELLM_API_BASE = os.environ.get("LITELLM_API_BASE", "http://127.0.0.1:4000").rstrip("/")
LITELLM_PUBLIC_BASE_URL = (
    os.environ.get("LITELLM_PUBLIC_BASE_URL", "").strip().rstrip("/") or LITELLM_API_BASE
)
PROMETHEUS_URL = os.environ.get("PROMETHEUS_URL", "http://127.0.0.1:9090").rstrip("/")

POLL_INTERVAL_SEC = max(1.0, float(os.environ.get("GATEWAY_POLL_INTERVAL_SEC", "2.0")))
LOG_LEVEL = os.environ.get("GATEWAY_LOG_LEVEL", "INFO").strip().upper() or "INFO"
TAIL_STARTUP_BYTES = int(os.environ.get("TAIL_STARTUP_BYTES", str(2 * 1024 * 1024)))
TAIL_STARTUP_MAX_LINES = int(os.environ.get("TAIL_STARTUP_MAX_LINES", "2000"))

_cors_raw = os.environ.get(
    "CORS_ORIGINS",
    os.environ.get(
        "GATEWAY_CORS_ORIGINS",
        "http://127.0.0.1:8060,http://localhost:8060,http://127.0.0.1:5175,http://localhost:5175",
    ),
)
CORS_ORIGINS = [o.strip() for o in _cors_raw.split(",") if o.strip() and o.strip() != "*"]

COOKIE_SECURE = os.environ.get("COOKIE_SECURE", "false").lower() in ("1", "true", "yes")
ENABLE_LOCAL_DOCKER = os.environ.get("ENABLE_LOCAL_DOCKER", "false").lower() in ("1", "true", "yes")
ENABLE_LOCAL_NVIDIA_SMI = os.environ.get("ENABLE_LOCAL_NVIDIA_SMI", "false").lower() in ("1", "true", "yes")
SESSION_TTL_HOURS = int(os.environ.get("SESSION_TTL_HOURS", "24"))
SESSION_IDLE_MINUTES = int(os.environ.get("SESSION_IDLE_MINUTES", "240"))


def _load_or_create_secret(env_name: str, filename: str) -> str:
    """Multi-tiered secret resolution: Env -> Local 0600 File -> Ephemeral/Persisted CSPRNG."""
    env_val = os.environ.get(env_name, "").strip()
    if env_val:
        return env_val

    secret_file = DATA_DIR / filename
    if secret_file.exists():
        val = secret_file.read_text(encoding="utf-8").strip()
        if val:
            return val

    generated = secrets.token_hex(32)
    try:
        secret_file.write_text(generated, encoding="utf-8")
        os.chmod(secret_file, 0o600)
        logger.warning(
            "%s not set in environment; generated and persisted secret in %s (single-instance mode).",
            env_name,
            secret_file,
        )
    except OSError:
        logger.warning("%s not set in environment; using ephemeral instance-isolated secret.", env_name)
    return generated


def get_session_secret() -> str:
    return _load_or_create_secret("GATEWAY_SESSION_SECRET", ".session_secret")


def get_ingest_secret() -> str:
    return _load_or_create_secret("GATEWAY_INGEST_SECRET", ".ingest_secret")


def _strip_env_value(raw: str) -> str:
    val = raw.strip()
    if not val:
        return ""
    if val[0] in ('"', "'"):
        quote = val[0]
        end_idx = val.find(quote, 1)
        if end_idx != -1:
            return val[1:end_idx].strip()
        return val[1:].strip()
    if "#" in val:
        val = val.split("#", 1)[0]
    return val.strip()


def get_litellm_master_key() -> str:
    val = _strip_env_value(os.environ.get("LITELLM_MASTER_KEY", ""))
    if val:
        return val
    if ENV_FILE_PATH.exists():
        try:
            for line in ENV_FILE_PATH.read_text(encoding="utf-8").splitlines():
                line = line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                k, v = line.split("=", 1)
                if k.strip() == "LITELLM_MASTER_KEY":
                    return _strip_env_value(v)
        except OSError:
            pass
    return ""


def get_bootstrap_admin_password() -> tuple[str, bool]:
    """Return (password, was_generated). Uses GATEWAY_ADMIN_PASSWORD or CSPRNG fallback."""
    env_pw = os.environ.get("GATEWAY_ADMIN_PASSWORD", "").strip()
    if env_pw:
        return env_pw, False
    generated = secrets.token_urlsafe(12)
    return generated, True


GATEWAY_ADMIN_USER = os.environ.get("GATEWAY_ADMIN_USER", "admin").strip() or "admin"
