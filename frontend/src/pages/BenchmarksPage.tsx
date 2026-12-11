import React, { useEffect, useState } from "react";
import { Play, Trash2 } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { apiFetch } from "../api/client";
import { OdometerNumber } from "../components/OdometerNumber";
import { TableSkeleton } from "../components/Skeleton";
import { StatusBadge } from "../components/StatusBadge";
import { ThemeMode, useI18n } from "../i18n";
import { AuthUser, BenchmarkRecord } from "../types";

export const BenchmarksPage: React.FC<{ user: AuthUser; theme: ThemeMode }> = ({ user, theme }) => {
  const { t } = useI18n();
  const [benchmarks, setBenchmarks] = useState<BenchmarkRecord[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [modelName, setModelName] = useState("");
  const [concurrency, setConcurrency] = useState(2);
  const [numRequests, setNumRequests] = useState(4);
  const [maxTokens, setMaxTokens] = useState(64);
  const [running, setRunning] = useState(false);

  const canEdit = user.role === "admin" || user.role === "operator";
  const isDark = theme === "dark";

  const load = async () => {
    const res = await apiFetch<{ benchmarks: BenchmarkRecord[] }>("/api/benchmarks");
    setBenchmarks(res.benchmarks);
    setLoaded(true);
  };

  useEffect(() => {
    load().catch(() => setLoaded(true));
    apiFetch<{ models?: string[] }>("/api/connect/info")
      .then((res) => {
        if (res.models?.length) {
          setModelName((prev) => prev || res.models![0]);
        }
      })
      .catch(() => {});
    const timer = setInterval(() => load().catch(() => {}), 3000);
    return () => clearInterval(timer);
  }, []);

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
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
    <div className="space-y-4 cascade-in">
      <div>
        <h1 className="text-[clamp(1.1875rem,1.5vw,1.375rem)] font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
          {t("benchTitle")}
        </h1>
        <p className="text-[13px] text-zinc-500 dark:text-zinc-400">{t("benchSubtitle")}</p>
      </div>

      {canEdit && (
        <form onSubmit={handleRun} className="bg-white dark:bg-[#151821] rounded-2xl border border-zinc-200 dark:border-[#252A38] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end text-xs">
          <div className="sm:col-span-2">
            <label className="block font-medium text-zinc-600 dark:text-zinc-400 mb-1">{t("model")}</label>
            <input value={modelName} onChange={(e) => setModelName(e.target.value)} required placeholder="model-name" className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-[#2A3042] bg-white dark:bg-[#1C202B] font-mono" />
          </div>
          <div>
            <label className="block font-medium text-zinc-600 dark:text-zinc-400 mb-1">Concurrency</label>
            <input type="number" min={1} max={16} value={concurrency} onChange={(e) => setConcurrency(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-[#2A3042] bg-white dark:bg-[#1C202B] font-mono" />
          </div>
          <div>
            <label className="block font-medium text-zinc-600 dark:text-zinc-400 mb-1">Reqs / Max Tok</label>
            <div className="grid grid-cols-2 gap-1.5">
              <input type="number" min={1} max={50} value={numRequests} onChange={(e) => setNumRequests(Number(e.target.value))} className="w-full px-2 py-2 rounded-lg border border-zinc-200 dark:border-[#2A3042] bg-white dark:bg-[#1C202B] font-mono" />
              <input type="number" min={8} max={2048} value={maxTokens} onChange={(e) => setMaxTokens(Number(e.target.value))} className="w-full px-2 py-2 rounded-lg border border-zinc-200 dark:border-[#2A3042] bg-white dark:bg-[#1C202B] font-mono" />
            </div>
          </div>
          <button
            type="submit"
            disabled={running}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 rounded-lg bg-brand hover:bg-brand-hover text-white font-medium disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5" />
            {running ? "..." : t("runBenchmark")}
          </button>
        </form>
      )}

      {/* Asymmetric 7 + 5 Bento */}
      {chartData.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 bg-white dark:bg-[#151821] rounded-2xl border border-zinc-200 dark:border-[#252A38] p-4">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-3">{t("decodeComparison")}</h3>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke={isDark ? "#252A38" : "#E4E4E7"} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: isDark ? "#A1A1AA" : "#71717A" }} />
                  <YAxis tick={{ fontSize: 11, fill: isDark ? "#A1A1AA" : "#71717A" }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isDark ? "#14161B" : "#FFFFFF",
                      borderColor: isDark ? "#2E3444" : "#E4E4E7",
                      borderRadius: "0.75rem",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="decode_tok_s" fill="#4E5BD6" name="Decode tok/s" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="lg:col-span-5 bg-white dark:bg-[#151821] rounded-2xl border border-zinc-200 dark:border-[#252A38] p-4 flex flex-col justify-between">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Latest Run</div>
              <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mt-1">{latestCompleted?.name}</div>
            </div>
            <div className="grid grid-cols-2 gap-3 mt-4">
              <div className="p-3 rounded-xl bg-[#F1F3F6] dark:bg-[#1C202B]">
                <div className="text-[11px] text-zinc-500">Avg Decode</div>
                <OdometerNumber value={`${latestCompleted?.avg_decode_tok_s ?? 0} tok/s`} className="text-lg font-semibold text-brand dark:text-[#8C98F8]" />
              </div>
              <div className="p-3 rounded-xl bg-[#F1F3F6] dark:bg-[#1C202B]">
                <div className="text-[11px] text-zinc-500">Avg TTFT</div>
                <OdometerNumber value={`${latestCompleted?.avg_ttft_ms ?? 0} ms`} className="text-lg font-semibold" />
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="bg-white dark:bg-[#151821] rounded-2xl border border-zinc-200 dark:border-[#252A38] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[680px]">
            <thead className="bg-[#F1F3F6] dark:bg-[#1C202B] text-zinc-500 uppercase tracking-[0.06em]">
              <tr>
                <th className="px-4 py-2.5">Run</th>
                <th className="px-4 py-2.5">{t("status")}</th>
                <th className="px-4 py-2.5">Concurrency</th>
                <th className="px-4 py-2.5">Avg TTFT</th>
                <th className="px-4 py-2.5">Decode</th>
                <th className="px-4 py-2.5">Aggregate</th>
                <th className="px-4 py-2.5">OK / Err</th>
                {canEdit && <th className="px-4 py-2.5 text-right">{t("actions")}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-[#252A38] font-mono tabular-nums">
              {benchmarks.map((b) => (
                <tr key={b.id}>
                  <td className="px-4 py-2.5 font-sans">
                    <div className="font-medium text-zinc-900 dark:text-zinc-100">{b.name}</div>
                    <div className="text-[11px] font-mono text-zinc-400">{b.started_at.slice(0, 19).replace("T", " ")}</div>
                  </td>
                  <td className="px-4 py-2.5 font-sans"><StatusBadge status={b.status} /></td>
                  <td className="px-4 py-2.5">{b.concurrency} ({b.num_requests} req)</td>
                  <td className="px-4 py-2.5">{b.avg_ttft_ms ?? "--"} ms</td>
                  <td className="px-4 py-2.5 font-semibold text-brand dark:text-[#8C98F8]">{b.avg_decode_tok_s ?? "--"} tok/s</td>
                  <td className="px-4 py-2.5">{b.agg_tok_s ?? "--"} tok/s</td>
                  <td className="px-4 py-2.5">{b.success_count} / {b.error_count}</td>
                  {canEdit && (
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => apiFetch(`/api/benchmarks/${b.id}`, { method: "DELETE" }).then(load)}
                        className="p-1.5 text-zinc-400 hover:text-[#E11D48]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
