# LLM Gateway Console

<p align="center">
  <strong>Real-time Admin &amp; Live Routing Monitor Console for LiteLLM Proxy and Multi-GPU vLLM Clusters</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/FastAPI-0.115+-009688?style=flat-square&logo=fastapi&logoColor=white" alt="FastAPI" />
  <img src="https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 18" />
  <img src="https://img.shields.io/badge/TypeScript-5.6-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-3.4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/LiteLLM-Proxy-0D9488?style=flat-square" alt="LiteLLM" />
  <img src="https://img.shields.io/badge/vLLM-Cluster-16A34A?style=flat-square" alt="vLLM" />
  <img src="https://img.shields.io/badge/Docker-Compose-2496ED?style=flat-square&logo=docker&logoColor=white" alt="Docker" />
</p>

<p align="center">
  <a href="README.md">Tiếng Việt</a> &nbsp;·&nbsp; <strong>English</strong>
</p>

---

## Overview

**LLM Gateway Console** is a standalone, self-hosted observability and control-plane dashboard built to sit alongside a **LiteLLM Proxy** (`:4000`) and distributed **vLLM / OpenAI-compatible GPU workers**.

While LiteLLM handles OpenAI-compatible routing and fallback across upstream endpoints, LLM Gateway Console gives operators a live bird's-eye view of **which API key called which model, which routing rule matched, which GPU worker handled it, how many concurrency slots are occupied, and at what decode throughput (`tok/s`)** — updated over WebSockets every 2 seconds without slowing down inference traffic.

<p align="center">
  <img src="docs/demo.gif" alt="LLM Gateway Console Live Demo" width="100%" />
</p>

<p align="center">
  <a href="docs/demo.mp4">Watch full-resolution MP4 demo</a>
</p>

---

## Screenshots

<table>
  <tr>
    <td width="50%">
      <strong>Live Routing Map (Dark Mode)</strong><br />
      <img src="docs/screenshots/live-map-dark.png" alt="Live Routing Map (Dark Mode)" />
    </td>
    <td width="50%">
      <strong>Live Routing Map (Light Mode)</strong><br />
      <img src="docs/screenshots/live-map-light.png" alt="Live Routing Map (Light Mode)" />
    </td>
  </tr>
  <tr>
    <td width="50%">
      <strong>Cluster Overview &amp; GPU VRAM</strong><br />
      <img src="docs/screenshots/overview-dark.png" alt="Cluster Overview &amp; GPU VRAM" />
    </td>
    <td width="50%">
      <strong>GPU Machines Telemetry</strong><br />
      <img src="docs/screenshots/machines-dark.png" alt="GPU Machines Telemetry" />
    </td>
  </tr>
  <tr>
    <td width="50%">
      <strong>Performance &amp; Latency Analytics</strong><br />
      <img src="docs/screenshots/performance-dark.png" alt="Performance &amp; Latency Analytics" />
    </td>
    <td width="50%">
      <strong>Virtual API Keys (RPM / TPM / Scopes)</strong><br />
      <img src="docs/screenshots/api-keys-dark.png" alt="Virtual API Keys Management" />
    </td>
  </tr>
</table>

---

## Features

### Live Routing Map (`/ws/live`)
- **3-Column Real-Time Sankey Topology:** Visualizes `API Keys → Models → Machines` with interactive hover spotlighting and click-to-inspect telemetry drawers.
- **Direct vs. Rule-Based Routing Edges:** Distinguishes requests asked for by model name (`direct`) from requests steered by routing rules/aliases (`rule`), plus red tail segments showing per-path failure ratios.
- **Dynamic vLLM Slot Bars:** Automatically inspects running Docker containers for `--max-num-seqs` to render exact busy vs. free concurrency slot tiles, live `decode tok/s`, and 15-minute failure counts.
- **Clean Node State Separation:** Separates healthy running workers that are currently **Idle** from stopped **Offline** containers in collapsible strips, and isolates unmapped `4xx`/`5xx` gateway errors into a virtual `gateway-rejected` sink.
- **30-Minute Traffic Histogram:** Stacked per-minute calls chart color-coded by machine.
- **Interactive Probe Runner:** Send live test prompts directly through the gateway from the map to verify end-to-end routing.

### Multi-Machine & GPU Telemetry
- **Zero-Hardcode Dynamic Auto-Discovery:** Automatically discovers workers, GPU index assignments (`DeviceRequests` / `CUDA_VISIBLE_DEVICES`), concurrency slots (`--max-num-seqs`), and model alias routing rules directly from `litellm_config.yaml` and Docker — zero cluster-specific presets required.
- **Docker Lifecycle Inspection & Control:** Tracks container running/health state via `/var/run/docker.sock` and supports admin `start` / `stop` / `restart` actions per worker.
- **NVIDIA GPU Hardware Metrics:** Collects GPU model names, VRAM allocation, utilization, power draw, and temperature via `nvidia-smi`.
- **vLLM Prometheus Scraping:** Parses `vllm:num_requests_running`, `vllm:num_requests_waiting`, KV-cache usage (`%`), and generation token deltas directly from each worker's `/metrics` endpoint.

### LiteLLM Control Plane
- **Upstreams & `litellm_config.yaml` Sync:** Auto-bootstraps machines, upstreams, and routing rules from `litellm_config.yaml` on initial startup and lets admins manage upstream targets, capabilities (`vision`, `tools`, `reasoning`), token limits, and parallelism.
- **Routing Rules:** Configure `simple-shuffle`, `least-busy`, `latency-based-routing`, `usage-based-routing-v2`, and `primary-with-fallback` policies.
- **Virtual API Keys:** Create and edit gateway keys using an interactive upstream model picker (`All models (*)` or per-model/custom alias scopes), **RPM & TPM** rate-limit inputs with quick presets, and instant active/disabled toggling.
- **Benchmarks & SDK Connect:** Upstream-aware model selector prioritizing healthy `chat` models, inline per-run error diagnostics for TTFT / `tok/s` benchmarks, and copy-ready OpenAI SDK / `curl` connection snippets.

### Analytics, UX & Security
- **Pages Included:** Overview, Performance, Usage, Live Map, Routing Rules, Requests Log, Upstreams, Machines, Benchmarks, API Keys, Connect, Users & Roles, Audit Log, Account, and Settings.
- **Architectural Monochrome Minimalism UI:** Built with React + Tailwind CSS featuring **Alabaster Studio (Light)** and **Obsidian Carbon (Dark)** themes, a 4-group collapsible sidebar paired with a sticky top utility bar, dot-grid Live Map canvas, React Portal modals/drawers, self-hosted `Geist` & `Geist Mono` fonts, **English / Vietnamese (`EN / VI`)** toggle, and a `⌘K` / `Ctrl+K` Command Palette.
- **Hardened by Default:** SQLite WAL storage (zero external database required), RBAC (`Users & Roles`), immutable admin `Audit Log`, `HttpOnly` / `SameSite` session cookies (auto-upgraded to `__Host-` prefix when `COOKIE_SECURE=true`), `X-CSRF-Token` validation, sliding-window rate limiting, and strict Content Security Policy (`default-src 'self'`).

---

## Architecture

```mermaid
flowchart LR
    Clients["Clients / Apps / SDKs"] -->|OpenAI API :4000| LiteLLM["LiteLLM Proxy"]
    LiteLLM -->|HTTP /v1| Workers["vLLM / GPU Workers"]
    LiteLLM -->|JSON lines| AuditLog["logs/audit.log"]
    LiteLLM -->|Reads| Config["litellm_config.yaml"]

    subgraph Console ["LLM Gateway Console (:8060)"]
        Collector["TelemetryCollector + AuditLogTailer"]
        SQLite[("SQLite WAL\ndata/gateway.db")]
        API["FastAPI REST + /ws/live"]
        UI["React SPA (Vite + Tailwind)"]
        Collector --> SQLite
        SQLite --> API
        API <-->|WebSocket 2s| UI
    end

    AuditLog -.->|Tail new events| Collector
    Config -.->|Bootstrap & Sync| Console
    Workers -.->|/health, /v1/models, /metrics| Collector
    DockerSock["/var/run/docker.sock + nvidia-smi"] -.->|Container flags & GPU stats| Collector
```

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Backend** | Python 3.11, FastAPI, Uvicorn, Pydantic v2, HTTPX, PyYAML, `docker` SDK, WebSockets, SQLite (WAL) |
| **Frontend** | React 18, TypeScript 5.6, Vite 5, Tailwind CSS 3.4, Recharts, Lucide Icons, Geist & Geist Mono |
| **Container** | Multi-stage Docker build (Node 20 Alpine frontend builder + Python 3.11 Slim runtime with Docker CLI) |

---

## Quick Start (Docker Compose)

### Prerequisites
- Docker Engine & Docker Compose v2
- An existing LiteLLM + vLLM stack running on a Docker network (or reachable via HTTP)
- *(Optional)* NVIDIA driver / `nvidia-smi` on the host if you want live GPU VRAM/utilization telemetry

### 1. Clone and Configure

```bash
git clone https://github.com/dsqt99/llm-gateway-console.git
cd llm-gateway-console
cp .env.example .env
```

Edit `.env` to point to your LiteLLM stack directory and network:

```env
GATEWAY_CONSOLE_PORT=8060

# Host path containing litellm_config.yaml, .env, and logs/audit.log
LITELLM_DIR=/path/to/litellm-stack
VLLM_DOCKER_NETWORK=vllm-docker_vllm_default

# Internal Docker DNS endpoints (or host URLs)
LITELLM_API_BASE=http://vllm-litellm:4000
PROMETHEUS_URL=http://vllm-prometheus:9090

# Admin credentials (recommended before exposing externally)
GATEWAY_ADMIN_USER=admin
GATEWAY_ADMIN_PASSWORD=replace-with-a-strong-password
```

### 2. Build & Start

```bash
docker compose up -d --build
```

Open `http://127.0.0.1:8060` in your browser.

> **Bootstrap Password Behavior:** If `GATEWAY_ADMIN_PASSWORD` is left blank on first startup, a random password is generated automatically and saved with `0600` permissions in `./data/.bootstrap_credentials`. Setting `GATEWAY_ADMIN_PASSWORD` in `.env` syncs the admin password on container startup.

---

## Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `GATEWAY_CONSOLE_PORT` | `8060` | Host port mapped to the web UI & API |
| `LITELLM_DIR` | `/path/to/litellm-stack` | Host directory mounted to `/workspace` (`litellm_config.yaml`, `.env`, `logs/`) |
| `VLLM_DOCKER_NETWORK` | `vllm-docker_vllm_default` | External Docker network shared with LiteLLM & vLLM containers |
| `LITELLM_API_BASE` | `http://vllm-litellm:4000` | LiteLLM Proxy URL used for liveliness probes and live proxy tests |
| `PROMETHEUS_URL` | `http://vllm-prometheus:9090` | Prometheus base URL (when configured) |
| `COOKIE_SECURE` | `false` | Set `true` behind HTTPS/TLS (`__Host-` cookies require HTTPS) |
| `GATEWAY_CORS_ORIGINS` | `http://127.0.0.1:8060,http://localhost:8060` | Comma-separated allowed origins (wildcards `*` are rejected) |
| `GATEWAY_ADMIN_USER` | `admin` | Default administrator username |
| `GATEWAY_ADMIN_PASSWORD` | *(auto-generated)* | Admin password (minimum 8 characters) |
| `GATEWAY_SESSION_SECRET` | *(auto-generated)* | Session signing secret (persisted to `./data/.session_secret` if unset) |
| `GATEWAY_INGEST_SECRET` | *(auto-generated)* | Secret for `/api/ingest` callbacks (`./data/.ingest_secret` if unset) |
| `SESSION_TTL_HOURS` | `24` | Absolute session lifetime in hours |
| `SESSION_IDLE_MINUTES` | `240` | Sliding idle session timeout in minutes |

---

## HTTPS & Reverse Proxy

When exposing the console behind **Nginx**, **Caddy**, or **Cloudflare Tunnel**:

1. Ensure WebSocket upgrades (`Upgrade` and `Connection`) are forwarded for `/ws/live`.
2. Update `.env` for HTTPS cookie security and origin validation:
   ```env
   COOKIE_SECURE=true
   GATEWAY_CORS_ORIGINS=https://gateway-console.example.com
   ```
3. Recreate the container:
   ```bash
   docker compose up -d --force-recreate
   ```

Example Nginx server block:

```nginx
server {
    listen 443 ssl http2;
    server_name gateway-console.example.com;

    location / {
        proxy_pass http://127.0.0.1:8060;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # Required for /ws/live
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }
}
```

---

## LiteLLM Audit Log Integration

`AuditLogTailer` continuously tails `${LITELLM_DIR}/logs/audit.log` (seeking only the trailing bytes on startup so multi-gigabyte logs never block boot) and ingests JSON-line events in the following format:

```json
{
  "id": "chatcmpl-9f3c2a1b",
  "timestamp": "2026-12-11T07:30:00.123Z",
  "api_key_alias": "prod-app",
  "requested_model": "llama-3-8b",
  "resolved_model": "meta-llama/Meta-Llama-3-8B-Instruct",
  "routing_mode": "rule",
  "api_base": "http://vllm-worker:8000/v1",
  "status": "success",
  "status_code": 200,
  "latency_ms": 1420.5,
  "ttft_ms": 84.2,
  "decode_tok_s": 96.4,
  "usage": {
    "prompt_tokens": 128,
    "completion_tokens": 136,
    "total_tokens": 264
  }
}
```

> **Tip:** If `decode_tok_s` is omitted on a successful completion, the collector automatically backfills it from `completion_tokens / latency_ms` and combines it with live vLLM Prometheus token counters. Legacy single-`model` logs without `requested_model` / `resolved_model` are also supported seamlessly.

---

## Local Development

Run backend and frontend dev servers independently without rebuilding Docker:

```bash
# Terminal 1 — Backend API (:8060)
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --host 127.0.0.1 --port 8060

# Terminal 2 — Frontend Vite Dev Server (:5175)
cd frontend
npm install
npm run dev
```

Vite dev server runs on `http://127.0.0.1:5175` and is already included in the default development `CORS_ORIGINS` list.

---

## Project Structure

```text
llm-gateway-console/
├── backend/
│   ├── main.py              # FastAPI endpoints, WebSocket hub, SPA serving
│   ├── collector.py         # Docker/GPU/vLLM telemetry & AuditLogTailer
│   ├── live_state.py        # Live Sankey snapshot builder & broadcaster
│   ├── litellm_sync.py      # litellm_config.yaml auto-discovery & config sync
│   ├── benchmark_runner.py  # Built-in model latency/throughput benchmarker
│   ├── db.py                # SQLite schema & WAL connection helpers
│   ├── security.py          # Auth sessions, CSRF, RBAC, CSP, rate limiting
│   ├── config.py            # Environment & secret resolution
│   └── requirements.txt
├── frontend/
│   ├── public/              # Brand SVG/ICO/PNG favicons & web manifest
│   ├── src/
│   │   ├── api/client.ts    # Typed REST & WebSocket client with CSRF support
│   │   ├── components/      # Sidebar, BrandMark, Portal, CommandPalette, Sparkline, ...
│   │   ├── pages/           # 16 console views (LiveMap, Overview, Upstreams, ...)
│   │   ├── i18n.tsx         # EN / VI translations & theme context
│   │   ├── types.ts         # Shared telemetry & gateway API types
│   │   └── App.tsx
│   └── package.json
├── docs/
│   ├── screenshots/         # UI showcase screenshots
│   ├── demo.gif             # Inline README walkthrough animation
│   └── demo.mp4             # Full-resolution walkthrough video
├── docker-compose.yml
├── Dockerfile
├── .env.example
├── README.md                # Vietnamese documentation (default)
├── README.en.md             # English documentation
├── LICENSE
└── DESIGN.md
```

---

## Security Notes

- **Never commit `.env` or `./data/`**: SQLite databases, generated session/ingest secrets (`.session_secret`, `.ingest_secret`), and `.bootstrap_credentials` live in `./data/`.
- **Docker Socket Access**: Mounting `/var/run/docker.sock` allows machine slot discovery and admin container lifecycle actions. Restrict network exposure behind a trusted reverse proxy and enforce strong admin passwords.

---

## Contributing & License

Contributions, bug reports, and feature PRs are welcome! Please keep secrets and environment-specific paths out of commits and follow standard TypeScript / PEP 8 conventions.

Released under the [MIT License](LICENSE).
