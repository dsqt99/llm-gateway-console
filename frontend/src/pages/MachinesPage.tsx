import React, { useEffect, useRef, useState } from "react";
import {
  Activity,
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  Power,
  RotateCw,
  Trash2,
  X,
} from "lucide-react";
import { apiFetch } from "../api/client";
import { ArcGauge } from "../components/ArcGauge";
import { ConfirmModal } from "../components/ConfirmModal";
import { Portal } from "../components/Portal";
import { CardSkeleton, KpiStripSkeleton } from "../components/Skeleton";
import { Sparkline } from "../components/Sparkline";
import { StatusBadge } from "../components/StatusBadge";
import { useI18n } from "../i18n";
import { AuthUser, GpuInfo, MachineRecord, UpstreamRecord } from "../types";

interface EngineOption {
  value: string;
  label: string;
  mode: "offline" | "online" | "both";
  placeholder: string;
  defaultSlots: number;
  upstreamPrefix: string;
  defaultKeyPlaceholder: string;
}

const ENGINE_OPTIONS: EngineOption[] = [
  {
    value: "vllm",
    label: "vLLM",
    mode: "offline",
    placeholder: "http://10.0.1.10:8000",
    defaultSlots: 16,
    upstreamPrefix: "hosted_vllm/",
    defaultKeyPlaceholder: "EMPTY or os.environ/VLLM_API_KEY",
  },
  {
    value: "sglang",
    label: "SGLang",
    mode: "offline",
    placeholder: "http://10.0.1.11:30000",
    defaultSlots: 16,
    upstreamPrefix: "openai/",
    defaultKeyPlaceholder: "EMPTY or os.environ/SGLANG_API_KEY",
  },
  {
    value: "ollama",
    label: "Ollama",
    mode: "offline",
    placeholder: "http://10.0.1.12:11434",
    defaultSlots: 4,
    upstreamPrefix: "ollama_chat/",
    defaultKeyPlaceholder: "(optional) os.environ/OLLAMA_API_KEY",
  },
  {
    value: "openai",
    label: "OpenAI-Compatible",
    mode: "online",
    placeholder: "https://api.openai.com/v1",
    defaultSlots: 64,
    upstreamPrefix: "openai/",
    defaultKeyPlaceholder: "os.environ/OPENAI_API_KEY",
  },
  {
    value: "anthropic",
    label: "Anthropic",
    mode: "online",
    placeholder: "https://api.anthropic.com",
    defaultSlots: 64,
    upstreamPrefix: "anthropic/",
    defaultKeyPlaceholder: "os.environ/ANTHROPIC_API_KEY",
  },
  {
    value: "anthropic-compatible",
    label: "Anthropic-Compatible",
    mode: "online",
    placeholder: "https://api.example.com/anthropic",
    defaultSlots: 32,
    upstreamPrefix: "anthropic/",
    defaultKeyPlaceholder: "os.environ/ANTHROPIC_COMPAT_API_KEY",
  },
  {
    value: "gemini",
    label: "Google Gemini",
    mode: "online",
    placeholder: "https://generativelanguage.googleapis.com",
    defaultSlots: 64,
    upstreamPrefix: "gemini/",
    defaultKeyPlaceholder: "os.environ/GEMINI_API_KEY",
  },
  {
    value: "custom",
    label: "Custom LLM API",
    mode: "both",
    placeholder: "https://api.example.com/v1",
    defaultSlots: 32,
    upstreamPrefix: "openai/",
    defaultKeyPlaceholder: "os.environ/CUSTOM_API_KEY",
  },
];

function vramBarColor(pct: number): string {
  if (pct >= 90) return "bg-[#E11D48]";
  if (pct >= 75) return "bg-[#D97706]";
  return "bg-[#10B981]";
}

function gpuKeyOf(g: GpuInfo): string {
  return `${g.machine_id ?? "local"}-${g.index}-${g.uuid}`;
}

interface ProbeState {
  machine: MachineRecord;
  ok: boolean;
  message: string;
  models: string[];
  gpuCount: number;
}

export const MachinesPage: React.FC<{ user: AuthUser }> = ({ user }) => {
  const { t } = useI18n();
  const [machines, setMachines] = useState<MachineRecord[]>([]);
  const [gpus, setGpus] = useState<GpuInfo[]>([]);
  const [loadedOnce, setLoadedOnce] = useState(false);
  const [modeFilter, setModeFilter] = useState<"all" | "offline" | "online">("all");
  const [showDisabled, setShowDisabled] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MachineRecord | null>(null);
  const [depMode, setDepMode] = useState<"offline" | "online">("offline");
  const [name, setName] = useState("");
  const [host, setHost] = useState("");
  const [mType, setMType] = useState("vllm");
  const [apiKeyRef, setApiKeyRef] = useState("");
  const [healthUrl, setHealthUrl] = useState("");
  const [metricsUrl, setMetricsUrl] = useState("");
  const [gpuMetricsUrl, setGpuMetricsUrl] = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [maxSlots, setMaxSlots] = useState(16);
  const [color, setColor] = useState("#0D9488");
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [probeState, setProbeState] = useState<ProbeState | null>(null);
  const [importing, setImporting] = useState(false);
  const [confirmAction, setConfirmAction] = useState<{
    machine: MachineRecord;
    action: "start" | "stop" | "restart";
  } | null>(null);
  const [delTarget, setDelTarget] = useState<MachineRecord | null>(null);
  const gpuHistRef = useRef<Record<string, number[]>>({});

  const canEdit = user.role === "admin" || user.role === "operator";

  const load = async () => {
    const res = await apiFetch<{ machines: MachineRecord[]; gpus: GpuInfo[] }>("/api/machines");
    for (const g of res.gpus) {
      const k = gpuKeyOf(g);
      const arr = gpuHistRef.current[k] || [];
      arr.push(g.memory_percent);
      if (arr.length > 20) arr.shift();
      gpuHistRef.current[k] = arr;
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
      if (e.key === "Escape" && !submitting) setModalOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modalOpen, submitting]);

  const filteredEngineOptions = ENGINE_OPTIONS.filter((o) => o.mode === "both" || o.mode === depMode);
  const selectedEngine = ENGINE_OPTIONS.find((o) => o.value === mType) || filteredEngineOptions[0] || ENGINE_OPTIONS[0];

  const openCreateModal = () => {
    setEditing(null);
    setDepMode("offline");
    setName("");
    setHost("");
    setMType("vllm");
    setApiKeyRef("");
    setHealthUrl("");
    setMetricsUrl("");
    setGpuMetricsUrl("");
    setShowAdvanced(false);
    setMaxSlots(16);
    setColor("#0D9488");
    setNotes("");
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (m: MachineRecord) => {
    const resolvedMode: "offline" | "online" =
      m.deployment_mode === "online" || m.deployment_mode === "offline"
        ? m.deployment_mode
        : ["openai", "anthropic", "anthropic-compatible", "gemini"].includes(m.machine_type)
          ? "online"
          : "offline";
    setEditing(m);
    setDepMode(resolvedMode);
    setName(m.name);
    setHost(m.host);
    setMType(m.machine_type);
    setApiKeyRef(m.api_key_ref || "");
    setHealthUrl(m.health_url || "");
    setMetricsUrl(m.metrics_url || "");
    setGpuMetricsUrl(m.gpu_metrics_url || "");
    setShowAdvanced(Boolean(m.gpu_metrics_url));
    setMaxSlots(m.max_slots);
    setColor(m.color || "#0D9488");
    setNotes(m.notes || "");
    setFormError(null);
    setModalOpen(true);
  };

  const handleModeSwitch = (nextMode: "offline" | "online") => {
    setDepMode(nextMode);
    const valid = ENGINE_OPTIONS.filter((o) => o.mode === "both" || o.mode === nextMode);
    if (!valid.some((o) => o.value === mType)) {
      setMType(valid[0].value);
      setMaxSlots(valid[0].defaultSlots);
    }
    if (nextMode === "online") {
      setGpuMetricsUrl("");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    const body = JSON.stringify({
      name: name.trim(),
      host: host.trim(),
      machine_type: mType,
      deployment_mode: depMode,
      api_key_ref: apiKeyRef.trim(),
      health_url: healthUrl.trim(),
      metrics_url: metricsUrl.trim(),
      gpu_metrics_url: depMode === "offline" ? gpuMetricsUrl.trim() : "",
      docker_container: editing ? editing.docker_container : "",
      gpu_indices: editing ? editing.gpu_indices : [],
      max_slots: maxSlots,
      color,
      enabled: editing ? editing.enabled : true,
      notes: notes.trim(),
    });
    try {
      if (editing) {
        await apiFetch(`/api/machines/${editing.id}`, { method: "PUT", body });
      } else {
        await apiFetch("/api/machines", { method: "POST", body });
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to save machine.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleProbe = async (m: MachineRecord) => {
    const res = await apiFetch<{
      ok: boolean;
      status_code: number;
      latency_ms: number;
      models?: string[];
      gpu_count?: number;
      error?: string;
    }>(`/api/machines/${m.id}/probe`, { method: "POST" });
    const models = res.models || [];
    const gpuCount = res.gpu_count || 0;
    setProbeState({
      machine: m,
      ok: res.ok,
      models,
      gpuCount,
      message: res.ok
        ? `Probe ${m.name}: OK (${res.latency_ms} ms, HTTP ${res.status_code})${gpuCount ? ` · ${gpuCount} GPU` : ""} — ${models.join(", ") || "no models listed"}`
        : `Probe ${m.name}: FAILED (${res.error || `HTTP ${res.status_code}`})`,
    });
  };

  const handleImportModels = async () => {
    if (!probeState || probeState.models.length === 0) return;
    setImporting(true);
    try {
      const m = probeState.machine;
      const opt = ENGINE_OPTIONS.find((o) => o.value === m.machine_type);
      const prefix = opt?.upstreamPrefix || "openai/";
      const base = m.host.replace(/\/$/, "");
      const apiBase =
        m.machine_type === "ollama"
          ? base
          : base.endsWith("/v1") || m.machine_type === "anthropic" || m.machine_type === "anthropic-compatible"
            ? base
            : `${base}/v1`;
      const existingRes = await apiFetch<{ upstreams: UpstreamRecord[] }>("/api/upstreams");
      const existingSet = new Set(
        existingRes.upstreams
          .filter((u) => u.machine_id === m.id)
          .map((u) => u.model_name)
      );
      let imported = 0;
      for (const rawModel of probeState.models) {
        if (existingSet.has(rawModel)) continue;
        await apiFetch("/api/upstreams", {
          method: "POST",
          body: JSON.stringify({
            model_name: rawModel,
            upstream_model: rawModel.includes("/") && m.machine_type !== "vllm" ? rawModel : `${prefix}${rawModel}`,
            api_base: apiBase,
            api_key_ref: m.api_key_ref || "",
            machine_id: m.id,
            mode: rawModel.toLowerCase().includes("embed")
              ? "embedding"
              : rawModel.toLowerCase().includes("rerank")
                ? "rerank"
                : "chat",
            max_parallel_requests: m.max_slots || 16,
            weight: 1.0,
            priority: 100,
            enabled: true,
          }),
        });
        imported += 1;
      }
      setProbeState({
        ...probeState,
        models: [],
        message: `${t("modelsImported")}: ${imported}/${probeState.models.length} (${m.name})`,
      });
    } catch (err) {
      setProbeState({
        ...probeState,
        ok: false,
        message: err instanceof Error ? err.message : "Failed to import models.",
      });
    } finally {
      setImporting(false);
    }
  };

  const handleToggleEnabled = async (m: MachineRecord) => {
    await apiFetch(`/api/machines/${m.id}`, {
      method: "PATCH",
      body: JSON.stringify({ enabled: !m.enabled }),
    });
    await load();
  };

  const visibleByFilter = machines.filter((m) => {
    if (modeFilter === "all") return true;
    const mode = m.deployment_mode || (["openai", "anthropic", "anthropic-compatible", "gemini"].includes(m.machine_type) ? "online" : "offline");
    return mode === modeFilter;
  });
  const activeMachines = visibleByFilter.filter((m) => m.enabled);
  const disabledMachines = visibleByFilter.filter((m) => !m.enabled);

  const renderMachineCard = (m: MachineRecord) => {
    const isOnline =
      m.deployment_mode === "online" ||
      ["openai", "anthropic", "anthropic-compatible", "gemini"].includes(m.machine_type);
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
              <span className="px-1.5 py-0.5 rounded-md bg-[#F5F5F3] dark:bg-white/[0.05] border border-[#E4E4E0] dark:border-white/[0.09] text-[#575753] dark:text-[#A1A1AA] font-mono text-[10px] uppercase">
                {isOnline ? "Cloud API" : "Self-hosted"}
              </span>
              {m.has_api_key && (
                <span className="px-1.5 py-0.5 rounded-md bg-[#F0FDFA] dark:bg-[#0D9488]/15 border border-[#99F6E4] dark:border-[#2DD4BF]/30 text-[#0F766E] dark:text-[#5EEAD4] font-mono text-[10px]">
                  {t("keyConfigured")}
                </span>
              )}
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
                title="Probe endpoint"
                className="btn-secondary p-2 sm:p-1.5 min-h-[38px] min-w-[38px] sm:min-h-0 sm:min-w-0"
              >
                <Activity className="w-3.5 h-3.5" strokeWidth={1.6} />
              </button>
            )}
            {canEdit && (
              <button
                type="button"
                onClick={() => openEditModal(m)}
                title={t("editMachine")}
                className="btn-secondary p-2 sm:p-1.5 min-h-[38px] min-w-[38px] sm:min-h-0 sm:min-w-0"
              >
                <Pencil className="w-3.5 h-3.5" strokeWidth={1.6} />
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

        {isOnline ? (
          <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[#EAEAE6] dark:border-white/[0.06] text-[11.5px] font-mono tabular-nums">
            <div>
              <div className="text-[10.5px] font-sans text-[#8A8A84] dark:text-[#71717A]">Probe</div>
              <div className="text-[#111111] dark:text-[#F5F5F4] mt-0.5">
                {m.probe_latency_ms != null ? `${m.probe_latency_ms} ms` : "--"}
              </div>
            </div>
            <div>
              <div className="text-[10.5px] font-sans text-[#8A8A84] dark:text-[#71717A]">Calls (15m)</div>
              <div className="text-[#111111] dark:text-[#F5F5F4] mt-0.5">
                {m.calls_15m}
                {m.failed_15m > 0 && <span className="text-[#E11D48] ml-1">({m.failed_15m} err)</span>}
              </div>
            </div>
            <div>
              <div className="text-[10.5px] font-sans text-[#8A8A84] dark:text-[#71717A]">Throughput</div>
              <div className="text-[#111111] dark:text-[#F5F5F4] mt-0.5">{m.decode_tok_s} tok/s</div>
            </div>
          </div>
        ) : (
          <div className="space-y-3 pt-2 border-t border-[#EAEAE6] dark:border-white/[0.06]">
            <div className="flex flex-wrap items-center justify-between gap-3">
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

            {m.gpus.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-dashed border-[#EAEAE6] dark:border-white/[0.06]">
                {m.gpus.map((g) => (
                  <div key={gpuKeyOf(g)} className="flex items-center gap-2 text-[11px] font-mono tabular-nums">
                    <span className="text-[#575753] dark:text-[#A1A1AA] shrink-0">GPU {g.index}</span>
                    <div className="flex-1 h-1 bg-[#EAEAE6] dark:bg-white/[0.08] rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${vramBarColor(g.memory_percent)}`}
                        style={{ width: `${Math.min(100, g.memory_percent)}%` }}
                      />
                    </div>
                    <span className="text-[#8A8A84] dark:text-[#6E6E77] shrink-0">
                      {(g.memory_used_mb / 1024).toFixed(1)}/{(g.memory_total_mb / 1024).toFixed(1)} GB · {g.temperature_c}°C
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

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
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-[#F5F5F3] dark:bg-[#161619] p-0.5 border border-[#EAEAE6] dark:border-white/[0.06] text-[12px]">
            {(
              [
                ["all", t("filterAll")],
                ["offline", t("modeOffline")],
                ["online", t("modeOnline")],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setModeFilter(val)}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                  modeFilter === val
                    ? "bg-white dark:bg-[#222226] text-[#111111] dark:text-[#F5F5F4] shadow-sm"
                    : "text-[#787774] dark:text-[#8E8E95] hover:text-[#111111] dark:hover:text-white"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={openCreateModal}
              className="btn-primary px-3.5 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 text-[12.5px]"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={1.6} />
              {t("addMachine")}
            </button>
          )}
        </div>
      </div>

      {probeState && (
        <div className="p-3.5 rounded-xl bg-[#111111] dark:bg-[#161619] text-[#F5F5F4] border border-white/[0.1] text-[12px] flex flex-wrap justify-between items-center gap-3">
          <span className="font-mono break-all">{probeState.message}</span>
          <div className="flex items-center gap-3 shrink-0">
            {canEdit && probeState.ok && probeState.models.length > 0 && (
              <button
                type="button"
                disabled={importing}
                onClick={handleImportModels}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#0D9488] hover:bg-[#0F766E] text-white text-[11.5px] font-medium disabled:opacity-50"
              >
                <Download className="w-3 h-3" strokeWidth={1.6} />
                {t("importModels")} ({probeState.models.length})
              </button>
            )}
            <button
              type="button"
              onClick={() => setProbeState(null)}
              className="text-zinc-300 hover:text-white underline"
            >
              {t("close")}
            </button>
          </div>
        </div>
      )}

      {/* Multi-host GPU Telemetry Strip */}
      {gpus.length > 0 && (
        <div className="surface-card grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#EAEAE6] dark:divide-white/[0.06] overflow-hidden">
          {gpus.map((g) => {
            const k = gpuKeyOf(g);
            const gLabel = g.machine_name
              ? `${g.machine_name} · GPU ${g.index}`
              : `GPU ${g.index} · ${(g.name || "GPU").replace(/^NVIDIA\s+(GeForce\s+)?/i, "")}`;
            return (
              <div key={k} className="p-4 space-y-2.5">
                <div className="flex justify-between items-center gap-2 text-[12px] font-medium text-[#111111] dark:text-[#F5F5F4]">
                  <span className="truncate">{gLabel}</span>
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
                    values={gpuHistRef.current[k] || [g.memory_percent]}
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
            );
          })}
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
            onClick={() => !submitting && setModalOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 dark:bg-black/70 backdrop-blur-[2px] p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="surface-card max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl cascade-in"
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-[15px] font-semibold text-[#111111] dark:text-[#F5F5F4]">
                  {editing ? t("editMachine") : t("addMachine")}
                </h3>
                <button
                  type="button"
                  onClick={() => !submitting && setModalOpen(false)}
                  className="p-1 text-[#8A8A84] hover:text-[#111111] dark:hover:text-[#F5F5F4]"
                >
                  <X className="w-4 h-4" strokeWidth={1.6} />
                </button>
              </div>
              <form onSubmit={handleSubmit} className="space-y-3.5 text-[13px]">
                {formError && (
                  <div className="p-2.5 rounded-lg bg-[#FFF1F2] dark:bg-rose-500/10 border border-[#FECDD3] dark:border-rose-500/25 text-[#BE123C] dark:text-rose-300 text-[12px]">
                    {formError}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2 p-1 rounded-lg bg-[#F5F5F3] dark:bg-[#161619] border border-[#EAEAE6] dark:border-white/[0.06]">
                  {(
                    [
                      ["offline", t("modeOffline")],
                      ["online", t("modeOnline")],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => handleModeSwitch(val)}
                      className={`px-3 py-1.5 rounded-md text-[12px] font-medium transition-colors ${
                        depMode === val
                          ? "bg-white dark:bg-[#222226] text-[#111111] dark:text-[#F5F5F4] shadow-sm"
                          : "text-[#787774] dark:text-[#8E8E95] hover:text-[#111111] dark:hover:text-white"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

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
                      placeholder={depMode === "offline" ? "gpu-node-01" : "openai-prod"}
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
                        if (opt && !editing) setMaxSlots(opt.defaultSlots);
                      }}
                      className="input-field"
                    >
                      {filteredEngineOptions.map((o) => (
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

                <div>
                  <label className="block text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA] mb-1">
                    {t("apiKeyRefLabel")}
                  </label>
                  <input
                    value={apiKeyRef}
                    onChange={(e) => setApiKeyRef(e.target.value)}
                    className="input-field font-mono text-xs"
                    placeholder={selectedEngine.defaultKeyPlaceholder}
                  />
                  <p className="text-[11px] text-[#8A8A84] dark:text-[#6E6E77] mt-1">{t("apiKeyRefHint")}</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA] mb-1">
                      Max Slots
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={256}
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

                <div className="rounded-lg border border-[#EAEAE6] dark:border-white/[0.08] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowAdvanced((v) => !v)}
                    className="w-full px-3.5 py-2 flex items-center justify-between text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA] hover:bg-[#FAFAFA] dark:hover:bg-white/[0.03]"
                  >
                    <span>{t("advancedTelemetry")}</span>
                    {showAdvanced ? (
                      <ChevronUp className="w-3.5 h-3.5" strokeWidth={1.6} />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" strokeWidth={1.6} />
                    )}
                  </button>
                  {showAdvanced && (
                    <div className="p-3.5 pt-2 space-y-3 border-t border-[#EAEAE6] dark:border-white/[0.06] bg-[#FAFAFA]/60 dark:bg-white/[0.015]">
                      <div>
                        <label className="block text-[11.5px] font-medium text-[#575753] dark:text-[#A1A1AA] mb-1">
                          {t("healthUrlOverride")}
                        </label>
                        <input
                          value={healthUrl}
                          onChange={(e) => setHealthUrl(e.target.value)}
                          className="input-field font-mono text-xs"
                          placeholder="(auto)"
                        />
                      </div>
                      {depMode === "offline" && (
                        <>
                          <div>
                            <label className="block text-[11.5px] font-medium text-[#575753] dark:text-[#A1A1AA] mb-1">
                              {t("metricsUrlOverride")}
                            </label>
                            <input
                              value={metricsUrl}
                              onChange={(e) => setMetricsUrl(e.target.value)}
                              className="input-field font-mono text-xs"
                              placeholder="(auto: /metrics)"
                            />
                          </div>
                          <div>
                            <label className="block text-[11.5px] font-medium text-[#575753] dark:text-[#A1A1AA] mb-1">
                              {t("gpuMetricsUrlLabel")}
                            </label>
                            <input
                              value={gpuMetricsUrl}
                              onChange={(e) => setGpuMetricsUrl(e.target.value)}
                              className="input-field font-mono text-xs"
                              placeholder="http://10.0.1.10:9400/metrics"
                            />
                            <p className="text-[11px] text-[#8A8A84] dark:text-[#6E6E77] mt-1">
                              {t("gpuMetricsUrlHint")}
                            </p>
                          </div>
                        </>
                      )}
                    </div>
                  )}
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
                    disabled={submitting}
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
