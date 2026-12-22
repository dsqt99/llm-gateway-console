# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in **LLM Gateway Console**, please **do not** open a public issue with exploit details.

Instead, report it privately via GitHub Security Advisories (**Security → Report a vulnerability**) on this repository. Include:
- Affected version / commit SHA
- Steps to reproduce or minimal proof of concept
- Potential impact and any suggested remediation

We will acknowledge receipt and work on a fix promptly.

## Deployment Security Best Practices

- **Reverse Proxy & TLS:** Always place the console behind a trusted reverse proxy (Nginx, Caddy, Cloudflare Tunnel, etc.) with HTTPS enabled, and set `COOKIE_SECURE=true` plus an explicit `GATEWAY_CORS_ORIGINS` allowlist.
- **Bind Address:** Keep `GATEWAY_BIND_HOST=127.0.0.1` unless you explicitly restrict access at the firewall/proxy layer.
- **Admin Credentials & Secrets:** Set a strong `GATEWAY_ADMIN_PASSWORD` and rotate any auto-generated password saved under `./data/.bootstrap_credentials`. Never commit `.env`, `./data/`, or `workspace/`.
- **Upstream API Keys:** Reference provider keys with `os.environ/VAR_NAME` in the UI and `litellm_config.yaml` rather than storing literal keys.
- **Docker Socket:** `/var/run/docker.sock` is mounted for container inspection (`--max-num-seqs`, GPU mapping) and admin `start`/`stop`/`restart` actions. Remove that volume mount from `docker-compose.yml` if you only monitor remote HTTP endpoints.
