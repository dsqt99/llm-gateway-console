import React, { useEffect, useMemo, useState } from "react";
import { Check, Copy, KeyRound, Pencil, Plus, Trash2, X } from "lucide-react";
import { apiFetch } from "../api/client";
import { ConfirmModal } from "../components/ConfirmModal";
import { Portal } from "../components/Portal";
import { TableSkeleton } from "../components/Skeleton";
import { StatusBadge } from "../components/StatusBadge";
import { useI18n } from "../i18n";
import { ApiKeyRecord, AuthUser, UpstreamRecord } from "../types";

const RPM_PRESETS = [
  { label: "30", value: "30" },
  { label: "60", value: "60" },
  { label: "120", value: "120" },
  { label: "600", value: "600" },
];

const TPM_PRESETS = [
  { label: "50k", value: "50000" },
  { label: "200k", value: "200000" },
  { label: "1M", value: "1000000" },
];

function formatCompactLimit(val: number | null | undefined, unlimitedLabel: string): string {
  if (val === null || val === undefined) return unlimitedLabel;
  if (val >= 1_000_000 && val % 1_000_000 === 0) return `${val / 1_000_000}M`;
  if (val >= 1_000 && val % 1_000 === 0) return `${val / 1_000}k`;
  return val.toLocaleString();
}

export const ApiKeysPage: React.FC<{ user: AuthUser }> = ({ user }) => {
  const { t } = useI18n();
  const [keys, setKeys] = useState<ApiKeyRecord[]>([]);
  const [upstreams, setUpstreams] = useState<UpstreamRecord[]>([]);
  const [loaded, setLoaded] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingKey, setEditingKey] = useState<ApiKeyRecord | null>(null);
  const [name, setName] = useState("");
  const [modelScope, setModelScope] = useState<"all" | "selected">("all");
  const [selectedModels, setSelectedModels] = useState<string[]>([]);
  const [customModelInput, setCustomModelInput] = useState("");
  const [rpmLimit, setRpmLimit] = useState("");
  const [tpmLimit, setTpmLimit] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [createdKey, setCreatedKey] = useState<{ name: string; raw_key: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [delTarget, setDelTarget] = useState<ApiKeyRecord | null>(null);

  const canEdit = user.role === "admin" || user.role === "operator";

  const availableModels = useMemo(() => {
    const map = new Map<string, { name: string; mode: string }>();
    for (const u of upstreams) {
      if (u.model_name && !map.has(u.model_name)) {
        map.set(u.model_name, { name: u.model_name, mode: u.mode });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [upstreams]);

  const customModels = useMemo(() => {
    const registered = new Set(availableModels.map((m) => m.name));
    return selectedModels.filter((m) => !registered.has(m));
  }, [availableModels, selectedModels]);

  const load = async () => {
    const [kRes, uRes] = await Promise.all([
      apiFetch<{ keys: ApiKeyRecord[] }>("/api/keys"),
      apiFetch<{ upstreams: UpstreamRecord[] }>("/api/upstreams").catch(() => ({ upstreams: [] })),
    ]);
    setKeys(kRes.keys);
    setUpstreams(uRes.upstreams);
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

  const openCreateModal = () => {
    setEditingKey(null);
    setName("");
    setModelScope("all");
    setSelectedModels([]);
    setCustomModelInput("");
    setRpmLimit("");
    setTpmLimit("");
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (k: ApiKeyRecord) => {
    setEditingKey(k);
    setName(k.name);
    if (k.allowed_models.length > 0) {
      setModelScope("selected");
      setSelectedModels([...k.allowed_models]);
    } else {
      setModelScope("all");
      setSelectedModels([]);
    }
    setCustomModelInput("");
    setRpmLimit(k.rpm_limit !== null && k.rpm_limit !== undefined ? String(k.rpm_limit) : "");
    setTpmLimit(k.tpm_limit !== null && k.tpm_limit !== undefined ? String(k.tpm_limit) : "");
    setFormError(null);
    setModalOpen(true);
  };

  const toggleModel = (modelName: string) => {
    setSelectedModels((prev) =>
      prev.includes(modelName) ? prev.filter((m) => m !== modelName) : [...prev, modelName]
    );
  };

  const addCustomModel = () => {
    const cleaned = customModelInput.trim();
    if (!cleaned) return;
    if (!selectedModels.includes(cleaned)) {
      setSelectedModels((prev) => [...prev, cleaned]);
    }
    setCustomModelInput("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (modelScope === "selected" && selectedModels.length === 0) {
      setFormError(t("selectAtLeastOneModel"));
      return;
    }

    const parsedRpm = rpmLimit.trim() ? Number(rpmLimit) : null;
    const parsedTpm = tpmLimit.trim() ? Number(tpmLimit) : null;
    const allowedModels = modelScope === "all" ? [] : selectedModels;

    setSubmitting(true);
    try {
      if (editingKey) {
        await apiFetch(`/api/keys/${editingKey.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            allowed_models: allowedModels,
            rpm_limit: parsedRpm,
            tpm_limit: parsedTpm,
          }),
        });
      } else {
        const res = await apiFetch<{ name: string; raw_key: string }>("/api/keys", {
          method: "POST",
          body: JSON.stringify({
            name: name.trim(),
            allowed_models: allowedModels,
            rpm_limit: parsedRpm,
            tpm_limit: parsedTpm,
          }),
        });
        setCreatedKey(res);
        setCopied(false);
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to save API key");
    } finally {
      setSubmitting(false);
    }
  };

  if (!loaded) return <TableSkeleton rows={4} />;

  return (
    <div className="space-y-5 cascade-in">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[clamp(1.375rem,2vw,1.625rem)] font-semibold text-[#111111] dark:text-[#F5F5F4] tracking-[-0.03em] leading-[1.15]">
            {t("keysTitle")}
          </h1>
          <p className="text-[13px] text-[#575753] dark:text-[#A1A1AA] mt-1 max-w-[65ch]">
            {t("keysSubtitle")}
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={openCreateModal}
            className="btn-primary px-3.5 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 text-[12px]"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={1.6} />
            {t("createApiKey")}
          </button>
        )}
      </div>

      {createdKey && (
        <div className="p-4 rounded-xl bg-[#FFFBEB] dark:bg-amber-500/10 border border-[#FDE68A] dark:border-amber-500/25 space-y-2.5">
          <div className="text-[12px] font-semibold text-[#B45309] dark:text-amber-300">
            {createdKey.name} — {t("saveKeyOnce")}
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <code className="flex-1 px-3 py-2 rounded-lg bg-white dark:bg-[#111113] border border-[#FDE68A] dark:border-amber-500/25 font-mono text-[12px] text-[#111111] dark:text-[#F5F5F4] select-all break-all">
              {createdKey.raw_key}
            </code>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(createdKey.raw_key);
                  setCopied(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#B45309] hover:bg-[#92400E] text-white text-[12px] font-medium transition-colors"
              >
                {copied ? <Check className="w-3.5 h-3.5" strokeWidth={1.6} /> : <Copy className="w-3.5 h-3.5" strokeWidth={1.6} />}
                {copied ? t("copied") : t("copy")}
              </button>
              <button
                type="button"
                onClick={() => setCreatedKey(null)}
                className="text-[12px] text-[#B45309] dark:text-amber-300 underline px-2"
              >
                {t("done")}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="surface-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12px] min-w-[740px]">
            <thead className="table-head">
              <tr>
                <th className="px-5 py-2.5 font-medium">{t("apiKeyAlias")}</th>
                <th className="px-4 py-2.5 font-medium">{t("keyPrefix")}</th>
                <th className="px-4 py-2.5 font-medium">{t("modelAccess")}</th>
                <th className="px-4 py-2.5 font-medium">RPM</th>
                <th className="px-4 py-2.5 font-medium">TPM</th>
                <th className="px-4 py-2.5 font-medium">{t("calls")}</th>
                <th className="px-4 py-2.5 font-medium">{t("status")}</th>
                {canEdit && <th className="px-5 py-2.5 font-medium text-right">{t("actions")}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAEAE6] dark:divide-white/[0.06]">
              {keys.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-5 py-12 text-center text-[#8A8A84] dark:text-[#6E6E77]">
                    <KeyRound className="w-6 h-6 mx-auto mb-2 opacity-50" strokeWidth={1.6} />
                    <div className="text-[13px] font-medium text-[#575753] dark:text-[#A1A1AA]">
                      {t("noKeysYet")}
                    </div>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={openCreateModal}
                        className="btn-secondary mt-3 px-3 py-1.5 text-[12px]"
                      >
                        <Plus className="w-3.5 h-3.5" strokeWidth={1.6} />
                        {t("createApiKey")}
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                keys.map((k) => (
                  <tr key={k.id} className="hover:bg-[#FAFAFA] dark:hover:bg-white/[0.02] transition-colors">
                    <td className="px-5 py-3.5 font-medium text-[#111111] dark:text-[#F5F5F4]">{k.name}</td>
                    <td className="px-4 py-3.5 font-mono text-[#575753] dark:text-[#A1A1AA]">{k.key_prefix}</td>
                    <td className="px-4 py-3.5">
                      {k.allowed_models.length === 0 ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#F5F5F3] dark:bg-white/[0.05] border border-[#E4E4E0] dark:border-white/[0.09] font-mono text-[11px] text-[#575753] dark:text-[#A1A1AA]">
                          {t("allModels")}
                        </span>
                      ) : (
                        <div className="flex flex-wrap gap-1 max-w-[260px]">
                          {k.allowed_models.map((m) => (
                            <span
                              key={m}
                              className="px-1.5 py-0.5 rounded-md bg-[#F0FDFA] dark:bg-[#0D9488]/15 border border-[#99F6E4] dark:border-[#2DD4BF]/30 font-mono text-[10.5px] text-[#0F766E] dark:text-[#5EEAD4]"
                            >
                              {m}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5 font-mono tabular-nums text-[#111111] dark:text-[#F5F5F4]">
                      {formatCompactLimit(k.rpm_limit, "∞")}
                    </td>
                    <td className="px-4 py-3.5 font-mono tabular-nums text-[#111111] dark:text-[#F5F5F4]">
                      {formatCompactLimit(k.tpm_limit, "∞")}
                    </td>
                    <td className="px-4 py-3.5 font-mono tabular-nums">{k.total_calls}</td>
                    <td className="px-4 py-3.5">
                      <button
                        type="button"
                        disabled={!canEdit}
                        onClick={() =>
                          apiFetch(`/api/keys/${k.id}`, {
                            method: "PATCH",
                            body: JSON.stringify({ active: !k.active }),
                          }).then(load)
                        }
                      >
                        <StatusBadge status={k.active ? "Active" : "Disabled"} />
                      </button>
                    </td>
                    {canEdit && (
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(k)}
                            title={t("editApiKey")}
                            className="p-1.5 rounded-md text-[#8A8A84] hover:text-[#111111] dark:hover:text-[#F5F5F4] transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" strokeWidth={1.6} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDelTarget(k)}
                            title={t("delete")}
                            className="p-1.5 rounded-md text-[#8A8A84] hover:text-[#E11D48] transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.6} />
                          </button>
                        </div>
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
        <Portal>
          <div
            onClick={() => !submitting && setModalOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 dark:bg-black/70 backdrop-blur-[2px] p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="surface-card max-w-lg w-full max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl cascade-in"
            >
              {/* Modal Header */}
              <div className="px-6 py-4 border-b border-[#EAEAE6] dark:border-white/[0.06] flex items-center justify-between shrink-0">
                <div>
                  <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[#111111] dark:text-[#F5F5F4]">
                    {editingKey ? t("editApiKey") : t("createApiKey")}
                  </h3>
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setModalOpen(false)}
                  aria-label={t("close")}
                  className="p-1.5 rounded-lg text-[#8A8A84] hover:text-[#111111] dark:hover:text-[#F5F5F4] hover:bg-[#F5F5F3] dark:hover:bg-white/[0.06]"
                >
                  <X className="w-4 h-4" strokeWidth={1.6} />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="flex flex-col min-h-0 flex-1">
                <div className="p-6 space-y-5 overflow-y-auto text-[13px]">
                  {/* Section 1: Key Alias */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="apikey-alias-input"
                      className="block text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA]"
                    >
                      {t("apiKeyAlias")}
                    </label>
                    <input
                      id="apikey-alias-input"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                      disabled={Boolean(editingKey)}
                      minLength={2}
                      maxLength={64}
                      pattern="^[a-zA-Z0-9_.-]+$"
                      autoFocus={!editingKey}
                      className="input-field font-mono text-[12.5px] disabled:opacity-60"
                      placeholder="openwebui-prod"
                    />
                    <p className="text-[11px] text-[#8A8A84] dark:text-[#6E6E77]">{t("keyAliasHint")}</p>
                  </div>

                  {/* Section 2: Model Access */}
                  <div className="space-y-2.5 pt-1 border-t border-[#EAEAE6] dark:border-white/[0.06]">
                    <div className="flex items-center justify-between gap-2 pt-3">
                      <span className="text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA]">
                        {t("modelAccess")}
                      </span>
                      <div className="inline-grid grid-cols-2 rounded-lg bg-[#F5F5F3] dark:bg-[#161619] p-0.5 border border-[#EAEAE6] dark:border-white/[0.06] text-[11.5px]">
                        <button
                          type="button"
                          onClick={() => setModelScope("all")}
                          className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                            modelScope === "all"
                              ? "bg-white dark:bg-[#222226] text-[#111111] dark:text-[#F5F5F4] shadow-sm"
                              : "text-[#787774] dark:text-[#8E8E95]"
                          }`}
                        >
                          {t("allModels")}
                        </button>
                        <button
                          type="button"
                          onClick={() => setModelScope("selected")}
                          className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                            modelScope === "selected"
                              ? "bg-white dark:bg-[#222226] text-[#111111] dark:text-[#F5F5F4] shadow-sm"
                              : "text-[#787774] dark:text-[#8E8E95]"
                          }`}
                        >
                          {t("selectedModelsOnly")}
                        </button>
                      </div>
                    </div>

                    {modelScope === "selected" && (
                      <div className="space-y-2.5">
                        {availableModels.length > 0 && (
                          <div className="rounded-xl border border-[#EAEAE6] dark:border-white/[0.08] overflow-hidden">
                            <div className="px-3 py-2 bg-[#FAFAFA] dark:bg-white/[0.02] border-b border-[#EAEAE6] dark:border-white/[0.06] flex items-center justify-between text-[11px]">
                              <span className="font-mono text-[#8A8A84] dark:text-[#6E6E77]">
                                {selectedModels.length} / {availableModels.length}
                              </span>
                              <div className="flex items-center gap-2.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSelectedModels((prev) =>
                                      Array.from(new Set([...prev, ...availableModels.map((m) => m.name)]))
                                    )
                                  }
                                  className="text-[#111111] dark:text-[#F5F5F4] hover:underline font-medium"
                                >
                                  {t("selectAll")}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setSelectedModels([])}
                                  className="text-[#8A8A84] dark:text-[#6E6E77] hover:text-[#111111] dark:hover:text-white"
                                >
                                  {t("clearAll")}
                                </button>
                              </div>
                            </div>
                            <div className="max-h-36 overflow-y-auto divide-y divide-[#EAEAE6] dark:divide-white/[0.06]">
                              {availableModels.map((m) => {
                                const checked = selectedModels.includes(m.name);
                                return (
                                  <label
                                    key={m.name}
                                    className="flex items-center justify-between gap-2 px-3 py-2 cursor-pointer hover:bg-[#FAFAFA] dark:hover:bg-white/[0.02] transition-colors"
                                  >
                                    <span className="flex items-center gap-2.5 min-w-0">
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={() => toggleModel(m.name)}
                                        className="rounded border-[#D4D4CE] dark:border-white/20 text-[#111111] focus:ring-0"
                                      />
                                      <span className="font-mono text-[12px] text-[#111111] dark:text-[#F5F5F4] truncate">
                                        {m.name}
                                      </span>
                                    </span>
                                    <span className="font-mono text-[10.5px] uppercase text-[#8A8A84] dark:text-[#6E6E77] shrink-0">
                                      {m.mode}
                                    </span>
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={customModelInput}
                            onChange={(e) => setCustomModelInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                addCustomModel();
                              }
                            }}
                            placeholder={t("addCustomModelPlaceholder")}
                            className="input-field py-1.5 font-mono text-[12px]"
                          />
                          <button
                            type="button"
                            onClick={addCustomModel}
                            className="btn-secondary px-3 py-1.5 text-[12px] shrink-0"
                          >
                            {t("add")}
                          </button>
                        </div>

                        {customModels.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {customModels.map((cm) => (
                              <span
                                key={cm}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F0FDFA] dark:bg-[#0D9488]/15 border border-[#99F6E4] dark:border-[#2DD4BF]/30 font-mono text-[11px] text-[#0F766E] dark:text-[#5EEAD4]"
                              >
                                {cm}
                                <button
                                  type="button"
                                  onClick={() => toggleModel(cm)}
                                  className="hover:opacity-75"
                                  aria-label={`Remove ${cm}`}
                                >
                                  <X className="w-3 h-3" strokeWidth={1.6} />
                                </button>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Section 3: Rate Limits */}
                  <div className="space-y-3 pt-4 border-t border-[#EAEAE6] dark:border-white/[0.06]">
                    <div className="flex items-center justify-between">
                      <span className="text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA]">
                        {t("rateLimits")}
                      </span>
                      <span className="text-[11px] text-[#8A8A84] dark:text-[#6E6E77]">{t("rateLimitHint")}</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div className="space-y-1.5">
                        <label
                          htmlFor="apikey-rpm-input"
                          className="block text-[11.5px] font-medium text-[#575753] dark:text-[#A1A1AA]"
                        >
                          {t("rpmLimitLabel")}
                        </label>
                        <input
                          id="apikey-rpm-input"
                          type="number"
                          min={1}
                          max={100000}
                          value={rpmLimit}
                          onChange={(e) => setRpmLimit(e.target.value)}
                          className="input-field font-mono text-[12.5px]"
                          placeholder={t("unlimited")}
                        />
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {RPM_PRESETS.map((p) => (
                            <button
                              key={p.value}
                              type="button"
                              onClick={() => setRpmLimit(p.value)}
                              className={`px-2 py-0.5 rounded-md font-mono text-[10.5px] border transition-colors ${
                                rpmLimit === p.value
                                  ? "bg-[#111111] text-white border-[#111111] dark:bg-[#F5F5F4] dark:text-[#0A0A0B] dark:border-[#F5F5F4]"
                                  : "bg-[#F5F5F3] dark:bg-[#161619] text-[#575753] dark:text-[#A1A1AA] border-[#EAEAE6] dark:border-white/[0.08] hover:border-[#111111]/40"
                              }`}
                            >
                              {p.label}
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() => setRpmLimit("")}
                            className={`px-2 py-0.5 rounded-md font-mono text-[10.5px] border transition-colors ${
                              rpmLimit === ""
                                ? "bg-[#111111] text-white border-[#111111] dark:bg-[#F5F5F4] dark:text-[#0A0A0B] dark:border-[#F5F5F4]"
                                : "bg-[#F5F5F3] dark:bg-[#161619] text-[#575753] dark:text-[#A1A1AA] border-[#EAEAE6] dark:border-white/[0.08] hover:border-[#111111]/40"
                            }`}
                          >
                            ∞
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="apikey-tpm-input"
                          className="block text-[11.5px] font-medium text-[#575753] dark:text-[#A1A1AA]"
                        >
                          {t("tpmLimitLabel")}
                        </label>
                        <input
                          id="apikey-tpm-input"
                          type="number"
                          min={100}
                          max={100000000}
                          step={1000}
                          value={tpmLimit}
                          onChange={(e) => setTpmLimit(e.target.value)}
                          className="input-field font-mono text-[12.5px]"
                          placeholder={t("unlimited")}
                        />
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {TPM_PRESETS.map((p) => (
                            <button
                              key={p.value}
                              type="button"
                              onClick={() => setTpmLimit(p.value)}
                              className={`px-2 py-0.5 rounded-md font-mono text-[10.5px] border transition-colors ${
                                tpmLimit === p.value
                                  ? "bg-[#111111] text-white border-[#111111] dark:bg-[#F5F5F4] dark:text-[#0A0A0B] dark:border-[#F5F5F4]"
                                  : "bg-[#F5F5F3] dark:bg-[#161619] text-[#575753] dark:text-[#A1A1AA] border-[#EAEAE6] dark:border-white/[0.08] hover:border-[#111111]/40"
                              }`}
                            >
                              {p.label}
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() => setTpmLimit("")}
                            className={`px-2 py-0.5 rounded-md font-mono text-[10.5px] border transition-colors ${
                              tpmLimit === ""
                                ? "bg-[#111111] text-white border-[#111111] dark:bg-[#F5F5F4] dark:text-[#0A0A0B] dark:border-[#F5F5F4]"
                                : "bg-[#F5F5F3] dark:bg-[#161619] text-[#575753] dark:text-[#A1A1AA] border-[#EAEAE6] dark:border-white/[0.08] hover:border-[#111111]/40"
                            }`}
                          >
                            ∞
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {formError && (
                    <div className="p-3 rounded-lg bg-[#FFF1F2] dark:bg-rose-500/10 border border-[#FECDD3] dark:border-rose-500/25 text-[12px] text-[#BE123C] dark:text-rose-300">
                      {formError}
                    </div>
                  )}
                </div>

                {/* Modal Footer */}
                <div className="px-6 py-3.5 bg-[#FAFAFA] dark:bg-white/[0.02] border-t border-[#EAEAE6] dark:border-white/[0.06] flex justify-end gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => setModalOpen(false)}
                    className="btn-secondary px-3.5 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 text-[13px]"
                  >
                    {t("cancel")}
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="btn-primary px-4 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 text-[13px]"
                  >
                    {submitting ? t("saving") : editingKey ? t("save") : t("create")}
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
