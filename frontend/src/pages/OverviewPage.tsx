import React, { useEffect, useId, useRef, useState } from "react";
import { ArrowUpRight, CheckCircle2, RefreshCw } from "lucide-react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { apiFetch } from "../api/client";
import { ArcGauge } from "../components/ArcGauge";
import { OdometerNumber } from "../components/OdometerNumber";
import { CardSkeleton, KpiStripSkeleton } from "../components/Skeleton";
import { Sparkline } from "../components/Sparkline";
import { StatusBadge } from "../components/StatusBadge";
import { ThemeMode, useI18n } from "../i18n";
import { GpuInfo, LiveMachineNode } from "../types";

interface OverviewResponse {
  kpis: {
    in_flight: number;
    waiting: number;
    calls_per_min: number;
    calls_15m: number;
    calls_24h: number;
    tokens_24h: number;
    error_rate_15m: number;
    avg_latency_ms: number;
    avg_decode_tok_s: number;
    healthy_machines: number;
    total_machines: number;
    vram_used_gb: number;
    vram_total_gb: number;
    litellm_healthy: boolean;
  };
  machines: LiveMachineNode[];
  calls_per_minute: {
    legend: { id: number; name: string; color: string }[];
    buckets: { minute: string; total: number; by_machine: Record<string, number> }[];
  };
  recent_errors: {
    id: number;
    call_id: string;
    timestamp: string;
    requested_model: string;
    api_key_alias: string;
    status_code: number;
    error_category: string;
    error_message: string;
    error_cause: string;
  }[];
  gpus: GpuInfo[];
  alerts?: {
    error_rate_pct: number;
    vram_pct: number;
  };
}

function vramBarColor(pct: number, alertPct: number): string {
  if (pct >= alertPct) return "bg-[#E11D48]";
  if (pct >= Math.max(50, alertPct - 15)) return "bg-[#D97706]";
  return "bg-[#10B981]";
}

export const OverviewPage: React.FC<{ onGoLive: () => void; theme: ThemeMode }> = ({ onGoLive, theme }) => {
  const { t } = useI18n();
  const gradId = useId();
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [pulseMetric, setPulseMetric] = useState<"calls" | "vram">("calls");
  const gpuHistoryRef = useRef<Record<number, number[]>>({});
  const cpmHistoryRef = useRef<number[]>([]);

  const load = async () => {
    try {
      const res = await apiFetch<OverviewResponse>("/api/overview");
      for (const g of res.gpus) {
        const arr = gpuHistoryRef.current[g.index] || [];
        arr.push(g.memory_percent);
        if (arr.length > 20) arr.shift();
        gpuHistoryRef.current[g.index] = arr;
      }
      cpmHistoryRef.current.push(res.kpis.calls_per_min);
      if (cpmHistoryRef.current.length > 20) cpmHistoryRef.current.shift();
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    const timer = setInterval(load, 4000);
    return () => clearInterval(timer);
  }, []);

  if (!data && loading) {
    return (
      <div className="space-y-5">
        <KpiStripSkeleton count={6} />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8"><CardSkeleton heightClass="h-64" /></div>
          <div className="lg:col-span-4"><CardSkeleton heightClass="h-64" /></div>
        </div>
      </div>
    );
  }

  const k = data?.kpis;
  const errAlertPct = data?.alerts?.error_rate_pct ?? 10;
  const vramAlertPct = data?.alerts?.vram_pct ?? 90;
  const vramPct = k && k.vram_total_gb > 0 ? (k.vram_used_gb / k.vram_total_gb) * 100 : 0;
  const isDark = theme === "dark";

  const morphSeries = (data?.calls_per_minute?.buckets || []).map((b) => ({
    minute: b.minute,
    value: pulseMetric === "calls" ? b.total : Number(vramPct.toFixed(1)),
  }));

  const pulseStroke = pulseMetric === "vram" ? "#10B981" : isDark ? "#F5F5F4" : "#111111";

  return (
    <div className="space-y-5 cascade-in">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[clamp(1.375rem,2vw,1.625rem)] font-semibold text-[#111111] dark:text-[#F5F5F4] tracking-[-0.03em] leading-[1.15]">
            {t("overviewTitle")}
          </h1>
          <p className="text-[13px] text-[#575753] dark:text-[#A1A1AA] mt-1 max-w-[65ch]">
            {t("overviewSubtitle")}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onGoLive}
            className="btn-primary px-3.5 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 text-[13px]"
          >
            <span>{t("openLiveMap")}</span>
            <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={1.6} />
          </button>
          <button
            type="button"
            onClick={load}
            className="btn-secondary p-2.5 sm:p-2 min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0"
            title={t("refresh")}
            aria-label={t("refresh")}
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} strokeWidth={1.6} />
          </button>
        </div>
      </div>

      {/* Unified 6-cell Hairline-Divided KPI Strip */}
      <div className="surface-card grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-[#EAEAE6] dark:divide-white/[0.06] overflow-hidden">
        {[
          {
            label: t("inFlightQueue"),
            val: `${k?.in_flight ?? 0} / ${k?.waiting ?? 0}`,
            sub: `${k?.calls_per_min ?? 0} ${t("callsPerMin")}`,
            spark: cpmHistoryRef.current,
          },
          {
            label: t("requests24h"),
            val: (k?.calls_24h ?? 0).toLocaleString(),
            sub: `${k?.calls_15m ?? 0} / 15m`,
          },
          {
            label: t("decodeSpeed"),
            val: `${k?.avg_decode_tok_s ?? 0}`,
            unit: "tok/s",
            sub: `${k?.avg_latency_ms ?? 0} ms`,
          },
          {
            label: t("errorRate15m"),
            val: `${k?.error_rate_15m ?? 0}%`,
            sub: `${data?.recent_errors.length ?? 0} ${t("errors").toLowerCase()}`,
            alert: (k?.error_rate_15m ?? 0) >= errAlertPct && (k?.calls_15m ?? 0) > 0,
          },
          {
            label: t("healthyMachines"),
            val: `${k?.healthy_machines ?? 0} / ${k?.total_machines ?? 0}`,
            sub: k?.litellm_healthy ? "LiteLLM UP" : "LiteLLM DOWN",
          },
          {
            label: t("gpuVramUsed"),
            val: `${k?.vram_used_gb ?? 0}`,
            unit: `/ ${k?.vram_total_gb ?? 0} GB`,
            sub: `${data?.gpus.length ?? 0} GPUs`,
          },
        ].map((cell) => (
          <div key={cell.label} className="p-4 flex flex-col justify-between gap-2">
            <div className="text-[11px] font-medium text-[#8A8A84] dark:text-[#71717A] truncate">
              {cell.label}
            </div>
            <div className="flex items-end justify-between gap-2">
              <div className="flex items-baseline gap-1 min-w-0">
                <OdometerNumber
                  value={cell.val}
                  className={`text-[22px] sm:text-[24px] font-medium tracking-[-0.03em] leading-none ${
                    "alert" in cell && cell.alert
                      ? "text-[#E11D48]"
                      : "text-[#111111] dark:text-[#F5F5F4]"
                  }`}
                />
                {cell.unit && (
                  <span className="font-mono text-[11px] text-[#8A8A84] dark:text-[#71717A] truncate">
                    {cell.unit}
                  </span>
                )}
              </div>
              {cell.spark && cell.spark.length >= 2 && (
                <Sparkline values={cell.spark} color="#10B981" height={20} className="w-11" />
              )}
            </div>
            <div className="text-[11px] font-mono tabular-nums text-[#8A8A84] dark:text-[#6E6E77] truncate">
              {cell.sub}
            </div>
          </div>
        ))}
      </div>

      {/* Asymmetric 8 + 4 Bento */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 space-y-5">
          {/* Traffic & Throughput Pulse */}
          <div className="surface-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[#111111] dark:text-[#F5F5F4]">
                {t("trafficPulse")}
              </h2>
              <div className="inline-flex rounded-lg bg-[#F5F5F3] dark:bg-[#161619] p-0.5 border border-[#EAEAE6] dark:border-white/[0.06] text-[12px]">
                <button
                  type="button"
                  onClick={() => setPulseMetric("calls")}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                    pulseMetric === "calls"
                      ? "bg-white dark:bg-[#222226] text-[#111111] dark:text-[#F5F5F4] shadow-sm"
                      : "text-[#787774] dark:text-[#8E8E95] hover:text-[#111111] dark:hover:text-white"
                  }`}
                >
                  {t("callsPerMin")}
                </button>
                <button
                  type="button"
                  onClick={() => setPulseMetric("vram")}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                    pulseMetric === "vram"
                      ? "bg-white dark:bg-[#222226] text-[#111111] dark:text-[#F5F5F4] shadow-sm"
                      : "text-[#787774] dark:text-[#8E8E95] hover:text-[#111111] dark:hover:text-white"
                  }`}
                >
                  VRAM %
                </button>
              </div>
            </div>

            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={morphSeries}>
                  <defs>
                    <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={pulseStroke} stopOpacity={isDark ? 0.16 : 0.12} />
                      <stop offset="100%" stopColor={pulseStroke} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    vertical={false}
                    stroke={isDark ? "rgba(255,255,255,0.06)" : "#EFEFEA"}
                  />
                  <XAxis
                    dataKey="minute"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: isDark ? "#71717A" : "#8A8A84", fontFamily: "Geist Mono" }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    width={36}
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
                    dataKey="value"
                    stroke={pulseStroke}
                    fill={`url(#${gradId})`}
                    strokeWidth={1.75}
                    activeDot={{ r: 3.5, strokeWidth: 0, fill: pulseStroke }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Active Machines Table */}
          <div className="surface-card overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#EAEAE6] dark:border-white/[0.06] flex items-center justify-between">
              <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[#111111] dark:text-[#F5F5F4]">
                {t("activeLlmMachines")}
              </h2>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[#8A8A84] dark:text-[#6E6E77]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] live-dot" />
                2s live
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px] min-w-[600px]">
                <thead className="table-head">
                  <tr>
                    <th className="px-5 py-2.5 font-medium">{t("machine")}</th>
                    <th className="px-4 py-2.5 font-medium">{t("status")}</th>
                    <th className="px-4 py-2.5 font-medium">{t("slots")}</th>
                    <th className="px-4 py-2.5 font-medium">KV Cache</th>
                    <th className="px-4 py-2.5 font-medium">{t("decode")}</th>
                    <th className="px-5 py-2.5 font-medium text-right">15m</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAEAE6] dark:divide-white/[0.06]">
                  {(data?.machines || []).map((m) => {
                    const slotRatio = m.total_slots > 0 ? Math.min(100, (m.busy_slots / m.total_slots) * 100) : 0;
                    return (
                      <tr
                        key={m.id}
                        className="hover:bg-[#FAFAFA] dark:hover:bg-white/[0.02] transition-colors"
                      >
                        <td className="px-5 py-3">
                          <div className="font-medium text-[#111111] dark:text-[#F5F5F4] flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: m.color }} />
                            <span>{m.name}</span>
                          </div>
                          <div className="text-[11px] text-[#8A8A84] dark:text-[#6E6E77] font-mono mt-0.5 pl-4">
                            {m.host}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={m.status} />
                        </td>
                        <td className="px-4 py-3 font-mono tabular-nums text-[12px]">
                          <div className="flex items-center gap-2">
                            <span>
                              {m.busy_slots}/{m.total_slots}
                            </span>
                            <div className="w-10 h-1 rounded-full bg-[#EAEAE6] dark:bg-white/[0.08] overflow-hidden">
                              <div
                                className="h-full bg-[#10B981] rounded-full transition-all"
                                style={{ width: `${slotRatio}%` }}
                              />
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono tabular-nums text-[12px] text-[#575753] dark:text-[#A1A1AA]">
                          {m.kv_cache_pct}%
                        </td>
                        <td className="px-4 py-3 font-mono tabular-nums text-[12px] text-[#111111] dark:text-[#F5F5F4]">
                          {m.decode_tok_s} tok/s
                        </td>
                        <td className="px-5 py-3 font-mono tabular-nums text-[12px] text-right">
                          {m.calls_15m}
                          {m.failed_15m > 0 && (
                            <span className="text-[#E11D48] ml-1.5">({m.failed_15m} err)</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* 4 Cols: Flat Hairline-Divided GPU Hardware Rack */}
        <div className="lg:col-span-4 surface-card overflow-hidden h-fit">
          <div className="px-5 py-3.5 border-b border-[#EAEAE6] dark:border-white/[0.06] flex items-center justify-between">
            <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[#111111] dark:text-[#F5F5F4]">
              {t("localGpuRack")}
            </h2>
            <span className="text-[11px] font-mono text-[#8A8A84] dark:text-[#6E6E77]">
              {data?.gpus.length ?? 0} GPUs
            </span>
          </div>

          <div className="p-5 border-b border-[#EAEAE6] dark:border-white/[0.06] bg-[#FAFAFA]/60 dark:bg-white/[0.015] flex justify-center">
            <ArcGauge
              percent={vramPct}
              label={t("clusterVramGauge")}
              sublabel={`${k?.vram_used_gb ?? 0} / ${k?.vram_total_gb ?? 0} GB`}
              size={144}
            />
          </div>

          <div className="divide-y divide-[#EAEAE6] dark:divide-white/[0.06]">
            {(data?.gpus || []).length === 0 ? (
              <div className="px-5 py-6 text-center text-[12px] text-[#8A8A84] dark:text-[#6E6E77]">
                {t("noGpusConnected")}
              </div>
            ) : (
              (data?.gpus || []).map((g) => {
                const gKey = `${g.machine_id ?? "local"}-${g.index}-${g.uuid}`;
                const gLabel = g.machine_name
                  ? `${g.machine_name} · GPU ${g.index}`
                  : `GPU ${g.index} · ${g.name.replace(/^NVIDIA\s+(GeForce\s+)?/i, "")}`;
                return (
                  <div key={gKey} className="px-5 py-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[12px]">
                      <span className="font-medium text-[#111111] dark:text-[#F5F5F4] truncate">
                        {gLabel}
                      </span>
                      <span className="font-mono text-[11px] text-[#575753] dark:text-[#A1A1AA] tabular-nums shrink-0">
                        {g.temperature_c}°C · {g.power_draw_w}W
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <div className="flex-1 h-1.5 bg-[#EAEAE6] dark:bg-white/[0.08] rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${vramBarColor(g.memory_percent, vramAlertPct)}`}
                          style={{ width: `${Math.min(100, g.memory_percent)}%` }}
                        />
                      </div>
                      <Sparkline
                        values={gpuHistoryRef.current[g.index] || [g.memory_percent]}
                        color={g.memory_percent >= vramAlertPct ? "#E11D48" : g.memory_percent >= Math.max(50, vramAlertPct - 15) ? "#D97706" : "#10B981"}
                        height={16}
                        className="w-12"
                      />
                    </div>
                    <div className="flex justify-between font-mono text-[11px] text-[#8A8A84] dark:text-[#6E6E77] tabular-nums">
                      <span>
                        {(g.memory_used_mb / 1024).toFixed(1)} / {(g.memory_total_mb / 1024).toFixed(1)} GB ({g.memory_percent}%)
                      </span>
                      <span>SM {g.utilization_percent}%</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Recent Errors */}
      <div className="surface-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#EAEAE6] dark:border-white/[0.06]">
          <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[#111111] dark:text-[#F5F5F4]">
            {t("recentErrors")}
          </h2>
        </div>
        {(data?.recent_errors || []).length === 0 ? (
          <div className="px-5 py-8 flex items-center justify-center gap-2 text-[12.5px] text-[#8A8A84] dark:text-[#6E6E77]">
            <CheckCircle2 className="w-4 h-4 text-[#10B981]" strokeWidth={1.6} />
            <span>{t("noRecentErrors")}</span>
          </div>
        ) : (
          <div className="divide-y divide-[#EAEAE6] dark:divide-white/[0.06]">
            {data?.recent_errors.map((err) => (
              <div
                key={err.id}
                className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-[12px] hover:bg-[#FAFAFA] dark:hover:bg-white/[0.02]"
              >
                <div className="min-w-0 flex flex-wrap items-center gap-2.5">
                  <span className="font-mono text-[#8A8A84] dark:text-[#6E6E77]">
                    {err.timestamp.slice(11, 19)}
                  </span>
                  <span className="font-medium text-[#111111] dark:text-[#F5F5F4]">
                    {err.requested_model}
                  </span>
                  <StatusBadge status={err.error_category || String(err.status_code)} />
                  <span className="text-[#575753] dark:text-[#A1A1AA] truncate max-w-[60ch]">
                    {err.error_cause || err.error_message}
                  </span>
                </div>
                <span className="text-[#8A8A84] dark:text-[#6E6E77] font-mono">{err.api_key_alias}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
