import React, { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { apiFetch } from "../api/client";
import { TableSkeleton } from "../components/Skeleton";
import { useI18n } from "../i18n";
import { AuditLogRecord, AuthUser } from "../types";

export const AuditLogPage: React.FC<{ user: AuthUser }> = ({ user }) => {
  const { t } = useI18n();
  const [items, setItems] = useState<AuditLogRecord[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [q, setQ] = useState("");

  const load = async () => {
    const params = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : "";
    const res = await apiFetch<{ items: AuditLogRecord[] }>(`/api/audit-logs${params}`);
    setItems(res.items);
    setLoaded(true);
  };

  useEffect(() => {
    if (user.role === "admin" || user.role === "operator") {
      load().catch(() => setLoaded(true));
    } else {
      setLoaded(true);
    }
  }, [user.role]);

  if (user.role === "viewer") {
    return (
      <div className="bg-white dark:bg-[#151821] rounded-2xl border border-zinc-200 dark:border-[#252A38] p-8 text-center text-sm text-zinc-500">
        Operator or Admin permissions required.
      </div>
    );
  }

  if (!loaded) return <TableSkeleton rows={6} />;

  return (
    <div className="space-y-4 cascade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[clamp(1.1875rem,1.5vw,1.375rem)] font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
            {t("auditTitle")}
          </h1>
          <p className="text-[13px] text-zinc-500 dark:text-zinc-400">{t("auditSubtitle")}</p>
        </div>
        <div className="w-full sm:w-auto flex items-center gap-2">
          <div className="relative flex-1 sm:flex-initial">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-3 sm:top-2.5" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && load()}
              placeholder="actor, action..."
              className="w-full sm:w-52 pl-8 pr-3 py-2 sm:py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-[#2A3042] bg-white dark:bg-[#151821]"
            />
          </div>
          <button
            type="button"
            onClick={load}
            className="px-3.5 py-2 sm:py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-medium"
          >
            {t("search")}
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-[#151821] rounded-2xl border border-zinc-200 dark:border-[#252A38] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[680px]">
            <thead className="bg-[#F1F3F6] dark:bg-[#1C202B] text-zinc-500 uppercase tracking-[0.06em]">
              <tr>
                <th className="px-4 py-2.5">Timestamp</th>
                <th className="px-4 py-2.5">Actor</th>
                <th className="px-4 py-2.5">Action</th>
                <th className="px-4 py-2.5">Target</th>
                <th className="px-4 py-2.5">IP</th>
                <th className="px-4 py-2.5">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-[#252A38] font-mono">
              {items.map((item) => (
                <tr key={item.id}>
                  <td className="px-4 py-2.5 text-zinc-500 whitespace-nowrap">{item.timestamp.slice(0, 19).replace("T", " ")}</td>
                  <td className="px-4 py-2.5 font-sans font-medium text-zinc-900 dark:text-zinc-100">
                    {item.actor} <span className="text-zinc-400">({item.role})</span>
                  </td>
                  <td className="px-4 py-2.5 text-brand dark:text-[#8C98F8]">{item.action}</td>
                  <td className="px-4 py-2.5 text-zinc-600 dark:text-zinc-300">{item.target_type}:{item.target_id}</td>
                  <td className="px-4 py-2.5 text-zinc-500">{item.ip_address}</td>
                  <td className="px-4 py-2.5 text-zinc-500 truncate max-w-[240px]">{item.details_json}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
