# LLM Gateway Console

<p align="center">
  <strong>Bảng điều khiển giám sát &amp; quản trị trực tiếp theo thời gian thực cho LiteLLM Proxy và cụm GPU vLLM</strong>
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
  <strong>Tiếng Việt</strong> &nbsp;·&nbsp; <a href="README.en.md">English</a>
</p>

---

## Tổng quan

**LLM Gateway Console** là ứng dụng web độc lập, tự host (self-hosted) dùng để giám sát và quản trị vận hành cho **LiteLLM Proxy** (`:4000`) cùng hệ thống **vLLM / worker GPU chuẩn OpenAI API**.

Trong khi LiteLLM đảm nhiệm định tuyến và fallback tới các upstream model, LLM Gateway Console giúp người vận hành nhìn rõ ngay lập tức **API key nào đang gọi model gì, đi qua luật định tuyến nào, do máy chủ GPU nào xử lý, đang chiếm bao nhiêu slot xử lý song song và tốc độ sinh token (`tok/s`) là bao nhiêu** — cập nhật mỗi 2 giây qua WebSocket mà không ảnh hưởng tới luồng suy luận (inference).

<p align="center">
  <img src="docs/demo.gif" alt="LLM Gateway Console Live Demo" width="100%" />
</p>

<p align="center">
  <a href="docs/demo.mp4">Xem video demo độ phân giải cao (MP4)</a>
</p>

---

## Ảnh chụp màn hình

<table>
  <tr>
    <td width="50%">
      <strong>Bản đồ định tuyến trực tiếp (Chế độ Tối)</strong><br />
      <img src="docs/screenshots/live-map-dark.png" alt="Live Routing Map (Dark Mode)" />
    </td>
    <td width="50%">
      <strong>Bản đồ định tuyến trực tiếp (Chế độ Sáng)</strong><br />
      <img src="docs/screenshots/live-map-light.png" alt="Live Routing Map (Light Mode)" />
    </td>
  </tr>
  <tr>
    <td width="50%">
      <strong>Tổng quan cụm &amp; VRAM GPU</strong><br />
      <img src="docs/screenshots/overview-dark.png" alt="Cluster Overview &amp; GPU VRAM" />
    </td>
    <td width="50%">
      <strong>Giám sát máy chủ GPU</strong><br />
      <img src="docs/screenshots/machines-dark.png" alt="GPU Machines Telemetry" />
    </td>
  </tr>
  <tr>
    <td width="50%">
      <strong>Phân tích hiệu năng &amp; độ trễ</strong><br />
      <img src="docs/screenshots/performance-dark.png" alt="Performance &amp; Latency Analytics" />
    </td>
    <td width="50%">
      <strong>Quản lý Khóa API ảo (RPM / TPM / Model Scope)</strong><br />
      <img src="docs/screenshots/api-keys-dark.png" alt="Virtual API Keys Management" />
    </td>
  </tr>
</table>

---

## Tính năng nổi bật

### Bản đồ định tuyến trực tiếp (`/ws/live`)
- **Sơ đồ Sankey 3 cột theo thời gian thực:** Trực quan hóa luồng `Khóa API → Mô hình → Máy chủ`, hỗ trợ rê chuột làm nổi bật (spotlight) từng tuyến và bấm vào node để xem telemetry chi tiết.
- **Phân biệt Gọi trực tiếp vs. Luật định tuyến:** Tách rõ request gọi thẳng theo tên model (`direct`) với request đi qua alias/luật định tuyến (`rule`), kèm đoạn đỏ ở cuối dải thể hiện tỷ lệ lỗi trên từng tuyến.
- **Thanh slot vLLM động:** Tự động kiểm tra tham số `--max-num-seqs` từ container đang chạy để vẽ đúng số ô slot đang bận / còn trống, tốc độ `decode tok/s` và số lỗi trong 15 phút.
- **Tách biệt trạng thái máy chủ rõ ràng:** Phân biệt máy đang chạy ở trạng thái **Đang rảnh (`Idle`)** với container đã dừng **Đang tắt (`Offline`)** thành hai thanh thu gọn riêng biệt, đồng thời gom các lỗi 4xx/5xx bị gateway từ chối trước khi vào upstream vào node ảo `gateway-rejected`.
- **Biểu đồ lưu lượng 30 phút:** Thống kê số lượt gọi mỗi phút xếp chồng theo màu của từng máy chủ.
- **Gửi thử request trực tiếp (Probe):** Chạy kiểm thử nhanh prompt ngay trên bản đồ để xác nhận định tuyến đầu-cuối.

### Giám sát đa máy chủ & GPU
- **Tự động phát hiện 100% động (Zero-Hardcode):** Tự động đọc `litellm_config.yaml` và inspect Docker (`DeviceRequests`, `CUDA_VISIBLE_DEVICES`, `--max-num-seqs`) để nhận diện máy chủ, GPU index, số slot và luật định tuyến theo alias — không fix cứng phần cứng hay model riêng.
- **Theo dõi & điều khiển Docker:** Kiểm tra trạng thái container qua `/var/run/docker.sock` và hỗ trợ thao tác `start` / `stop` / `restart` từng worker từ giao diện admin.
- **Chỉ số GPU NVIDIA:** Thu thập tên GPU, dung lượng VRAM đã dùng, mức tải SM (%), công suất tiêu thụ (W) và nhiệt độ qua `nvidia-smi`.
- **Thu thập Prometheus của vLLM:** Đọc trực tiếp từ `/metrics` của từng worker các chỉ số `vllm:num_requests_running`, `vllm:num_requests_waiting`, phần trăm KV-cache và delta số token sinh ra.

### Bảng điều khiển quản trị LiteLLM
- **Quản lý Upstreams đa provider & đồng bộ `litellm_config.yaml`:** Hỗ trợ thêm/sửa/xóa ngay trên UI với preset có sẵn cho **vLLM, Ollama, SGLang, OpenAI, Anthropic, Anthropic-Compatible, Google Gemini và Custom OpenAI-compatible API**; hỗ trợ `api_base` tùy chọn cho cloud provider, trường `api_key_ref` khuyến nghị dùng `os.environ/TEN_BIEN` (tự động che khóa khi hiển thị), chọn năng lực (`vision`, `tools`, `reasoning`), giới hạn token và mức song song.
- **Luật định tuyến (Routing Rules):** Hỗ trợ cấu hình `simple-shuffle`, `least-busy`, `latency-based-routing`, `usage-based-routing-v2`, và `primary-with-fallback`.
- **Virtual API Keys:** Tạo và chỉnh sửa khóa API ảo kèm trình chọn mô hình trực quan từ danh sách upstreams (`Tất cả mô hình *` hoặc chọn từng model/alias tùy chỉnh), thiết lập giới hạn **RPM & TPM** cùng preset nhanh và bật/tắt trạng thái khóa.
- **Đo hiệu năng & Kết nối SDK:** Tự động chọn model `chat` đang `Healthy` từ danh sách upstreams để benchmark TTFT / `tok/s`, hiển thị chi tiết mã lỗi trực tiếp trên từng lần chạy, và sao chép nhanh đoạn mã mẫu cho cả **OpenAI-Compatible** (`/v1/chat/completions`) lẫn **Anthropic-Compatible** (`/v1/messages`).

### Phân tích, Trải nghiệm & Bảo mật
- **16 màn hình chức năng đầy đủ:** Tổng quan, Hiệu năng, Lưu lượng & Token, Bản đồ trực tiếp, Luật định tuyến, Lịch sử request, Upstreams, Máy chủ GPU, Đo hiệu năng, Khóa API, Kết nối SDK, Người dùng & Quyền, Nhật ký quản trị, Tài khoản và Cài đặt.
- **Giao diện Architectural Monochrome Minimalism:** Thiết kế tối giản hiện đại với hai chủ đề **Alabaster Studio (Sáng)** và **Obsidian Carbon (Tối)**, sidebar phân nhóm 4 khu vực, thanh tiện ích Top Bar cố định, nền lưới điểm dot-grid cho Live Map, modal/drawer dùng React Portal chống tràn khung, font self-hosted `Geist` & `Geist Mono`, song ngữ **Tiếng Việt / English (`VI / EN`)**, và hộp tìm nhanh Command Palette `⌘K` / `Ctrl+K`.
- **Bảo mật mặc định:** Lưu trữ bằng SQLite WAL (không cần cài thêm database ngoài), phân quyền RBAC (`Người dùng & Quyền`), `Nhật ký quản trị`, session cookie `HttpOnly` / `SameSite` (tự động nâng cấp tiền tố `__Host-` khi bật `COOKIE_SECURE=true`), xác thực `X-CSRF-Token`, giới hạn tần suất (rate limit) và chính sách CSP nghiêm ngặt (`default-src 'self'`).

---

## Kiến trúc hệ thống

```mermaid
flowchart LR
    Clients["Clients / Apps / SDKs"] -->|OpenAI API :4000| LiteLLM["LiteLLM Proxy"]
    LiteLLM -->|HTTP /v1| Workers["vLLM / GPU Workers"]
    LiteLLM -->|JSON lines| AuditLog["logs/audit.log"]
    LiteLLM -->|Đọc cấu hình| Config["litellm_config.yaml"]

    subgraph Console ["LLM Gateway Console (:8060)"]
        Collector["TelemetryCollector + AuditLogTailer"]
        SQLite[("SQLite WAL\ndata/gateway.db")]
        API["FastAPI REST + /ws/live"]
        UI["React SPA (Vite + Tailwind)"]
        Collector --> SQLite
        SQLite --> API
        API <-->|WebSocket 2s| UI
    end

    AuditLog -.->|Đọc log mới| Collector
    Config -.->|Khởi tạo & Đồng bộ| Console
    Workers -.->|/health, /v1/models, /metrics| Collector
    DockerSock["/var/run/docker.sock + nvidia-smi"] -.->|Cờ container & Chỉ số GPU| Collector
```

---

## Công nghệ sử dụng

| Thành phần | Công nghệ |
| --- | --- |
| **Backend** | Python 3.11, FastAPI, Uvicorn, Pydantic v2, HTTPX, PyYAML, `docker` SDK, WebSockets, SQLite (WAL) |
| **Frontend** | React 18, TypeScript 5.6, Vite 5, Tailwind CSS 3.4, Recharts, Lucide Icons, Geist & Geist Mono |
| **Container** | Docker multi-stage build (Node 20 Alpine build frontend + Python 3.11 Slim runtime kèm Docker CLI) |

---

## Cài đặt nhanh (Docker Compose)

### Yêu cầu trước khi chạy
- Docker Engine & Docker Compose v2
- LiteLLM Proxy hoặc các upstream vLLM / Ollama / OpenAI-compatible truy cập được qua HTTP
- *(Tùy chọn)* Driver NVIDIA & NVIDIA Container Toolkit nếu muốn theo dõi VRAM và nhiệt độ GPU trực tiếp qua overlay `docker-compose.gpu.yml`

### 1. Clone repo và cấu hình `.env`

```bash
git clone https://github.com/dsqt99/llm-gateway-console.git
cd llm-gateway-console
cp .env.example .env
cp examples/litellm_config.example.yaml workspace/litellm_config.yaml
```

Chỉnh sửa file `.env` theo môi trường của bạn:

```env
GATEWAY_BIND_HOST=127.0.0.1
GATEWAY_CONSOLE_PORT=8060

# Thư mục workspace mount vào /workspace (chứa litellm_config.yaml, .env tùy chọn, logs/audit.log)
GATEWAY_WORKSPACE_DIR=./workspace

# Địa chỉ LiteLLM nội bộ (backend dùng để probe/benchmark) & public (hiển thị trong mẫu SDK)
LITELLM_API_BASE=http://host.docker.internal:4000
LITELLM_PUBLIC_BASE_URL=http://localhost:4000
LITELLM_MASTER_KEY=
PROMETHEUS_URL=http://host.docker.internal:9090

# Tài khoản admin (nên đặt mật khẩu mạnh trước khi mở ra ngoài)
GATEWAY_ADMIN_USER=admin
GATEWAY_ADMIN_PASSWORD=replace-with-a-strong-password
```

### 2. Build & Khởi chạy

```bash
# Chạy độc lập kiểu Remote-First (mặc định — không mount docker.sock, không cần GPU local)
docker compose up -d --build

# Kết nối chung vào một external Docker network có sẵn (đặt GATEWAY_DOCKER_NETWORK trong .env)
docker compose -f docker-compose.yml -f docker-compose.external-network.yml up -d --build

# Bật thêm inspect/điều khiển Docker container cùng máy (mount /var/run/docker.sock)
docker compose -f docker-compose.yml -f docker-compose.local-docker.yml up -d --build

# Bật thêm giám sát GPU NVIDIA local (nvidia-smi)
docker compose -f docker-compose.yml -f docker-compose.gpu.yml up -d --build
```

Mở trình duyệt truy cập `http://127.0.0.1:8060`.

> **Cơ chế mật khẩu khởi tạo:** Nếu bỏ trống `GATEWAY_ADMIN_PASSWORD` ở lần chạy đầu tiên, hệ thống sẽ tự sinh mật khẩu ngẫu nhiên và lưu với quyền `0600` tại `./data/.bootstrap_credentials`. Khi bạn cấu hình `GATEWAY_ADMIN_PASSWORD` trong `.env`, mật khẩu admin sẽ tự đồng bộ mỗi khi container khởi động.

---

## Thêm vLLM, Ollama hoặc LLM API tùy chỉnh trên UI

Bạn có thể cấu hình trực tiếp trên giao diện mà không cần sửa YAML thủ công:

1. **Tab `Upstreams` → Thêm upstream:** Chọn preset (`vLLM`, `Ollama`, `SGLang`, `OpenAI`, `Anthropic`, `Anthropic-Compatible`, `Google Gemini`, hoặc `Custom API`), nhập `Model (Alias)`, `Upstream Model`, `API Base URL` (tùy chọn với cloud provider mặc định; bắt buộc với `Anthropic-Compatible` / `Custom API`), `API Key / Biến môi trường` (khuyến nghị `os.environ/OPENAI_API_KEY`, hoặc `EMPTY` với local server) và tick năng lực (`Vision`, `Tools`, `Reasoning`). Có thể bấm biểu tượng bút chì để chỉnh sửa lại bất kỳ lúc nào.
2. **Đồng bộ sang LiteLLM:** Nhấn **`Đồng bộ cấu hình`** để ghi an toàn (atomic write + backup `.bak`) ra `workspace/litellm_config.yaml`.
3. **Tab `Máy chủ GPU` → Thêm máy chủ:** Chọn chế độ **`Tự host (Offline)`** hoặc **`Cloud API (Online)`**, hỗ trợ thêm/sửa, nhập **`API Key / Biến môi trường`** để probe có xác thực, và mở rộng mục nâng cao để điền **`URL GPU Metrics từ xa`** (DCGM Exporter `:9400/metrics` hoặc `nvidia_gpu_exporter` `:9835/metrics`). Sau khi bấm **Probe**, có thể nhấn **`Nhập model vào Upstreams`** để tự tạo upstream từ danh sách `/v1/models` hoặc `/api/tags`. Các server GPU đứng sau NAT cũng có thể đẩy telemetry JSON trực tiếp về `POST /api/ingest/gpu` kèm header `X-Gateway-Ingest-Secret`.

---

## Biến môi trường

| Biến | Mặc định | Mô tả |
| --- | --- | --- |
| `GATEWAY_BIND_HOST` | `127.0.0.1` | Địa chỉ IP bind trên máy host |
| `GATEWAY_CONSOLE_PORT` | `8060` | Cổng host ánh xạ ra giao diện web & API |
| `GATEWAY_WORKSPACE_DIR` | `./workspace` | Thư mục host mount vào `/workspace` (`litellm_config.yaml`, `.env`, `logs/`) |
| `LITELLM_API_BASE` | `http://host.docker.internal:4000` | URL LiteLLM Proxy nội bộ dùng để kiểm tra health, probe và benchmark |
| `LITELLM_PUBLIC_BASE_URL` | `http://localhost:4000` | URL LiteLLM hiển thị trên trang **Kết nối SDK** |
| `LITELLM_MASTER_KEY` | *(trống)* | Master key gửi request probe/benchmark (cũng tự đọc từ `${GATEWAY_WORKSPACE_DIR}/.env` nếu có) |
| `PROMETHEUS_URL` | `http://host.docker.internal:9090` | Địa chỉ Prometheus (tùy chọn) |
| `GATEWAY_DOCKER_NETWORK` | `llm-network` | Tên external Docker network khi dùng overlay `docker-compose.external-network.yml` |
| `COOKIE_SECURE` | `false` | Đặt `true` khi chạy sau HTTPS/TLS (cookie `__Host-` bắt buộc có HTTPS) |
| `GATEWAY_CORS_ORIGINS` | `http://127.0.0.1:8060,http://localhost:8060` | Danh sách origin được phép gọi API, phân cách bởi dấu phẩy (chặn wildcard `*`) |
| `GATEWAY_ADMIN_USER` | `admin` | Tên đăng nhập tài khoản quản trị mặc định |
| `GATEWAY_ADMIN_PASSWORD` | *(tự sinh ngẫu nhiên)* | Mật khẩu admin (tối thiểu 8 ký tự) |
| `GATEWAY_SESSION_SECRET` | *(tự sinh ngẫu nhiên)* | Khóa ký session (tự lưu vào `./data/.session_secret` nếu bỏ trống) |
| `GATEWAY_INGEST_SECRET` | *(tự sinh ngẫu nhiên)* | Secret cho endpoint `/api/ingest` (tự lưu vào `./data/.ingest_secret` nếu bỏ trống) |
| `SESSION_TTL_HOURS` | `24` | Thời hạn tối đa của một phiên đăng nhập (giờ) |
| `SESSION_IDLE_MINUTES` | `240` | Thời gian tự hết hạn nếu không hoạt động (phút) |
| `GATEWAY_POLL_INTERVAL_SEC` | `2` | Chu kỳ thu thập telemetry (giây) |
| `GATEWAY_LOG_LEVEL` | `INFO` | Mức log backend (`DEBUG`, `INFO`, `WARNING`, `ERROR`) |
| `ENABLE_LOCAL_DOCKER` | `false` | Bật inspect/start/stop Docker container cục bộ (dùng kèm `docker-compose.local-docker.yml`) |
| `ENABLE_LOCAL_NVIDIA_SMI` | `false` | Bật thu thập `nvidia-smi` cục bộ (dùng kèm `docker-compose.gpu.yml`) |

---

## Triển khai HTTPS & Reverse Proxy

Khi gắn domain qua **Nginx**, **Caddy** hoặc **Cloudflare Tunnel**:

1. Bật chuyển tiếp **WebSocket** (`Upgrade` và `Connection`) cho đường dẫn `/ws/live`.
2. Cập nhật `.env` để bật cookie bảo mật HTTPS và cấu hình domain hợp lệ:
   ```env
   COOKIE_SECURE=true
   GATEWAY_CORS_ORIGINS=https://gateway-console.example.com
   ```
3. Khởi tạo lại container:
   ```bash
   docker compose up -d --force-recreate
   ```

Ví dụ cấu hình Nginx:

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

        # Bắt buộc cho WebSocket /ws/live
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }
}
```

---

## Tích hợp Audit Log của LiteLLM

`AuditLogTailer` đọc liên tục các dòng mới trong `${GATEWAY_WORKSPACE_DIR}/logs/audit.log` (chỉ seek phần đuôi file khi khởi động nên không bị treo dù file log nặng nhiều GB) theo định dạng JSON Lines:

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

> **Mẹo:** Nếu log thành công chưa có trường `decode_tok_s`, collector sẽ tự động tính bù từ `completion_tokens / latency_ms` và kết hợp thêm với counter Prometheus trực tiếp từ vLLM. Các log định dạng cũ chỉ có trường `model` cũng vẫn được hỗ trợ bình thường.

---

## Chạy phát triển cục bộ (Local Dev)

Bạn có thể chạy tách rời Backend và Frontend không cần rebuild Docker:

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

Vite dev server chạy mặc định tại `http://127.0.0.1:5175` và đã được cho phép sẵn trong `CORS_ORIGINS` mặc định.

---

## Cấu trúc thư mục

```text
llm-gateway-console/
├── backend/
│   ├── main.py              # FastAPI endpoints, WebSocket hub, serve SPA
│   ├── collector.py         # Thu thập Docker/GPU/vLLM & AuditLogTailer
│   ├── live_state.py        # Tạo snapshot Live Map Sankey & broadcast
│   ├── litellm_sync.py      # Tự động phát hiện & đồng bộ litellm_config.yaml
│   ├── benchmark_runner.py  # Trình chạy benchmark độ trễ / tốc độ
│   ├── db.py                # Khởi tạo schema SQLite & WAL helpers
│   ├── security.py          # Phiên đăng nhập, CSRF, RBAC, CSP, rate limit
│   ├── config.py            # Đọc biến môi trường & quản lý secret
│   └── requirements.txt
├── frontend/
│   ├── public/              # Bộ favicon SVG/ICO/PNG & web manifest
│   ├── src/
│   │   ├── api/client.ts    # REST & WebSocket client có tự động gắn CSRF
│   │   ├── components/      # Sidebar, BrandMark, Portal, CommandPalette, Sparkline, ...
│   │   ├── pages/           # 16 trang giao diện quản trị
│   │   ├── i18n.tsx         # Bộ từ điển VI / EN & Dark/Light theme context
│   │   ├── types.ts         # Định nghĩa kiểu dữ liệu telemetry & API
│   │   └── App.tsx
│   └── package.json
├── examples/
│   └── litellm_config.example.yaml  # Mẫu cấu hình vLLM + Ollama + OpenAI + Anthropic
├── workspace/               # Thư mục runtime mặc định mount vào /workspace
├── docs/
│   ├── screenshots/         # Ảnh chụp giao diện minh họa
│   ├── demo.gif             # GIF demo tổng quan đầu trang README
│   └── demo.mp4             # Video demo độ phân giải cao
├── .github/workflows/ci.yml # CI kiểm tra frontend build, backend smoke test & compose
├── docker-compose.yml       # Cấu hình chạy độc lập mặc định
├── docker-compose.external-network.yml  # Overlay nối external Docker network
├── docker-compose.gpu.yml   # Overlay bật NVIDIA GPU telemetry
├── Dockerfile
├── .env.example
├── CONTRIBUTING.md
├── SECURITY.md
├── README.md                # Tài liệu tiếng Việt (mặc định)
├── README.en.md             # Tài liệu tiếng Anh
├── LICENSE
└── DESIGN.md
```

---

## Lưu ý bảo mật

- **Tuyệt đối không commit `.env`, `./data/` hoặc file runtime trong `./workspace/`**: Cơ sở dữ liệu SQLite, các file secret tự sinh (`.session_secret`, `.ingest_secret`) và `.bootstrap_credentials` nằm trong `./data/`.
- **Quyền truy cập Docker Socket**: Việc mount `/var/run/docker.sock` giúp tự động đọc `--max-num-seqs`/GPU và bật/tắt container từ trang quản trị. Xem thêm hướng dẫn trong [SECURITY.md](SECURITY.md).

---

## Đóng góp & Giấy phép

Mọi đóng góp, báo lỗi (Issue) và Pull Request đều được hoan nghênh! Xem [CONTRIBUTING.md](CONTRIBUTING.md) trước khi mở PR.

Phát hành theo giấy phép [MIT License](LICENSE).
