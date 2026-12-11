import React, { useEffect, useState } from "react";
import { Save } from "lucide-react";
import { apiFetch } from "../api/client";
import { StatusBadge } from "../components/StatusBadge";
import { useI18n } from "../i18n";
import { AuthUser } from "../types";

export const SettingsPage: React.FC<{ user: AuthUser }> = ({ user }) => {
  const { t } = useI18n();
  const [settings, setSettings] = useState<Record<string, unknown>>({});
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ settings: Record<string, unknown> }>("/api/settings")
      .then((res) => setSettings(res.settings))
      .catch(() => {});
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch("/api/settings", { method: "PUT", body: JSON.stringify({ settings }) });
    setSavedMsg("Settings saved.");
  };

  const isAdmin = user.role === "admin";

  return (
    <div className="space-y-4 max-w-5xl cascade-in">
      <div>
        <h1 className="text-[clamp(1.1875rem,1.5vw,1.375rem)] font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
          {t("settingsTitle")}
        </h1>
        <p className="text-[13px] text-zinc-500 dark:text-zinc-400">{t("settingsSubtitle")}</p>
      </div>

      {/* Asymmetric 8 + 4 Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <form onSubmit={handleSave} className="lg:col-span-8 bg-white dark:bg-[#151821] rounded-2xl border border-zinc-200 dark:border-[#252A38] p-5 space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-zinc-600 dark:text-zinc-400 mb-1">LiteLLM Gateway Base URL</label>
              <input
                disabled={!isAdmin}
                value={String(settings.litellm_api_base || "")}
                onChange={(e) => setSettings({ ...settings, litellm_api_base: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-[#2A3042] bg-white dark:bg-[#1C202B] font-mono disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block font-medium text-zinc-600 dark:text-zinc-400 mb-1">Prometheus URL</label>
              <input
                disabled={!isAdmin}
                value={String(settings.prometheus_url || "")}
                onChange={(e) => setSettings({ ...settings, prometheus_url: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-[#2A3042] bg-white dark:bg-[#1C202B] font-mono disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block font-medium text-zinc-600 dark:text-zinc-400 mb-1">Error Rate Alert Threshold (%)</label>
              <input
                type="number"
                disabled={!isAdmin}
                value={Number(settings.alert_error_rate_pct ?? 10)}
                onChange={(e) => setSettings({ ...settings, alert_error_rate_pct: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-[#2A3042] bg-white dark:bg-[#1C202B] font-mono disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block font-medium text-zinc-600 dark:text-zinc-400 mb-1">VRAM Alert Threshold (%)</label>
              <input
                type="number"
                disabled={!isAdmin}
                value={Number(settings.alert_vram_pct ?? 95)}
                onChange={(e) => setSettings({ ...settings, alert_vram_pct: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-[#2A3042] bg-white dark:bg-[#1C202B] font-mono disabled:opacity-60"
              />
            </div>
          </div>

          {savedMsg && <div className="text-[#15803D] dark:text-emerald-400 font-medium">{savedMsg}</div>}
          {isAdmin && (
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 sm:py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-white font-medium"
            >
              <Save className="w-3.5 h-3.5" /> {t("saveSettings")}
            </button>
          )}
        </form>

        <div className="lg:col-span-4 bg-white dark:bg-[#151821] rounded-2xl border border-zinc-200 dark:border-[#252A38] p-5 space-y-3 text-xs h-fit">
          <div className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">Security & Sync</div>
          <div className="flex items-center justify-between">
            <span className="text-zinc-500">HttpOnly Cookie Auth</span>
            <StatusBadge status="Active" />
          </div>
          <div className="flex items-center justify-between">
            <span className="text-zinc-500">Double-Submit CSRF</span>
            <StatusBadge status="Active" />
          </div>
          <div className="flex items-center justify-between">
            <span className="text-zinc-500">Retention Days</span>
            <span className="font-mono font-semibold">{String(settings.retention_days ?? 30)}d</span>
          </div>
        </div>
      </div>
    </div>
  );
};
