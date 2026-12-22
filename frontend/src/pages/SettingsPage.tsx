import React, { useEffect, useState } from "react";
import { Database, Save, Trash2 } from "lucide-react";
import { apiFetch } from "../api/client";
import { StatusBadge } from "../components/StatusBadge";
import { useI18n } from "../i18n";
import { AuthUser } from "../types";

interface SettingsPayload {
  retention_days: number;
  alert_error_rate_pct: number;
  alert_vram_pct: number;
}

interface RuntimeInfo {
  litellm_api_base: string;
  litellm_public_base_url: string;
  has_master_key: boolean;
  litellm_healthy: boolean;
  enable_local_docker: boolean;
  enable_local_nvidia_smi: boolean;
  cookie_secure: boolean;
  poll_interval_sec: number;
  session_ttl_hours: number;
  session_idle_minutes: number;
  request_rows: number;
  db_size_mb: number;
}

const ERR_PRESETS = [5, 10, 20];
const VRAM_PRESETS = [85, 90, 95];
const RETENTION_PRESETS = [7, 14, 30, 90];

export const SettingsPage: React.FC<{ user: AuthUser }> = ({ user }) => {
  const { t } = useI18n();
  const [settings, setSettings] = useState<SettingsPayload>({
    retention_days: 30,
    alert_error_rate_pct: 10,
    alert_vram_pct: 90,
  });
  const [runtime, setRuntime] = useState<RuntimeInfo | null>(null);
  const [saving, setSaving] = useState(false);
  const [pruning, setPruning] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [pruneMsg, setPruneMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isAdmin = user.role === "admin";

  const load = async () => {
    const res = await apiFetch<{ settings: SettingsPayload; runtime: RuntimeInfo }>("/api/settings");
    setSettings(res.settings);
    setRuntime(res.runtime);
  };

  useEffect(() => {
    load().catch(() => {});
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    setErrorMsg(null);
    try {
      await apiFetch("/api/settings", { method: "PUT", body: JSON.stringify({ settings }) });
      setSavedMsg(t("settingsSaved"));
      await load();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save settings.");
    } finally {
      setSaving(false);
    }
  };

  const handlePrune = async () => {
    setPruning(true);
    setPruneMsg(null);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ ok: boolean; deleted: number; retention_days: number; remaining: number }>(
        "/api/settings/prune",
        { method: "POST" }
      );
      setPruneMsg(`${t("prunedResult")}: ${res.deleted.toLocaleString()} (>${res.retention_days}d)`);
      await load();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to prune logs.");
    } finally {
      setPruning(false);
    }
  };

  const pillCls = (active: boolean) =>
    `px-2 py-0.5 rounded-md font-mono text-[11px] border transition-colors ${
      active
        ? "bg-[#111111] dark:bg-[#F5F5F4] text-white dark:text-[#0A0A0B] border-[#111111] dark:border-[#F5F5F4]"
        : "bg-[#FAFAFA] dark:bg-[#161619] text-[#575753] dark:text-[#A1A1AA] border-[#E4E4E0] dark:border-white/[0.09] hover:text-[#111111] dark:hover:text-white"
    }`;

  return (
    <div className="space-y-5 max-w-6xl cascade-in">
      <div>
        <h1 className="text-[clamp(1.375rem,2vw,1.625rem)] font-semibold text-[#111111] dark:text-[#F5F5F4] tracking-[-0.03em] leading-[1.15]">
          {t("settingsTitle")}
        </h1>
        <p className="text-[13px] text-[#575753] dark:text-[#A1A1AA] mt-1 max-w-[65ch]">
          {t("settingsSubtitle")}
        </p>
      </div>

      {/* Asymmetric 7 + 5 Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form onSubmit={handleSave} className="lg:col-span-7 surface-card overflow-hidden h-fit">
          {/* Alerts Section */}
          <div className="p-5 space-y-4">
            <h2 className="text-[13.5px] font-semibold tracking-[-0.01em] text-[#111111] dark:text-[#F5F5F4]">
              {t("alertsSection")}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[13px]">
              <div className="space-y-2">
                <label className="block text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA]">
                  {t("errorRateThreshold")}
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  step="any"
                  disabled={!isAdmin}
                  value={settings.alert_error_rate_pct}
                  onChange={(e) => setSettings({ ...settings, alert_error_rate_pct: Number(e.target.value) })}
                  className="input-field font-mono text-xs disabled:opacity-60"
                />
                {isAdmin && (
                  <div className="flex flex-wrap gap-1.5">
                    {ERR_PRESETS.map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setSettings({ ...settings, alert_error_rate_pct: v })}
                        className={pillCls(settings.alert_error_rate_pct === v)}
                      >
                        {v}%
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <label className="block text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA]">
                  {t("vramThreshold")}
                </label>
                <input
                  type="number"
                  min={50}
                  max={100}
                  step="any"
                  disabled={!isAdmin}
                  value={settings.alert_vram_pct}
                  onChange={(e) => setSettings({ ...settings, alert_vram_pct: Number(e.target.value) })}
                  className="input-field font-mono text-xs disabled:opacity-60"
                />
                {isAdmin && (
                  <div className="flex flex-wrap gap-1.5">
                    {VRAM_PRESETS.map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setSettings({ ...settings, alert_vram_pct: v })}
                        className={pillCls(settings.alert_vram_pct === v)}
                      >
                        {v}%
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Retention & Storage Section */}
          <div className="p-5 border-t border-[#EAEAE6] dark:border-white/[0.06] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[13.5px] font-semibold tracking-[-0.01em] text-[#111111] dark:text-[#F5F5F4]">
                {t("retentionSection")}
              </h2>
              {runtime && (
                <span className="inline-flex items-center gap-1.5 text-[11.5px] font-mono text-[#575753] dark:text-[#A1A1AA] tabular-nums">
                  <Database className="w-3.5 h-3.5 text-[#8A8A84]" strokeWidth={1.6} />
                  {runtime.request_rows.toLocaleString()} {t("storageUsage").toLowerCase()} · {runtime.db_size_mb} MB
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="space-y-2 flex-1 min-w-[200px]">
                <label className="block text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA]">
                  {t("retentionDaysLabel")}
                </label>
                <input
                  type="number"
                  min={1}
                  max={365}
                  disabled={!isAdmin}
                  value={settings.retention_days}
                  onChange={(e) => setSettings({ ...settings, retention_days: Number(e.target.value) })}
                  className="input-field font-mono text-xs disabled:opacity-60 max-w-[180px]"
                />
                {isAdmin && (
                  <div className="flex flex-wrap gap-1.5">
                    {RETENTION_PRESETS.map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setSettings({ ...settings, retention_days: d })}
                        className={pillCls(settings.retention_days === d)}
                      >
                        {d}d
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {isAdmin && (
                <button
                  type="button"
                  disabled={pruning}
                  onClick={handlePrune}
                  className="btn-secondary px-3.5 py-2 sm:py-1.5 text-[12px] disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5 text-[#8A8A84]" strokeWidth={1.6} />
                  {pruning ? t("pruning") : t("pruneNow")}
                </button>
              )}
            </div>

            {pruneMsg && (
              <div className="text-[12px] font-mono text-[#047857] dark:text-emerald-400">{pruneMsg}</div>
            )}
          </div>

          {/* Footer Action Bar */}
          <div className="px-5 py-3.5 border-t border-[#EAEAE6] dark:border-white/[0.06] bg-[#FAFAFA]/60 dark:bg-white/[0.015] flex flex-wrap items-center justify-between gap-3">
            <div className="text-[12px] min-h-[18px]">
              {errorMsg && <span className="text-[#BE123C] dark:text-rose-400">{errorMsg}</span>}
              {!errorMsg && savedMsg && (
                <span className="text-[#047857] dark:text-emerald-400 font-medium">{savedMsg}</span>
              )}
            </div>
            {isAdmin && (
              <button
                type="submit"
                disabled={saving}
                className="btn-primary px-4 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 text-[12.5px] disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" strokeWidth={1.6} />
                {saving ? t("saving") : t("saveSettings")}
              </button>
            )}
          </div>
        </form>

        {/* Read-only Runtime & Security */}
        <div className="lg:col-span-5 surface-card overflow-hidden h-fit">
          <div className="px-5 py-3.5 border-b border-[#EAEAE6] dark:border-white/[0.06] flex items-center justify-between">
            <h2 className="text-[13.5px] font-semibold tracking-[-0.01em] text-[#111111] dark:text-[#F5F5F4]">
              {t("runtimeSectionTitle")}
            </h2>
            <span className="text-[10.5px] font-mono uppercase tracking-wider text-[#8A8A84] dark:text-[#6E6E77]">
              .env
            </span>
          </div>
          <div className="divide-y divide-[#EAEAE6] dark:divide-white/[0.06] text-[12.5px]">
            <div className="px-5 py-3 flex items-center justify-between gap-3">
              <span className="text-[#575753] dark:text-[#A1A1AA] shrink-0">LiteLLM API Base</span>
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-mono text-[11.5px] text-[#111111] dark:text-[#F5F5F4] truncate">
                  {runtime?.litellm_api_base || "--"}
                </span>
                <StatusBadge status={runtime?.litellm_healthy ? "Healthy" : "Offline"} />
              </div>
            </div>
            <div className="px-5 py-3 flex items-center justify-between gap-3">
              <span className="text-[#575753] dark:text-[#A1A1AA] shrink-0">Public SDK Base</span>
              <span className="font-mono text-[11.5px] text-[#111111] dark:text-[#F5F5F4] truncate">
                {runtime?.litellm_public_base_url || "--"}
              </span>
            </div>
            <div className="px-5 py-3 flex items-center justify-between gap-3">
              <span className="text-[#575753] dark:text-[#A1A1AA]">Master Key</span>
              <span
                className={`px-1.5 py-0.5 rounded-md font-mono text-[10.5px] border ${
                  runtime?.has_master_key
                    ? "bg-[#F0FDFA] dark:bg-[#0D9488]/15 border-[#99F6E4] dark:border-[#2DD4BF]/30 text-[#0F766E] dark:text-[#5EEAD4]"
                    : "bg-[#F5F5F3] dark:bg-white/[0.05] border-[#E4E4E0] dark:border-white/[0.09] text-[#8A8A84]"
                }`}
              >
                {runtime?.has_master_key ? t("configured") : t("notSet")}
              </span>
            </div>
            <div className="px-5 py-3 flex items-center justify-between gap-3">
              <span className="text-[#575753] dark:text-[#A1A1AA]">Local Docker</span>
              <span className="font-mono text-[11.5px] text-[#111111] dark:text-[#F5F5F4]">
                {runtime?.enable_local_docker ? "Active" : t("remoteOnly")}
              </span>
            </div>
            <div className="px-5 py-3 flex items-center justify-between gap-3">
              <span className="text-[#575753] dark:text-[#A1A1AA]">Local NVIDIA SMI</span>
              <span className="font-mono text-[11.5px] text-[#111111] dark:text-[#F5F5F4]">
                {runtime?.enable_local_nvidia_smi ? "Active" : t("remoteOnly")}
              </span>
            </div>
            <div className="px-5 py-3 flex items-center justify-between gap-3">
              <span className="text-[#575753] dark:text-[#A1A1AA]">Poll Interval</span>
              <span className="font-mono text-[11.5px] text-[#111111] dark:text-[#F5F5F4]">
                {runtime?.poll_interval_sec ?? 2}s
              </span>
            </div>
            <div className="px-5 py-3 flex items-center justify-between gap-3">
              <span className="text-[#575753] dark:text-[#A1A1AA]">HttpOnly Cookie Auth</span>
              <div className="flex items-center gap-1.5">
                {runtime?.cookie_secure && (
                  <span className="font-mono text-[10.5px] text-[#0F766E] dark:text-[#5EEAD4]">HTTPS</span>
                )}
                <StatusBadge status="Active" />
              </div>
            </div>
            <div className="px-5 py-3 flex items-center justify-between gap-3">
              <span className="text-[#575753] dark:text-[#A1A1AA]">Double-Submit CSRF</span>
              <StatusBadge status="Active" />
            </div>
            <div className="px-5 py-3 flex items-center justify-between gap-3">
              <span className="text-[#575753] dark:text-[#A1A1AA]">Session Policy</span>
              <span className="font-mono text-[11.5px] text-[#111111] dark:text-[#F5F5F4]">
                {runtime ? `${runtime.session_ttl_hours}h · ${runtime.session_idle_minutes}m idle` : "--"}
              </span>
            </div>
          </div>
          <div className="px-5 py-3 border-t border-[#EAEAE6] dark:border-white/[0.06] bg-[#FAFAFA]/60 dark:bg-white/[0.015] text-[11px] text-[#8A8A84] dark:text-[#6E6E77] leading-relaxed">
            {t("runtimeEnvHint")}
          </div>
        </div>
      </div>
    </div>
  );
};
