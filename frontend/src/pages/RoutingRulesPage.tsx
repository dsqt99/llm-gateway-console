import React, { useEffect, useState } from "react";
import { Plus, Trash2, UploadCloud, X } from "lucide-react";
import { apiFetch } from "../api/client";
import { ConfirmModal } from "../components/ConfirmModal";
import { Portal } from "../components/Portal";
import { TableSkeleton } from "../components/Skeleton";
import { StatusBadge } from "../components/StatusBadge";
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

  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setModalOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modalOpen]);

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
    <div className="space-y-5 cascade-in">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[clamp(1.375rem,2vw,1.625rem)] font-semibold text-[#111111] dark:text-[#F5F5F4] tracking-[-0.03em] leading-[1.15]">
            {t("routingTitle")}
          </h1>
          <p className="text-[13px] text-[#575753] dark:text-[#A1A1AA] mt-1 max-w-[65ch]">
            {t("routingSubtitle")}
          </p>
        </div>
        {canEdit && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSync}
              className="btn-secondary px-3 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 text-[12px]"
            >
              <UploadCloud className="w-3.5 h-3.5 text-[#0D9488] dark:text-[#2DD4BF]" strokeWidth={1.6} />
              {t("syncToLitellm")}
            </button>
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="btn-primary px-3.5 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 text-[12px]"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={1.6} />
              {t("newRule")}
            </button>
          </div>
        )}
      </div>

      {statusMsg && (
        <div className="p-3.5 rounded-xl bg-[#ECFDF5] dark:bg-emerald-500/10 border border-[#A7F3D0] dark:border-emerald-500/25 text-[12px] text-[#047857] dark:text-emerald-300 flex items-center justify-between gap-2">
          <span className="font-mono">{statusMsg}</span>
          <button type="button" onClick={() => setStatusMsg(null)} className="underline">
            {t("dismiss")}
          </button>
        </div>
      )}

      <div className="surface-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px] min-w-[700px]">
            <thead className="table-head">
              <tr>
                <th className="px-5 py-2.5 font-medium">{t("ruleName")}</th>
                <th className="px-4 py-2.5 font-medium">{t("matchModel")}</th>
                <th className="px-4 py-2.5 font-medium">{t("strategy")}</th>
                <th className="px-4 py-2.5 font-medium">{t("targetsFallbacks")}</th>
                <th className="px-4 py-2.5 font-medium">{t("priority")}</th>
                <th className="px-4 py-2.5 font-medium">{t("status")}</th>
                {canEdit && <th className="px-5 py-2.5 font-medium text-right">{t("actions")}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAEAE6] dark:divide-white/[0.06]">
              {rules.map((r) => (
                <tr key={r.id} className="hover:bg-[#FAFAFA] dark:hover:bg-white/[0.02] transition-colors">
                  <td className="px-5 py-3.5">
                    <div className="font-medium text-[#111111] dark:text-[#F5F5F4]">{r.name}</div>
                    {r.description && <div className="text-[11px] text-[#8A8A84] dark:text-[#6E6E77]">{r.description}</div>}
                  </td>
                  <td className="px-4 py-3.5 font-mono text-[12px] text-[#0F766E] dark:text-[#5EEAD4]">
                    {r.match_model}
                  </td>
                  <td className="px-4 py-3.5 text-[11.5px]">
                    <span className="px-2 py-0.5 rounded-md bg-[#F0FDFA] dark:bg-[#0D9488]/15 text-[#0F766E] dark:text-[#5EEAD4] border border-[#99F6E4] dark:border-[#2DD4BF]/30 font-mono">
                      {r.strategy}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-[12px] font-mono">
                    <div className="text-[#111111] dark:text-[#F5F5F4]">{r.targets.join(" → ") || "--"}</div>
                    {r.fallback_chain.length > 0 && (
                      <div className="text-[11px] text-[#8A8A84] dark:text-[#6E6E77]">
                        fallback: {r.fallback_chain.join(", ")}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3.5 font-mono tabular-nums text-[12px]">{r.priority}</td>
                  <td className="px-4 py-3.5">
                    <button type="button" disabled={!canEdit} onClick={() => toggleRule(r)}>
                      <StatusBadge status={r.enabled ? t("enabled") : t("disabled")} />
                    </button>
                  </td>
                  {canEdit && (
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(r)}
                        className="p-1.5 rounded-md text-[#8A8A84] hover:text-[#E11D48] transition-colors"
                        title={t("delete")}
                      >
                        <Trash2 className="w-4 h-4" strokeWidth={1.6} />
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
        <Portal>
          <div
            onClick={() => setModalOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 dark:bg-black/70 backdrop-blur-[2px] p-4"
          >
          <div
            onClick={(e) => e.stopPropagation()}
            className="surface-card max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl cascade-in"
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-[15px] font-semibold text-[#111111] dark:text-[#F5F5F4]">{t("newRule")}</h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-[#8A8A84] hover:text-[#111111] dark:hover:text-[#F5F5F4]"
              >
                <X className="w-4 h-4" strokeWidth={1.6} />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3.5 text-[13px]">
              <div>
                <label className="block text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA] mb-1">
                  {t("ruleName")}
                </label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  className="input-field"
                  placeholder="Primary Chat Route"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA] mb-1">
                    {t("matchModel")}
                  </label>
                  <input
                    value={matchModel}
                    onChange={(e) => setMatchModel(e.target.value)}
                    required
                    className="input-field font-mono text-xs"
                    placeholder="default"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA] mb-1">
                    {t("strategy")}
                  </label>
                  <select value={strategy} onChange={(e) => setStrategy(e.target.value)} className="input-field">
                    <option value="least-busy">least-busy</option>
                    <option value="simple-shuffle">simple-shuffle</option>
                    <option value="latency-based-routing">latency-based-routing</option>
                    <option value="primary-with-fallback">primary-with-fallback</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA] mb-1">
                  {t("targetsFallbacks")}
                </label>
                <input
                  value={targetsCsv}
                  onChange={(e) => setTargetsCsv(e.target.value)}
                  className="input-field font-mono text-xs"
                  placeholder="vllm-worker-1"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA] mb-1">
                    Fallback
                  </label>
                  <input
                    value={fallbackCsv}
                    onChange={(e) => setFallbackCsv(e.target.value)}
                    className="input-field font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA] mb-1">
                    {t("priority")}
                  </label>
                  <input
                    type="number"
                    value={priority}
                    onChange={(e) => setPriority(Number(e.target.value))}
                    className="input-field font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA] mb-1">
                  Description
                </label>
                <input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="input-field"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-[#EAEAE6] dark:border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="btn-secondary px-3.5 py-2 sm:py-1.5 text-[13px]"
                >
                  {t("cancel")}
                </button>
                <button type="submit" className="btn-primary px-4 py-2 sm:py-1.5 text-[13px]">
                  {t("save")}
                </button>
              </div>
            </form>
          </div>
        </div>
        </Portal>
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
