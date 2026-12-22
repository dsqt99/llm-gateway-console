import hashlib
import hmac
import json
import re
import secrets
import time
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone
from typing import Any, Callable, Deque, Dict, Optional
from urllib.parse import urlparse

from fastapi import Depends, HTTPException, Request, Response
from fastapi.responses import JSONResponse

from config import COOKIE_SECURE, SESSION_IDLE_MINUTES, SESSION_TTL_HOURS, get_ingest_secret
from db import db_session, utc_now_iso

SESSION_COOKIE_NAME = "__Host-gw_session" if COOKIE_SECURE else "gw_session"
CSRF_COOKIE_NAME = "__Host-gw_csrf" if COOKIE_SECURE else "gw_csrf"

CONTAINER_NAME_RE = re.compile(r"^[a-zA-Z0-9_.-]{1,100}$")
SAFE_NAME_RE = re.compile(r"^[a-zA-Z0-9_.\-:/]{1,120}$")

# TODO(security): Add optional OAuth/OIDC SSO provider integration for enterprise deployments.
# TODO(security): Add optional TOTP Multi-Factor Authentication (MFA) for admin accounts.
# TODO(security): Add optional HaveIBeenPwned k-anonymity breached password check for user passwords.


def hash_password(password: str) -> str:
    """Hash password with scrypt and unique 16-byte OS random salt."""
    salt = secrets.token_bytes(16)
    derived = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=16384, r=8, p=1, dklen=32)
    return f"scrypt$16384$8$1${salt.hex()}${derived.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    """Constant-time verification of scrypt password hash."""
    try:
        parts = stored_hash.split("$")
        if len(parts) != 6 or parts[0] != "scrypt":
            return False
        n, r, p = int(parts[1]), int(parts[2]), int(parts[3])
        salt = bytes.fromhex(parts[4])
        expected = bytes.fromhex(parts[5])
        derived = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=n, r=r, p=p, dklen=len(expected))
        return hmac.compare_digest(derived, expected)
    except Exception:
        return False


def validate_password_strength(password: str) -> Optional[str]:
    if not isinstance(password, str) or len(password) < 8:
        return "Password must be at least 8 characters long (12+ recommended)."
    if len(password) > 128:
        return "Password must not exceed 128 characters."
    return None


def validate_http_url(url: str, allow_empty: bool = False) -> str:
    val = (url or "").strip()
    if not val:
        if allow_empty:
            return ""
        raise ValueError("URL must not be empty.")
    parsed = urlparse(val)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        raise ValueError("URL must use http:// or https:// with a valid host.")
    return val.rstrip("/")


def validate_container_name(name: str) -> str:
    val = (name or "").strip()
    if not val:
        return ""
    if not CONTAINER_NAME_RE.match(val):
        raise ValueError("Invalid container name format.")
    return val


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def parse_iso_utc(ts: str) -> datetime:
    cleaned = ts.rstrip("Z")
    dt = datetime.fromisoformat(cleaned)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt


def create_session(user_id: int, ip_address: str, user_agent: str) -> tuple[str, str, str]:
    raw_token = secrets.token_urlsafe(32)
    token_hash = hash_token(raw_token)
    csrf_token = secrets.token_urlsafe(24)
    now = datetime.now(timezone.utc)
    expires = now + timedelta(hours=SESSION_TTL_HOURS)
    now_iso = now.strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"
    exp_iso = expires.strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"
    with db_session() as conn:
        conn.execute(
            """
            INSERT INTO sessions (user_id, token_hash, csrf_token, ip_address, user_agent, created_at, expires_at, last_seen_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (user_id, token_hash, csrf_token, ip_address[:64], user_agent[:200], now_iso, exp_iso, now_iso),
        )
    return raw_token, csrf_token, exp_iso


def set_auth_cookies(response: Response, session_token: str, csrf_token: str) -> None:
    max_age = SESSION_TTL_HOURS * 3600
    # TODO(security): Always run behind TLS in production with COOKIE_SECURE=true so cookies carry the Secure flag.
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=session_token,
        max_age=max_age,
        httponly=True,
        secure=COOKIE_SECURE,
        samesite="lax",
        path="/",
    )
    response.set_cookie(
        key=CSRF_COOKIE_NAME,
        value=csrf_token,
        max_age=max_age,
        httponly=False,
        secure=COOKIE_SECURE,
        samesite="lax",
        path="/",
    )


def clear_auth_cookies(response: Response) -> None:
    response.delete_cookie(SESSION_COOKIE_NAME, path="/")
    response.delete_cookie(CSRF_COOKIE_NAME, path="/")


def get_session_user(request: Request) -> Optional[Dict[str, Any]]:
    raw_token = request.cookies.get(SESSION_COOKIE_NAME, "")
    if not raw_token:
        return None
    token_hash = hash_token(raw_token)
    now = datetime.now(timezone.utc)
    now_iso = now.strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"
    with db_session() as conn:
        row = conn.execute(
            """
            SELECT s.id AS session_id, s.csrf_token, s.expires_at, s.last_seen_at,
                   u.id AS user_id, u.username, u.display_name, u.email, u.role, u.active
            FROM sessions s
            JOIN users u ON u.id = s.user_id
            WHERE s.token_hash = ?
            """,
            (token_hash,),
        ).fetchone()
        if not row or not row["active"]:
            return None
        expires_at = parse_iso_utc(row["expires_at"])
        last_seen = parse_iso_utc(row["last_seen_at"])
        if now > expires_at or (now - last_seen) > timedelta(minutes=SESSION_IDLE_MINUTES):
            conn.execute("DELETE FROM sessions WHERE id = ?", (row["session_id"],))
            return None
        conn.execute("UPDATE sessions SET last_seen_at = ? WHERE id = ?", (now_iso, row["session_id"]))
        return dict(row)


def require_user(request: Request) -> Dict[str, Any]:
    user = get_session_user(request)
    if not user:
        raise HTTPException(status_code=401, detail="Authentication required.")
    return user


def require_role(*roles: str) -> Callable:
    def _dep(user: Dict[str, Any] = Depends(require_user)) -> Dict[str, Any]:
        if user["role"] not in roles:
            raise HTTPException(status_code=403, detail="Insufficient permissions for this action.")
        return user
    return _dep


def verify_csrf_token(request: Request, session_user: Optional[Dict[str, Any]] = None) -> None:
    header_token = request.headers.get("X-CSRF-Token", "").strip()
    cookie_token = request.cookies.get(CSRF_COOKIE_NAME, "").strip()
    if not header_token or not cookie_token or not hmac.compare_digest(header_token, cookie_token):
        raise HTTPException(status_code=403, detail="CSRF token missing or invalid.")
    if session_user and not hmac.compare_digest(header_token, session_user.get("csrf_token", "")):
        raise HTTPException(status_code=403, detail="CSRF token does not match active session.")


def verify_ingest_secret(request: Request) -> None:
    expected = get_ingest_secret()
    provided = request.headers.get("X-Gateway-Ingest-Secret", "").strip()
    if not expected or not provided or not hmac.compare_digest(provided, expected):
        raise HTTPException(status_code=401, detail="Invalid ingest secret.")


def record_audit(
    actor: str,
    role: str,
    action: str,
    target_type: str = "",
    target_id: str = "",
    ip_address: str = "",
    details: Optional[Dict[str, Any]] = None,
) -> None:
    with db_session() as conn:
        conn.execute(
            """
            INSERT INTO audit_logs (timestamp, actor, role, action, target_type, target_id, ip_address, details_json)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                utc_now_iso(),
                actor,
                role,
                action,
                target_type,
                str(target_id),
                ip_address[:64],
                json.dumps(details or {}, ensure_ascii=False),
            ),
        )


class SlidingWindowRateLimiter:
    """In-memory sliding-window rate limiter per client IP and bucket."""

    def __init__(self) -> None:
        self._hits: Dict[str, Deque[float]] = defaultdict(deque)

    def check(self, key: str, limit: int, window_sec: int = 60) -> bool:
        now = time.monotonic()
        dq = self._hits[key]
        cutoff = now - window_sec
        while dq and dq[0] < cutoff:
            dq.popleft()
        if len(dq) >= limit:
            return False
        dq.append(now)
        return True


rate_limiter = SlidingWindowRateLimiter()


def apply_security_headers(response: Response, is_api: bool = False) -> None:
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    # TODO(security): style-src uses 'unsafe-inline' only for dynamic React/SVG inline dimension styles; tighten with nonces if staticized.
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; "
        "script-src 'self'; "
        "style-src 'self' 'unsafe-inline'; "
        "img-src 'self' data:; "
        "connect-src 'self' ws: wss:; "
        "frame-ancestors 'none'; "
        "object-src 'none'; "
        "base-uri 'self'"
    )
    if is_api:
        response.headers["Cache-Control"] = "no-store"


async def security_middleware(request: Request, call_next):
    path = request.url.path
    client_ip = request.client.host if request.client else "unknown"

    if path.startswith("/api/auth/login") and request.method == "POST":
        if not rate_limiter.check(f"login:{client_ip}", limit=15, window_sec=60):
            resp = JSONResponse(status_code=429, content={"detail": "Too many login attempts. Try again shortly."})
            apply_security_headers(resp, is_api=True)
            return resp
    elif path.startswith("/api/") and not path.startswith("/api/ingest/"):
        if not rate_limiter.check(f"api:{client_ip}", limit=360, window_sec=60):
            resp = JSONResponse(status_code=429, content={"detail": "API rate limit exceeded."})
            apply_security_headers(resp, is_api=True)
            return resp

    # Enforce CSRF on all mutating /api/* routes except /api/ingest/event (authenticated by shared secret)
    if path.startswith("/api/") and request.method in ("POST", "PUT", "PATCH", "DELETE"):
        if not path.startswith("/api/ingest/"):
            session_user = None if path == "/api/auth/login" else get_session_user(request)
            try:
                verify_csrf_token(request, session_user=session_user)
            except HTTPException as exc:
                resp = JSONResponse(status_code=exc.status_code, content={"detail": exc.detail})
                apply_security_headers(resp, is_api=True)
                return resp

    response = await call_next(request)
    apply_security_headers(response, is_api=path.startswith("/api/"))
    return response
