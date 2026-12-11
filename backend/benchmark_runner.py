import asyncio
import json
import logging
import time
from typing import Any, Dict, List

import httpx

from collector import _inspect_docker_containers, resolve_machine_urls
from config import LITELLM_API_BASE, get_litellm_master_key
from db import db_session, utc_now_iso

logger = logging.getLogger("gateway-console.benchmark")


async def _single_stream_call(
    client: httpx.AsyncClient,
    endpoint_url: str,
    api_key: str,
    model_name: str,
    prompt_tokens: int,
    max_tokens: int,
) -> Dict[str, Any]:
    prompt_text = "Summarize the key operational status of an inference router cluster. " * max(1, prompt_tokens // 14)
    headers = {"Content-Type": "application/json"}
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"

    payload = {
        "model": model_name,
        "messages": [{"role": "user", "content": prompt_text}],
        "max_tokens": max_tokens,
        "temperature": 0.2,
        "stream": True,
        "stream_options": {"include_usage": True},
    }

    t_start = time.perf_counter()
    t_first = None
    chunks_count = 0
    completion_tokens = 0
    try:
        async with client.stream("POST", endpoint_url, json=payload, headers=headers, timeout=90.0) as resp:
            if resp.status_code >= 400:
                body = (await resp.aread()).decode("utf-8", errors="ignore")[:300]
                return {
                    "ok": False,
                    "status_code": resp.status_code,
                    "latency_ms": round((time.perf_counter() - t_start) * 1000, 1),
                    "ttft_ms": None,
                    "decode_tok_s": None,
                    "completion_tokens": 0,
                    "error": body,
                }
            async for line in resp.aiter_lines():
                if not line or not line.startswith("data:"):
                    continue
                raw = line[5:].strip()
                if raw == "[DONE]":
                    break
                try:
                    obj = json.loads(raw)
                except Exception:
                    continue
                if t_first is None and (obj.get("choices") or []):
                    delta = obj["choices"][0].get("delta") or {}
                    if delta.get("content") or delta.get("reasoning_content") or delta.get("reasoning"):
                        t_first = time.perf_counter()
                if obj.get("choices"):
                    chunks_count += 1
                usage = obj.get("usage")
                if isinstance(usage, dict) and usage.get("completion_tokens"):
                    completion_tokens = int(usage["completion_tokens"])
    except Exception as exc:
        return {
            "ok": False,
            "status_code": 500,
            "latency_ms": round((time.perf_counter() - t_start) * 1000, 1),
            "ttft_ms": None,
            "decode_tok_s": None,
            "completion_tokens": 0,
            "error": str(exc)[:300],
        }

    t_end = time.perf_counter()
    total_ms = round((t_end - t_start) * 1000, 1)
    ttft_ms = round(((t_first or t_end) - t_start) * 1000, 1)
    tokens_out = completion_tokens or max(1, chunks_count)
    decode_sec = max(0.02, t_end - (t_first or t_start))
    decode_tok_s = round(tokens_out / decode_sec, 1)

    return {
        "ok": True,
        "status_code": 200,
        "latency_ms": total_ms,
        "ttft_ms": ttft_ms,
        "decode_tok_s": decode_tok_s,
        "completion_tokens": tokens_out,
        "error": None,
    }


async def run_benchmark_job(benchmark_id: int) -> None:
    with db_session() as conn:
        row = conn.execute("SELECT * FROM benchmarks WHERE id = ?", (benchmark_id,)).fetchone()
        if not row:
            return
        bench = dict(row)
        conn.execute("UPDATE benchmarks SET status = 'running' WHERE id = ?", (benchmark_id,))

    endpoint_url = f"{LITELLM_API_BASE}/v1/chat/completions"
    api_key = get_litellm_master_key()

    if bench["target_type"] == "machine" and bench.get("machine_id"):
        with db_session() as conn:
            m = conn.execute("SELECT * FROM machines WHERE id = ?", (bench["machine_id"],)).fetchone()
        if m:
            docker_map = await asyncio.to_thread(_inspect_docker_containers)
            base_url, _, _ = resolve_machine_urls(dict(m), docker_map)
            endpoint_url = f"{base_url.rstrip('/')}/v1/chat/completions"
            api_key = "EMPTY"

    sem = asyncio.Semaphore(max(1, min(16, int(bench["concurrency"]))))
    total_reqs = max(1, min(50, int(bench["num_requests"])))

    async with httpx.AsyncClient() as client:
        async def _worker():
            async with sem:
                return await _single_stream_call(
                    client,
                    endpoint_url,
                    api_key,
                    bench["model_name"],
                    int(bench["prompt_tokens"]),
                    int(bench["max_tokens"]),
                )

        t_wall_start = time.perf_counter()
        results: List[Dict[str, Any]] = await asyncio.gather(*[_worker() for _ in range(total_reqs)])
        wall_sec = max(0.05, time.perf_counter() - t_wall_start)

    ok_res = [r for r in results if r["ok"]]
    err_res = [r for r in results if not r["ok"]]

    ttfts = sorted(r["ttft_ms"] for r in ok_res if r["ttft_ms"] is not None)
    latencies = [r["latency_ms"] for r in ok_res]
    toks = [r["decode_tok_s"] for r in ok_res if r["decode_tok_s"] is not None]
    total_comp_tokens = sum(r["completion_tokens"] for r in ok_res)

    avg_ttft = round(sum(ttfts) / len(ttfts), 1) if ttfts else None
    p95_ttft = round(ttfts[min(len(ttfts) - 1, int(0.95 * len(ttfts)))], 1) if ttfts else None
    avg_tok_s = round(sum(toks) / len(toks), 1) if toks else None
    agg_tok_s = round(total_comp_tokens / wall_sec, 1) if total_comp_tokens > 0 else 0.0
    avg_lat = round(sum(latencies) / len(latencies), 1) if latencies else None
    final_status = "completed" if ok_res else "failed"

    with db_session() as conn:
        conn.execute(
            """
            UPDATE benchmarks
            SET status = ?, finished_at = ?, avg_ttft_ms = ?, p95_ttft_ms = ?,
                avg_decode_tok_s = ?, agg_tok_s = ?, avg_latency_ms = ?,
                success_count = ?, error_count = ?, results_json = ?
            WHERE id = ?
            """,
            (
                final_status,
                utc_now_iso(),
                avg_ttft,
                p95_ttft,
                avg_tok_s,
                agg_tok_s,
                avg_lat,
                len(ok_res),
                len(err_res),
                json.dumps(results, ensure_ascii=False),
                benchmark_id,
            ),
        )
