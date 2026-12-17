import React, { useEffect, useState } from "react";
import { Check, Copy, Search, X } from "lucide-react";
import { apiFetch } from "../api/client";
import { Portal } from "../components/Portal";
import { TableSkeleton } from "../components/Skeleton";
import { StatusBadge } from "../components/StatusBadge";
import { useI18n } from "../i18n";
import { RequestRecord } from "../types";

export const RequestsPage: React.FC = () => {
  const { t } = useI18n();
  const [items, setItems] = useState<RequestRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<RequestRecord | null>(null);
  const [copiedBlock, setCopiedBlock] = useState<"prompt" | "response" | null>(null);

  const load = async () => {
    const params = new URLSearchParams({ limit: "40", offset: String(offset) });
    if (statusFilter) params.set("status", statusFilter);
    if (search.trim()) params.set("q", search.trim());
    const res = await apiFetch<{ total: number; items: RequestRecord[] }>(`/api/requests?${params.toString()}`);
    setItems(res.items);
    setTotal(res.total);
    setLoaded(true);
  };

  useEffect(() => {
    load().catch(() => setLoaded(true));
  }, [statusFilter, offset]);

  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelected(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected]);

  const copyPreview = (kind: "prompt" | "response", text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedBlock(kind);
    setTimeout(() => setCopiedBlock((cur) => (cur === kind ? null : cur)), 1500);
  };

  if (!loaded) return <TableSkeleton rows={8} />;

  return (
    <div className="space-y-5 cascade-in">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[clamp(1.375rem,2vw,1.625rem)] font-semibold text-[#111111] dark:text-[#F5F5F4] tracking-[-0.03em] leading-[1.15]">
            {t("requestsTitle")}
          </h1>
          <p className="text-[13px] text-[#575753] dark:text-[#A1A1AA] mt-1">
            {t("requestsSubtitle")} (<span className="font-mono tabular-nums">{total.toLocaleString()}</span>)
          </p>
        </div>

        <div className="w-full sm:w-auto flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:flex-initial">
            <Search
              className="w-3.5 h-3.5 text-[#8A8A84] dark:text-[#6E6E77] absolute left-3 top-3 sm:top-2.5"
              strokeWidth={1.6}
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && (setOffset(0), load())}
              placeholder="model, key, call id..."
              className="input-field pl-8 pr-3 py-2 sm:py-1.5 text-[12px] w-full sm:w-56"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => {
              setOffset(0);
              setStatusFilter(e.target.value);
            }}
            className="input-field w-auto px-2.5 py-2 sm:py-1.5 text-[12px]"
          >
            <option value="">{t("allStatuses")}</option>
            <option value="success">{t("success")}</option>
            <option value="error">{t("error")}</option>
          </select>
          <button
            type="button"
            onClick={() => {
              setOffset(0);
              load();
            }}
            className="btn-primary px-3.5 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 text-[12px]"
          >
            {t("filter")}
          </button>
        </div>
      </div>

      <div className="surface-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12px] min-w-[660px]">
            <thead className="table-head">
              <tr>
                <th className="px-5 py-2.5 font-medium">Timestamp</th>
                <th className="px-4 py-2.5 font-medium">{t("status")}</th>
                <th className="px-4 py-2.5 font-medium">{t("apiKeyAlias")}</th>
                <th className="px-4 py-2.5 font-medium">{t("model")}</th>
                <th className="px-4 py-2.5 font-medium">{t("machine")}</th>
                <th className="px-4 py-2.5 font-medium">{t("latency")}</th>
                <th className="px-5 py-2.5 font-medium text-right">{t("tokens")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAEAE6] dark:divide-white/[0.06] font-mono tabular-nums">
              {items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-12 text-center font-sans text-xs text-[#8A8A84] dark:text-[#6E6E77]">
                    {t("cmdNoMatch")}
                  </td>
                </tr>
              ) : (
                items.map((r) => (
                  <tr
                    key={r.id}
                    onClick={() => {
                      setCopiedBlock(null);
                      setSelected(r);
                    }}
                    className="hover:bg-[#FAFAFA] dark:hover:bg-white/[0.03] cursor-pointer transition-colors"
                  >
                    <td className="px-5 py-3 text-[#8A8A84] dark:text-[#6E6E77] whitespace-nowrap">
                      {r.timestamp.replace("T", " ").slice(0, 19)}
                    </td>
                    <td className="px-4 py-3 font-sans">
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="px-4 py-3 font-sans text-[#575753] dark:text-[#A1A1AA]">{r.api_key_alias}</td>
                    <td className="px-4 py-3 font-sans font-medium text-[#111111] dark:text-[#F5F5F4]">
                      {r.requested_model}
                    </td>
                    <td className="px-4 py-3 font-sans text-[#575753] dark:text-[#A1A1AA]">
                      {r.machine_name || "--"}
                    </td>
                    <td className="px-4 py-3">{r.latency_ms} ms</td>
                    <td className="px-5 py-3 text-right">{r.total_tokens}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="px-5 py-3 border-t border-[#EAEAE6] dark:border-white/[0.06] bg-[#FAFAFA] dark:bg-white/[0.02] flex items-center justify-between text-[12px] text-[#8A8A84] dark:text-[#6E6E77]">
          <span className="font-mono tabular-nums">
            {total === 0 ? 0 : offset + 1}–{Math.min(offset + 40, total)} / {total}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={offset === 0}
              onClick={() => setOffset((o) => Math.max(0, o - 40))}
              className="btn-secondary px-3 py-1.5 text-[12px]"
            >
              {t("prev")}
            </button>
            <button
              type="button"
              disabled={offset + 40 >= total}
              onClick={() => setOffset((o) => o + 40)}
              className="btn-secondary px-3 py-1.5 text-[12px]"
            >
              {t("next")}
            </button>
          </div>
        </div>
      </div>

      {selected && (
        <Portal>
          <div
            onClick={() => setSelected(null)}
            className="fixed inset-0 z-50 flex justify-end bg-black/40 dark:bg-black/65 backdrop-blur-[2px]"
          >
          <div
            onClick={(e) => e.stopPropagation()}
            className="drawer-slide-in w-full max-w-xl bg-white dark:bg-[#111113] h-full shadow-2xl border-l border-[#EAEAE6] dark:border-white/[0.08] p-6 overflow-y-auto space-y-5"
          >
            <div className="flex items-center justify-between border-b border-[#EAEAE6] dark:border-white/[0.06] pb-4">
              <div className="min-w-0">
                <div className="text-[11px] font-mono text-[#8A8A84] dark:text-[#6E6E77] truncate">
                  Call ID: {selected.call_id}
                </div>
                <h3 className="text-[16px] font-semibold tracking-[-0.02em] text-[#111111] dark:text-[#F5F5F4] mt-0.5 truncate">
                  {selected.requested_model}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="p-2 rounded-lg text-[#8A8A84] hover:text-[#111111] dark:hover:text-[#F5F5F4] hover:bg-[#F5F5F3] dark:hover:bg-white/[0.06]"
              >
                <X className="w-4 h-4" strokeWidth={1.6} />
              </button>
            </div>

            <div className="surface-card grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#EAEAE6] dark:divide-white/[0.06] text-[12px]">
              <div className="p-3.5">
                <div className="text-[11px] text-[#8A8A84] dark:text-[#6E6E77]">{t("status")}</div>
                <div className="mt-1">
                  <StatusBadge status={`${selected.status} (${selected.status_code})`} />
                </div>
              </div>
              <div className="p-3.5">
                <div className="text-[11px] text-[#8A8A84] dark:text-[#6E6E77]">{t("latency")} / TTFT</div>
                <div className="font-mono font-semibold mt-1 tabular-nums text-[#111111] dark:text-[#F5F5F4]">
                  {selected.latency_ms} ms / {selected.ttft_ms ?? "--"} ms
                </div>
              </div>
              <div className="p-3.5">
                <div className="text-[11px] text-[#8A8A84] dark:text-[#6E6E77]">{t("tokens")} (P/C)</div>
                <div className="font-mono font-semibold mt-1 tabular-nums text-[#111111] dark:text-[#F5F5F4]">
                  {selected.prompt_tokens} / {selected.completion_tokens}
                </div>
              </div>
            </div>

            {selected.error_message && (
              <div className="p-3.5 rounded-xl bg-[#FFF1F2] dark:bg-rose-500/10 border border-[#FECDD3] dark:border-rose-500/25 text-[12px] space-y-1.5">
                <div className="font-semibold text-[#BE123C] dark:text-rose-300">
                  {selected.error_category || t("error")}
                </div>
                <div className="text-[#9F1239] dark:text-rose-200">{selected.error_cause}</div>
                <div className="font-mono text-[#881337] dark:text-rose-100 break-words">
                  {selected.error_message}
                </div>
                {selected.suggested_action && (
                  <div className="text-[#9F1239] dark:text-rose-200 pt-1 border-t border-[#FECDD3]/60 dark:border-rose-500/20">
                    <strong>Action:</strong> {selected.suggested_action}
                  </div>
                )}
              </div>
            )}

            {selected.messages_preview && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#8A8A84] dark:text-[#6E6E77]">
                    Prompt
                  </span>
                  <button
                    type="button"
                    onClick={() => copyPreview("prompt", selected.messages_preview!)}
                    className="inline-flex items-center gap-1 text-[11px] text-[#575753] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-white"
                  >
                    {copiedBlock === "prompt" ? (
                      <Check className="w-3 h-3 text-[#10B981]" strokeWidth={1.6} />
                    ) : (
                      <Copy className="w-3 h-3" strokeWidth={1.6} />
                    )}
                    {copiedBlock === "prompt" ? t("copied") : t("copy")}
                  </button>
                </div>
                <pre className="p-3.5 rounded-xl bg-[#F5F5F3] dark:bg-[#161619] border border-[#EAEAE6] dark:border-white/[0.07] text-[12px] whitespace-pre-wrap font-mono text-[#111111] dark:text-[#F5F5F4]">
                  {selected.messages_preview}
                </pre>
              </div>
            )}

            {selected.response_preview && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#8A8A84] dark:text-[#6E6E77]">
                    Response
                  </span>
                  <button
                    type="button"
                    onClick={() => copyPreview("response", selected.response_preview!)}
                    className="inline-flex items-center gap-1 text-[11px] text-[#575753] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-white"
                  >
                    {copiedBlock === "response" ? (
                      <Check className="w-3 h-3 text-[#10B981]" strokeWidth={1.6} />
                    ) : (
                      <Copy className="w-3 h-3" strokeWidth={1.6} />
                    )}
                    {copiedBlock === "response" ? t("copied") : t("copy")}
                  </button>
                </div>
                <pre className="p-3.5 rounded-xl bg-[#F5F5F3] dark:bg-[#161619] border border-[#EAEAE6] dark:border-white/[0.07] text-[12px] whitespace-pre-wrap font-mono text-[#111111] dark:text-[#F5F5F4]">
                  {selected.response_preview}
                </pre>
              </div>
            )}
          </div>
        </div>
        </Portal>
      )}
    </div>
  );
};
