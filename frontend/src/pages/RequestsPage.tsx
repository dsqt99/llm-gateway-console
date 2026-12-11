import React, { useEffect, useState } from "react";
import { Search, X } from "lucide-react";
import { apiFetch } from "../api/client";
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

  if (!loaded) return <TableSkeleton rows={8} />;

  return (
    <div className="space-y-4 cascade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[clamp(1.1875rem,1.5vw,1.375rem)] font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
            {t("requestsTitle")}
          </h1>
          <p className="text-[13px] text-zinc-500 dark:text-zinc-400">
            {t("requestsSubtitle")} (<span className="font-mono">{total.toLocaleString()}</span>)
          </p>
        </div>

        <div className="w-full sm:w-auto flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:flex-initial">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-3 sm:top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && (setOffset(0), load())}
              placeholder="model, key, call id..."
              className="pl-8 pr-3 py-2 sm:py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-[#2A3042] bg-white dark:bg-[#151821] w-full sm:w-56"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => {
              setOffset(0);
              setStatusFilter(e.target.value);
            }}
            className="px-2.5 py-2 sm:py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-[#2A3042] bg-white dark:bg-[#151821]"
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
            className="px-3.5 py-2 sm:py-1.5 text-xs font-medium rounded-lg bg-brand hover:bg-brand-hover text-white"
          >
            {t("filter")}
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-[#151821] rounded-2xl border border-zinc-200 dark:border-[#252A38] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[660px]">
            <thead className="bg-[#F1F3F6] dark:bg-[#1C202B] text-zinc-500 uppercase tracking-[0.06em]">
              <tr>
                <th className="px-4 py-2.5">Timestamp</th>
                <th className="px-4 py-2.5">{t("status")}</th>
                <th className="px-4 py-2.5">{t("apiKeyAlias")}</th>
                <th className="px-4 py-2.5">{t("model")}</th>
                <th className="px-4 py-2.5">{t("machine")}</th>
                <th className="px-4 py-2.5">{t("latency")}</th>
                <th className="px-4 py-2.5">{t("tokens")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-[#252A38] font-mono tabular-nums">
              {items.map((r) => (
                <tr
                  key={r.id}
                  onClick={() => setSelected(r)}
                  className="hover:bg-brand-soft/40 dark:hover:bg-[#1C202B] cursor-pointer"
                >
                  <td className="px-4 py-2.5 text-zinc-500 whitespace-nowrap">
                    {r.timestamp.replace("T", " ").slice(0, 19)}
                  </td>
                  <td className="px-4 py-2.5 font-sans">
                    <StatusBadge status={r.status} />
                  </td>
                  <td className="px-4 py-2.5 font-sans text-zinc-700 dark:text-zinc-300">{r.api_key_alias}</td>
                  <td className="px-4 py-2.5 font-sans font-medium text-zinc-900 dark:text-zinc-100">{r.requested_model}</td>
                  <td className="px-4 py-2.5 font-sans text-zinc-600 dark:text-zinc-400">{r.machine_name || "--"}</td>
                  <td className="px-4 py-2.5">{r.latency_ms} ms</td>
                  <td className="px-4 py-2.5">{r.total_tokens}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="px-4 py-2.5 border-t border-zinc-100 dark:border-[#252A38] flex items-center justify-between text-xs text-zinc-500">
          <span className="font-mono tabular-nums">
            {total === 0 ? 0 : offset + 1}–{Math.min(offset + 40, total)} / {total}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={offset === 0}
              onClick={() => setOffset((o) => Math.max(0, o - 40))}
              className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-[#2A3042] disabled:opacity-40"
            >
              {t("prev")}
            </button>
            <button
              type="button"
              disabled={offset + 40 >= total}
              onClick={() => setOffset((o) => o + 40)}
              className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-[#2A3042] disabled:opacity-40"
            >
              {t("next")}
            </button>
          </div>
        </div>
      </div>

      {selected && (
        <div className="fixed inset-0 z-40 flex justify-end bg-zinc-950/40 backdrop-blur-[1px]">
          <div className="w-full max-w-xl bg-white dark:bg-[#151821] h-full shadow-2xl border-l border-zinc-200 dark:border-[#252A38] p-5 overflow-y-auto space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-100 dark:border-[#252A38] pb-3">
              <div>
                <div className="text-[11px] font-mono text-zinc-400">Call ID: {selected.call_id}</div>
                <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">{selected.requested_model}</h3>
              </div>
              <button type="button" onClick={() => setSelected(null)} className="p-2 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              <div className="p-2.5 rounded-xl bg-[#F1F3F6] dark:bg-[#1C202B] border border-zinc-200 dark:border-[#2A3042]">
                <div className="text-zinc-400">{t("status")}</div>
                <div className="mt-1"><StatusBadge status={`${selected.status} (${selected.status_code})`} /></div>
              </div>
              <div className="p-2.5 rounded-xl bg-[#F1F3F6] dark:bg-[#1C202B] border border-zinc-200 dark:border-[#2A3042]">
                <div className="text-zinc-400">{t("latency")} / TTFT</div>
                <div className="font-mono font-semibold mt-1 tabular-nums">{selected.latency_ms} ms / {selected.ttft_ms ?? "--"} ms</div>
              </div>
              <div className="p-2.5 rounded-xl bg-[#F1F3F6] dark:bg-[#1C202B] border border-zinc-200 dark:border-[#2A3042]">
                <div className="text-zinc-400">{t("tokens")} (P/C)</div>
                <div className="font-mono font-semibold mt-1 tabular-nums">{selected.prompt_tokens} / {selected.completion_tokens}</div>
              </div>
            </div>

            {selected.error_message && (
              <div className="p-3 rounded-xl bg-[#FFF1F2] dark:bg-rose-950/40 border border-[#FECDD3] dark:border-rose-800/60 text-xs space-y-1">
                <div className="font-semibold text-[#BE123C] dark:text-rose-300">{selected.error_category || t("error")}</div>
                <div className="text-rose-700 dark:text-rose-200">{selected.error_cause}</div>
                <div className="font-mono text-rose-900 dark:text-rose-100 break-words">{selected.error_message}</div>
                {selected.suggested_action && (
                  <div className="text-rose-800 dark:text-rose-200 pt-1"><strong>Action:</strong> {selected.suggested_action}</div>
                )}
              </div>
            )}

            {selected.messages_preview && (
              <div>
                <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">Prompt</div>
                <pre className="p-3 rounded-xl bg-[#F1F3F6] dark:bg-[#1C202B] border border-zinc-200 dark:border-[#2A3042] text-xs whitespace-pre-wrap font-mono text-zinc-700 dark:text-zinc-300">
                  {selected.messages_preview}
                </pre>
              </div>
            )}

            {selected.response_preview && (
              <div>
                <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">Response</div>
                <pre className="p-3 rounded-xl bg-[#F1F3F6] dark:bg-[#1C202B] border border-zinc-200 dark:border-[#2A3042] text-xs whitespace-pre-wrap font-mono text-zinc-700 dark:text-zinc-300">
                  {selected.response_preview}
                </pre>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
