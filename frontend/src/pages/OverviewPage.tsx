import React, { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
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
}

export const OverviewPage: React.FC<{ onGoLive: () => void; theme: ThemeMode }> = ({ onGoLive, theme }) => {
  const { t } = useI18n();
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
      <div className="space-y-4">
        <KpiStripSkeleton count={6} />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8"><CardSkeleton heightClass="h-64" /></div>
          <div className="lg:col-span-4"><CardSkeleton heightClass="h-64" /></div>
        </div>
      </div>
    );
  }

  const k = data?.kpis;
  const vramPct = k && k.vram_total_gb > 0 ? (k.vram_used_gb / k.vram_total_gb) * 100 : 0;
  const isDark = theme === "dark";

  const morphSeries = (data?.calls_per_minute?.buckets || []).map((b) => ({
    minute: b.minute,
    value: pulseMetric === "calls" ? b.total : Number(vramPct.toFixed(1)),
  }));

  return (
    <div className="space-y-4 cascade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[clamp(1.1875rem,1.5vw,1.375rem)] font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
            {t("overviewTitle")}
          </h1>
          <p className="text-[13px] text-zinc-500 dark:text-zinc-400">{t("overviewSubtitle")}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onGoLive}
            className="px-3.5 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 rounded-lg bg-brand hover:bg-brand-hover text-white text-[13px] font-medium transition-transform active:scale-[0.98]"
          >
            {t("openLiveMap")}
          </button>
          <button
            type="button"
            onClick={load}
            className="p-2.5 sm:p-2 min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 rounded-lg border border-zinc-200 dark:border-[#252A38] bg-white dark:bg-[#151821] text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-[#1C202B] flex items-center justify-center"
            title={t("refresh")}
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* 6 KPI Bento Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        {[
          { label: t("inFlightQueue"), val: `${k?.in_flight ?? 0} / ${k?.waiting ?? 0}`, sub: `${k?.calls_per_min ?? 0} ${t("callsPerMin")}`, spark: cpmHistoryRef.current },
          { label: t("requests24h"), val: (k?.calls_24h ?? 0).toLocaleString(), sub: `${k?.calls_15m ?? 0} / 15m` },
          { label: t("decodeSpeed"), val: `${k?.avg_decode_tok_s ?? 0} tok/s`, sub: `${k?.avg_latency_ms ?? 0} ms` },
          { label: t("errorRate15m"), val: `${k?.error_rate_15m ?? 0}%`, sub: `${data?.recent_errors.length ?? 0} ${t("errors").toLowerCase()}` },
          { label: t("healthyMachines"), val: `${k?.healthy_machines ?? 0} / ${k?.total_machines ?? 0}`, sub: k?.litellm_healthy ? "LiteLLM :4000 UP" : "LiteLLM DOWN" },
          { label: t("gpuVramUsed"), val: `${k?.vram_used_gb ?? 0} / ${k?.vram_total_gb ?? 0} GB`, sub: `${data?.gpus.length ?? 0} GPUs` },
        ].map((card) => (
          <div
            key={card.label}
            className="bg-white dark:bg-[#151821] rounded-2xl border border-zinc-200 dark:border-[#252A38] p-3.5 shadow-[0_1px_2px_rgba(24,24,27,0.04)] flex flex-col justify-between"
          >
            <div className="text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">{card.label}</div>
            <div className="flex items-end justify-between gap-2 mt-1.5">
              <OdometerNumber value={card.val} className="text-[19px] font-semibold text-zinc-900 dark:text-zinc-100" />
              {card.spark && card.spark.length >= 2 && <Sparkline values={card.spark} color="#4E5BD6" height={20} className="w-12" />}
            </div>
            <div className="text-[11px] font-mono text-zinc-400 mt-1 tabular-nums">{card.sub}</div>
          </div>
        ))}
      </div>

      {/* Asymmetric 12-Col Bento: 8 Cols Morphing Pulse + Machines Table | 4 Cols GPU Rack + VRAM Gauge */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 space-y-4">
          {/* Beacon Morphing Traffic Card */}
          <div className="bg-white dark:bg-[#151821] rounded-2xl border border-zinc-200 dark:border-[#252A38] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h2 className="text-[14px] font-semibold text-zinc-900 dark:text-zinc-100">{t("trafficPulse")}</h2>
              <div className="inline-flex rounded-lg bg-[#F1F3F6] dark:bg-[#1C202B] p-0.5 border border-zinc-200/70 dark:border-[#2A3042] text-xs">
                <button
                  type="button"
                  onClick={() => setPulseMetric("calls")}
                  className={`px-2.5 py-1 rounded-md font-medium ${
                    pulseMetric === "calls" ? "bg-white dark:bg-[#151821] text-brand dark:text-[#8C98F8] shadow-sm" : "text-zinc-500"
                  }`}
                >
                  {t("callsPerMin")}
                </button>
                <button
                  type="button"
                  onClick={() => setPulseMetric("vram")}
                  className={`px-2.5 py-1 rounded-md font-medium ${
                    pulseMetric === "vram" ? "bg-white dark:bg-[#151821] text-brand dark:text-[#8C98F8] shadow-sm" : "text-zinc-500"
                  }`}
                >
                  VRAM %
                </button>
              </div>
            </div>
            <div className="h-44">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={morphSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke={isDark ? "#252A38" : "#E4E4E7"} />
                  <XAxis dataKey="minute" tick={{ fontSize: 11, fill: isDark ? "#A1A1AA" : "#71717A" }} />
                  <YAxis tick={{ fontSize: 11, fill: isDark ? "#A1A1AA" : "#71717A" }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isDark ? "#14161B" : "#FFFFFF",
                      borderColor: isDark ? "#2E3444" : "#E4E4E7",
                      borderRadius: "0.75rem",
                      fontSize: "12px",
                    }}
                  />
                  <Area type="monotone" dataKey="value" stroke="#4E5BD6" fill="#4E5BD6" fillOpacity={0.16} strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Active Machines Table */}
          <div className="bg-white dark:bg-[#151821] rounded-2xl border border-zinc-200 dark:border-[#252A38] overflow-hidden">
            <div className="px-4 py-3 border-b border-zinc-100 dark:border-[#252A38] flex items-center justify-between">
              <h2 className="text-[14px] font-semibold text-zinc-900 dark:text-zinc-100">{t("activeLlmMachines")}</h2>
              <span className="text-xs font-mono text-zinc-400">2s live</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px] min-w-[600px]">
                <thead className="bg-[#F1F3F6] dark:bg-[#1C202B] text-zinc-500 dark:text-zinc-400 text-[11px] uppercase tracking-[0.06em]">
                  <tr>
                    <th className="px-4 py-2.5">{t("machine")}</th>
                    <th className="px-4 py-2.5">{t("status")}</th>
                    <th className="px-4 py-2.5">{t("slots")}</th>
                    <th className="px-4 py-2.5">KV Cache</th>
                    <th className="px-4 py-2.5">{t("decode")}</th>
                    <th className="px-4 py-2.5">15m</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-[#252A38]">
                  {(data?.machines || []).map((m) => (
                    <tr key={m.id} className="hover:bg-zinc-50/80 dark:hover:bg-[#1C202B]/70">
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: m.color }} />
                          {m.name}
                        </div>
                        <div className="text-[11px] text-zinc-400 font-mono">{m.host}</div>
                      </td>
                      <td className="px-4 py-2.5"><StatusBadge status={m.status} /></td>
                      <td className="px-4 py-2.5 font-mono tabular-nums">{m.busy_slots}/{m.total_slots}</td>
                      <td className="px-4 py-2.5 font-mono tabular-nums">{m.kv_cache_pct}%</td>
                      <td className="px-4 py-2.5 font-mono tabular-nums">{m.decode_tok_s} tok/s</td>
                      <td className="px-4 py-2.5 font-mono tabular-nums">
                        {m.calls_15m} {m.failed_15m > 0 && <span className="text-[#E11D48]">({m.failed_15m} err)</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* 4 Cols: GPU Hardware Rack + Arc Gauge */}
        <div className="lg:col-span-4 bg-white dark:bg-[#151821] rounded-2xl border border-zinc-200 dark:border-[#252A38] p-4 space-y-4 h-fit">
          <div className="flex items-center justify-between">
            <h2 className="text-[14px] font-semibold text-zinc-900 dark:text-zinc-100">{t("localGpuRack")}</h2>
            <span className="text-xs font-mono text-zinc-400">{data?.gpus.length ?? 0} GPUs</span>
          </div>

          <div className="p-3 rounded-xl bg-[#F1F3F6] dark:bg-[#1C202B] border border-zinc-200/70 dark:border-[#2A3042] flex justify-center">
            <ArcGauge
              percent={vramPct}
              label={t("clusterVramGauge")}
              sublabel={`${k?.vram_used_gb ?? 0} / ${k?.vram_total_gb ?? 0} GB`}
              size={140}
            />
          </div>

          <div className="space-y-2.5">
            {(data?.gpus || []).map((g) => (
              <div
                key={g.index}
                className="p-2.5 rounded-xl border border-zinc-200/80 dark:border-[#252A38] bg-[#F7F8FA] dark:bg-[#1C202B]/70 space-y-1.5"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                    GPU {g.index} · {g.name.replace("NVIDIA GeForce ", "")}
                  </span>
                  <span className="font-mono text-zinc-500 dark:text-zinc-400 tabular-nums">
                    {g.temperature_c}°C · {g.power_draw_w}W
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex-1 h-2 bg-zinc-200 dark:bg-[#14161B] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-brand rounded-full transition-all"
                      style={{ width: `${Math.min(100, g.memory_percent)}%` }}
                    />
                  </div>
                  <Sparkline values={gpuHistoryRef.current[g.index] || [g.memory_percent]} color="#16A34A" height={18} className="w-14" />
                </div>
                <div className="flex justify-between font-mono text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                  <span>
                    {(g.memory_used_mb / 1024).toFixed(1)} / {(g.memory_total_mb / 1024).toFixed(1)} GB ({g.memory_percent}%)
                  </span>
                  <span>SM: {g.utilization_percent}%</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent Errors */}
      <div className="bg-white dark:bg-[#151821] rounded-2xl border border-zinc-200 dark:border-[#252A38] overflow-hidden">
        <div className="px-4 py-3 border-b border-zinc-100 dark:border-[#252A38]">
          <h2 className="text-[14px] font-semibold text-zinc-900 dark:text-zinc-100">{t("recentErrors")}</h2>
        </div>
        {(data?.recent_errors || []).length === 0 ? (
          <div className="p-6 text-center text-xs text-zinc-400">{t("noRecentErrors")}</div>
        ) : (
          <div className="divide-y divide-zinc-100 dark:divide-[#252A38]">
            {data?.recent_errors.map((err) => (
              <div key={err.id} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="min-w-0 flex flex-wrap items-center gap-2">
                  <span className="font-mono text-zinc-500">{err.timestamp.slice(11, 19)}</span>
                  <span className="font-semibold text-zinc-800 dark:text-zinc-200">{err.requested_model}</span>
                  <StatusBadge status={err.error_category || String(err.status_code)} />
                  <span className="text-zinc-600 dark:text-zinc-400 truncate max-w-[60ch]">{err.error_cause || err.error_message}</span>
                </div>
                <span className="text-zinc-400 font-mono">{err.api_key_alias}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
