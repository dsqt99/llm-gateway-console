import React, { useEffect, useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { apiFetch } from "../api/client";
import { ConfirmModal } from "../components/ConfirmModal";
import { Portal } from "../components/Portal";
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

  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setModalOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modalOpen]);

  if (user.role !== "admin") {
    return (
      <div className="surface-card p-8 text-center text-[13px] text-[#8A8A84] dark:text-[#6E6E77]">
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
    <div className="space-y-5 cascade-in">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[clamp(1.375rem,2vw,1.625rem)] font-semibold text-[#111111] dark:text-[#F5F5F4] tracking-[-0.03em] leading-[1.15]">
            {t("usersTitle")}
          </h1>
          <p className="text-[13px] text-[#575753] dark:text-[#A1A1AA] mt-1 max-w-[65ch]">
            {t("usersSubtitle")}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="btn-primary px-3.5 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 text-[12px]"
        >
          <Plus className="w-3.5 h-3.5" strokeWidth={1.6} /> {t("addUser")}
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-[#FFF1F2] dark:bg-rose-500/10 border border-[#FECDD3] dark:border-rose-500/25 text-[12px] text-[#BE123C] dark:text-rose-300">
          {error}
        </div>
      )}

      <div className="surface-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12px] min-w-[600px]">
            <thead className="table-head">
              <tr>
                <th className="px-5 py-2.5 font-medium">{t("username")}</th>
                <th className="px-4 py-2.5 font-medium">Role</th>
                <th className="px-4 py-2.5 font-medium">{t("status")}</th>
                <th className="px-4 py-2.5 font-medium">Last Login</th>
                <th className="px-5 py-2.5 font-medium text-right">{t("actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAEAE6] dark:divide-white/[0.06]">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-[#FAFAFA] dark:hover:bg-white/[0.02] transition-colors">
                  <td className="px-5 py-3.5">
                    <div className="font-medium text-[#111111] dark:text-[#F5F5F4]">{u.display_name}</div>
                    <div className="font-mono text-[11px] text-[#8A8A84] dark:text-[#6E6E77]">
                      @{u.username} {u.email && `· ${u.email}`}
                    </div>
                  </td>
                  <td className="px-4 py-3.5">
                    <select
                      value={u.role}
                      disabled={u.id === user.id}
                      onChange={(e) =>
                        apiFetch(`/api/users/${u.id}`, {
                          method: "PATCH",
                          body: JSON.stringify({ role: e.target.value }),
                        }).then(load)
                      }
                      className="input-field w-auto px-2.5 py-1 text-[12px] font-mono disabled:opacity-60"
                    >
                      <option value="admin">admin</option>
                      <option value="operator">operator</option>
                      <option value="viewer">viewer</option>
                    </select>
                  </td>
                  <td className="px-4 py-3.5">
                    <button
                      type="button"
                      disabled={u.id === user.id}
                      onClick={() =>
                        apiFetch(`/api/users/${u.id}`, {
                          method: "PATCH",
                          body: JSON.stringify({ active: !u.active }),
                        }).then(load)
                      }
                    >
                      <StatusBadge status={u.active ? "Active" : "Disabled"} />
                    </button>
                  </td>
                  <td className="px-4 py-3.5 font-mono text-[#8A8A84] dark:text-[#6E6E77]">
                    {u.last_login_at ? u.last_login_at.slice(0, 19).replace("T", " ") : "Never"}
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    {u.id !== user.id && (
                      <button
                        type="button"
                        onClick={() => setDelTarget(u)}
                        className="p-1.5 text-[#8A8A84] hover:text-[#E11D48] transition-colors"
                      >
                        <Trash2 className="w-4 h-4" strokeWidth={1.6} />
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
        <Portal>
          <div
            onClick={() => setModalOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 dark:bg-black/70 backdrop-blur-[2px] p-4"
          >
          <div
            onClick={(e) => e.stopPropagation()}
            className="surface-card max-w-md w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl cascade-in"
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-[15px] font-semibold text-[#111111] dark:text-[#F5F5F4]">{t("addUser")}</h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-[#8A8A84] hover:text-[#111111] dark:hover:text-[#F5F5F4]"
              >
                <X className="w-4 h-4" strokeWidth={1.6} />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3.5 text-[13px]">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA] mb-1">
                    {t("username")}
                  </label>
                  <input
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    required
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA] mb-1">
                    Role
                  </label>
                  <select value={role} onChange={(e) => setRole(e.target.value as Role)} className="input-field">
                    <option value="viewer">viewer</option>
                    <option value="operator">operator</option>
                    <option value="admin">admin</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA] mb-1">
                  Display Name
                </label>
                <input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  required
                  className="input-field"
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA] mb-1">
                  Email
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="input-field"
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA] mb-1">
                  {t("password")} (min 8)
                </label>
                <input
                  type="password"
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="input-field"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-[#EAEAE6] dark:border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="btn-secondary px-3.5 py-2 sm:py-1.5 text-[13px]"
                >
                  {t("cancel")}
                </button>
                <button type="submit" className="btn-primary px-4 py-2 sm:py-1.5 text-[13px]">
                  {t("create")}
                </button>
              </div>
            </form>
          </div>
        </div>
        </Portal>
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
