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
      <div className="space-y-4">
        <KpiStripSkeleton count={4} />
        <CardSkeleton heightClass="h-64" />
      </div>
    );
  }

  const tot = data.totals;
  const isDark = theme === "dark";
  const activeRows = breakdownTab === "model" ? data.by_model : data.by_key;

  return (
    <div className="space-y-4 cascade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[clamp(1.1875rem,1.5vw,1.375rem)] font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
            {t("usageTitle")}
          </h1>
          <p className="text-[13px] text-zinc-500 dark:text-zinc-400">{t("usageSubtitle")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-white dark:bg-[#151821] border border-zinc-200 dark:border-[#252A38] p-0.5">
            {(["15m", "1h", "24h", "7d", "30d"] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`px-2.5 py-1.5 sm:py-1 text-xs font-mono font-medium rounded-md ${
                  range === r ? "bg-brand text-white" : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                }`}
              >
                {r}
              </button>
            ))}
          </div>
          <a
            href={`/api/usage/export?range=${range}`}
            className="inline-flex items-center gap-1.5 px-3 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 rounded-lg border border-zinc-200 dark:border-[#252A38] bg-white dark:bg-[#151821] text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-[#1C202B]"
          >
            <Download className="w-3.5 h-3.5" />
            {t("exportCsv")}
          </a>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: t("totalCalls"), val: tot.calls.toLocaleString() },
          { label: t("promptTokens"), val: tot.prompt_tokens.toLocaleString() },
          { label: t("completionTokens"), val: tot.completion_tokens.toLocaleString() },
          { label: t("totalTokens"), val: tot.total_tokens.toLocaleString() },
        ].map((c) => (
          <div key={c.label} className="bg-white dark:bg-[#151821] rounded-2xl border border-zinc-200 dark:border-[#252A38] p-3.5">
            <div className="text-xs text-zinc-500 dark:text-zinc-400">{c.label}</div>
            <OdometerNumber value={c.val} className="text-xl font-semibold text-zinc-900 dark:text-zinc-100 mt-1" />
          </div>
        ))}
      </div>

      <div className="bg-white dark:bg-[#151821] rounded-2xl border border-zinc-200 dark:border-[#252A38] p-4">
        <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-3">{t("promptVsCompletion")}</h3>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.timeline}>
              <CartesianGrid strokeDasharray="3 3" stroke={isDark ? "#252A38" : "#E4E4E7"} />
              <XAxis dataKey="bucket" tick={{ fontSize: 11, fill: isDark ? "#A1A1AA" : "#71717A" }} />
              <YAxis tick={{ fontSize: 11, fill: isDark ? "#A1A1AA" : "#71717A" }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: isDark ? "#14161B" : "#FFFFFF",
                  borderColor: isDark ? "#2E3444" : "#E4E4E7",
                  borderRadius: "0.75rem",
                  fontSize: "12px",
                }}
              />
              <Legend />
              <Bar dataKey="prompt_tokens" stackId="tok" fill="#4E5BD6" name={t("promptTokens")} />
              <Bar dataKey="completion_tokens" stackId="tok" fill="#16A34A" name={t("completionTokens")} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Asymmetric 7 + 5 Split (Replaces 3-column equal grid) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 bg-white dark:bg-[#151821] rounded-2xl border border-zinc-200 dark:border-[#252A38] overflow-hidden">
          <div className="px-4 py-3 border-b border-zinc-100 dark:border-[#252A38] flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {breakdownTab === "model" ? t("byModel") : t("byApiKey")}
            </span>
            <div className="inline-flex rounded-lg bg-[#F1F3F6] dark:bg-[#1C202B] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setBreakdownTab("model")}
                className={`px-2.5 py-1 rounded-md font-medium ${
                  breakdownTab === "model" ? "bg-white dark:bg-[#151821] text-brand dark:text-[#8C98F8] shadow-sm" : "text-zinc-500"
                }`}
              >
                {t("byModel")}
              </button>
              <button
                type="button"
                onClick={() => setBreakdownTab("key")}
                className={`px-2.5 py-1 rounded-md font-medium ${
                  breakdownTab === "key" ? "bg-white dark:bg-[#151821] text-brand dark:text-[#8C98F8] shadow-sm" : "text-zinc-500"
                }`}
              >
                {t("byApiKey")}
              </button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F1F3F6] dark:bg-[#1C202B] text-zinc-500 uppercase">
                <tr>
                  <th className="px-4 py-2.5">{breakdownTab === "model" ? t("model") : t("apiKeyAlias")}</th>
                  <th className="px-4 py-2.5">{t("calls")}</th>
                  <th className="px-4 py-2.5">{t("promptTokens")}</th>
                  <th className="px-4 py-2.5">{t("completionTokens")}</th>
                  <th className="px-4 py-2.5">{t("tokens")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-[#252A38] font-mono tabular-nums">
                {activeRows.map((r) => (
                  <tr key={r.name}>
                    <td className="px-4 py-2.5 font-sans font-medium text-zinc-800 dark:text-zinc-200 truncate max-w-[200px]">{r.name}</td>
                    <td className="px-4 py-2.5">{r.calls}</td>
                    <td className="px-4 py-2.5">{r.prompt_tokens.toLocaleString()}</td>
                    <td className="px-4 py-2.5">{r.completion_tokens.toLocaleString()}</td>
                    <td className="px-4 py-2.5 font-semibold">{r.total_tokens.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-[#151821] rounded-2xl border border-zinc-200 dark:border-[#252A38] overflow-hidden">
          <div className="px-4 py-3 border-b border-zinc-100 dark:border-[#252A38] text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            {t("byMachine")}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F1F3F6] dark:bg-[#1C202B] text-zinc-500 uppercase">
                <tr>
                  <th className="px-4 py-2.5">{t("machine")}</th>
                  <th className="px-4 py-2.5">{t("calls")}</th>
                  <th className="px-4 py-2.5">{t("tokens")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-[#252A38] font-mono tabular-nums">
                {data.by_machine.map((r) => (
                  <tr key={r.name}>
                    <td className="px-4 py-2.5 font-sans font-medium text-zinc-800 dark:text-zinc-200 truncate max-w-[160px]">{r.name}</td>
                    <td className="px-4 py-2.5">{r.calls}</td>
                    <td className="px-4 py-2.5">{r.total_tokens.toLocaleString()}</td>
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
