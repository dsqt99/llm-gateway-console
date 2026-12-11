import React, { useEffect, useRef, useState } from "react";
import { Activity, Plus, Power, RotateCw, Trash2 } from "lucide-react";
import { apiFetch } from "../api/client";
import { ArcGauge } from "../components/ArcGauge";
import { ConfirmModal } from "../components/ConfirmModal";
import { CardSkeleton, KpiStripSkeleton } from "../components/Skeleton";
import { Sparkline } from "../components/Sparkline";
import { StatusBadge } from "../components/StatusBadge";
import { useI18n } from "../i18n";
import { AuthUser, GpuInfo, MachineRecord } from "../types";

export const MachinesPage: React.FC<{ user: AuthUser }> = ({ user }) => {
  const { t } = useI18n();
  const [machines, setMachines] = useState<MachineRecord[]>([]);
  const [gpus, setGpus] = useState<GpuInfo[]>([]);
  const [loadedOnce, setLoadedOnce] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState("");
  const [host, setHost] = useState("http://192.168.1.50:8000");
  const [mType, setMType] = useState("vllm");
  const [maxSlots, setMaxSlots] = useState(16);
  const [color, setColor] = useState("#4E5BD6");
  const [notes, setNotes] = useState("");
  const [probeMsg, setProbeMsg] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<{ machine: MachineRecord; action: "start" | "stop" | "restart" } | null>(null);
  const [delTarget, setDelTarget] = useState<MachineRecord | null>(null);
  const gpuHistRef = useRef<Record<number, number[]>>({});

  const canEdit = user.role === "admin" || user.role === "operator";

  const load = async () => {
    const res = await apiFetch<{ machines: MachineRecord[]; gpus: GpuInfo[] }>("/api/machines");
    for (const g of res.gpus) {
      const arr = gpuHistRef.current[g.index] || [];
      arr.push(g.memory_percent);
      if (arr.length > 20) arr.shift();
      gpuHistRef.current[g.index] = arr;
    }
    setMachines(res.machines);
    setGpus(res.gpus);
    setLoadedOnce(true);
  };

  useEffect(() => {
    load().catch(() => setLoadedOnce(true));
    const timer = setInterval(() => load().catch(() => {}), 4000);
    return () => clearInterval(timer);
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch("/api/machines", {
      method: "POST",
      body: JSON.stringify({
        name,
        host,
        machine_type: mType,
        max_slots: maxSlots,
        color,
        enabled: true,
        notes,
      }),
    });
    setModalOpen(false);
    setName("");
    setNotes("");
    await load();
  };

  const handleProbe = async (m: MachineRecord) => {
    const res = await apiFetch<{ ok: boolean; latency_ms: number; models?: string[]; error?: string }>(
      `/api/machines/${m.id}/probe`,
      { method: "POST" }
    );
    setProbeMsg(
      res.ok
        ? `Probe ${m.name}: OK (${res.latency_ms} ms) — ${(res.models || []).join(", ") || "none"}`
        : `Probe ${m.name}: FAILED (${res.error || "unreachable"})`
    );
  };

  if (!loadedOnce) {
    return (
      <div className="space-y-4">
        <KpiStripSkeleton count={4} />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <CardSkeleton heightClass="h-44" />
          <CardSkeleton heightClass="h-44" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 cascade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[clamp(1.1875rem,1.5vw,1.375rem)] font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
            {t("machinesTitle")}
          </h1>
          <p className="text-[13px] text-zinc-500 dark:text-zinc-400">{t("machinesSubtitle")}</p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-medium transition-transform active:scale-[0.98]"
          >
            <Plus className="w-3.5 h-3.5" />
            {t("addRemoteMachine")}
          </button>
        )}
      </div>

      {probeMsg && (
        <div className="p-3 rounded-xl bg-[#14161B] text-white border border-[#2E3444] text-xs flex justify-between items-center gap-3">
          <span className="font-mono break-all">{probeMsg}</span>
          <button type="button" onClick={() => setProbeMsg(null)} className="text-zinc-300 hover:text-white underline shrink-0">
            {t("close")}
          </button>
        </div>
      )}

      {/* GPU Rack Summary Strip */}
      {gpus.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {gpus.map((g) => (
            <div key={g.index} className="bg-white dark:bg-[#151821] rounded-2xl border border-zinc-200 dark:border-[#252A38] p-3.5 space-y-2">
              <div className="flex justify-between text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                <span className="truncate">GPU {g.index} · {(g.name || "GPU").replace(/^NVIDIA\s+(GeForce\s+)?/i, "")}</span>
                <span className="font-mono text-zinc-500 dark:text-zinc-400 tabular-nums shrink-0">{g.temperature_c}°C · {g.power_draw_w}W</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex-1 h-2 bg-[#F1F3F6] dark:bg-[#1C202B] rounded-full overflow-hidden">
                  <div className="h-full bg-[#16A34A] rounded-full transition-all" style={{ width: `${g.memory_percent}%` }} />
                </div>
                <Sparkline values={gpuHistRef.current[g.index] || [g.memory_percent]} color="#16A34A" height={18} className="w-14" />
              </div>
              <div className="flex justify-between font-mono text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                <span>{(g.memory_used_mb / 1024).toFixed(1)} / {(g.memory_total_mb / 1024).toFixed(1)} GB</span>
                <span>{g.utilization_percent}% util</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Machines Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {machines.map((m) => {
          const slotsToRender = Math.min(20, Math.max(4, m.max_slots));
          return (
            <div key={m.id} className="bg-white dark:bg-[#151821] rounded-2xl border border-zinc-200 dark:border-[#252A38] p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: m.color }} />
                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">{m.name}</h3>
                    <StatusBadge status={m.status} />
                  </div>
                  <div className="text-xs font-mono text-zinc-400 mt-0.5 truncate">{m.host}</div>
                  {m.notes && <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">{m.notes}</div>}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleProbe(m)}
                    title="Probe /health & /v1/models"
                    className="p-2 sm:p-1.5 rounded-lg border border-zinc-200 dark:border-[#2A3042] text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-[#1C202B]"
                  >
                    <Activity className="w-3.5 h-3.5" />
                  </button>
                  {canEdit && m.docker_container && (
                    <>
                      <button
                        type="button"
                        onClick={() => setConfirmAction({ machine: m, action: "restart" })}
                        title={`Restart ${m.docker_container}`}
                        className="p-2 sm:p-1.5 rounded-lg border border-zinc-200 dark:border-[#2A3042] text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-[#1C202B]"
                      >
                        <RotateCw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmAction({ machine: m, action: m.status === "Offline" ? "start" : "stop" })}
                        title={m.status === "Offline" ? "Start container" : "Stop container"}
                        className="p-2 sm:p-1.5 rounded-lg border border-zinc-200 dark:border-[#2A3042] text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-[#1C202B]"
                      >
                        <Power className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                  {canEdit && !m.docker_container && (
                    <button
                      type="button"
                      onClick={() => setDelTarget(m)}
                      className="p-2 sm:p-1.5 rounded-lg border border-zinc-200 dark:border-[#2A3042] text-zinc-400 hover:text-[#E11D48]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1">
                    {Array.from({ length: slotsToRender }).map((_, i) => (
                      <span
                        key={i}
                        className={`w-2.5 h-2.5 rounded-[2px] ${
                          i < m.busy_slots
                            ? "bg-[#16A34A]"
                            : "bg-[#F1F3F6] dark:bg-[#1C202B] border border-zinc-200 dark:border-[#2E3444]"
                        }`}
                      />
                    ))}
                  </div>
                  <div className="text-xs font-mono text-zinc-500 dark:text-zinc-400 tabular-nums">
                    {m.busy_slots}/{m.max_slots} {t("slots")} · {m.decode_tok_s} tok/s
                  </div>
                </div>
                <ArcGauge percent={m.kv_cache_pct} label="KV Cache" size={78} />
              </div>

              {m.loaded_models.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {m.loaded_models.map((mn) => (
                    <span key={mn} className="px-2 py-0.5 rounded-md bg-[#F1F3F6] dark:bg-[#1C202B] text-zinc-700 dark:text-zinc-300 font-mono text-[11px]">
                      {mn}
                    </span>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 backdrop-blur-[2px] p-4">
          <div className="bg-white dark:bg-[#151821] rounded-2xl border border-zinc-200 dark:border-[#252A38] shadow-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 cascade-in">
            <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 mb-3">{t("addRemoteMachine")}</h3>
            <form onSubmit={handleAdd} className="space-y-3 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">{t("machine")}</label>
                  <input value={name} onChange={(e) => setName(e.target.value)} required className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-[#2A3042] bg-white dark:bg-[#1C202B]" placeholder="h100-node-02" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">Engine</label>
                  <select value={mType} onChange={(e) => setMType(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-[#2A3042] bg-white dark:bg-[#1C202B]">
                    <option value="vllm">vLLM</option>
                    <option value="sglang">SGLang</option>
                    <option value="ollama">Ollama</option>
                    <option value="openai">OpenAI-Compatible</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">Base URL</label>
                <input value={host} onChange={(e) => setHost(e.target.value)} required className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-[#2A3042] bg-white dark:bg-[#1C202B] font-mono text-xs" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">Max Slots</label>
                  <input type="number" value={maxSlots} onChange={(e) => setMaxSlots(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-[#2A3042] bg-white dark:bg-[#1C202B]" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">Color</label>
                  <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="w-full h-10 p-1 rounded-lg border border-zinc-200 dark:border-[#2A3042] bg-white dark:bg-[#1C202B]" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">Notes</label>
                <input value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-[#2A3042] bg-white dark:bg-[#1C202B]" />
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
        open={Boolean(confirmAction)}
        title={`${confirmAction?.action?.toUpperCase()} — ${confirmAction?.machine.docker_container}`}
        message={`Confirm ${confirmAction?.action} container "${confirmAction?.machine.docker_container}"?`}
        confirmLabel={confirmAction?.action || t("confirm")}
        danger={confirmAction?.action !== "start"}
        onCancel={() => setConfirmAction(null)}
        onConfirm={async () => {
          if (confirmAction) {
            await apiFetch(`/api/machines/${confirmAction.machine.id}/action`, {
              method: "POST",
              body: JSON.stringify({ action: confirmAction.action }),
            });
            setConfirmAction(null);
            await load();
          }
        }}
      />

      <ConfirmModal
        open={Boolean(delTarget)}
        title={t("remove")}
        message={`${t("remove")} "${delTarget?.name}"?`}
        confirmLabel={t("remove")}
        danger
        onCancel={() => setDelTarget(null)}
        onConfirm={async () => {
          if (delTarget) {
            await apiFetch(`/api/machines/${delTarget.id}`, { method: "DELETE" });
            setDelTarget(null);
            await load();
          }
        }}
      />
    </div>
  );
};
