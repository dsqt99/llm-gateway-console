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
      setMsg(err instanceof Error ? err.message : "Failed to update password");
    }
  };

  return (
    <div className="space-y-4 max-w-5xl cascade-in">
      <div>
        <h1 className="text-[clamp(1.1875rem,1.5vw,1.375rem)] font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
          {t("accountTitle")}
        </h1>
        <p className="text-[13px] text-zinc-500 dark:text-zinc-400">{t("accountSubtitle")}</p>
      </div>

      {/* Asymmetric 5 + 7 Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 bg-white dark:bg-[#151821] rounded-2xl border border-zinc-200 dark:border-[#252A38] p-4 space-y-2.5 text-sm">
          <h3 className="font-semibold text-zinc-900 dark:text-zinc-100">Profile</h3>
          <div className="text-xs text-zinc-500">
            Name: <strong className="text-zinc-900 dark:text-zinc-100">{user.display_name}</strong>
          </div>
          <div className="text-xs text-zinc-500">
            {t("username")}: <strong className="font-mono text-zinc-900 dark:text-zinc-100">@{user.username}</strong>
          </div>
          <div className="text-xs text-zinc-500 flex items-center gap-2">
            <span>Role:</span> <StatusBadge status={user.role} />
          </div>
        </div>

        <form onSubmit={handleChangePw} className="lg:col-span-7 bg-white dark:bg-[#151821] rounded-2xl border border-zinc-200 dark:border-[#252A38] p-4 space-y-3 text-xs">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{t("changePassword")}</h3>
          <input
            type="password"
            placeholder="Current password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            required
            className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-[#2A3042] bg-white dark:bg-[#1C202B]"
          />
          <input
            type="password"
            placeholder="New password (min 8 chars)"
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
            className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-[#2A3042] bg-white dark:bg-[#1C202B]"
          />
          {msg && <div className="text-brand dark:text-[#8C98F8] font-medium">{msg}</div>}
          <button type="submit" className="px-4 py-2 sm:py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-white font-medium">
            {t("changePassword")}
          </button>
        </form>
      </div>

      <div className="bg-white dark:bg-[#151821] rounded-2xl border border-zinc-200 dark:border-[#252A38] overflow-hidden">
        <div className="px-4 py-3 border-b border-zinc-100 dark:border-[#252A38] flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{t("activeSessions")}</h3>
          <button
            type="button"
            onClick={() => apiFetch("/api/account/sessions/revoke-others", { method: "POST" }).then(loadSessions)}
            className="text-xs text-[#BE123C] dark:text-rose-400 hover:underline font-medium"
          >
            {t("revokeOthers")}
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[540px]">
            <thead className="bg-[#F1F3F6] dark:bg-[#1C202B] text-zinc-500 uppercase tracking-[0.06em]">
              <tr>
                <th className="px-4 py-2.5">IP Address</th>
                <th className="px-4 py-2.5">User Agent</th>
                <th className="px-4 py-2.5">Last Seen</th>
                <th className="px-4 py-2.5">{t("status")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-[#252A38]">
              {sessions.map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-2.5 font-mono">{s.ip_address}</td>
                  <td className="px-4 py-2.5 text-zinc-500 truncate max-w-[260px]">{s.user_agent}</td>
                  <td className="px-4 py-2.5 font-mono text-zinc-500">{s.last_seen_at.slice(0, 19).replace("T", " ")}</td>
                  <td className="px-4 py-2.5">{s.current ? <StatusBadge status="Active" /> : "Other"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
