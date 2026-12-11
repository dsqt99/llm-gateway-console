import React, { useEffect, useState } from "react";
import { Copy, KeyRound, Plus, Trash2 } from "lucide-react";
import { apiFetch } from "../api/client";
import { ConfirmModal } from "../components/ConfirmModal";
import { TableSkeleton } from "../components/Skeleton";
import { StatusBadge } from "../components/StatusBadge";
import { useI18n } from "../i18n";
import { ApiKeyRecord, AuthUser } from "../types";

export const ApiKeysPage: React.FC<{ user: AuthUser }> = ({ user }) => {
  const { t } = useI18n();
  const [keys, setKeys] = useState<ApiKeyRecord[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState("");
  const [allowedCsv, setAllowedCsv] = useState("");
  const [rpmLimit, setRpmLimit] = useState("");
  const [createdKey, setCreatedKey] = useState<{ name: string; raw_key: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [delTarget, setDelTarget] = useState<ApiKeyRecord | null>(null);

  const canEdit = user.role === "admin" || user.role === "operator";

  const load = async () => {
    const res = await apiFetch<{ keys: ApiKeyRecord[] }>("/api/keys");
    setKeys(res.keys);
    setLoaded(true);
  };

  useEffect(() => {
    load().catch(() => setLoaded(true));
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiFetch<{ name: string; raw_key: string }>("/api/keys", {
      method: "POST",
      body: JSON.stringify({
        name,
        allowed_models: allowedCsv.split(",").map((s) => s.trim()).filter(Boolean),
        rpm_limit: rpmLimit ? Number(rpmLimit) : null,
      }),
    });
    setModalOpen(false);
    setName("");
    setAllowedCsv("");
    setRpmLimit("");
    setCreatedKey(res);
    setCopied(false);
    await load();
  };

  if (!loaded) return <TableSkeleton rows={4} />;

  return (
    <div className="space-y-4 cascade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[clamp(1.1875rem,1.5vw,1.375rem)] font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
            {t("keysTitle")}
          </h1>
          <p className="text-[13px] text-zinc-500 dark:text-zinc-400">{t("keysSubtitle")}</p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-medium"
          >
            <Plus className="w-3.5 h-3.5" />
            {t("createApiKey")}
          </button>
        )}
      </div>

      {createdKey && (
        <div className="p-4 rounded-2xl bg-[#FFFBEB] dark:bg-amber-950/40 border border-[#FDE68A] dark:border-amber-800/60 space-y-2">
          <div className="text-xs font-semibold text-[#B45309] dark:text-amber-300">
            Save key "{createdKey.name}" (shown once):
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <code className="flex-1 px-3 py-2 rounded-lg bg-white dark:bg-[#14161B] border border-[#FDE68A] dark:border-amber-800/60 font-mono text-xs text-zinc-900 dark:text-zinc-100 select-all break-all">
              {createdKey.raw_key}
            </code>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(createdKey.raw_key);
                  setCopied(true);
                }}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#B45309] text-white text-xs font-medium"
              >
                <Copy className="w-3.5 h-3.5" />
                {copied ? t("copied") : t("copy")}
              </button>
              <button type="button" onClick={() => setCreatedKey(null)} className="text-xs text-[#B45309] dark:text-amber-300 underline px-2">
                {t("done")}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="bg-white dark:bg-[#151821] rounded-2xl border border-zinc-200 dark:border-[#252A38] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[660px]">
            <thead className="bg-[#F1F3F6] dark:bg-[#1C202B] text-zinc-500 uppercase tracking-[0.06em]">
              <tr>
                <th className="px-4 py-2.5">{t("apiKeyAlias")}</th>
                <th className="px-4 py-2.5">Prefix</th>
                <th className="px-4 py-2.5">{t("model")}</th>
                <th className="px-4 py-2.5">RPM</th>
                <th className="px-4 py-2.5">{t("calls")}</th>
                <th className="px-4 py-2.5">{t("status")}</th>
                {canEdit && <th className="px-4 py-2.5 text-right">{t("actions")}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-[#252A38]">
              {keys.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-zinc-400">
                    <KeyRound className="w-6 h-6 mx-auto mb-2 opacity-50" />
                    <div>No virtual keys issued yet.</div>
                  </td>
                </tr>
              ) : (
                keys.map((k) => (
                  <tr key={k.id}>
                    <td className="px-4 py-3 font-medium text-zinc-900 dark:text-zinc-100">{k.name}</td>
                    <td className="px-4 py-3 font-mono text-zinc-500">{k.key_prefix}</td>
                    <td className="px-4 py-3 text-zinc-600 dark:text-zinc-300">{k.allowed_models.length ? k.allowed_models.join(", ") : "*"}</td>
                    <td className="px-4 py-3 font-mono tabular-nums">{k.rpm_limit ?? "--"}</td>
                    <td className="px-4 py-3 font-mono tabular-nums">{k.total_calls}</td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        disabled={!canEdit}
                        onClick={() => apiFetch(`/api/keys/${k.id}`, { method: "PATCH", body: JSON.stringify({ active: !k.active }) }).then(load)}
                      >
                        <StatusBadge status={k.active ? "Active" : "Disabled"} />
                      </button>
                    </td>
                    {canEdit && (
                      <td className="px-4 py-3 text-right">
                        <button type="button" onClick={() => setDelTarget(k)} className="p-1.5 text-zinc-400 hover:text-[#E11D48]">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 backdrop-blur-[2px] p-4">
          <div className="bg-white dark:bg-[#151821] rounded-2xl border border-zinc-200 dark:border-[#252A38] shadow-2xl max-w-md w-full max-h-[90vh] overflow-y-auto p-5 cascade-in">
            <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 mb-3">{t("createApiKey")}</h3>
            <form onSubmit={handleCreate} className="space-y-3 text-sm">
              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">{t("apiKeyAlias")}</label>
                <input value={name} onChange={(e) => setName(e.target.value)} required pattern="^[a-zA-Z0-9_.-]+$" className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-[#2A3042] bg-white dark:bg-[#1C202B]" placeholder="openwebui-prod" />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">{t("model")} (comma-separated)</label>
                <input value={allowedCsv} onChange={(e) => setAllowedCsv(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-[#2A3042] bg-white dark:bg-[#1C202B] font-mono text-xs" placeholder="Qwen/Qwen4-35B-A3B-FP8" />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">RPM Limit</label>
                <input type="number" value={rpmLimit} onChange={(e) => setRpmLimit(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-[#2A3042] bg-white dark:bg-[#1C202B]" placeholder="120" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModalOpen(false)} className="px-3.5 py-2 sm:py-1.5 rounded-lg border border-zinc-200 dark:border-[#2A3042]">{t("cancel")}</button>
                <button type="submit" className="px-4 py-2 sm:py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-white font-medium">{t("create")}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(delTarget)}
        title={t("remove")}
        message={`${t("remove")} "${delTarget?.name}"?`}
        confirmLabel={t("remove")}
        danger
        onCancel={() => setDelTarget(null)}
        onConfirm={async () => {
          if (delTarget) {
            await apiFetch(`/api/keys/${delTarget.id}`, { method: "DELETE" });
            setDelTarget(null);
            await load();
          }
        }}
      />
    </div>
  );
};
