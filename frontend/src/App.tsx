import React, { useCallback, useEffect, useState } from "react";
import { Menu, Moon, Search, Sun } from "lucide-react";
import { apiFetch, setCsrfToken } from "./api/client";
import { CommandPalette } from "./components/CommandPalette";
import { Sidebar } from "./components/Sidebar";
import { SkeletonBox } from "./components/Skeleton";
import { I18nKey, readPrefCookie, ThemeMode, useI18n, writePrefCookie } from "./i18n";
import { AccountPage } from "./pages/AccountPage";
import { ApiKeysPage } from "./pages/ApiKeysPage";
import { AuditLogPage } from "./pages/AuditLogPage";
import { BenchmarksPage } from "./pages/BenchmarksPage";
import { ConnectPage } from "./pages/ConnectPage";
import { LiveMapPage } from "./pages/LiveMapPage";
import { LoginPage } from "./pages/LoginPage";
import { MachinesPage } from "./pages/MachinesPage";
import { OverviewPage } from "./pages/OverviewPage";
import { PerformancePage } from "./pages/PerformancePage";
import { RequestsPage } from "./pages/RequestsPage";
import { RoutingRulesPage } from "./pages/RoutingRulesPage";
import { SettingsPage } from "./pages/SettingsPage";
import { UpstreamsPage } from "./pages/UpstreamsPage";
import { UsagePage } from "./pages/UsagePage";
import { UsersRolesPage } from "./pages/UsersRolesPage";
import { AuthUser, LiveSnapshot, NavPageId } from "./types";

const HASH_TO_PAGE: Record<string, NavPageId> = {
  "#/overview": "overview",
  "#/performance": "performance",
  "#/usage": "usage",
  "#/live": "live",
  "#/routing-rules": "routing-rules",
  "#/requests": "requests",
  "#/upstreams": "upstreams",
  "#/machines": "machines",
  "#/benchmarks": "benchmarks",
  "#/api-keys": "api-keys",
  "#/connect": "connect",
  "#/users": "users",
  "#/audit-log": "audit-log",
  "#/account": "account",
  "#/settings": "settings",
};

const PAGE_TO_I18N: Record<NavPageId, I18nKey> = {
  overview: "nav_overview",
  performance: "nav_performance",
  usage: "nav_usage",
  live: "nav_live",
  "routing-rules": "nav_routing_rules",
  requests: "nav_requests",
  upstreams: "nav_upstreams",
  machines: "nav_machines",
  benchmarks: "nav_benchmarks",
  "api-keys": "nav_api_keys",
  connect: "nav_connect",
  users: "nav_users",
  "audit-log": "nav_audit_log",
  account: "nav_account",
  settings: "nav_settings",
};

function readPageFromHash(): NavPageId {
  return HASH_TO_PAGE[window.location.hash] || "live";
}

export const App: React.FC = () => {
  const { locale, toggleLocale, t } = useI18n();
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    const saved = readPrefCookie("gw_theme");
    return saved === "dark" || saved === "light" ? saved : "light";
  });

  const [user, setUser] = useState<AuthUser | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [page, setPage] = useState<NavPageId>(readPageFromHash);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [windowMode, setWindowMode] = useState<"now" | "15m">("now");
  const [snapshot, setSnapshot] = useState<LiveSnapshot | null>(null);
  const [wsConnected, setWsConnected] = useState(false);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const next: ThemeMode = prev === "dark" ? "light" : "dark";
      writePrefCookie("gw_theme", next);
      return next;
    });
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const navigate = (nextPage: NavPageId) => {
    setPage(nextPage);
    window.location.hash = `#/${nextPage}`;
  };

  useEffect(() => {
    const onHash = () => setPage(readPageFromHash());
    const onUnauthorized = () => setUser(null);
    window.addEventListener("hashchange", onHash);
    window.addEventListener("gateway:unauthorized", onUnauthorized);
    return () => {
      window.removeEventListener("hashchange", onHash);
      window.removeEventListener("gateway:unauthorized", onUnauthorized);
    };
  }, []);

  useEffect(() => {
    apiFetch<{ user: AuthUser; csrf_token: string }>("/api/auth/me")
      .then((res) => {
        if (res.csrf_token) setCsrfToken(res.csrf_token);
        setUser(res.user);
      })
      .catch(() => setUser(null))
      .finally(() => setCheckingAuth(false));
  }, []);

  const fetchSnapshot = useCallback(async () => {
    if (!user) return;
    try {
      const snap = await apiFetch<LiveSnapshot>(`/api/live/snapshot?window=${windowMode}`);
      setSnapshot(snap);
    } catch {
      // handled by unauthorized listener if 401
    }
  }, [user, windowMode]);

  useEffect(() => {
    if (!user) return;
    fetchSnapshot();
    const timer = setInterval(fetchSnapshot, 2500);

    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(`${proto}//${window.location.host}/ws/live`);
    ws.onopen = () => setWsConnected(true);
    ws.onclose = () => setWsConnected(false);
    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.type === "snapshot" && windowMode === "now") {
          setSnapshot(msg.data);
        }
      } catch {
        // ignore malformed ws frame
      }
    };

    return () => {
      clearInterval(timer);
      ws.close();
    };
  }, [user, windowMode, fetchSnapshot]);

  const handleLogout = async () => {
    try {
      await apiFetch("/api/auth/logout", { method: "POST" });
    } finally {
      setUser(null);
      window.location.href = "/#/live";
    }
  };

  if (checkingAuth) {
    return (
      <div className="min-h-[100dvh] bg-[#F7F8FA] dark:bg-[#0E1015] flex items-center justify-center p-6">
        <div className="w-full max-w-md space-y-3">
          <SkeletonBox className="h-8 w-44" />
          <SkeletonBox className="h-36 w-full rounded-2xl" />
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginPage onSuccess={(u) => setUser(u)} theme={theme} onToggleTheme={toggleTheme} />;
  }

  return (
    <div className="min-h-[100dvh] flex flex-col md:flex-row bg-[#F7F8FA] dark:bg-[#0E1015] text-[#18181B] dark:text-[#F4F4F5]">
      {/* Mobile Top Bar */}
      <header className="md:hidden sticky top-0 z-30 px-3 py-2 bg-rail text-white border-b border-[#1E2330] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation"
            className="p-2 rounded-lg text-zinc-300 hover:text-white hover:bg-rail-hover min-h-[44px] min-w-[44px] flex items-center justify-center"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="font-semibold text-sm tracking-tight truncate">{t("brandTitle")}</span>
          <span className="text-xs text-zinc-400 truncate">/ {t(PAGE_TO_I18N[page])}</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setCmdOpen(true)}
            aria-label={t("quickSearch")}
            className="p-2 rounded-lg text-zinc-300 hover:text-white hover:bg-rail-hover min-h-[44px] min-w-[44px] flex items-center justify-center"
          >
            <Search className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="p-2 rounded-lg text-zinc-300 hover:text-white hover:bg-rail-hover min-h-[44px] min-w-[44px] flex items-center justify-center"
          >
            {theme === "dark" ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-[#8C98F8]" />}
          </button>
          <button
            type="button"
            onClick={toggleLocale}
            className="px-2 py-1.5 rounded-lg bg-[#1C202B] font-mono text-[11px] font-semibold text-zinc-200 min-h-[36px]"
          >
            {locale.toUpperCase()}
          </button>
          <span className={`w-2 h-2 rounded-full ml-0.5 ${wsConnected ? "bg-emerald-400 live-dot" : "bg-amber-400"}`} />
        </div>
      </header>

      <Sidebar
        activePage={page}
        onNavigate={navigate}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((c) => !c)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        user={user}
        onLogout={handleLogout}
        wsConnected={wsConnected}
        theme={theme}
        onToggleTheme={toggleTheme}
        onOpenCommandPalette={() => setCmdOpen(true)}
      />

      <main className="flex-1 min-w-0 p-3.5 sm:p-5 lg:p-6 overflow-x-hidden">
        <div className="max-w-[1440px] mx-auto">
          {page === "overview" && <OverviewPage onGoLive={() => navigate("live")} theme={theme} />}
          {page === "performance" && <PerformancePage theme={theme} />}
          {page === "usage" && <UsagePage theme={theme} />}
          {page === "live" && (
            <LiveMapPage
              snapshot={snapshot}
              windowMode={windowMode}
              onWindowChange={setWindowMode}
              onRefresh={fetchSnapshot}
              user={user}
            />
          )}
          {page === "routing-rules" && <RoutingRulesPage user={user} />}
          {page === "requests" && <RequestsPage />}
          {page === "upstreams" && <UpstreamsPage user={user} />}
          {page === "machines" && <MachinesPage user={user} />}
          {page === "benchmarks" && <BenchmarksPage user={user} theme={theme} />}
          {page === "api-keys" && <ApiKeysPage user={user} />}
          {page === "connect" && <ConnectPage user={user} />}
          {page === "users" && <UsersRolesPage user={user} />}
          {page === "audit-log" && <AuditLogPage user={user} />}
          {page === "account" && <AccountPage user={user} />}
          {page === "settings" && <SettingsPage user={user} />}
        </div>
      </main>

      <CommandPalette
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        onNavigate={navigate}
        onToggleTheme={toggleTheme}
        theme={theme}
        snapshot={snapshot}
      />
    </div>
  );
};

export default App;
