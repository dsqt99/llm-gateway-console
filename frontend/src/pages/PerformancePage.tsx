import React, { useEffect, useId, useState } from "react";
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
  const gradId = useId();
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
      <div className="space-y-5">
        <KpiStripSkeleton count={5} />
        <CardSkeleton heightClass="h-64" />
      </div>
    );
  }

  const areaStroke =
    metricTab === "avg_decode_tok_s" ? "#10B981" : isDark ? "#F5F5F4" : "#111111";

  const fewMachines = data.by_machine.length <= 2;

  return (
    <div className="space-y-5 cascade-in">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[clamp(1.375rem,2vw,1.625rem)] font-semibold text-[#111111] dark:text-[#F5F5F4] tracking-[-0.03em] leading-[1.15]">
            {t("perfTitle")}
          </h1>
          <p className="text-[13px] text-[#575753] dark:text-[#A1A1AA] mt-1 max-w-[65ch]">
            {t("perfSubtitle")}
          </p>
        </div>

        <div className="inline-flex rounded-lg bg-[#F5F5F3] dark:bg-[#161619] border border-[#EAEAE6] dark:border-white/[0.06] p-0.5">
          {(["15m", "1h", "6h", "24h"] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`px-3 py-1.5 sm:py-1 text-[12px] font-mono font-medium rounded-md transition-colors ${
                range === r
                  ? "bg-[#111111] text-white dark:bg-[#F5F5F4] dark:text-[#0A0A0B]"
                  : "text-[#575753] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-white"
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {/* Unified 5-Cell Hairline KPI Strip */}
      <div className="surface-card grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-[#EAEAE6] dark:divide-white/[0.06] overflow-hidden">
        {[
          { label: t("totalCalls"), val: (s?.total_calls ?? 0).toLocaleString() },
          { label: t("p50Latency"), val: `${s?.p50_latency_ms ?? 0}`, unit: "ms" },
          { label: t("p95Latency"), val: `${s?.p95_latency_ms ?? 0}`, unit: "ms" },
          { label: t("avgTtft"), val: `${s?.avg_ttft_ms ?? 0}`, unit: "ms" },
          { label: t("avgDecode"), val: `${s?.avg_decode_tok_s ?? 0}`, unit: "tok/s" },
        ].map((c) => (
          <div key={c.label} className="p-4 space-y-1.5">
            <div className="text-[11px] font-medium text-[#8A8A84] dark:text-[#71717A]">{c.label}</div>
            <div className="flex items-baseline gap-1">
              <OdometerNumber
                value={c.val}
                className="text-[22px] sm:text-[24px] font-medium tracking-[-0.03em] text-[#111111] dark:text-[#F5F5F4] leading-none"
              />
              {c.unit && <span className="font-mono text-[11px] text-[#8A8A84] dark:text-[#71717A]">{c.unit}</span>}
            </div>
          </div>
        ))}
      </div>

      {/* Asymmetric 7 + 5 Bento */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 surface-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[#111111] dark:text-[#F5F5F4]">
              {metricTab === "avg_latency_ms"
                ? `${t("latency")} (ms)`
                : metricTab === "avg_decode_tok_s"
                ? `${t("decodeSpeed")} (tok/s)`
                : t("calls")}
            </h2>
            <div className="inline-flex rounded-lg bg-[#F5F5F3] dark:bg-[#161619] p-0.5 border border-[#EAEAE6] dark:border-white/[0.06] text-[12px]">
              {[
                { id: "avg_latency_ms" as const, label: t("latency") },
                { id: "avg_decode_tok_s" as const, label: "tok/s" },
                { id: "calls" as const, label: t("calls") },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setMetricTab(tab.id)}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                    metricTab === tab.id
                      ? "bg-white dark:bg-[#222226] text-[#111111] dark:text-[#F5F5F4] shadow-sm"
                      : "text-[#787774] dark:text-[#8E8E95] hover:text-[#111111] dark:hover:text-white"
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
                <defs>
                  <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={areaStroke} stopOpacity={isDark ? 0.16 : 0.12} />
                    <stop offset="100%" stopColor={areaStroke} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  vertical={false}
                  stroke={isDark ? "rgba(255,255,255,0.06)" : "#EFEFEA"}
                />
                <XAxis
                  dataKey="time"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: isDark ? "#71717A" : "#8A8A84", fontFamily: "Geist Mono" }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  width={42}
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
                <Area
                  type="monotone"
                  dataKey={metricTab}
                  stroke={areaStroke}
                  fill={`url(#${gradId})`}
                  strokeWidth={1.75}
                  activeDot={{ r: 3.5, strokeWidth: 0, fill: areaStroke }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 surface-card overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b border-[#EAEAE6] dark:border-white/[0.06] flex items-center justify-between">
            <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[#111111] dark:text-[#F5F5F4]">
              {t("kvCachePressure")}
            </h2>
            <span className="text-[11px] font-mono text-[#8A8A84] dark:text-[#6E6E77]">
              {data.by_machine.length} {t("machine").toLowerCase()}
            </span>
          </div>

          {data.by_machine.length === 0 ? (
            <div className="flex-1 flex items-center justify-center p-8 text-xs text-[#8A8A84] dark:text-[#6E6E77]">
              {t("cmdNoMatch")}
            </div>
          ) : fewMachines ? (
            <div className="divide-y divide-[#EAEAE6] dark:divide-white/[0.06] flex-1">
              {data.by_machine.map((m) => (
                <div key={m.machine} className="p-5 flex items-center justify-between gap-4">
                  <ArcGauge percent={m.kv_cache_pct} size={96} />
                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold text-[#111111] dark:text-[#F5F5F4] truncate">
                        {m.machine}
                      </span>
                      <StatusBadge status={m.status} />
                    </div>
                    <div className="grid grid-cols-3 gap-2 pt-1 font-mono text-[11px] tabular-nums">
                      <div>
                        <div className="text-[#8A8A84] dark:text-[#6E6E77]">P50</div>
                        <div className="text-[#111111] dark:text-[#F5F5F4] font-medium">{m.p50_ms} ms</div>
                      </div>
                      <div>
                        <div className="text-[#8A8A84] dark:text-[#6E6E77]">P95</div>
                        <div className="text-[#111111] dark:text-[#F5F5F4] font-medium">{m.p95_ms} ms</div>
                      </div>
                      <div>
                        <div className="text-[#8A8A84] dark:text-[#6E6E77]">Decode</div>
                        <div className="text-[#111111] dark:text-[#F5F5F4] font-medium">{m.avg_decode_tok_s} t/s</div>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-[#EAEAE6] dark:divide-white/[0.06] flex-1">
              {data.by_machine.slice(0, 4).map((m) => (
                <div
                  key={m.machine}
                  className="p-4 flex flex-col items-center justify-center border-b border-[#EAEAE6] dark:border-white/[0.06]"
                >
                  <ArcGauge
                    percent={m.kv_cache_pct}
                    label={m.machine}
                    sublabel={`P95 ${m.p95_ms} ms`}
                    size={96}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 6 + 6 Breakdown Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="surface-card overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#EAEAE6] dark:border-white/[0.06] text-[14px] font-semibold tracking-[-0.01em] text-[#111111] dark:text-[#F5F5F4]">
            {t("byModel")}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[12px]">
              <thead className="table-head">
                <tr>
                  <th className="px-5 py-2.5 font-medium">{t("model")}</th>
                  <th className="px-4 py-2.5 font-medium">{t("calls")}</th>
                  <th className="px-4 py-2.5 font-medium">P50</th>
                  <th className="px-4 py-2.5 font-medium">P95</th>
                  <th className="px-5 py-2.5 font-medium text-right">Err %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAEAE6] dark:divide-white/[0.06] font-mono tabular-nums">
                {data.by_model.map((r) => (
                  <tr key={r.model} className="hover:bg-[#FAFAFA] dark:hover:bg-white/[0.02]">
                    <td className="px-5 py-3 font-sans font-medium text-[#111111] dark:text-[#F5F5F4]">
                      {r.model}
                    </td>
                    <td className="px-4 py-3">{r.calls}</td>
                    <td className="px-4 py-3">{r.p50_ms} ms</td>
                    <td className="px-4 py-3">{r.p95_ms} ms</td>
                    <td className="px-5 py-3 text-right">{r.error_rate}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="surface-card overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#EAEAE6] dark:border-white/[0.06] text-[14px] font-semibold tracking-[-0.01em] text-[#111111] dark:text-[#F5F5F4]">
            {t("byMachine")}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[12px]">
              <thead className="table-head">
                <tr>
                  <th className="px-5 py-2.5 font-medium">{t("machine")}</th>
                  <th className="px-4 py-2.5 font-medium">{t("status")}</th>
                  <th className="px-4 py-2.5 font-medium">{t("calls")}</th>
                  <th className="px-4 py-2.5 font-medium">P95</th>
                  <th className="px-5 py-2.5 font-medium text-right">KV Cache</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAEAE6] dark:divide-white/[0.06] font-mono tabular-nums">
                {data.by_machine.map((r) => (
                  <tr key={r.machine} className="hover:bg-[#FAFAFA] dark:hover:bg-white/[0.02]">
                    <td className="px-5 py-3 font-sans font-medium text-[#111111] dark:text-[#F5F5F4]">
                      {r.machine}
                    </td>
                    <td className="px-4 py-3 font-sans">
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="px-4 py-3">{r.calls}</td>
                    <td className="px-4 py-3">{r.p95_ms} ms</td>
                    <td className="px-5 py-3 text-right">{r.kv_cache_pct}%</td>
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
