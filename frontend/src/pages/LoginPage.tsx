import React, { useState } from "react";
import { ArrowRight, Moon, Sun } from "lucide-react";
import { apiFetch, setCsrfToken } from "../api/client";
import { BrandMark } from "../components/BrandMark";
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
    <div className="relative min-h-[100dvh] bg-[#FAFAFA] dark:bg-[#0A0A0B] dot-grid-canvas flex flex-col items-center justify-center p-4 overflow-hidden">
      {/* Subtle fixed ambient highlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top,rgba(17,17,17,0.04),transparent_60%)] dark:bg-[radial-gradient(ellipse_at_top,rgba(255,255,255,0.045),transparent_55%)]"
      />

      {/* Minimalist top-right controls */}
      <div className="fixed top-4 right-4 z-10 flex items-center gap-1.5">
        <button
          type="button"
          onClick={toggleLocale}
          className="btn-secondary px-2.5 h-8 font-mono text-[11px]"
        >
          {locale.toUpperCase()}
        </button>
        <button
          type="button"
          onClick={onToggleTheme}
          className="btn-secondary w-8 h-8"
          aria-label="Toggle theme"
        >
          {theme === "dark" ? (
            <Sun className="w-3.5 h-3.5" strokeWidth={1.6} />
          ) : (
            <Moon className="w-3.5 h-3.5" strokeWidth={1.6} />
          )}
        </button>
      </div>

      <div className="relative z-10 w-full max-w-[388px] bezel-shell shadow-xl cascade-in">
        <div className="bezel-core p-7 space-y-6">
          <div className="space-y-3">
            <div className="w-10 h-10 rounded-xl bg-[#F4F4F2] dark:bg-[#161619] border border-[#E4E4E0] dark:border-white/[0.09] text-[#111111] dark:text-[#F5F5F4] flex items-center justify-center">
              <BrandMark size={20} />
            </div>
            <div>
              <h1 className="text-[20px] font-semibold tracking-[-0.03em] leading-tight text-[#111111] dark:text-[#F5F5F4]">
                {t("loginTitle")}
              </h1>
              <p className="text-[12.5px] text-[#575753] dark:text-[#A1A1AA] mt-1">
                {t("loginSubtitle")}
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4 text-[13px]">
            <div className="space-y-1.5">
              <label
                htmlFor="login-username"
                className="block text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA]"
              >
                {t("username")}
              </label>
              <input
                id="login-username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                autoFocus
                className="input-field"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="login-password"
                className="block text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA]"
              >
                {t("password")}
              </label>
              <input
                id="login-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="input-field"
              />
            </div>

            {error && (
              <div className="p-2.5 rounded-lg bg-[#FFF1F2] dark:bg-rose-500/10 border border-[#FECDD3] dark:border-rose-500/25 text-[12px] text-[#BE123C] dark:text-rose-300">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="btn-primary w-full py-2.5 min-h-[44px] text-[13px]"
            >
              <span>{loading ? t("signingIn") : t("signIn")}</span>
              {!loading && <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.6} />}
            </button>
          </form>

          <div className="pt-3 border-t border-[#EAEAE6] dark:border-white/[0.06] flex items-center justify-between text-[11px] font-mono text-[#8A8A84] dark:text-[#6E6E77]">
            <span>Router Gateway</span>
            <span>HttpOnly · CSRF</span>
          </div>
        </div>
      </div>
    </div>
  );
};
