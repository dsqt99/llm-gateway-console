let cachedCsrfToken = "";

function readCsrfCookie(): string {
  const parts = document.cookie.split(";");
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith("gw_csrf=")) {
      return decodeURIComponent(trimmed.slice(8));
    }
    if (trimmed.startsWith("__Host-gw_csrf=")) {
      return decodeURIComponent(trimmed.slice(15));
    }
  }
  return "";
}

export function setCsrfToken(token: string) {
  cachedCsrfToken = token;
}

export async function ensureCsrfToken(): Promise<string> {
  const fromCookie = readCsrfCookie();
  if (fromCookie) {
    cachedCsrfToken = fromCookie;
    return fromCookie;
  }
  if (cachedCsrfToken) return cachedCsrfToken;
  const res = await fetch("/api/auth/csrf", { credentials: "include" });
  if (res.ok) {
    const data = await res.json();
    cachedCsrfToken = data.csrf_token || "";
  }
  return cachedCsrfToken;
}

export async function apiFetch<T = unknown>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const method = (options.method || "GET").toUpperCase();
  const headers = new Headers(options.headers || {});
  if (!headers.has("Content-Type") && options.body && typeof options.body === "string") {
    headers.set("Content-Type", "application/json");
  }

  if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    const csrf = await ensureCsrfToken();
    if (csrf) {
      headers.set("X-CSRF-Token", csrf);
    }
  }

  const res = await fetch(path, {
    ...options,
    method,
    headers,
    credentials: "include",
  });

  if (res.status === 401 && !path.startsWith("/api/auth/")) {
    window.dispatchEvent(new CustomEvent("gateway:unauthorized"));
  }

  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const errData = await res.json();
      if (errData?.detail) msg = String(errData.detail);
    } catch {
      // ignore non-json error bodies
    }
    throw new Error(msg);
  }

  const ct = res.headers.get("content-type") || "";
  if (ct.includes("application/json")) {
    return (await res.json()) as T;
  }
  return (await res.text()) as unknown as T;
}
