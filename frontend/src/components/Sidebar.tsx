import {
  type LucideIcon,
  Activity,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Cpu,
  FileClock,
  Gauge,
  GitFork,
  KeyRound,
  LayoutGrid,
  Link2,
  List,
  LogOut,
  Route,
  Server,
  Settings,
  UserCircle,
  Users,
  X,
} from "lucide-react";
import React from "react";
import { I18nKey, useI18n } from "../i18n";
import { AuthUser, NavPageId } from "../types";
import { BrandMark } from "./BrandMark";

interface SidebarProps {
  activePage: NavPageId;
  onNavigate: (page: NavPageId) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  user: AuthUser;
  onLogout: () => void;
}

interface NavGroup {
  groupKey: I18nKey;
  items: { id: NavPageId; key: I18nKey; icon: LucideIcon }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    groupKey: "navGroupObserve",
    items: [
      { id: "live", key: "nav_live", icon: GitFork },
      { id: "overview", key: "nav_overview", icon: LayoutGrid },
      { id: "performance", key: "nav_performance", icon: Activity },
      { id: "usage", key: "nav_usage", icon: BarChart3 },
    ],
  },
  {
    groupKey: "navGroupTraffic",
    items: [
      { id: "requests", key: "nav_requests", icon: List },
      { id: "routing-rules", key: "nav_routing_rules", icon: Route },
      { id: "upstreams", key: "nav_upstreams", icon: Server },
    ],
  },
  {
    groupKey: "navGroupInfra",
    items: [
      { id: "machines", key: "nav_machines", icon: Cpu },
      { id: "benchmarks", key: "nav_benchmarks", icon: Gauge },
    ],
  },
  {
    groupKey: "navGroupSystem",
    items: [
      { id: "api-keys", key: "nav_api_keys", icon: KeyRound },
      { id: "connect", key: "nav_connect", icon: Link2 },
      { id: "users", key: "nav_users", icon: Users },
      { id: "audit-log", key: "nav_audit_log", icon: FileClock },
      { id: "account", key: "nav_account", icon: UserCircle },
      { id: "settings", key: "nav_settings", icon: Settings },
    ],
  },
];

function getInitials(name: string): string {
  const parts = (name || "A").trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return (parts[0]?.slice(0, 2) || "AD").toUpperCase();
}

export const Sidebar: React.FC<SidebarProps> = ({
  activePage,
  onNavigate,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  user,
  onLogout,
}) => {
  const { t } = useI18n();

  return (
    <>
      {mobileOpen && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 z-40 bg-black/35 dark:bg-black/60 backdrop-blur-[2px] md:hidden"
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex flex-col shrink-0 bg-[#F4F4F2] dark:bg-[#0D0D0F] text-[#575753] dark:text-[#A1A1AA] border-r border-[#E6E6E3] dark:border-white/[0.06] transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] select-none md:sticky md:top-0 md:h-[100dvh] ${
          mobileOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
        } ${collapsed ? "w-[256px] md:w-[64px]" : "w-[256px] md:w-[232px]"}`}
      >
        {/* Brand header */}
        <div className="h-12 px-3.5 flex items-center justify-between border-b border-[#E6E6E3] dark:border-white/[0.06]">
          <button
            type="button"
            onClick={() => {
              onNavigate("live");
              onCloseMobile();
            }}
            className="flex items-center gap-2.5 text-left min-w-0 group"
          >
            <div className="w-7 h-7 rounded-lg bg-white dark:bg-[#161619] border border-[#E4E4E0] dark:border-white/[0.09] text-[#111111] dark:text-[#F5F5F4] flex items-center justify-center shrink-0 transition-transform duration-200 group-active:scale-[0.96]">
              <BrandMark size={16} />
            </div>
            {(!collapsed || mobileOpen) && (
              <div className="min-w-0 leading-tight">
                <div className="text-[13.5px] font-semibold tracking-[-0.02em] text-[#111111] dark:text-[#F5F5F4] truncate">
                  {t("brandTitle")}
                </div>
                <div className="text-[10.5px] text-[#8A8A84] dark:text-[#6E6E77] truncate">
                  {t("brandSubtitle")}
                </div>
              </div>
            )}
          </button>

          <button
            type="button"
            onClick={onToggleCollapse}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="hidden md:inline-flex p-1.5 rounded-md text-[#8A8A84] dark:text-[#6E6E77] hover:text-[#111111] dark:hover:text-[#F5F5F4] hover:bg-[#EAEAE5] dark:hover:bg-white/[0.05] transition-colors"
          >
            {collapsed ? (
              <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.6} />
            ) : (
              <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1.6} />
            )}
          </button>
          <button
            type="button"
            onClick={onCloseMobile}
            title="Close menu"
            className="md:hidden p-2 rounded-lg text-[#575753] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-white hover:bg-[#EAEAE5] dark:hover:bg-white/[0.06] transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
          >
            <X className="w-4 h-4" strokeWidth={1.6} />
          </button>
        </div>

        {/* Grouped Navigation items */}
        <nav className="flex-1 overflow-y-auto scrollbar-rail py-3 px-2.5 space-y-4">
          {NAV_GROUPS.map((group, gIdx) => (
            <div key={group.groupKey} className="space-y-0.5">
              {!collapsed || mobileOpen ? (
                <div className="px-2.5 pb-1 text-[10px] font-medium uppercase tracking-[0.08em] text-[#8A8A84] dark:text-[#63636B]">
                  {t(group.groupKey)}
                </div>
              ) : (
                gIdx > 0 && <div className="mx-2 my-2 border-t border-[#E6E6E3] dark:border-white/[0.06]" />
              )}

              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activePage === item.id;
                const label = t(item.key);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onNavigate(item.id);
                      onCloseMobile();
                    }}
                    title={collapsed ? label : undefined}
                    className={`relative w-full flex items-center gap-2.5 px-2.5 py-2 md:py-1.5 rounded-lg text-[13px] transition-colors min-h-[44px] md:min-h-0 ${
                      active
                        ? "bg-[#E9E9E5] dark:bg-white/[0.07] text-[#111111] dark:text-[#F5F5F4] font-medium"
                        : "text-[#575753] dark:text-[#9898A0] hover:text-[#111111] dark:hover:text-[#F5F5F4] hover:bg-[#ECECE8] dark:hover:bg-white/[0.04]"
                    } ${collapsed ? "md:justify-center md:px-0" : ""}`}
                  >
                    {active && (!collapsed || mobileOpen) && (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-1.5 bottom-1.5 w-[2px] rounded-full bg-[#111111] dark:bg-[#F5F5F4]"
                      />
                    )}
                    <Icon
                      strokeWidth={1.6}
                      className={`w-4 h-4 shrink-0 transition-colors ${
                        active ? "text-[#111111] dark:text-[#F5F5F4]" : "text-[#8A8A84] dark:text-[#6E6E77]"
                      }`}
                    />
                    <span className={`truncate ${collapsed ? "md:hidden" : ""}`}>{label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Minimalist User Footer */}
        <div className="border-t border-[#E6E6E3] dark:border-white/[0.06] p-2.5">
          <div
            className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg ${
              collapsed ? "md:justify-center md:px-0" : ""
            }`}
          >
            <div className={`flex items-center gap-2.5 min-w-0 ${collapsed ? "md:hidden" : ""}`}>
              <div className="w-7 h-7 rounded-md bg-white dark:bg-[#161619] border border-[#E4E4E0] dark:border-white/[0.09] text-[11px] font-mono font-semibold text-[#111111] dark:text-[#F5F5F4] flex items-center justify-center shrink-0">
                {getInitials(user.display_name)}
              </div>
              <div className="min-w-0 leading-tight">
                <div className="text-[12px] font-medium text-[#111111] dark:text-[#F5F5F4] truncate">
                  {user.display_name}
                </div>
                <div className="text-[10.5px] font-mono text-[#8A8A84] dark:text-[#6E6E77] truncate">
                  @{user.username} · {user.role}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onLogout}
              title={t("signOut")}
              aria-label={t("signOut")}
              className="p-1.5 rounded-md text-[#8A8A84] dark:text-[#6E6E77] hover:text-[#BE123C] dark:hover:text-rose-400 hover:bg-[#EAEAE5] dark:hover:bg-white/[0.06] transition-colors shrink-0 min-h-[36px] min-w-[36px] md:min-h-0 md:min-w-0 flex items-center justify-center"
            >
              <LogOut className="w-4 h-4" strokeWidth={1.6} />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
};
