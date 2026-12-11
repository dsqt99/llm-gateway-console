import {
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
  Moon,
  Route,
  Search,
  Server,
  Settings,
  Sun,
  UserCircle,
  Users,
  X,
} from "lucide-react";
import React from "react";
import { I18nKey, ThemeMode, useI18n } from "../i18n";
import { AuthUser, NavPageId } from "../types";

interface SidebarProps {
  activePage: NavPageId;
  onNavigate: (page: NavPageId) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  user: AuthUser;
  onLogout: () => void;
  wsConnected: boolean;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenCommandPalette: () => void;
}

const NAV_ITEMS: { id: NavPageId; key: I18nKey; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "overview", key: "nav_overview", icon: LayoutGrid },
  { id: "performance", key: "nav_performance", icon: Activity },
  { id: "usage", key: "nav_usage", icon: BarChart3 },
  { id: "live", key: "nav_live", icon: GitFork },
  { id: "routing-rules", key: "nav_routing_rules", icon: Route },
  { id: "requests", key: "nav_requests", icon: List },
  { id: "upstreams", key: "nav_upstreams", icon: Server },
  { id: "machines", key: "nav_machines", icon: Cpu },
  { id: "benchmarks", key: "nav_benchmarks", icon: Gauge },
  { id: "api-keys", key: "nav_api_keys", icon: KeyRound },
  { id: "connect", key: "nav_connect", icon: Link2 },
  { id: "users", key: "nav_users", icon: Users },
  { id: "audit-log", key: "nav_audit_log", icon: FileClock },
  { id: "account", key: "nav_account", icon: UserCircle },
  { id: "settings", key: "nav_settings", icon: Settings },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activePage,
  onNavigate,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  user,
  onLogout,
  wsConnected,
  theme,
  onToggleTheme,
  onOpenCommandPalette,
}) => {
  const { locale, toggleLocale, t } = useI18n();

  return (
    <>
      {mobileOpen && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 z-40 bg-zinc-950/60 backdrop-blur-[1px] md:hidden"
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex flex-col shrink-0 bg-rail text-zinc-300 border-r border-[#1E2330] transition-all duration-200 select-none md:sticky md:top-0 md:h-[100dvh] md:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        } ${collapsed ? "w-[256px] md:w-[64px]" : "w-[256px] md:w-[228px]"}`}
      >
        {/* Brand header */}
        <div className="h-14 px-3.5 flex items-center justify-between border-b border-[#1E2330]">
          <button
            type="button"
            onClick={() => {
              onNavigate("live");
              onCloseMobile();
            }}
            className="flex items-center gap-2.5 text-left min-w-0"
          >
            <div className="w-8 h-8 rounded-lg bg-[#1C202B] border border-[#2E3444] flex items-center justify-center shrink-0">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                <circle cx="5" cy="7" r="2.2" fill="#94A3B8" />
                <circle cx="5" cy="17" r="2.2" fill="#818CF8" />
                <circle cx="19" cy="12" r="2.5" fill="#4E5BD6" />
                <path d="M7.2 7.5C11.5 7.5 12.5 12 16.5 12M7.2 16.5C11.5 16.5 12.5 12 16.5 12" stroke="#4E5BD6" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </div>
            {(!collapsed || mobileOpen) && (
              <div className="min-w-0 leading-tight">
                <div className="text-[14px] font-semibold text-white truncate">{t("brandTitle")}</div>
                <div className="text-[11px] text-zinc-400 truncate">{t("brandSubtitle")}</div>
              </div>
            )}
          </button>

          <button
            type="button"
            onClick={onToggleCollapse}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="hidden md:inline-flex p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-rail-hover transition-colors"
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onCloseMobile}
            title="Close menu"
            className="md:hidden p-2 rounded-md text-zinc-400 hover:text-white hover:bg-rail-hover transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Command Palette Trigger */}
        <div className="px-2.5 pt-2.5 pb-1">
          <button
            type="button"
            onClick={() => {
              onCloseMobile();
              onOpenCommandPalette();
            }}
            title={t("quickSearch")}
            className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-[#1A1D25] border border-[#272B38] text-zinc-400 hover:text-zinc-100 hover:border-[#363C4E] transition-colors text-[12px] min-h-[40px] sm:min-h-0 ${
              collapsed ? "md:justify-center md:px-0" : ""
            }`}
          >
            <span className="flex items-center gap-2 min-w-0">
              <Search className="w-3.5 h-3.5 shrink-0" />
              <span className={`truncate ${collapsed ? "md:hidden" : ""}`}>{t("quickSearch")}</span>
            </span>
            <kbd
              className={`font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#14161B] border border-[#2E3444] text-zinc-400 ${
                collapsed ? "md:hidden" : ""
              }`}
            >
              ⌘K
            </kbd>
          </button>
        </div>

        {/* Navigation items */}
        <nav className="flex-1 overflow-y-auto scrollbar-rail py-1.5 px-2 space-y-0.5">
          {NAV_ITEMS.map((item) => {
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
                className={`w-full flex items-center gap-2.5 px-2.5 py-2.5 md:py-1.5 rounded-lg text-[13px] transition-colors min-h-[44px] md:min-h-0 ${
                  active
                    ? "bg-rail-active text-white font-medium border border-rail-border shadow-sm"
                    : "text-zinc-400 hover:text-zinc-100 hover:bg-rail-hover border border-transparent"
                } ${collapsed ? "md:justify-center md:px-0" : ""}`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? "text-[#8C98F8]" : "text-zinc-500"}`} />
                <span className={`truncate ${collapsed ? "md:hidden" : ""}`}>{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Footer Preferences, Status & User */}
        <div className="border-t border-[#1E2330] p-2.5 space-y-2">
          {/* Theme & Language toggles */}
          <div className={`grid gap-1.5 ${collapsed ? "md:grid-cols-1" : "grid-cols-2"}`}>
            <button
              type="button"
              onClick={onToggleTheme}
              title={theme === "dark" ? t("lightMode") : t("darkMode")}
              className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg bg-[#1A1D25] border border-[#272B38] text-[11px] font-medium text-zinc-300 hover:text-white hover:border-[#363C4E] transition-colors min-h-[38px] sm:min-h-0"
            >
              {theme === "dark" ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-[#8C98F8]" />}
              <span className={collapsed ? "md:hidden" : ""}>{theme === "dark" ? t("lightMode") : t("darkMode")}</span>
            </button>
            <button
              type="button"
              onClick={toggleLocale}
              title="EN / VI"
              className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-[#1A1D25] border border-[#272B38] font-mono text-[11px] font-medium text-zinc-300 hover:text-white hover:border-[#363C4E] transition-colors min-h-[38px] sm:min-h-0"
            >
              <span className={locale === "vi" ? "text-white font-semibold" : "text-zinc-500"}>VI</span>
              <span className={`text-zinc-600 ${collapsed ? "md:hidden" : ""}`}>/</span>
              <span className={`${locale === "en" ? "text-white font-semibold" : "text-zinc-500"} ${collapsed ? "md:hidden" : ""}`}>EN</span>
            </button>
          </div>

          <div className={`px-2 py-0.5 flex items-center justify-between text-[11px] text-zinc-400 ${collapsed ? "md:hidden" : ""}`}>
            <span className="flex items-center gap-1.5">
              <span className={`w-2 h-2 rounded-full ${wsConnected ? "bg-emerald-400 live-dot" : "bg-amber-400"}`} />
              {wsConnected ? t("streamLive") : t("polling")}
            </span>
            <span className="font-mono uppercase tracking-wider text-[10px] px-1.5 py-0.5 rounded bg-[#1C202B] text-zinc-300">
              {user.role}
            </span>
          </div>

          <div className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-[#1A1D25] ${collapsed ? "md:justify-center md:px-1" : ""}`}>
            <div className={`min-w-0 ${collapsed ? "md:hidden" : ""}`}>
              <div className="text-[12px] font-medium text-zinc-100 truncate">{user.display_name}</div>
              <div className="text-[11px] font-mono text-zinc-400 truncate">@{user.username}</div>
            </div>
            <button
              type="button"
              onClick={onLogout}
              title={t("signOut")}
              className="p-1.5 rounded-md text-zinc-400 hover:text-rose-300 hover:bg-[#232836] transition-colors shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
};
