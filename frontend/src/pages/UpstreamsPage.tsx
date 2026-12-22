import React, { useEffect, useState } from "react";
import { Pencil, Plus, Trash2, UploadCloud, X } from "lucide-react";
import { apiFetch } from "../api/client";
import { ConfirmModal } from "../components/ConfirmModal";
import { Portal } from "../components/Portal";
import { TableSkeleton } from "../components/Skeleton";
import { StatusBadge } from "../components/StatusBadge";
import { useI18n } from "../i18n";
import { AuthUser, MachineRecord, UpstreamRecord } from "../types";

interface ProviderPreset {
  id: string;
  label: string;
  modelPrefix: string;
  modelPlaceholder: string;
  defaultApiBase: string;
  apiBasePlaceholder: string;
  apiBaseRequired: boolean;
  defaultApiKeyRef: string;
  apiKeyPlaceholder: string;
  defaultParallel: number;
}

const PROVIDER_PRESETS: ProviderPreset[] = [
  {
    id: "vllm",
    label: "vLLM",
    modelPrefix: "hosted_vllm/",
    modelPlaceholder: "hosted_vllm/Qwen/Qwen2.5-7B-Instruct",
    defaultApiBase: "",
    apiBasePlaceholder: "http://localhost:8000/v1",
    apiBaseRequired: true,
    defaultApiKeyRef: "EMPTY",
    apiKeyPlaceholder: "EMPTY or os.environ/VLLM_API_KEY",
    defaultParallel: 16,
  },
  {
    id: "ollama",
    label: "Ollama",
    modelPrefix: "ollama_chat/",
    modelPlaceholder: "ollama_chat/llama3.2",
    defaultApiBase: "http://localhost:11434",
    apiBasePlaceholder: "http://localhost:11434",
    apiBaseRequired: true,
    defaultApiKeyRef: "",
    apiKeyPlaceholder: "(optional) os.environ/OLLAMA_API_KEY",
    defaultParallel: 4,
  },
  {
    id: "sglang",
    label: "SGLang",
    modelPrefix: "openai/",
    modelPlaceholder: "openai/meta-llama/Llama-3.1-8B-Instruct",
    defaultApiBase: "",
    apiBasePlaceholder: "http://localhost:30000/v1",
    apiBaseRequired: true,
    defaultApiKeyRef: "EMPTY",
    apiKeyPlaceholder: "EMPTY or os.environ/SGLANG_API_KEY",
    defaultParallel: 16,
  },
  {
    id: "openai",
    label: "OpenAI",
    modelPrefix: "openai/",
    modelPlaceholder: "openai/gpt-4o-mini",
    defaultApiBase: "",
    apiBasePlaceholder: "(optional) https://api.openai.com/v1",
    apiBaseRequired: false,
    defaultApiKeyRef: "os.environ/OPENAI_API_KEY",
    apiKeyPlaceholder: "os.environ/OPENAI_API_KEY",
    defaultParallel: 32,
  },
  {
    id: "anthropic",
    label: "Anthropic",
    modelPrefix: "anthropic/",
    modelPlaceholder: "anthropic/claude-3-5-sonnet-20241022",
    defaultApiBase: "",
    apiBasePlaceholder: "(optional) https://api.anthropic.com",
    apiBaseRequired: false,
    defaultApiKeyRef: "os.environ/ANTHROPIC_API_KEY",
    apiKeyPlaceholder: "os.environ/ANTHROPIC_API_KEY",
    defaultParallel: 32,
  },
  {
    id: "anthropic-compatible",
    label: "Anthropic-Compatible",
    modelPrefix: "anthropic/",
    modelPlaceholder: "anthropic/claude-sonnet-4-5",
    defaultApiBase: "",
    apiBasePlaceholder: "https://api.example.com/anthropic",
    apiBaseRequired: true,
    defaultApiKeyRef: "os.environ/ANTHROPIC_COMPAT_API_KEY",
    apiKeyPlaceholder: "os.environ/ANTHROPIC_COMPAT_API_KEY",
    defaultParallel: 32,
  },
  {
    id: "gemini",
    label: "Google Gemini",
    modelPrefix: "gemini/",
    modelPlaceholder: "gemini/gemini-2.0-flash",
    defaultApiBase: "",
    apiBasePlaceholder: "(optional) custom endpoint",
    apiBaseRequired: false,
    defaultApiKeyRef: "os.environ/GEMINI_API_KEY",
    apiKeyPlaceholder: "os.environ/GEMINI_API_KEY",
    defaultParallel: 32,
  },
  {
    id: "custom",
    label: "Custom API",
    modelPrefix: "openai/",
    modelPlaceholder: "openai/model-name",
    defaultApiBase: "",
    apiBasePlaceholder: "https://api.example.com/v1",
    apiBaseRequired: true,
    defaultApiKeyRef: "os.environ/CUSTOM_API_KEY",
    apiKeyPlaceholder: "os.environ/CUSTOM_API_KEY",
    defaultParallel: 16,
  },
];

function inferPresetId(u: UpstreamRecord): string {
  const m = (u.upstream_model || "").toLowerCase();
  const base = (u.api_base || "").toLowerCase();
  if (m.startsWith("ollama")) return "ollama";
  if (m.startsWith("anthropic/")) {
    return base && !base.includes("api.anthropic.com") ? "anthropic-compatible" : "anthropic";
  }
  if (m.startsWith("gemini/")) return "gemini";
  if (m.startsWith("hosted_vllm/")) return "vllm";
  if (m.startsWith("openai/") && !base) return "openai";
  if (base.includes(":11434")) return "ollama";
  if (base.includes(":30000")) return "sglang";
  return "custom";
}

export const UpstreamsPage: React.FC<{ user: AuthUser }> = ({ user }) => {
  const { t } = useI18n();
  const [upstreams, setUpstreams] = useState<UpstreamRecord[]>([]);
  const [machines, setMachines] = useState<MachineRecord[]>([]);
  const [loaded, setLoaded] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<UpstreamRecord | null>(null);
  const [presetId, setPresetId] = useState<string>("vllm");
  const [modelName, setModelName] = useState("");
  const [upstreamModel, setUpstreamModel] = useState("");
  const [apiBase, setApiBase] = useState("");
  const [apiKeyRef, setApiKeyRef] = useState("EMPTY");
  const [machineId, setMachineId] = useState<string>("");
  const [mode, setMode] = useState("chat");
  const [maxParallel, setMaxParallel] = useState(16);
  const [supportsVision, setSupportsVision] = useState(false);
  const [supportsTools, setSupportsTools] = useState(false);
  const [supportsReasoning, setSupportsReasoning] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [msg, setMsg] = useState<string | null>(null);
  const [delTarget, setDelTarget] = useState<UpstreamRecord | null>(null);

  const canEdit = user.role === "admin" || user.role === "operator";
  const activePreset = PROVIDER_PRESETS.find((p) => p.id === presetId) || PROVIDER_PRESETS[0];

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
      if (e.key === "Escape" && !submitting) setModalOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modalOpen, submitting]);

  const applyPreset = (id: string) => {
    const preset = PROVIDER_PRESETS.find((p) => p.id === id);
    if (!preset) return;
    setPresetId(id);
    if (!editing) {
      setApiBase(preset.defaultApiBase);
      setApiKeyRef(preset.defaultApiKeyRef);
      setMaxParallel(preset.defaultParallel);
      if (modelName.trim()) {
        const bare = modelName.trim().includes("/") ? modelName.trim() : `${preset.modelPrefix}${modelName.trim()}`;
        setUpstreamModel(bare);
      } else {
        setUpstreamModel("");
      }
    }
  };

  const openCreateModal = () => {
    const preset = PROVIDER_PRESETS[0];
    setEditing(null);
    setPresetId(preset.id);
    setModelName("");
    setUpstreamModel("");
    setApiBase(preset.defaultApiBase);
    setApiKeyRef(preset.defaultApiKeyRef);
    setMachineId("");
    setMode("chat");
    setMaxParallel(preset.defaultParallel);
    setSupportsVision(false);
    setSupportsTools(false);
    setSupportsReasoning(false);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (u: UpstreamRecord) => {
    setEditing(u);
    setPresetId(inferPresetId(u));
    setModelName(u.model_name);
    setUpstreamModel(u.upstream_model);
    setApiBase(u.api_base || "");
    setApiKeyRef(u.api_key_ref || "");
    setMachineId(u.machine_id ? String(u.machine_id) : "");
    setMode(u.mode || "chat");
    setMaxParallel(u.max_parallel_requests || 16);
    setSupportsVision(Boolean(u.supports_vision));
    setSupportsTools(Boolean(u.supports_tools));
    setSupportsReasoning(Boolean(u.supports_reasoning));
    setFormError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const trimmedAlias = modelName.trim();
    const trimmedBase = apiBase.trim();
    if (!trimmedAlias) {
      setFormError("Model alias is required.");
      return;
    }
    if (activePreset.apiBaseRequired && !trimmedBase) {
      setFormError(`API Base URL is required for ${activePreset.label}.`);
      return;
    }

    const body = JSON.stringify({
      model_name: trimmedAlias,
      upstream_model: upstreamModel.trim() || `${activePreset.modelPrefix}${trimmedAlias}`,
      api_base: trimmedBase,
      api_key_ref: apiKeyRef.trim(),
      machine_id: machineId ? Number(machineId) : null,
      mode,
      max_parallel_requests: maxParallel,
      weight: editing ? editing.weight : 1.0,
      priority: editing ? editing.priority : 100,
      enabled: editing ? editing.enabled : true,
      supports_vision: supportsVision,
      supports_tools: supportsTools,
      supports_reasoning: supportsReasoning,
      max_input_tokens: editing ? editing.max_input_tokens : null,
      max_output_tokens: editing ? editing.max_output_tokens : null,
    });

    setSubmitting(true);
    try {
      if (editing) {
        await apiFetch(`/api/upstreams/${editing.id}`, { method: "PUT", body });
      } else {
        await apiFetch("/api/upstreams", { method: "POST", body });
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to save upstream.");
    } finally {
      setSubmitting(false);
    }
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
              onClick={openCreateModal}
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
          <table className="w-full text-left text-[12px] min-w-[780px]">
            <thead className="table-head">
              <tr>
                <th className="px-5 py-2.5 font-medium">{t("model")}</th>
                <th className="px-4 py-2.5 font-medium">Upstream Target</th>
                <th className="px-4 py-2.5 font-medium">{t("machine")}</th>
                <th className="px-4 py-2.5 font-medium">Mode</th>
                <th className="px-4 py-2.5 font-medium">Auth</th>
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
                    <div className="text-[11px] text-[#8A8A84] dark:text-[#6E6E77]">
                      {u.api_base || t("cloudManaged")}
                    </div>
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="text-[#111111] dark:text-[#F5F5F4]">
                      {u.machine_name || (u.api_base ? "--" : t("cloudManaged"))}
                    </div>
                    <div className="mt-1">
                      <StatusBadge status={u.machine_id ? u.machine_status : "Healthy"} />
                    </div>
                  </td>
                  <td className="px-4 py-3.5 font-mono uppercase text-[11px] text-[#575753] dark:text-[#A1A1AA]">
                    {u.mode}
                  </td>
                  <td className="px-4 py-3.5 font-mono text-[11px]">
                    {u.api_key_ref && u.api_key_ref.startsWith("os.environ/") ? (
                      <span className="px-1.5 py-0.5 rounded-md bg-[#F0FDFA] dark:bg-[#0D9488]/15 border border-[#99F6E4] dark:border-[#2DD4BF]/30 text-[#0F766E] dark:text-[#5EEAD4]">
                        {u.api_key_ref.replace("os.environ/", "$")}
                      </span>
                    ) : u.has_api_key ? (
                      <span className="px-1.5 py-0.5 rounded-md bg-[#F5F5F3] dark:bg-white/[0.05] border border-[#E4E4E0] dark:border-white/[0.09] text-[#575753] dark:text-[#A1A1AA]">
                        {t("keyConfigured")}
                      </span>
                    ) : (
                      <span className="text-[#8A8A84] dark:text-[#6E6E77]">--</span>
                    )}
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
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEditModal(u)}
                        title={t("editUpstream")}
                        className="p-1.5 text-[#8A8A84] hover:text-[#111111] dark:hover:text-[#F5F5F4] transition-colors mr-1"
                      >
                        <Pencil className="w-3.5 h-3.5" strokeWidth={1.6} />
                      </button>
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
            onClick={() => !submitting && setModalOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 dark:bg-black/70 backdrop-blur-[2px] p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="surface-card max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl cascade-in"
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-[15px] font-semibold text-[#111111] dark:text-[#F5F5F4]">
                  {editing ? t("editUpstream") : t("addUpstream")}
                </h3>
                <button
                  type="button"
                  onClick={() => !submitting && setModalOpen(false)}
                  className="p-1 text-[#8A8A84] hover:text-[#111111] dark:hover:text-[#F5F5F4]"
                >
                  <X className="w-4 h-4" strokeWidth={1.6} />
                </button>
              </div>
              <form onSubmit={handleSubmit} className="space-y-4 text-[13px]">
                {formError && (
                  <div className="p-2.5 rounded-lg bg-[#FFF1F2] dark:bg-rose-500/10 border border-[#FECDD3] dark:border-rose-500/25 text-[#BE123C] dark:text-rose-300 text-[12px]">
                    {formError}
                  </div>
                )}

                <div>
                  <label className="block text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA] mb-1.5">
                    {t("providerPreset")}
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {PROVIDER_PRESETS.map((p) => {
                      const active = presetId === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => applyPreset(p.id)}
                          className={`px-2.5 py-1 rounded-md text-[12px] font-medium border transition-colors ${
                            active
                              ? "bg-[#111111] dark:bg-[#F5F5F4] text-white dark:text-[#0A0A0B] border-[#111111] dark:border-[#F5F5F4]"
                              : "bg-[#FAFAFA] dark:bg-[#161619] text-[#575753] dark:text-[#A1A1AA] border-[#E4E4E0] dark:border-white/[0.09] hover:text-[#111111] dark:hover:text-white"
                          }`}
                        >
                          {p.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA] mb-1">
                      {t("model")} (Alias)
                    </label>
                    <input
                      value={modelName}
                      onChange={(e) => setModelName(e.target.value)}
                      required
                      className="input-field"
                      placeholder="chat-default"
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
                      placeholder={activePreset.modelPlaceholder}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA] mb-1">
                    API Base URL{" "}
                    {!activePreset.apiBaseRequired && (
                      <span className="font-normal text-[#8A8A84] dark:text-[#6E6E77]">
                        ({t("optionalForCloud")})
                      </span>
                    )}
                  </label>
                  <input
                    value={apiBase}
                    onChange={(e) => setApiBase(e.target.value)}
                    required={activePreset.apiBaseRequired}
                    className="input-field font-mono text-xs"
                    placeholder={activePreset.apiBasePlaceholder}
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
                    placeholder={activePreset.apiKeyPlaceholder}
                  />
                  <p className="text-[11px] text-[#8A8A84] dark:text-[#6E6E77] mt-1">{t("apiKeyRefHint")}</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA] mb-1">
                      {t("machine")}
                    </label>
                    <select value={machineId} onChange={(e) => setMachineId(e.target.value)} className="input-field px-2">
                      <option value="">Auto / None</option>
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
                      <option value="audio">audio</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA] mb-1">
                      Max Parallel
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={256}
                      value={maxParallel}
                      onChange={(e) => setMaxParallel(Number(e.target.value))}
                      className="input-field px-2 font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA] mb-1.5">
                    {t("capabilitiesLabel")}
                  </label>
                  <div className="flex flex-wrap gap-3 text-[12.5px]">
                    <label className="inline-flex items-center gap-2 cursor-pointer text-[#111111] dark:text-[#F5F5F4]">
                      <input
                        type="checkbox"
                        checked={supportsVision}
                        onChange={(e) => setSupportsVision(e.target.checked)}
                        className="rounded border-[#D4D4CE] accent-[#0D9488]"
                      />
                      Vision
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer text-[#111111] dark:text-[#F5F5F4]">
                      <input
                        type="checkbox"
                        checked={supportsTools}
                        onChange={(e) => setSupportsTools(e.target.checked)}
                        className="rounded border-[#D4D4CE] accent-[#0D9488]"
                      />
                      Tools / Function Calling
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer text-[#111111] dark:text-[#F5F5F4]">
                      <input
                        type="checkbox"
                        checked={supportsReasoning}
                        onChange={(e) => setSupportsReasoning(e.target.checked)}
                        className="rounded border-[#D4D4CE] accent-[#0D9488]"
                      />
                      Reasoning
                    </label>
                  </div>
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
