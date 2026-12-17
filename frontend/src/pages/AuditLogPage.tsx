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
      <div className="surface-card p-8 text-center text-[13px] text-[#8A8A84] dark:text-[#6E6E77]">
        Operator or Admin permissions required.
      </div>
    );
  }

  if (!loaded) return <TableSkeleton rows={6} />;

  return (
    <div className="space-y-5 cascade-in">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[clamp(1.375rem,2vw,1.625rem)] font-semibold text-[#111111] dark:text-[#F5F5F4] tracking-[-0.03em] leading-[1.15]">
            {t("auditTitle")}
          </h1>
          <p className="text-[13px] text-[#575753] dark:text-[#A1A1AA] mt-1 max-w-[65ch]">
            {t("auditSubtitle")}
          </p>
        </div>
        <div className="w-full sm:w-auto flex items-center gap-2">
          <div className="relative flex-1 sm:flex-initial">
            <Search
              className="w-3.5 h-3.5 text-[#8A8A84] dark:text-[#6E6E77] absolute left-3 top-3 sm:top-2.5"
              strokeWidth={1.6}
            />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && load()}
              placeholder="actor, action..."
              className="input-field w-full sm:w-52 pl-8 pr-3 py-2 sm:py-1.5 text-[12px]"
            />
          </div>
          <button
            type="button"
            onClick={load}
            className="btn-primary px-3.5 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 text-[12px]"
          >
            {t("search")}
          </button>
        </div>
      </div>

      <div className="surface-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12px] min-w-[680px]">
            <thead className="table-head">
              <tr>
                <th className="px-5 py-2.5 font-medium">Timestamp</th>
                <th className="px-4 py-2.5 font-medium">Actor</th>
                <th className="px-4 py-2.5 font-medium">Action</th>
                <th className="px-4 py-2.5 font-medium">Target</th>
                <th className="px-4 py-2.5 font-medium">IP</th>
                <th className="px-5 py-2.5 font-medium">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAEAE6] dark:divide-white/[0.06] font-mono">
              {items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center font-sans text-xs text-[#8A8A84] dark:text-[#6E6E77]">
                    {t("cmdNoMatch")}
                  </td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr key={item.id} className="hover:bg-[#FAFAFA] dark:hover:bg-white/[0.02] transition-colors">
                    <td className="px-5 py-3 text-[#8A8A84] dark:text-[#6E6E77] whitespace-nowrap">
                      {item.timestamp.slice(0, 19).replace("T", " ")}
                    </td>
                    <td className="px-4 py-3 font-sans font-medium text-[#111111] dark:text-[#F5F5F4]">
                      {item.actor}{" "}
                      <span className="text-[#8A8A84] dark:text-[#6E6E77] font-normal">({item.role})</span>
                    </td>
                    <td className="px-4 py-3 text-[#0F766E] dark:text-[#5EEAD4]">{item.action}</td>
                    <td className="px-4 py-3 text-[#575753] dark:text-[#A1A1AA]">
                      {item.target_type}:{item.target_id}
                    </td>
                    <td className="px-4 py-3 text-[#8A8A84] dark:text-[#6E6E77]">{item.ip_address}</td>
                    <td className="px-5 py-3 text-[#8A8A84] dark:text-[#6E6E77] truncate max-w-[240px]">
                      {item.details_json}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
