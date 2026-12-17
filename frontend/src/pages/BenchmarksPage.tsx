import React, { useEffect, useMemo, useState } from "react";
import { Play, Trash2 } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { apiFetch } from "../api/client";
import { OdometerNumber } from "../components/OdometerNumber";
import { TableSkeleton } from "../components/Skeleton";
import { StatusBadge } from "../components/StatusBadge";
import { ThemeMode, useI18n } from "../i18n";
import { AuthUser, BenchmarkRecord, UpstreamRecord } from "../types";

function extractBenchmarkError(b: BenchmarkRecord): string | null {
  if (!b.error_count && b.status !== "failed") return null;
  const errRow = (b.results || []).find((r) => !r.ok && r.error);
  if (!errRow) return null;
  let detail = errRow.error || "";
  try {
    const parsed = JSON.parse(detail);
    if (parsed?.error?.message) {
      detail = String(parsed.error.message);
    } else if (parsed?.detail) {
      detail = String(parsed.detail);
    }
  } catch {
    // keep raw text snippet
  }
  const trimmed = detail.replace(/\s+/g, " ").trim().slice(0, 140);
  return `HTTP ${errRow.status_code}: ${trimmed}`;
}

export const BenchmarksPage: React.FC<{ user: AuthUser; theme: ThemeMode }> = ({ user, theme }) => {
  const { t } = useI18n();
  const [benchmarks, setBenchmarks] = useState<BenchmarkRecord[]>([]);
  const [upstreams, setUpstreams] = useState<UpstreamRecord[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [modelName, setModelName] = useState("");
  const [concurrency, setConcurrency] = useState(2);
  const [numRequests, setNumRequests] = useState(4);
  const [maxTokens, setMaxTokens] = useState(64);
  const [running, setRunning] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const canEdit = user.role === "admin" || user.role === "operator";
  const isDark = theme === "dark";

  const modelOptions = useMemo(() => {
    const byName = new Map<string, { name: string; mode: string; status: string }>();
    for (const u of upstreams) {
      if (!u.enabled) continue;
      const prev = byName.get(u.model_name);
      const isHealthy = (u.machine_status || "").toLowerCase() === "healthy";
      if (!prev || (isHealthy && prev.status.toLowerCase() !== "healthy")) {
        byName.set(u.model_name, {
          name: u.model_name,
          mode: u.mode || "chat",
          status: u.machine_status || "Unknown",
        });
      }
    }
    return Array.from(byName.values()).sort((a, b) => {
      const aChat = a.mode === "chat" ? 0 : 1;
      const bChat = b.mode === "chat" ? 0 : 1;
      if (aChat !== bChat) return aChat - bChat;
      const aHealthy = a.status.toLowerCase() === "healthy" ? 0 : 1;
      const bHealthy = b.status.toLowerCase() === "healthy" ? 0 : 1;
      if (aHealthy !== bHealthy) return aHealthy - bHealthy;
      return a.name.localeCompare(b.name);
    });
  }, [upstreams]);

  const load = async () => {
    const res = await apiFetch<{ benchmarks: BenchmarkRecord[] }>("/api/benchmarks");
    setBenchmarks(res.benchmarks);
    setLoaded(true);
  };

  useEffect(() => {
    load().catch(() => setLoaded(true));
    apiFetch<{ upstreams: UpstreamRecord[] }>("/api/upstreams")
      .then((res) => {
        setUpstreams(res.upstreams);
        const enabled = res.upstreams.filter((u) => u.enabled);
        const preferred =
          enabled.find((u) => u.mode === "chat" && (u.machine_status || "").toLowerCase() === "healthy") ||
          enabled.find((u) => u.mode === "chat") ||
          enabled[0];
        if (preferred) {
          setModelName((prev) => prev || preferred.model_name);
        }
      })
      .catch(() => {
        apiFetch<{ models?: string[] }>("/api/connect/info")
          .then((res) => {
            if (res.models?.length) {
              setModelName((prev) => prev || res.models![0]);
            }
          })
          .catch(() => {});
      });
    const timer = setInterval(() => load().catch(() => {}), 3000);
    return () => clearInterval(timer);
  }, []);

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setRunning(true);
    try {
      await apiFetch("/api/benchmarks/run", {
        method: "POST",
        body: JSON.stringify({
          name: `${modelName} (c=${concurrency})`,
          target_type: "litellm",
          model_name: modelName,
          prompt_tokens: 64,
          max_tokens: maxTokens,
          concurrency,
          num_requests: numRequests,
        }),
      });
      await load();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Failed to start benchmark");
    } finally {
      setRunning(false);
    }
  };

  const chartData = benchmarks
    .filter((b) => b.status === "completed")
    .slice(0, 8)
    .reverse()
    .map((b) => ({
      name: b.name.slice(0, 22),
      decode_tok_s: b.avg_decode_tok_s || 0,
      ttft_ms: b.avg_ttft_ms || 0,
    }));

  const latestCompleted = benchmarks.find((b) => b.status === "completed");

  if (!loaded) return <TableSkeleton rows={5} />;

  return (
    <div className="space-y-5 cascade-in">
      <div>
        <h1 className="text-[clamp(1.375rem,2vw,1.625rem)] font-semibold text-[#111111] dark:text-[#F5F5F4] tracking-[-0.03em] leading-[1.15]">
          {t("benchTitle")}
        </h1>
        <p className="text-[13px] text-[#575753] dark:text-[#A1A1AA] mt-1 max-w-[65ch]">
          {t("benchSubtitle")}
        </p>
      </div>

      {canEdit && (
        <form onSubmit={handleRun} className="surface-card p-5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5 items-end text-[12px]">
            <div className="sm:col-span-2">
              <label
                htmlFor="bench-model-select"
                className="block font-medium text-[#575753] dark:text-[#A1A1AA] mb-1"
              >
                {t("model")}
              </label>
              {modelOptions.length > 0 ? (
                <select
                  id="bench-model-select"
                  value={modelName}
                  onChange={(e) => setModelName(e.target.value)}
                  required
                  className="input-field font-mono"
                >
                  {modelOptions.map((opt) => (
                    <option key={opt.name} value={opt.name}>
                      {opt.name} ({opt.mode} · {opt.status})
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id="bench-model-select"
                  value={modelName}
                  onChange={(e) => setModelName(e.target.value)}
                  required
                  placeholder="model-name"
                  className="input-field font-mono"
                />
              )}
            </div>
            <div>
              <label
                htmlFor="bench-concurrency"
                className="block font-medium text-[#575753] dark:text-[#A1A1AA] mb-1"
              >
                Concurrency
              </label>
              <input
                id="bench-concurrency"
                type="number"
                min={1}
                max={16}
                value={concurrency}
                onChange={(e) => setConcurrency(Number(e.target.value))}
                className="input-field font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-[#575753] dark:text-[#A1A1AA] mb-1">Reqs / Max Tok</label>
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={numRequests}
                  onChange={(e) => setNumRequests(Number(e.target.value))}
                  aria-label="Number of requests"
                  className="input-field px-2 font-mono"
                />
                <input
                  type="number"
                  min={8}
                  max={2048}
                  value={maxTokens}
                  onChange={(e) => setMaxTokens(Number(e.target.value))}
                  aria-label="Max tokens"
                  className="input-field px-2 font-mono"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={running || !modelName}
              className="btn-primary px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-[12.5px]"
            >
              <Play className="w-3.5 h-3.5" strokeWidth={1.6} />
              {running ? "..." : t("runBenchmark")}
            </button>
          </div>
          {submitError && (
            <div className="p-2.5 rounded-lg bg-[#FFF1F2] dark:bg-rose-500/10 border border-[#FECDD3] dark:border-rose-500/25 text-[12px] text-[#BE123C] dark:text-rose-300">
              {submitError}
            </div>
          )}
        </form>
      )}

      {/* Asymmetric 7 + 5 Bento */}
      {chartData.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 surface-card p-5">
            <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[#111111] dark:text-[#F5F5F4] mb-4">
              {t("decodeComparison")}
            </h2>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid
                    vertical={false}
                    stroke={isDark ? "rgba(255,255,255,0.06)" : "#EFEFEA"}
                  />
                  <XAxis
                    dataKey="name"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: isDark ? "#71717A" : "#8A8A84", fontFamily: "Geist Mono" }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    width={40}
                    tick={{ fontSize: 11, fill: isDark ? "#71717A" : "#8A8A84", fontFamily: "Geist Mono" }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isDark ? "#161619" : "#111111",
                      borderColor: isDark ? "rgba(255,255,255,0.1)" : "#111111",
                      color: "#F5F5F4",
                      borderRadius: "0.5rem",
                      fontSize: "12px",
                      fontFamily: "Geist Mono",
                    }}
                    itemStyle={{ color: "#F5F5F4" }}
                    labelStyle={{ color: "#A1A1AA" }}
                  />
                  <Bar
                    dataKey="decode_tok_s"
                    fill={isDark ? "#2DD4BF" : "#0D9488"}
                    radius={[3, 3, 0, 0]}
                    name="Decode tok/s"
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-5 surface-card overflow-hidden flex flex-col justify-between">
            <div className="p-5 space-y-1">
              <div className="text-[10.5px] font-medium uppercase tracking-[0.08em] text-[#8A8A84] dark:text-[#6E6E77]">
                Latest Run
              </div>
              <div className="text-[15px] font-semibold text-[#111111] dark:text-[#F5F5F4]">
                {latestCompleted?.name}
              </div>
            </div>
            <div className="grid grid-cols-2 divide-x divide-[#EAEAE6] dark:divide-white/[0.06] border-t border-[#EAEAE6] dark:border-white/[0.06]">
              <div className="p-5">
                <div className="text-[11px] text-[#8A8A84] dark:text-[#6E6E77]">Avg Decode</div>
                <OdometerNumber
                  value={`${latestCompleted?.avg_decode_tok_s ?? 0} tok/s`}
                  className="text-[20px] font-semibold text-[#0D9488] dark:text-[#2DD4BF] mt-1"
                />
              </div>
              <div className="p-5">
                <div className="text-[11px] text-[#8A8A84] dark:text-[#6E6E77]">Avg TTFT</div>
                <OdometerNumber
                  value={`${latestCompleted?.avg_ttft_ms ?? 0} ms`}
                  className="text-[20px] font-semibold text-[#111111] dark:text-[#F5F5F4] mt-1"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="surface-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12px] min-w-[680px]">
            <thead className="table-head">
              <tr>
                <th className="px-5 py-2.5 font-medium">Run</th>
                <th className="px-4 py-2.5 font-medium">{t("status")}</th>
                <th className="px-4 py-2.5 font-medium">Concurrency</th>
                <th className="px-4 py-2.5 font-medium">Avg TTFT</th>
                <th className="px-4 py-2.5 font-medium">Decode</th>
                <th className="px-4 py-2.5 font-medium">Aggregate</th>
                <th className="px-4 py-2.5 font-medium">OK / Err</th>
                {canEdit && <th className="px-5 py-2.5 font-medium text-right">{t("actions")}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAEAE6] dark:divide-white/[0.06] font-mono tabular-nums">
              {benchmarks.map((b) => {
                const errText = extractBenchmarkError(b);
                return (
                  <tr key={b.id} className="hover:bg-[#FAFAFA] dark:hover:bg-white/[0.02] transition-colors">
                    <td className="px-5 py-3 font-sans max-w-[320px]">
                      <div className="font-medium text-[#111111] dark:text-[#F5F5F4] truncate">{b.name}</div>
                      <div className="text-[11px] font-mono text-[#8A8A84] dark:text-[#6E6E77]">
                        {b.started_at.slice(0, 19).replace("T", " ")}
                      </div>
                      {errText && (
                        <div className="mt-1 text-[11px] font-mono text-[#BE123C] dark:text-rose-300 break-words">
                          {errText}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 font-sans">
                      <StatusBadge status={b.status} />
                    </td>
                    <td className="px-4 py-3">
                      {b.concurrency} ({b.num_requests} req)
                    </td>
                    <td className="px-4 py-3">{b.avg_ttft_ms ?? "--"} ms</td>
                    <td className="px-4 py-3 font-semibold text-[#0D9488] dark:text-[#2DD4BF]">
                      {b.avg_decode_tok_s ?? "--"} tok/s
                    </td>
                    <td className="px-4 py-3">{b.agg_tok_s ?? "--"} tok/s</td>
                    <td className="px-4 py-3">
                      {b.success_count} / {b.error_count}
                    </td>
                    {canEdit && (
                      <td className="px-5 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => apiFetch(`/api/benchmarks/${b.id}`, { method: "DELETE" }).then(load)}
                          className="p-1.5 text-[#8A8A84] hover:text-[#E11D48] transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" strokeWidth={1.6} />
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
