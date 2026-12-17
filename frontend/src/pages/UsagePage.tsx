import React, { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { apiFetch } from "../api/client";
import { OdometerNumber } from "../components/OdometerNumber";
import { CardSkeleton, KpiStripSkeleton } from "../components/Skeleton";
import { ThemeMode, useI18n } from "../i18n";

interface UsageBucket {
  name: string;
  calls: number;
  errors: number;
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
}

interface UsageData {
  range: string;
  totals: { calls: number; errors: number; prompt_tokens: number; completion_tokens: number; total_tokens: number };
  timeline: { bucket: string; prompt_tokens: number; completion_tokens: number; calls: number }[];
  by_key: UsageBucket[];
  by_model: UsageBucket[];
  by_machine: UsageBucket[];
}

export const UsagePage: React.FC<{ theme: ThemeMode }> = ({ theme }) => {
  const { t } = useI18n();
  const [range, setRange] = useState<"15m" | "1h" | "24h" | "7d" | "30d">("24h");
  const [breakdownTab, setBreakdownTab] = useState<"model" | "key">("model");
  const [data, setData] = useState<UsageData | null>(null);

  useEffect(() => {
    apiFetch<UsageData>(`/api/usage?range=${range}`).then(setData).catch(() => {});
  }, [range]);

  if (!data) {
    return (
      <div className="space-y-5">
        <KpiStripSkeleton count={4} />
        <CardSkeleton heightClass="h-64" />
      </div>
    );
  }

  const tot = data.totals;
  const isDark = theme === "dark";
  const activeRows = breakdownTab === "model" ? data.by_model : data.by_key;

  return (
    <div className="space-y-5 cascade-in">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[clamp(1.375rem,2vw,1.625rem)] font-semibold text-[#111111] dark:text-[#F5F5F4] tracking-[-0.03em] leading-[1.15]">
            {t("usageTitle")}
          </h1>
          <p className="text-[13px] text-[#575753] dark:text-[#A1A1AA] mt-1 max-w-[65ch]">
            {t("usageSubtitle")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-[#F5F5F3] dark:bg-[#161619] border border-[#EAEAE6] dark:border-white/[0.06] p-0.5">
            {(["15m", "1h", "24h", "7d", "30d"] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`px-2.5 py-1.5 sm:py-1 text-[12px] font-mono font-medium rounded-md transition-colors ${
                  range === r
                    ? "bg-[#111111] text-white dark:bg-[#F5F5F4] dark:text-[#0A0A0B]"
                    : "text-[#575753] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-white"
                }`}
              >
                {r}
              </button>
            ))}
          </div>
          <a
            href={`/api/usage/export?range=${range}`}
            className="btn-secondary px-3 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 text-[12px]"
          >
            <Download className="w-3.5 h-3.5" strokeWidth={1.6} />
            {t("exportCsv")}
          </a>
        </div>
      </div>

      {/* Unified 4-Cell Hairline KPI Strip */}
      <div className="surface-card grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#EAEAE6] dark:divide-white/[0.06] overflow-hidden">
        {[
          { label: t("totalCalls"), val: tot.calls.toLocaleString() },
          { label: t("promptTokens"), val: tot.prompt_tokens.toLocaleString() },
          { label: t("completionTokens"), val: tot.completion_tokens.toLocaleString() },
          { label: t("totalTokens"), val: tot.total_tokens.toLocaleString() },
        ].map((c) => (
          <div key={c.label} className="p-4 space-y-1.5">
            <div className="text-[11px] font-medium text-[#8A8A84] dark:text-[#71717A]">{c.label}</div>
            <OdometerNumber
              value={c.val}
              className="text-[22px] sm:text-[24px] font-medium tracking-[-0.03em] text-[#111111] dark:text-[#F5F5F4] leading-none"
            />
          </div>
        ))}
      </div>

      <div className="surface-card p-5">
        <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[#111111] dark:text-[#F5F5F4] mb-4">
          {t("promptVsCompletion")}
        </h2>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.timeline}>
              <CartesianGrid
                vertical={false}
                stroke={isDark ? "rgba(255,255,255,0.06)" : "#EFEFEA"}
              />
              <XAxis
                dataKey="bucket"
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 11, fill: isDark ? "#71717A" : "#8A8A84", fontFamily: "Geist Mono" }}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                width={48}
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
              <Legend wrapperStyle={{ fontSize: "12px" }} />
              <Bar
                dataKey="prompt_tokens"
                stackId="tok"
                fill={isDark ? "#E4E4E7" : "#18181B"}
                name={t("promptTokens")}
              />
              <Bar
                dataKey="completion_tokens"
                stackId="tok"
                fill={isDark ? "#2DD4BF" : "#0D9488"}
                radius={[3, 3, 0, 0]}
                name={t("completionTokens")}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Asymmetric 7 + 5 Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 surface-card overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#EAEAE6] dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-2">
            <span className="text-[14px] font-semibold tracking-[-0.01em] text-[#111111] dark:text-[#F5F5F4]">
              {breakdownTab === "model" ? t("byModel") : t("byApiKey")}
            </span>
            <div className="inline-flex rounded-lg bg-[#F5F5F3] dark:bg-[#161619] p-0.5 border border-[#EAEAE6] dark:border-white/[0.06] text-[12px]">
              <button
                type="button"
                onClick={() => setBreakdownTab("model")}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                  breakdownTab === "model"
                    ? "bg-white dark:bg-[#222226] text-[#111111] dark:text-[#F5F5F4] shadow-sm"
                    : "text-[#787774] dark:text-[#8E8E95]"
                }`}
              >
                {t("byModel")}
              </button>
              <button
                type="button"
                onClick={() => setBreakdownTab("key")}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                  breakdownTab === "key"
                    ? "bg-white dark:bg-[#222226] text-[#111111] dark:text-[#F5F5F4] shadow-sm"
                    : "text-[#787774] dark:text-[#8E8E95]"
                }`}
              >
                {t("byApiKey")}
              </button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[12px]">
              <thead className="table-head">
                <tr>
                  <th className="px-5 py-2.5 font-medium">
                    {breakdownTab === "model" ? t("model") : t("apiKeyAlias")}
                  </th>
                  <th className="px-4 py-2.5 font-medium">{t("calls")}</th>
                  <th className="px-4 py-2.5 font-medium">{t("promptTokens")}</th>
                  <th className="px-4 py-2.5 font-medium">{t("completionTokens")}</th>
                  <th className="px-5 py-2.5 font-medium text-right">{t("tokens")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAEAE6] dark:divide-white/[0.06] font-mono tabular-nums">
                {activeRows.map((r) => (
                  <tr key={r.name} className="hover:bg-[#FAFAFA] dark:hover:bg-white/[0.02]">
                    <td className="px-5 py-3 font-sans font-medium text-[#111111] dark:text-[#F5F5F4] truncate max-w-[200px]">
                      {r.name}
                    </td>
                    <td className="px-4 py-3">{r.calls}</td>
                    <td className="px-4 py-3 text-[#575753] dark:text-[#A1A1AA]">
                      {r.prompt_tokens.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-[#0D9488] dark:text-[#2DD4BF]">
                      {r.completion_tokens.toLocaleString()}
                    </td>
                    <td className="px-5 py-3 font-semibold text-right">{r.total_tokens.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 surface-card overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#EAEAE6] dark:border-white/[0.06] text-[14px] font-semibold tracking-[-0.01em] text-[#111111] dark:text-[#F5F5F4]">
            {t("byMachine")}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[12px]">
              <thead className="table-head">
                <tr>
                  <th className="px-5 py-2.5 font-medium">{t("machine")}</th>
                  <th className="px-4 py-2.5 font-medium">{t("calls")}</th>
                  <th className="px-5 py-2.5 font-medium text-right">{t("tokens")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAEAE6] dark:divide-white/[0.06] font-mono tabular-nums">
                {data.by_machine.map((r) => (
                  <tr key={r.name} className="hover:bg-[#FAFAFA] dark:hover:bg-white/[0.02]">
                    <td className="px-5 py-3 font-sans font-medium text-[#111111] dark:text-[#F5F5F4] truncate max-w-[160px]">
                      {r.name}
                    </td>
                    <td className="px-4 py-3">{r.calls}</td>
                    <td className="px-5 py-3 font-semibold text-right">{r.total_tokens.toLocaleString()}</td>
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
