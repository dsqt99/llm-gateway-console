import React, { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { apiFetch } from "../api/client";
import { ConfirmModal } from "../components/ConfirmModal";
import { TableSkeleton } from "../components/Skeleton";
import { StatusBadge } from "../components/StatusBadge";
import { useI18n } from "../i18n";
import { AuthUser, Role, UserRecord } from "../types";

export const UsersRolesPage: React.FC<{ user: AuthUser }> = ({ user }) => {
  const { t } = useI18n();
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("operator");
  const [password, setPassword] = useState("");
  const [delTarget, setDelTarget] = useState<UserRecord | null>(null);

  const load = async () => {
    try {
      const res = await apiFetch<{ users: UserRecord[] }>("/api/users");
      setUsers(res.users);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load users");
    } finally {
      setLoaded(true);
    }
  };

  useEffect(() => {
    if (user.role === "admin") load();
    else setLoaded(true);
  }, [user.role]);

  if (user.role !== "admin") {
    return (
      <div className="bg-white dark:bg-[#151821] rounded-2xl border border-zinc-200 dark:border-[#252A38] p-8 text-center text-sm text-zinc-500">
        Admin role required.
      </div>
    );
  }

  if (!loaded) return <TableSkeleton rows={4} />;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch("/api/users", {
        method: "POST",
        body: JSON.stringify({ username, display_name: displayName, email, role, password }),
      });
      setModalOpen(false);
      setUsername("");
      setDisplayName("");
      setEmail("");
      setPassword("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create user");
    }
  };

  return (
    <div className="space-y-4 cascade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[clamp(1.1875rem,1.5vw,1.375rem)] font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
            {t("usersTitle")}
          </h1>
          <p className="text-[13px] text-zinc-500 dark:text-zinc-400">{t("usersSubtitle")}</p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-medium"
        >
          <Plus className="w-3.5 h-3.5" /> {t("addUser")}
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-[#FFF1F2] dark:bg-rose-950/40 border border-[#FECDD3] dark:border-rose-800/60 text-xs text-[#BE123C] dark:text-rose-300">
          {error}
        </div>
      )}

      <div className="bg-white dark:bg-[#151821] rounded-2xl border border-zinc-200 dark:border-[#252A38] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[600px]">
            <thead className="bg-[#F1F3F6] dark:bg-[#1C202B] text-zinc-500 uppercase tracking-[0.06em]">
              <tr>
                <th className="px-4 py-2.5">{t("username")}</th>
                <th className="px-4 py-2.5">Role</th>
                <th className="px-4 py-2.5">{t("status")}</th>
                <th className="px-4 py-2.5">Last Login</th>
                <th className="px-4 py-2.5 text-right">{t("actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-[#252A38]">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3">
                    <div className="font-medium text-zinc-900 dark:text-zinc-100">{u.display_name}</div>
                    <div className="font-mono text-zinc-400">@{u.username} {u.email && `· ${u.email}`}</div>
                  </td>
                  <td className="px-4 py-3">
                    <select
                      value={u.role}
                      disabled={u.id === user.id}
                      onChange={(e) => apiFetch(`/api/users/${u.id}`, { method: "PATCH", body: JSON.stringify({ role: e.target.value }) }).then(load)}
                      className="px-2 py-1 rounded-md border border-zinc-200 dark:border-[#2A3042] bg-white dark:bg-[#1C202B] text-xs font-mono"
                    >
                      <option value="admin">admin</option>
                      <option value="operator">operator</option>
                      <option value="viewer">viewer</option>
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      disabled={u.id === user.id}
                      onClick={() => apiFetch(`/api/users/${u.id}`, { method: "PATCH", body: JSON.stringify({ active: !u.active }) }).then(load)}
                    >
                      <StatusBadge status={u.active ? "Active" : "Disabled"} />
                    </button>
                  </td>
                  <td className="px-4 py-3 font-mono text-zinc-500">{u.last_login_at ? u.last_login_at.slice(0, 19).replace("T", " ") : "Never"}</td>
                  <td className="px-4 py-3 text-right">
                    {u.id !== user.id && (
                      <button type="button" onClick={() => setDelTarget(u)} className="p-1.5 text-zinc-400 hover:text-[#E11D48]">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 backdrop-blur-[2px] p-4">
          <div className="bg-white dark:bg-[#151821] rounded-2xl border border-zinc-200 dark:border-[#252A38] shadow-2xl max-w-md w-full max-h-[90vh] overflow-y-auto p-5 cascade-in">
            <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 mb-3">{t("addUser")}</h3>
            <form onSubmit={handleCreate} className="space-y-3 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">{t("username")}</label>
                  <input value={username} onChange={(e) => setUsername(e.target.value)} required className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-[#2A3042] bg-white dark:bg-[#1C202B]" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">Role</label>
                  <select value={role} onChange={(e) => setRole(e.target.value as Role)} className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-[#2A3042] bg-white dark:bg-[#1C202B]">
                    <option value="viewer">viewer</option>
                    <option value="operator">operator</option>
                    <option value="admin">admin</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">Display Name</label>
                <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} required className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-[#2A3042] bg-white dark:bg-[#1C202B]" />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">Email</label>
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-[#2A3042] bg-white dark:bg-[#1C202B]" />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">{t("password")} (min 8)</label>
                <input type="password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-[#2A3042] bg-white dark:bg-[#1C202B]" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModalOpen(false)} className="px-3.5 py-2 sm:py-1.5 rounded-lg border border-zinc-200 dark:border-[#2A3042]">{t("cancel")}</button>
                <button type="submit" className="px-4 py-2 sm:py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-white font-medium">{t("create")}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(delTarget)}
        title={t("delete")}
        message={`${t("delete")} "@${delTarget?.username}"?`}
        confirmLabel={t("delete")}
        danger
        onCancel={() => setDelTarget(null)}
        onConfirm={async () => {
          if (delTarget) {
            await apiFetch(`/api/users/${delTarget.id}`, { method: "DELETE" });
            setDelTarget(null);
            await load();
          }
        }}
      />
    </div>
  );
};
