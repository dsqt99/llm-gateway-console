import React, { useState } from "react";
import { Moon, Sun } from "lucide-react";
import { apiFetch, setCsrfToken } from "../api/client";
import { ThemeMode, useI18n } from "../i18n";
import { AuthUser } from "../types";

export const LoginPage: React.FC<{
  onSuccess: (user: AuthUser) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
}> = ({ onSuccess, theme, onToggleTheme }) => {
  const { locale, toggleLocale, t } = useI18n();
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ user: AuthUser; csrf_token: string }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ username, password }),
      });
      if (res.csrf_token) setCsrfToken(res.csrf_token);
      onSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-rail flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-sm bg-white dark:bg-[#151821] rounded-2xl shadow-2xl border border-zinc-200 dark:border-[#252A38] p-6 space-y-5 cascade-in">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-rail flex items-center justify-center shrink-0">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <circle cx="5" cy="7" r="2.2" fill="#94A3B8" />
                <circle cx="5" cy="17" r="2.2" fill="#818CF8" />
                <circle cx="19" cy="12" r="2.5" fill="#4E5BD6" />
                <path d="M7.2 7.5C11.5 7.5 12.5 12 16.5 12M7.2 16.5C11.5 16.5 12.5 12 16.5 12" stroke="#4E5BD6" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 truncate">{t("loginTitle")}</h1>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">{t("loginSubtitle")}</p>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              className="p-2 rounded-lg border border-zinc-200 dark:border-[#2A3042] text-zinc-600 dark:text-zinc-300"
              aria-label="Toggle theme"
            >
              {theme === "dark" ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-brand" />}
            </button>
            <button
              type="button"
              onClick={toggleLocale}
              className="px-2 py-1.5 rounded-lg border border-zinc-200 dark:border-[#2A3042] font-mono text-[11px] font-semibold text-zinc-700 dark:text-zinc-300"
            >
              {locale.toUpperCase()}
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 text-sm">
          <div>
            <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">{t("username")}</label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              autoFocus
              className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-[#2A3042] bg-white dark:bg-[#1C202B] text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-brand"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">{t("password")}</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-[#2A3042] bg-white dark:bg-[#1C202B] text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-brand"
            />
          </div>
          {error && (
            <div className="p-2.5 rounded-lg bg-[#FFF1F2] dark:bg-rose-950/40 border border-[#FECDD3] dark:border-rose-800/60 text-xs text-[#BE123C] dark:text-rose-300">
              {error}
            </div>
          )}
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-lg bg-brand hover:bg-brand-hover text-white font-medium disabled:opacity-50 min-h-[44px]"
          >
            {loading ? t("signingIn") : t("signIn")}
          </button>
        </form>
      </div>
    </div>
  );
};
