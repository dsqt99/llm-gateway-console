import React, { useEffect, useState } from "react";
import { Plus, Trash2, UploadCloud } from "lucide-react";
import { apiFetch } from "../api/client";
import { ConfirmModal } from "../components/ConfirmModal";
import { TableSkeleton } from "../components/Skeleton";
import { useI18n } from "../i18n";
import { AuthUser, RoutingRuleRecord } from "../types";

export const RoutingRulesPage: React.FC<{ user: AuthUser }> = ({ user }) => {
  const { t } = useI18n();
  const [rules, setRules] = useState<RoutingRuleRecord[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState("");
  const [matchModel, setMatchModel] = useState("");
  const [strategy, setStrategy] = useState("least-busy");
  const [targetsCsv, setTargetsCsv] = useState("");
  const [fallbackCsv, setFallbackCsv] = useState("");
  const [priority, setPriority] = useState(50);
  const [description, setDescription] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RoutingRuleRecord | null>(null);

  const canEdit = user.role === "admin" || user.role === "operator";

  const load = async () => {
    const res = await apiFetch<{ rules: RoutingRuleRecord[] }>("/api/routing-rules");
    setRules(res.rules);
    setLoaded(true);
  };

  useEffect(() => {
    load().catch(() => setLoaded(true));
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch("/api/routing-rules", {
      method: "POST",
      body: JSON.stringify({
        name,
        match_model: matchModel,
        strategy,
        targets: targetsCsv.split(",").map((s) => s.trim()).filter(Boolean),
        fallback_chain: fallbackCsv.split(",").map((s) => s.trim()).filter(Boolean),
        priority,
        enabled: true,
        description,
      }),
    });
    setModalOpen(false);
    setName("");
    setMatchModel("");
    setDescription("");
    await load();
  };

  const toggleRule = async (r: RoutingRuleRecord) => {
    await apiFetch(`/api/routing-rules/${r.id}`, {
      method: "PUT",
      body: JSON.stringify({
        name: r.name,
        match_model: r.match_model,
        strategy: r.strategy,
        targets: r.targets,
        fallback_chain: r.fallback_chain,
        priority: r.priority,
        enabled: !r.enabled,
        description: r.description,
      }),
    });
    await load();
  };

  const handleSync = async () => {
    const res = await apiFetch<{ synced_models: number; synced_rules: number }>("/api/routing-rules/sync", {
      method: "POST",
    });
    setStatusMsg(`Synced ${res.synced_models} models & ${res.synced_rules} rules -> litellm_config.yaml`);
  };

  if (!loaded) return <TableSkeleton rows={5} />;

  return (
    <div className="space-y-4 cascade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[clamp(1.1875rem,1.5vw,1.375rem)] font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
            {t("routingTitle")}
          </h1>
          <p className="text-[13px] text-zinc-500 dark:text-zinc-400">{t("routingSubtitle")}</p>
        </div>
        {canEdit && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSync}
              className="inline-flex items-center gap-1.5 px-3 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 rounded-lg border border-zinc-200 dark:border-[#252A38] bg-white dark:bg-[#151821] text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-[#1C202B]"
            >
              <UploadCloud className="w-3.5 h-3.5 text-brand" />
              {t("syncToLitellm")}
            </button>
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-medium"
            >
              <Plus className="w-3.5 h-3.5" />
              {t("newRule")}
            </button>
          </div>
        )}
      </div>

      {statusMsg && (
        <div className="p-3 rounded-xl bg-[#ECFDF3] dark:bg-emerald-950/40 border border-[#BBF7D0] dark:border-emerald-800/50 text-xs text-[#15803D] dark:text-emerald-300 flex items-center justify-between gap-2">
          <span className="font-mono">{statusMsg}</span>
          <button type="button" onClick={() => setStatusMsg(null)} className="underline">{t("dismiss")}</button>
        </div>
      )}

      <div className="bg-white dark:bg-[#151821] rounded-2xl border border-zinc-200 dark:border-[#252A38] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px] min-w-[700px]">
            <thead className="bg-[#F1F3F6] dark:bg-[#1C202B] text-zinc-500 text-[11px] uppercase tracking-[0.06em]">
              <tr>
                <th className="px-4 py-2.5">{t("ruleName")}</th>
                <th className="px-4 py-2.5">{t("matchModel")}</th>
                <th className="px-4 py-2.5">{t("strategy")}</th>
                <th className="px-4 py-2.5">{t("targetsFallbacks")}</th>
                <th className="px-4 py-2.5">{t("priority")}</th>
                <th className="px-4 py-2.5">{t("status")}</th>
                {canEdit && <th className="px-4 py-2.5 text-right">{t("actions")}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-[#252A38]">
              {rules.map((r) => (
                <tr key={r.id} className="hover:bg-zinc-50/70 dark:hover:bg-[#1C202B]/60">
                  <td className="px-4 py-3">
                    <div className="font-medium text-zinc-900 dark:text-zinc-100">{r.name}</div>
                    {r.description && <div className="text-[11px] text-zinc-400">{r.description}</div>}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-brand dark:text-[#8C98F8]">{r.match_model}</td>
                  <td className="px-4 py-3 text-xs">
                    <span className="px-2.5 py-0.5 rounded-full bg-brand-soft dark:bg-brand/20 text-brand dark:text-[#A5B4FC] border border-brand-border dark:border-brand/40 font-mono">
                      {r.strategy}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs font-mono">
                    <div className="text-zinc-800 dark:text-zinc-200">{r.targets.join(" → ") || "--"}</div>
                    {r.fallback_chain.length > 0 && (
                      <div className="text-[11px] text-zinc-400">fallback: {r.fallback_chain.join(", ")}</div>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono tabular-nums text-xs">{r.priority}</td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      disabled={!canEdit}
                      onClick={() => toggleRule(r)}
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${
                        r.enabled
                          ? "bg-[#ECFDF3] text-[#15803D] border-[#BBF7D0] dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60"
                          : "bg-zinc-100 text-zinc-500 border-zinc-200 dark:bg-[#1C202B] dark:text-zinc-400 dark:border-[#2A3042]"
                      }`}
                    >
                      {r.enabled ? t("enabled") : t("disabled")}
                    </button>
                  </td>
                  {canEdit && (
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(r)}
                        className="p-1.5 rounded-md text-zinc-400 hover:text-[#E11D48]"
                        title={t("delete")}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 backdrop-blur-[2px] p-4">
          <div className="bg-white dark:bg-[#151821] rounded-2xl border border-zinc-200 dark:border-[#252A38] shadow-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 cascade-in">
            <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 mb-3">{t("newRule")}</h3>
            <form onSubmit={handleCreate} className="space-y-3 text-sm">
              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">{t("ruleName")}</label>
                <input value={name} onChange={(e) => setName(e.target.value)} required className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-[#2A3042] bg-white dark:bg-[#1C202B]" placeholder="Primary Chat Route" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">{t("matchModel")}</label>
                  <input value={matchModel} onChange={(e) => setMatchModel(e.target.value)} required className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-[#2A3042] bg-white dark:bg-[#1C202B] font-mono text-xs" placeholder="default" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">{t("strategy")}</label>
                  <select value={strategy} onChange={(e) => setStrategy(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-[#2A3042] bg-white dark:bg-[#1C202B]">
                    <option value="least-busy">least-busy</option>
                    <option value="simple-shuffle">simple-shuffle</option>
                    <option value="latency-based-routing">latency-based-routing</option>
                    <option value="primary-with-fallback">primary-with-fallback</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">{t("targetsFallbacks")}</label>
                <input value={targetsCsv} onChange={(e) => setTargetsCsv(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-[#2A3042] bg-white dark:bg-[#1C202B] font-mono text-xs" placeholder="vllm-worker-1" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">Fallback</label>
                  <input value={fallbackCsv} onChange={(e) => setFallbackCsv(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-[#2A3042] bg-white dark:bg-[#1C202B] font-mono text-xs" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">{t("priority")}</label>
                  <input type="number" value={priority} onChange={(e) => setPriority(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-[#2A3042] bg-white dark:bg-[#1C202B]" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">Description</label>
                <input value={description} onChange={(e) => setDescription(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-[#2A3042] bg-white dark:bg-[#1C202B]" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModalOpen(false)} className="px-3.5 py-2 sm:py-1.5 rounded-lg border border-zinc-200 dark:border-[#2A3042]">{t("cancel")}</button>
                <button type="submit" className="px-4 py-2 sm:py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-white font-medium">{t("save")}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={t("delete")}
        message={`${t("delete")} "${deleteTarget?.name}"?`}
        confirmLabel={t("delete")}
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) {
            await apiFetch(`/api/routing-rules/${deleteTarget.id}`, { method: "DELETE" });
            setDeleteTarget(null);
            await load();
          }
        }}
      />
    </div>
  );
};
