# Contributing to LLM Gateway Console

Thank you for your interest in contributing to **LLM Gateway Console**!

## Development Setup

### Backend (FastAPI + SQLite)
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --host 127.0.0.1 --port 8060
```

### Frontend (React + TypeScript + Vite)
```bash
cd frontend
npm install
npm run dev
```

By default, Vite proxies `/api` and `/ws` to `http://127.0.0.1:8060`. Override the backend target with `VITE_API_PROXY_TARGET`.

## Before Opening a Pull Request

1. **No secrets or private infrastructure:** Never commit `.env`, `./data/`, `workspace/` runtime files, API keys, host IPs, or internal cluster names.
2. **Keep security invariants intact:**
   - Maintain strict CSP (`default-src 'self'`) — no external CDNs, fonts, or inline scripts.
   - Do not use `dangerouslySetInnerHTML`, `innerHTML`, `localStorage`, or `sessionStorage`.
   - Use parameterized SQLite queries and `os.environ/...` references for upstream keys.
3. **Verify your changes:**
   - `python3 -m py_compile backend/*.py`
   - `cd frontend && npm run build`
   - `docker compose config -q`
4. **Update both READMEs** (`README.md` and `README.en.md`) if you change environment variables, deployment flows, or user-facing features.
5. Keep PRs focused with clear commit messages (Conventional Commits preferred: `feat:`, `fix:`, `docs:`, `chore:`).
