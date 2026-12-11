import React, { useEffect, useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { apiFetch } from "../api/client";
import { ArcGauge } from "../components/ArcGauge";
import { OdometerNumber } from "../components/OdometerNumber";
import { CardSkeleton, KpiStripSkeleton } from "../components/Skeleton";
import { StatusBadge } from "../components/StatusBadge";
import { ThemeMode, useI18n } from "../i18n";

interface PerfData {
  range: string;
  summary: {
    total_calls: number;
    p50_latency_ms: number;
    p95_latency_ms: number;
    p99_latency_ms: number;
    avg_ttft_ms: number;
    avg_decode_tok_s: number;
  };
  series: { time: string; avg_latency_ms: number; avg_decode_tok_s: number; calls: number; errors: number }[];
  by_model: { model: string; calls: number; error_rate: number; p50_ms: number; p95_ms: number; avg_ttft_ms: number; avg_decode_tok_s: number }[];
  by_machine: { machine: string; calls: number; p50_ms: number; p95_ms: number; avg_decode_tok_s: number; kv_cache_pct: number; status: string }[];
}

export const PerformancePage: React.FC<{ theme: ThemeMode }> = ({ theme }) => {
  const { t } = useI18n();
  const [range, setRange] = useState<"15m" | "1h" | "6h" | "24h">("1h");
  const [metricTab, setMetricTab] = useState<"avg_latency_ms" | "avg_decode_tok_s" | "calls">("avg_latency_ms");
  const [data, setData] = useState<PerfData | null>(null);

  useEffect(() => {
    apiFetch<PerfData>(`/api/performance?range=${range}`).then(setData).catch(() => {});
  }, [range]);

  const s = data?.summary;
  const isDark = theme === "dark";

  if (!data) {
    return (
      <div className="space-y-4">
        <KpiStripSkeleton count={5} />
        <CardSkeleton heightClass="h-64" />
      </div>
    );
  }

  return (
    <div className="space-y-4 cascade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[clamp(1.1875rem,1.5vw,1.375rem)] font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
            {t("perfTitle")}
          </h1>
          <p className="text-[13px] text-zinc-500 dark:text-zinc-400">{t("perfSubtitle")}</p>
        </div>
        <div className="inline-flex rounded-lg bg-white dark:bg-[#151821] border border-zinc-200 dark:border-[#252A38] p-0.5">
          {(["15m", "1h", "6h", "24h"] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`px-3 py-1.5 sm:py-1 text-xs font-mono font-medium rounded-md ${
                range === r ? "bg-brand text-white" : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {[
          { label: t("totalCalls"), val: s?.total_calls ?? 0 },
          { label: t("p50Latency"), val: `${s?.p50_latency_ms ?? 0} ms` },
          { label: t("p95Latency"), val: `${s?.p95_latency_ms ?? 0} ms` },
          { label: t("avgTtft"), val: `${s?.avg_ttft_ms ?? 0} ms` },
          { label: t("avgDecode"), val: `${s?.avg_decode_tok_s ?? 0} tok/s` },
        ].map((c) => (
          <div key={c.label} className="bg-white dark:bg-[#151821] rounded-2xl border border-zinc-200 dark:border-[#252A38] p-3.5">
            <div className="text-xs text-zinc-500 dark:text-zinc-400">{c.label}</div>
            <OdometerNumber value={c.val} className="text-xl font-semibold text-zinc-900 dark:text-zinc-100 mt-1" />
          </div>
        ))}
      </div>

      {/* Asymmetric 7 + 5 Bento: Morphing Trend Chart + KV Cache Pressure */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 bg-white dark:bg-[#151821] rounded-2xl border border-zinc-200 dark:border-[#252A38] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {metricTab === "avg_latency_ms" ? `${t("latency")} (ms)` : metricTab === "avg_decode_tok_s" ? `${t("decodeSpeed")} (tok/s)` : t("calls")}
            </h3>
            <div className="inline-flex rounded-lg bg-[#F1F3F6] dark:bg-[#1C202B] p-0.5 text-xs">
              {[
                { id: "avg_latency_ms" as const, label: t("latency") },
                { id: "avg_decode_tok_s" as const, label: "tok/s" },
                { id: "calls" as const, label: t("calls") },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setMetricTab(tab.id)}
                  className={`px-2.5 py-1 rounded-md font-medium ${
                    metricTab === tab.id ? "bg-white dark:bg-[#151821] text-brand dark:text-[#8C98F8] shadow-sm" : "text-zinc-500"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.series}>
                <CartesianGrid strokeDasharray="3 3" stroke={isDark ? "#252A38" : "#E4E4E7"} />
                <XAxis dataKey="time" tick={{ fontSize: 11, fill: isDark ? "#A1A1AA" : "#71717A" }} />
                <YAxis tick={{ fontSize: 11, fill: isDark ? "#A1A1AA" : "#71717A" }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: isDark ? "#14161B" : "#FFFFFF",
                    borderColor: isDark ? "#2E3444" : "#E4E4E7",
                    borderRadius: "0.75rem",
                    fontSize: "12px",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey={metricTab}
                  stroke={metricTab === "avg_decode_tok_s" ? "#16A34A" : "#4E5BD6"}
                  fill={metricTab === "avg_decode_tok_s" ? "#16A34A" : "#4E5BD6"}
                  fillOpacity={0.15}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-[#151821] rounded-2xl border border-zinc-200 dark:border-[#252A38] p-4 space-y-3">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{t("kvCachePressure")}</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {data.by_machine.slice(0, 4).map((m) => (
              <div key={m.machine} className="p-3 rounded-xl bg-[#F7F8FA] dark:bg-[#1C202B] border border-zinc-200/80 dark:border-[#2A3042] flex flex-col items-center">
                <ArcGauge percent={m.kv_cache_pct} label={m.machine} sublabel={`P95: ${m.p95_ms} ms`} size={96} />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 6 + 6 Breakdown Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-[#151821] rounded-2xl border border-zinc-200 dark:border-[#252A38] overflow-hidden">
          <div className="px-4 py-3 border-b border-zinc-100 dark:border-[#252A38] text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            {t("byModel")}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F1F3F6] dark:bg-[#1C202B] text-zinc-500 uppercase">
                <tr>
                  <th className="px-4 py-2.5">{t("model")}</th>
                  <th className="px-4 py-2.5">{t("calls")}</th>
                  <th className="px-4 py-2.5">P50</th>
                  <th className="px-4 py-2.5">P95</th>
                  <th className="px-4 py-2.5">Err %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-[#252A38] font-mono tabular-nums">
                {data.by_model.map((r) => (
                  <tr key={r.model}>
                    <td className="px-4 py-2.5 font-sans font-medium text-zinc-900 dark:text-zinc-100">{r.model}</td>
                    <td className="px-4 py-2.5">{r.calls}</td>
                    <td className="px-4 py-2.5">{r.p50_ms} ms</td>
                    <td className="px-4 py-2.5">{r.p95_ms} ms</td>
                    <td className="px-4 py-2.5">{r.error_rate}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white dark:bg-[#151821] rounded-2xl border border-zinc-200 dark:border-[#252A38] overflow-hidden">
          <div className="px-4 py-3 border-b border-zinc-100 dark:border-[#252A38] text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            {t("byMachine")}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F1F3F6] dark:bg-[#1C202B] text-zinc-500 uppercase">
                <tr>
                  <th className="px-4 py-2.5">{t("machine")}</th>
                  <th className="px-4 py-2.5">{t("status")}</th>
                  <th className="px-4 py-2.5">{t("calls")}</th>
                  <th className="px-4 py-2.5">P95</th>
                  <th className="px-4 py-2.5">KV Cache</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-[#252A38] font-mono tabular-nums">
                {data.by_machine.map((r) => (
                  <tr key={r.machine}>
                    <td className="px-4 py-2.5 font-sans font-medium text-zinc-900 dark:text-zinc-100">{r.machine}</td>
                    <td className="px-4 py-2.5 font-sans"><StatusBadge status={r.status} /></td>
                    <td className="px-4 py-2.5">{r.calls}</td>
                    <td className="px-4 py-2.5">{r.p95_ms} ms</td>
                    <td className="px-4 py-2.5">{r.kv_cache_pct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
