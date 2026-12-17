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
    <div className="space-y-5 max-w-5xl cascade-in">
      <div>
        <h1 className="text-[clamp(1.375rem,2vw,1.625rem)] font-semibold text-[#111111] dark:text-[#F5F5F4] tracking-[-0.03em] leading-[1.15]">
          {t("settingsTitle")}
        </h1>
        <p className="text-[13px] text-[#575753] dark:text-[#A1A1AA] mt-1 max-w-[65ch]">
          {t("settingsSubtitle")}
        </p>
      </div>

      {/* Asymmetric 8 + 4 Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form onSubmit={handleSave} className="lg:col-span-8 surface-card p-5 space-y-4 text-[13px]">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA] mb-1">
                LiteLLM Gateway Base URL
              </label>
              <input
                disabled={!isAdmin}
                value={String(settings.litellm_api_base || "")}
                onChange={(e) => setSettings({ ...settings, litellm_api_base: e.target.value })}
                className="input-field font-mono text-xs disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA] mb-1">
                Prometheus URL
              </label>
              <input
                disabled={!isAdmin}
                value={String(settings.prometheus_url || "")}
                onChange={(e) => setSettings({ ...settings, prometheus_url: e.target.value })}
                className="input-field font-mono text-xs disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA] mb-1">
                Error Rate Alert Threshold (%)
              </label>
              <input
                type="number"
                disabled={!isAdmin}
                value={Number(settings.alert_error_rate_pct ?? 10)}
                onChange={(e) => setSettings({ ...settings, alert_error_rate_pct: Number(e.target.value) })}
                className="input-field font-mono text-xs disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA] mb-1">
                VRAM Alert Threshold (%)
              </label>
              <input
                type="number"
                disabled={!isAdmin}
                value={Number(settings.alert_vram_pct ?? 95)}
                onChange={(e) => setSettings({ ...settings, alert_vram_pct: Number(e.target.value) })}
                className="input-field font-mono text-xs disabled:opacity-60"
              />
            </div>
          </div>

          {savedMsg && (
            <div className="text-[12px] text-[#047857] dark:text-emerald-400 font-medium">{savedMsg}</div>
          )}
          {isAdmin && (
            <button type="submit" className="btn-primary px-4 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 text-[12.5px]">
              <Save className="w-3.5 h-3.5" strokeWidth={1.6} /> {t("saveSettings")}
            </button>
          )}
        </form>

        <div className="lg:col-span-4 surface-card overflow-hidden h-fit">
          <div className="px-5 py-3.5 border-b border-[#EAEAE6] dark:border-white/[0.06] text-[14px] font-semibold tracking-[-0.01em] text-[#111111] dark:text-[#F5F5F4]">
            Security & Sync
          </div>
          <div className="divide-y divide-[#EAEAE6] dark:divide-white/[0.06] text-[12.5px]">
            <div className="px-5 py-3 flex items-center justify-between">
              <span className="text-[#575753] dark:text-[#A1A1AA]">HttpOnly Cookie Auth</span>
              <StatusBadge status="Active" />
            </div>
            <div className="px-5 py-3 flex items-center justify-between">
              <span className="text-[#575753] dark:text-[#A1A1AA]">Double-Submit CSRF</span>
              <StatusBadge status="Active" />
            </div>
            <div className="px-5 py-3 flex items-center justify-between">
              <span className="text-[#575753] dark:text-[#A1A1AA]">Retention Days</span>
              <span className="font-mono font-semibold text-[#111111] dark:text-[#F5F5F4]">
                {String(settings.retention_days ?? 30)}d
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
