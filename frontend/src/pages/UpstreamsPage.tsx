import React, { useEffect, useState } from "react";
import { Plus, Trash2, UploadCloud } from "lucide-react";
import { apiFetch } from "../api/client";
import { ConfirmModal } from "../components/ConfirmModal";
import { TableSkeleton } from "../components/Skeleton";
import { StatusBadge } from "../components/StatusBadge";
import { useI18n } from "../i18n";
import { AuthUser, MachineRecord, UpstreamRecord } from "../types";

export const UpstreamsPage: React.FC<{ user: AuthUser }> = ({ user }) => {
  const { t } = useI18n();
  const [upstreams, setUpstreams] = useState<UpstreamRecord[]>([]);
  const [machines, setMachines] = useState<MachineRecord[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [modelName, setModelName] = useState("");
  const [upstreamModel, setUpstreamModel] = useState("");
  const [apiBase, setApiBase] = useState("");
  const [machineId, setMachineId] = useState<string>("");
  const [mode, setMode] = useState("chat");
  const [maxParallel, setMaxParallel] = useState(16);
  const [msg, setMsg] = useState<string | null>(null);
  const [delTarget, setDelTarget] = useState<UpstreamRecord | null>(null);

  const canEdit = user.role === "admin" || user.role === "operator";

  const load = async () => {
    const [uRes, mRes] = await Promise.all([
      apiFetch<{ upstreams: UpstreamRecord[] }>("/api/upstreams"),
      apiFetch<{ machines: MachineRecord[] }>("/api/machines"),
    ]);
    setUpstreams(uRes.upstreams);
    setMachines(mRes.machines);
    setLoaded(true);
  };

  useEffect(() => {
    load().catch(() => setLoaded(true));
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch("/api/upstreams", {
      method: "POST",
      body: JSON.stringify({
        model_name: modelName,
        upstream_model: upstreamModel || `hosted_vllm/${modelName}`,
        api_base: apiBase,
        machine_id: machineId ? Number(machineId) : null,
        mode,
        max_parallel_requests: maxParallel,
        weight: 1.0,
        priority: 100,
        enabled: true,
      }),
    });
    setModalOpen(false);
    setModelName("");
    setUpstreamModel("");
    await load();
  };

  const handleSync = async () => {
    const res = await apiFetch<{ synced_models: number }>("/api/upstreams/sync", { method: "POST" });
    setMsg(`Synced ${res.synced_models} upstreams -> litellm_config.yaml`);
  };

  if (!loaded) return <TableSkeleton rows={6} />;

  return (
    <div className="space-y-4 cascade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[clamp(1.1875rem,1.5vw,1.375rem)] font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
            {t("upstreamsTitle")}
          </h1>
          <p className="text-[13px] text-zinc-500 dark:text-zinc-400">{t("upstreamsSubtitle")}</p>
        </div>
        {canEdit && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSync}
              className="inline-flex items-center gap-1.5 px-3 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 rounded-lg border border-zinc-200 dark:border-[#252A38] bg-white dark:bg-[#151821] text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-[#1C202B]"
            >
              <UploadCloud className="w-3.5 h-3.5 text-brand" />
              {t("syncConfig")}
            </button>
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-medium"
            >
              <Plus className="w-3.5 h-3.5" />
              {t("addUpstream")}
            </button>
          </div>
        )}
      </div>

      {msg && (
        <div className="p-3 rounded-xl bg-[#ECFDF3] dark:bg-emerald-950/40 border border-[#BBF7D0] dark:border-emerald-800/50 text-xs text-[#15803D] dark:text-emerald-300 flex justify-between">
          <span className="font-mono">{msg}</span>
          <button type="button" onClick={() => setMsg(null)} className="underline">{t("close")}</button>
        </div>
      )}

      <div className="bg-white dark:bg-[#151821] rounded-2xl border border-zinc-200 dark:border-[#252A38] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[700px]">
            <thead className="bg-[#F1F3F6] dark:bg-[#1C202B] text-zinc-500 uppercase tracking-[0.06em]">
              <tr>
                <th className="px-4 py-2.5">{t("model")}</th>
                <th className="px-4 py-2.5">Upstream Target</th>
                <th className="px-4 py-2.5">{t("machine")}</th>
                <th className="px-4 py-2.5">Mode</th>
                <th className="px-4 py-2.5">Capabilities</th>
                <th className="px-4 py-2.5">Max Parallel</th>
                {canEdit && <th className="px-4 py-2.5 text-right">{t("actions")}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-[#252A38]">
              {upstreams.map((u) => (
                <tr key={u.id} className="hover:bg-zinc-50/70 dark:hover:bg-[#1C202B]/60">
                  <td className="px-4 py-3 font-medium text-zinc-900 dark:text-zinc-100">{u.model_name}</td>
                  <td className="px-4 py-3 font-mono">
                    <div className="text-zinc-700 dark:text-zinc-300">{u.upstream_model}</div>
                    <div className="text-[11px] text-zinc-400">{u.api_base}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="text-zinc-800 dark:text-zinc-200">{u.machine_name || "--"}</div>
                    <div className="mt-0.5"><StatusBadge status={u.machine_status} /></div>
                  </td>
                  <td className="px-4 py-3 font-mono uppercase text-[11px] text-zinc-500">{u.mode}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {u.supports_vision && <span className="px-1.5 py-0.5 rounded bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 text-[10px]">vision</span>}
                      {u.supports_tools && <span className="px-1.5 py-0.5 rounded bg-brand-soft dark:bg-brand/20 text-brand dark:text-[#A5B4FC] text-[10px]">tools</span>}
                      {u.supports_reasoning && <span className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-[#1C202B] text-zinc-700 dark:text-zinc-300 text-[10px]">reasoning</span>}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono tabular-nums">{u.max_parallel_requests}</td>
                  {canEdit && (
                    <td className="px-4 py-3 text-right">
                      <button type="button" onClick={() => setDelTarget(u)} className="p-1.5 text-zinc-400 hover:text-[#E11D48]">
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
            <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 mb-3">{t("addUpstream")}</h3>
            <form onSubmit={handleAdd} className="space-y-3 text-sm">
              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">{t("model")}</label>
                <input value={modelName} onChange={(e) => setModelName(e.target.value)} required className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-[#2A3042] bg-white dark:bg-[#1C202B]" placeholder="my-llm-model" />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">Upstream Model</label>
                <input value={upstreamModel} onChange={(e) => setUpstreamModel(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-[#2A3042] bg-white dark:bg-[#1C202B] font-mono text-xs" placeholder="hosted_vllm/org/model-name" />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">API Base URL</label>
                <input value={apiBase} onChange={(e) => setApiBase(e.target.value)} required className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-[#2A3042] bg-white dark:bg-[#1C202B] font-mono text-xs" placeholder="http://vllm-worker:8000/v1" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">{t("machine")}</label>
                  <select value={machineId} onChange={(e) => setMachineId(e.target.value)} className="w-full px-2 py-2 rounded-lg border border-zinc-200 dark:border-[#2A3042] bg-white dark:bg-[#1C202B]">
                    <option value="">Auto</option>
                    {machines.map((m) => (
                      <option key={m.id} value={m.id}>{m.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">Mode</label>
                  <select value={mode} onChange={(e) => setMode(e.target.value)} className="w-full px-2 py-2 rounded-lg border border-zinc-200 dark:border-[#2A3042] bg-white dark:bg-[#1C202B]">
                    <option value="chat">chat</option>
                    <option value="embedding">embedding</option>
                    <option value="rerank">rerank</option>
                    <option value="image_generation">image_generation</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">Max Parallel</label>
                  <input type="number" value={maxParallel} onChange={(e) => setMaxParallel(Number(e.target.value))} className="w-full px-2 py-2 rounded-lg border border-zinc-200 dark:border-[#2A3042] bg-white dark:bg-[#1C202B]" />
                </div>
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
        open={Boolean(delTarget)}
        title={t("remove")}
        message={`${t("remove")} "${delTarget?.model_name}"?`}
        confirmLabel={t("remove")}
        danger
        onCancel={() => setDelTarget(null)}
        onConfirm={async () => {
          if (delTarget) {
            await apiFetch(`/api/upstreams/${delTarget.id}`, { method: "DELETE" });
            setDelTarget(null);
            await load();
          }
        }}
      />
    </div>
  );
};
