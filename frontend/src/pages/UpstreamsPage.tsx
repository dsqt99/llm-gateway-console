import React, { useEffect, useState } from "react";
import { Plus, Trash2, UploadCloud, X } from "lucide-react";
import { apiFetch } from "../api/client";
import { ConfirmModal } from "../components/ConfirmModal";
import { Portal } from "../components/Portal";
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

  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setModalOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modalOpen]);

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
    <div className="space-y-5 cascade-in">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[clamp(1.375rem,2vw,1.625rem)] font-semibold text-[#111111] dark:text-[#F5F5F4] tracking-[-0.03em] leading-[1.15]">
            {t("upstreamsTitle")}
          </h1>
          <p className="text-[13px] text-[#575753] dark:text-[#A1A1AA] mt-1 max-w-[65ch]">
            {t("upstreamsSubtitle")}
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
              {t("syncConfig")}
            </button>
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="btn-primary px-3.5 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 text-[12px]"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={1.6} />
              {t("addUpstream")}
            </button>
          </div>
        )}
      </div>

      {msg && (
        <div className="p-3.5 rounded-xl bg-[#ECFDF5] dark:bg-emerald-500/10 border border-[#A7F3D0] dark:border-emerald-500/25 text-[12px] text-[#047857] dark:text-emerald-300 flex justify-between items-center gap-2">
          <span className="font-mono">{msg}</span>
          <button type="button" onClick={() => setMsg(null)} className="underline">
            {t("close")}
          </button>
        </div>
      )}

      <div className="surface-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12px] min-w-[700px]">
            <thead className="table-head">
              <tr>
                <th className="px-5 py-2.5 font-medium">{t("model")}</th>
                <th className="px-4 py-2.5 font-medium">Upstream Target</th>
                <th className="px-4 py-2.5 font-medium">{t("machine")}</th>
                <th className="px-4 py-2.5 font-medium">Mode</th>
                <th className="px-4 py-2.5 font-medium">Capabilities</th>
                <th className="px-4 py-2.5 font-medium">Max Parallel</th>
                {canEdit && <th className="px-5 py-2.5 font-medium text-right">{t("actions")}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAEAE6] dark:divide-white/[0.06]">
              {upstreams.map((u) => (
                <tr key={u.id} className="hover:bg-[#FAFAFA] dark:hover:bg-white/[0.02] transition-colors">
                  <td className="px-5 py-3.5 font-medium text-[#111111] dark:text-[#F5F5F4]">{u.model_name}</td>
                  <td className="px-4 py-3.5 font-mono">
                    <div className="text-[#111111] dark:text-[#F5F5F4]">{u.upstream_model}</div>
                    <div className="text-[11px] text-[#8A8A84] dark:text-[#6E6E77]">{u.api_base}</div>
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="text-[#111111] dark:text-[#F5F5F4]">{u.machine_name || "--"}</div>
                    <div className="mt-1">
                      <StatusBadge status={u.machine_status} />
                    </div>
                  </td>
                  <td className="px-4 py-3.5 font-mono uppercase text-[11px] text-[#575753] dark:text-[#A1A1AA]">
                    {u.mode}
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex flex-wrap gap-1">
                      {u.supports_vision && (
                        <span className="px-1.5 py-0.5 rounded-md bg-[#F5F5F3] dark:bg-white/[0.05] border border-[#E4E4E0] dark:border-white/[0.09] text-[#575753] dark:text-[#A1A1AA] font-mono text-[10.5px]">
                          vision
                        </span>
                      )}
                      {u.supports_tools && (
                        <span className="px-1.5 py-0.5 rounded-md bg-[#F0FDFA] dark:bg-[#0D9488]/15 border border-[#99F6E4] dark:border-[#2DD4BF]/30 text-[#0F766E] dark:text-[#5EEAD4] font-mono text-[10.5px]">
                          tools
                        </span>
                      )}
                      {u.supports_reasoning && (
                        <span className="px-1.5 py-0.5 rounded-md bg-[#F5F5F3] dark:bg-white/[0.05] border border-[#E4E4E0] dark:border-white/[0.09] text-[#111111] dark:text-[#F5F5F4] font-mono text-[10.5px]">
                          reasoning
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3.5 font-mono tabular-nums">{u.max_parallel_requests}</td>
                  {canEdit && (
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => setDelTarget(u)}
                        className="p-1.5 text-[#8A8A84] hover:text-[#E11D48] transition-colors"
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
              <h3 className="text-[15px] font-semibold text-[#111111] dark:text-[#F5F5F4]">{t("addUpstream")}</h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-[#8A8A84] hover:text-[#111111] dark:hover:text-[#F5F5F4]"
              >
                <X className="w-4 h-4" strokeWidth={1.6} />
              </button>
            </div>
            <form onSubmit={handleAdd} className="space-y-3.5 text-[13px]">
              <div>
                <label className="block text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA] mb-1">
                  {t("model")}
                </label>
                <input
                  value={modelName}
                  onChange={(e) => setModelName(e.target.value)}
                  required
                  className="input-field"
                  placeholder="my-llm-model"
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA] mb-1">
                  Upstream Model
                </label>
                <input
                  value={upstreamModel}
                  onChange={(e) => setUpstreamModel(e.target.value)}
                  className="input-field font-mono text-xs"
                  placeholder="hosted_vllm/org/model-name"
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA] mb-1">
                  API Base URL
                </label>
                <input
                  value={apiBase}
                  onChange={(e) => setApiBase(e.target.value)}
                  required
                  className="input-field font-mono text-xs"
                  placeholder="http://vllm-worker:8000/v1"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA] mb-1">
                    {t("machine")}
                  </label>
                  <select value={machineId} onChange={(e) => setMachineId(e.target.value)} className="input-field px-2">
                    <option value="">Auto</option>
                    {machines.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA] mb-1">
                    Mode
                  </label>
                  <select value={mode} onChange={(e) => setMode(e.target.value)} className="input-field px-2">
                    <option value="chat">chat</option>
                    <option value="embedding">embedding</option>
                    <option value="rerank">rerank</option>
                    <option value="image_generation">image_generation</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA] mb-1">
                    Max Parallel
                  </label>
                  <input
                    type="number"
                    value={maxParallel}
                    onChange={(e) => setMaxParallel(Number(e.target.value))}
                    className="input-field px-2 font-mono"
                  />
                </div>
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
