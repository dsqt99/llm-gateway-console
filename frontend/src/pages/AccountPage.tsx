import React, { useEffect, useState } from "react";
import { apiFetch } from "../api/client";
import { StatusBadge } from "../components/StatusBadge";
import { useI18n } from "../i18n";
import { AuthUser } from "../types";

interface SessionItem {
  id: number;
  ip_address: string;
  user_agent: string;
  created_at: string;
  expires_at: string;
  last_seen_at: string;
  current: boolean;
}

export const AccountPage: React.FC<{ user: AuthUser }> = ({ user }) => {
  const { t } = useI18n();
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [isError, setIsError] = useState(false);

  const loadSessions = async () => {
    const res = await apiFetch<{ sessions: SessionItem[] }>("/api/account/sessions");
    setSessions(res.sessions);
  };

  useEffect(() => {
    loadSessions().catch(() => {});
  }, []);

  const handleChangePw = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setIsError(false);
    try {
      await apiFetch("/api/account/password", {
        method: "POST",
        body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
      });
      setCurrentPassword("");
      setNewPassword("");
      setMsg("Password updated and other sessions revoked.");
      await loadSessions();
    } catch (err) {
      setIsError(true);
      setMsg(err instanceof Error ? err.message : "Failed to update password");
    }
  };

  return (
    <div className="space-y-5 max-w-5xl cascade-in">
      <div>
        <h1 className="text-[clamp(1.375rem,2vw,1.625rem)] font-semibold text-[#111111] dark:text-[#F5F5F4] tracking-[-0.03em] leading-[1.15]">
          {t("accountTitle")}
        </h1>
        <p className="text-[13px] text-[#575753] dark:text-[#A1A1AA] mt-1 max-w-[65ch]">
          {t("accountSubtitle")}
        </p>
      </div>

      {/* Asymmetric 5 + 7 Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 surface-card overflow-hidden h-fit">
          <div className="px-5 py-3.5 border-b border-[#EAEAE6] dark:border-white/[0.06] text-[14px] font-semibold tracking-[-0.01em] text-[#111111] dark:text-[#F5F5F4]">
            Profile
          </div>
          <div className="divide-y divide-[#EAEAE6] dark:divide-white/[0.06] text-[13px]">
            <div className="px-5 py-3 flex items-center justify-between gap-2">
              <span className="text-[#8A8A84] dark:text-[#6E6E77]">Name</span>
              <strong className="font-medium text-[#111111] dark:text-[#F5F5F4]">{user.display_name}</strong>
            </div>
            <div className="px-5 py-3 flex items-center justify-between gap-2">
              <span className="text-[#8A8A84] dark:text-[#6E6E77]">{t("username")}</span>
              <strong className="font-mono text-[12px] text-[#111111] dark:text-[#F5F5F4]">@{user.username}</strong>
            </div>
            <div className="px-5 py-3 flex items-center justify-between gap-2">
              <span className="text-[#8A8A84] dark:text-[#6E6E77]">Role</span>
              <StatusBadge status={user.role} />
            </div>
          </div>
        </div>

        <form onSubmit={handleChangePw} className="lg:col-span-7 surface-card p-5 space-y-4 text-[13px]">
          <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[#111111] dark:text-[#F5F5F4]">
            {t("changePassword")}
          </h2>
          <div>
            <label
              htmlFor="account-current-pw"
              className="block text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA] mb-1"
            >
              {t("currentPassword")}
            </label>
            <input
              id="account-current-pw"
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
              className="input-field"
            />
          </div>
          <div>
            <label
              htmlFor="account-new-pw"
              className="block text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA] mb-1"
            >
              {t("newPassword")}
            </label>
            <input
              id="account-new-pw"
              type="password"
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
              className="input-field"
            />
          </div>
          {msg && (
            <div
              className={`text-[12px] font-medium ${
                isError ? "text-[#BE123C] dark:text-rose-400" : "text-[#047857] dark:text-emerald-400"
              }`}
            >
              {msg}
            </div>
          )}
          <button type="submit" className="btn-primary px-4 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 text-[12.5px]">
            {t("changePassword")}
          </button>
        </form>
      </div>

      <div className="surface-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#EAEAE6] dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[#111111] dark:text-[#F5F5F4]">
            {t("activeSessions")}
          </h2>
          <button
            type="button"
            onClick={() => apiFetch("/api/account/sessions/revoke-others", { method: "POST" }).then(loadSessions)}
            className="text-[12px] text-[#BE123C] dark:text-rose-400 hover:underline font-medium"
          >
            {t("revokeOthers")}
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12px] min-w-[540px]">
            <thead className="table-head">
              <tr>
                <th className="px-5 py-2.5 font-medium">IP Address</th>
                <th className="px-4 py-2.5 font-medium">User Agent</th>
                <th className="px-4 py-2.5 font-medium">Last Seen</th>
                <th className="px-5 py-2.5 font-medium text-right">{t("status")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAEAE6] dark:divide-white/[0.06]">
              {sessions.map((s) => (
                <tr key={s.id} className="hover:bg-[#FAFAFA] dark:hover:bg-white/[0.02] transition-colors">
                  <td className="px-5 py-3 font-mono text-[#111111] dark:text-[#F5F5F4]">{s.ip_address}</td>
                  <td className="px-4 py-3 text-[#575753] dark:text-[#A1A1AA] truncate max-w-[260px]">
                    {s.user_agent}
                  </td>
                  <td className="px-4 py-3 font-mono text-[#8A8A84] dark:text-[#6E6E77]">
                    {s.last_seen_at.slice(0, 19).replace("T", " ")}
                  </td>
                  <td className="px-5 py-3 text-right">
                    {s.current ? (
                      <StatusBadge status="Active" />
                    ) : (
                      <span className="text-[11px] font-mono text-[#8A8A84] dark:text-[#6E6E77]">Other</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
