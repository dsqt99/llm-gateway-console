import React, { useEffect, useRef, useState } from "react";
import { Activity, Eye, EyeOff, Plus, Power, RotateCw, Trash2, X } from "lucide-react";
import { apiFetch } from "../api/client";
import { ArcGauge } from "../components/ArcGauge";
import { ConfirmModal } from "../components/ConfirmModal";
import { Portal } from "../components/Portal";
import { CardSkeleton, KpiStripSkeleton } from "../components/Skeleton";
import { Sparkline } from "../components/Sparkline";
import { StatusBadge } from "../components/StatusBadge";
import { useI18n } from "../i18n";
import { AuthUser, GpuInfo, MachineRecord } from "../types";

function vramBarColor(pct: number): string {
  if (pct >= 90) return "bg-[#E11D48]";
  if (pct >= 75) return "bg-[#D97706]";
  return "bg-[#10B981]";
}

const ENGINE_OPTIONS: { value: string; label: string; placeholder: string; defaultSlots: number }[] = [
  { value: "vllm", label: "vLLM", placeholder: "http://localhost:8000", defaultSlots: 16 },
  { value: "sglang", label: "SGLang", placeholder: "http://localhost:30000", defaultSlots: 16 },
  { value: "ollama", label: "Ollama", placeholder: "http://localhost:11434", defaultSlots: 4 },
  { value: "openai", label: "OpenAI-Compatible", placeholder: "https://api.openai.com/v1", defaultSlots: 64 },
  { value: "anthropic", label: "Anthropic", placeholder: "https://api.anthropic.com", defaultSlots: 64 },
  { value: "anthropic-compatible", label: "Anthropic-Compatible", placeholder: "https://api.example.com/anthropic", defaultSlots: 32 },
  { value: "gemini", label: "Google Gemini", placeholder: "https://generativelanguage.googleapis.com", defaultSlots: 64 },
  { value: "custom", label: "Custom LLM API", placeholder: "https://api.example.com/v1", defaultSlots: 32 },
];

export const MachinesPage: React.FC<{ user: AuthUser }> = ({ user }) => {
  const { t } = useI18n();
  const [machines, setMachines] = useState<MachineRecord[]>([]);
  const [gpus, setGpus] = useState<GpuInfo[]>([]);
  const [loadedOnce, setLoadedOnce] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState("");
  const [host, setHost] = useState("");
  const [mType, setMType] = useState("vllm");
  const [maxSlots, setMaxSlots] = useState(16);
  const [color, setColor] = useState("#0D9488");
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [probeMsg, setProbeMsg] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<{ machine: MachineRecord; action: "start" | "stop" | "restart" } | null>(null);
  const [delTarget, setDelTarget] = useState<MachineRecord | null>(null);
  const [showDisabled, setShowDisabled] = useState(false);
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

  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setModalOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modalOpen]);

  const selectedEngine = ENGINE_OPTIONS.find((o) => o.value === mType) || ENGINE_OPTIONS[0];

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      await apiFetch("/api/machines", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          host: host.trim(),
          machine_type: mType,
          max_slots: maxSlots,
          color,
          enabled: true,
          notes: notes.trim(),
        }),
      });
      setModalOpen(false);
      setName("");
      setHost("");
      setNotes("");
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to add machine.");
    } finally {
      setSubmitting(false);
    }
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

  const handleToggleEnabled = async (m: MachineRecord) => {
    await apiFetch(`/api/machines/${m.id}`, {
      method: "PATCH",
      body: JSON.stringify({ enabled: !m.enabled }),
    });
    await load();
  };

  const activeMachines = machines.filter((m) => m.enabled);
  const disabledMachines = machines.filter((m) => !m.enabled);

  const renderMachineCard = (m: MachineRecord) => {
    const slotsToRender = Math.min(20, Math.max(4, m.max_slots));
    const missingContainer = Boolean(m.docker_container && m.docker_exists === false);
    const canDelete = canEdit && (!m.docker_container || missingContainer || m.status === "Offline" || !m.enabled);
    return (
      <div
        key={m.id}
        className={`surface-card p-5 space-y-4 ${!m.enabled ? "opacity-65" : ""}`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: m.color }} />
              <h3 className="text-[14px] font-semibold tracking-[-0.01em] text-[#111111] dark:text-[#F5F5F4] truncate">
                {m.name}
              </h3>
              <StatusBadge status={m.enabled ? m.status : "Disabled"} />
              {missingContainer && (
                <span className="px-1.5 py-0.5 rounded-md bg-[#F5F5F3] dark:bg-white/[0.06] border border-[#E4E4E0] dark:border-white/[0.1] text-[#787774] dark:text-[#A1A1AA] font-mono text-[10.5px]">
                  {t("containerMissing")}
                </span>
              )}
            </div>
            <div className="text-[11.5px] font-mono text-[#8A8A84] dark:text-[#6E6E77] mt-1 truncate">
              {m.host}
            </div>
            {m.notes && (
              <div className="text-[12px] text-[#575753] dark:text-[#A1A1AA] mt-0.5">{m.notes}</div>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {m.enabled && (
              <button
                type="button"
                onClick={() => handleProbe(m)}
                title="Probe /health & /v1/models"
                className="btn-secondary p-2 sm:p-1.5 min-h-[38px] min-w-[38px] sm:min-h-0 sm:min-w-0"
              >
                <Activity className="w-3.5 h-3.5" strokeWidth={1.6} />
              </button>
            )}
            {canEdit && m.docker_container && m.docker_exists && m.enabled && (
              <>
                <button
                  type="button"
                  onClick={() => setConfirmAction({ machine: m, action: "restart" })}
                  title={`Restart ${m.docker_container}`}
                  className="btn-secondary p-2 sm:p-1.5 min-h-[38px] min-w-[38px] sm:min-h-0 sm:min-w-0"
                >
                  <RotateCw className="w-3.5 h-3.5" strokeWidth={1.6} />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setConfirmAction({
                      machine: m,
                      action: m.status === "Offline" ? "start" : "stop",
                    })
                  }
                  title={m.status === "Offline" ? "Start container" : "Stop container"}
                  className="btn-secondary p-2 sm:p-1.5 min-h-[38px] min-w-[38px] sm:min-h-0 sm:min-w-0"
                >
                  <Power className="w-3.5 h-3.5" strokeWidth={1.6} />
                </button>
              </>
            )}
            {canEdit && (
              <button
                type="button"
                onClick={() => handleToggleEnabled(m)}
                title={m.enabled ? t("disableMachine") : t("enableMachine")}
                className="btn-secondary p-2 sm:p-1.5 text-[#8A8A84] hover:text-[#111111] dark:hover:text-[#F5F5F4] min-h-[38px] min-w-[38px] sm:min-h-0 sm:min-w-0"
              >
                {m.enabled ? (
                  <EyeOff className="w-3.5 h-3.5" strokeWidth={1.6} />
                ) : (
                  <Eye className="w-3.5 h-3.5" strokeWidth={1.6} />
                )}
              </button>
            )}
            {canDelete && (
              <button
                type="button"
                onClick={() => setDelTarget(m)}
                title={t("remove")}
                className="btn-secondary p-2 sm:p-1.5 text-[#8A8A84] hover:text-[#BE123C] dark:hover:text-rose-400 min-h-[38px] min-w-[38px] sm:min-h-0 sm:min-w-0"
              >
                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.6} />
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#EAEAE6] dark:border-white/[0.06]">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-1">
              {Array.from({ length: slotsToRender }).map((_, i) => (
                <span
                  key={i}
                  className={`w-[9px] h-[9px] rounded-[2px] ${
                    i < m.busy_slots
                      ? "bg-[#10B981]"
                      : "bg-[#F5F5F3] dark:bg-[#161619] border border-[#E4E4E0] dark:border-white/[0.09]"
                  }`}
                />
              ))}
            </div>
            <div className="text-[11.5px] font-mono text-[#575753] dark:text-[#A1A1AA] tabular-nums">
              {m.busy_slots}/{m.max_slots} {t("slots")} · {m.decode_tok_s} tok/s
            </div>
          </div>
          <ArcGauge percent={m.kv_cache_pct} label="KV Cache" size={80} />
        </div>

        {m.loaded_models.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {m.loaded_models.map((mn) => (
              <span
                key={mn}
                className="px-2 py-0.5 rounded-md bg-[#F5F5F3] dark:bg-[#161619] border border-[#EAEAE6] dark:border-white/[0.07] text-[#575753] dark:text-[#A1A1AA] font-mono text-[11px]"
              >
                {mn}
              </span>
            ))}
          </div>
        )}
      </div>
    );
  };

  if (!loadedOnce) {
    return (
      <div className="space-y-5">
        <KpiStripSkeleton count={4} />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <CardSkeleton heightClass="h-44" />
          <CardSkeleton heightClass="h-44" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 cascade-in">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[clamp(1.375rem,2vw,1.625rem)] font-semibold text-[#111111] dark:text-[#F5F5F4] tracking-[-0.03em] leading-[1.15]">
            {t("machinesTitle")}
          </h1>
          <p className="text-[13px] text-[#575753] dark:text-[#A1A1AA] mt-1 max-w-[65ch]">
            {t("machinesSubtitle")}
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="btn-primary px-3.5 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 text-[12.5px]"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={1.6} />
            {t("addRemoteMachine")}
          </button>
        )}
      </div>

      {probeMsg && (
        <div className="p-3.5 rounded-xl bg-[#111111] dark:bg-[#161619] text-[#F5F5F4] border border-white/[0.1] text-[12px] flex justify-between items-center gap-3">
          <span className="font-mono break-all">{probeMsg}</span>
          <button
            type="button"
            onClick={() => setProbeMsg(null)}
            className="text-zinc-300 hover:text-white underline shrink-0"
          >
            {t("close")}
          </button>
        </div>
      )}

      {/* Unified 4-GPU Hairline Telemetry Strip */}
      {gpus.length > 0 && (
        <div className="surface-card grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#EAEAE6] dark:divide-white/[0.06] overflow-hidden">
          {gpus.map((g) => (
            <div key={g.index} className="p-4 space-y-2.5">
              <div className="flex justify-between items-center text-[12px] font-medium text-[#111111] dark:text-[#F5F5F4]">
                <span className="truncate">
                  GPU {g.index} · {(g.name || "GPU").replace(/^NVIDIA\s+(GeForce\s+)?/i, "")}
                </span>
                <span className="font-mono text-[11px] text-[#575753] dark:text-[#A1A1AA] tabular-nums shrink-0">
                  {g.temperature_c}°C · {g.power_draw_w}W
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <div className="flex-1 h-1.5 bg-[#EAEAE6] dark:bg-white/[0.08] rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${vramBarColor(g.memory_percent)}`}
                    style={{ width: `${Math.min(100, g.memory_percent)}%` }}
                  />
                </div>
                <Sparkline
                  values={gpuHistRef.current[g.index] || [g.memory_percent]}
                  color={g.memory_percent >= 90 ? "#E11D48" : g.memory_percent >= 75 ? "#D97706" : "#10B981"}
                  height={18}
                  className="w-12"
                />
              </div>
              <div className="flex justify-between font-mono text-[11px] text-[#8A8A84] dark:text-[#6E6E77] tabular-nums">
                <span>
                  {(g.memory_used_mb / 1024).toFixed(1)} / {(g.memory_total_mb / 1024).toFixed(1)} GB
                </span>
                <span>{g.utilization_percent}% util</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Machines Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {activeMachines.map(renderMachineCard)}
      </div>

      {disabledMachines.length > 0 && (
        <div className="space-y-3 pt-2">
          <button
            type="button"
            onClick={() => setShowDisabled((v) => !v)}
            className="inline-flex items-center gap-2 text-[12px] font-medium text-[#787774] dark:text-[#8E8E95] hover:text-[#111111] dark:hover:text-[#F5F5F4] transition-colors"
          >
            {showDisabled ? <EyeOff className="w-3.5 h-3.5" strokeWidth={1.6} /> : <Eye className="w-3.5 h-3.5" strokeWidth={1.6} />}
            <span>
              {showDisabled ? t("hideDisabled") : t("showDisabled")} ({disabledMachines.length})
            </span>
          </button>
          {showDisabled && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {disabledMachines.map(renderMachineCard)}
            </div>
          )}
        </div>
      )}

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
              <h3 className="text-[15px] font-semibold text-[#111111] dark:text-[#F5F5F4]">
                {t("addRemoteMachine")}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-[#8A8A84] hover:text-[#111111] dark:hover:text-[#F5F5F4]"
              >
                <X className="w-4 h-4" strokeWidth={1.6} />
              </button>
            </div>
            <form onSubmit={handleAdd} className="space-y-3.5 text-[13px]">
              {formError && (
                <div className="p-2.5 rounded-lg bg-[#FFF1F2] dark:bg-rose-500/10 border border-[#FECDD3] dark:border-rose-500/25 text-[#BE123C] dark:text-rose-300 text-[12px]">
                  {formError}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA] mb-1">
                    {t("machine")}
                  </label>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    className="input-field"
                    placeholder="gpu-node-01"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA] mb-1">
                    Engine
                  </label>
                  <select
                    value={mType}
                    onChange={(e) => {
                      const next = e.target.value;
                      setMType(next);
                      const opt = ENGINE_OPTIONS.find((o) => o.value === next);
                      if (opt) setMaxSlots(opt.defaultSlots);
                    }}
                    className="input-field"
                  >
                    {ENGINE_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA] mb-1">
                  Base URL
                </label>
                <input
                  value={host}
                  onChange={(e) => setHost(e.target.value)}
                  required
                  className="input-field font-mono text-xs"
                  placeholder={selectedEngine.placeholder}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA] mb-1">
                    Max Slots
                  </label>
                  <input
                    type="number"
                    value={maxSlots}
                    onChange={(e) => setMaxSlots(Number(e.target.value))}
                    className="input-field font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA] mb-1">
                    Color
                  </label>
                  <input
                    type="color"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    className="w-full h-10 p-1 rounded-lg border border-[#E4E4E0] dark:border-white/[0.09] bg-white dark:bg-[#161619]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA] mb-1">
                  Notes
                </label>
                <input value={notes} onChange={(e) => setNotes(e.target.value)} className="input-field" />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-[#EAEAE6] dark:border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="btn-secondary px-3.5 py-2 sm:py-1.5 text-[13px]"
                >
                  {t("cancel")}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-primary px-4 py-2 sm:py-1.5 text-[13px] disabled:opacity-50"
                >
                  {submitting ? t("saving") : t("save")}
                </button>
              </div>
            </form>
          </div>
        </div>
        </Portal>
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
