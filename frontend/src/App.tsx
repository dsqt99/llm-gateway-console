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
      <div className="min-h-[100dvh] bg-[#FAFAFA] dark:bg-[#0A0A0B] flex items-center justify-center p-6">
        <div className="w-full max-w-md space-y-3">
          <SkeletonBox className="h-7 w-40" />
          <SkeletonBox className="h-40 w-full rounded-xl" />
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginPage onSuccess={(u) => setUser(u)} theme={theme} onToggleTheme={toggleTheme} />;
  }

  const inFlight = snapshot?.summary.in_flight ?? 0;

  return (
    <div className="min-h-[100dvh] flex flex-col md:flex-row bg-[#FAFAFA] dark:bg-[#0A0A0B] text-[#111111] dark:text-[#F5F5F4]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:px-3 focus:py-2 focus:rounded-lg focus:bg-[#111111] focus:text-white dark:focus:bg-[#F5F5F4] dark:focus:text-[#0A0A0B] text-xs font-medium"
      >
        {t("skipToContent")}
      </a>

      <Sidebar
        activePage={page}
        onNavigate={navigate}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((c) => !c)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        user={user}
        onLogout={handleLogout}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Sticky Top Utility Bar */}
        <header className="sticky top-0 z-30 h-12 px-4 sm:px-6 lg:px-8 bg-[#FAFAFA]/85 dark:bg-[#0A0A0B]/85 backdrop-blur-md border-b border-[#EAEAE6] dark:border-white/[0.06] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
              className="md:hidden -ml-1.5 p-2 rounded-lg text-[#575753] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-white hover:bg-[#EFEFEA] dark:hover:bg-white/[0.06] min-h-[44px] min-w-[44px] flex items-center justify-center"
            >
              <Menu className="w-4 h-4" strokeWidth={1.6} />
            </button>

            <div className="flex items-center gap-2 text-[13px] min-w-0">
              <span className="hidden sm:inline font-medium text-[#8A8A84] dark:text-[#6E6E77]">
                {t("brandTitle")}
              </span>
              <span className="hidden sm:inline text-[#D4D4CE] dark:text-white/[0.14]">/</span>
              <span className="font-medium text-[#111111] dark:text-[#F5F5F4] truncate">
                {t(PAGE_TO_I18N[page])}
              </span>
            </div>

            <div className="hidden sm:inline-flex items-center gap-1.5 ml-2 px-2 py-0.5 rounded-md bg-white dark:bg-[#111113] border border-[#EAEAE6] dark:border-white/[0.07] text-[11px] font-mono text-[#575753] dark:text-[#A1A1AA]">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  wsConnected ? "bg-[#10B981] live-dot" : "bg-[#D97706]"
                }`}
              />
              <span>{wsConnected ? t("streamLive") : t("polling")}</span>
              {inFlight > 0 && (
                <>
                  <span className="text-[#D4D4CE] dark:text-white/[0.16]">·</span>
                  <span className="text-[#111111] dark:text-[#F5F5F4] font-semibold tabular-nums">
                    {inFlight} {t("inFlight")}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              aria-label={t("quickSearch")}
              className="inline-flex items-center gap-2 px-2.5 h-8 sm:h-7 min-h-[36px] sm:min-h-0 rounded-lg bg-white dark:bg-[#111113] border border-[#E4E4E0] dark:border-white/[0.08] text-[#6B6B66] dark:text-[#8E8E95] hover:text-[#111111] dark:hover:text-[#F5F5F4] hover:border-[#D4D4CE] dark:hover:border-white/[0.16] transition-colors text-[12px]"
            >
              <Search className="w-3.5 h-3.5 shrink-0" strokeWidth={1.6} />
              <span className="hidden sm:inline">{t("quickSearch")}</span>
              <kbd className="hidden sm:inline-block kbd-chip">⌘K</kbd>
            </button>

            <button
              type="button"
              onClick={toggleLocale}
              title="EN / VI"
              className="px-2.5 h-8 sm:h-7 min-h-[36px] sm:min-h-0 rounded-lg bg-white dark:bg-[#111113] border border-[#E4E4E0] dark:border-white/[0.08] font-mono text-[11px] font-medium text-[#575753] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#F5F5F4] transition-colors"
            >
              {locale.toUpperCase()}
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              title={theme === "dark" ? t("lightMode") : t("darkMode")}
              className="w-8 h-8 sm:w-7 sm:h-7 min-h-[36px] min-w-[36px] sm:min-h-0 sm:min-w-0 rounded-lg bg-white dark:bg-[#111113] border border-[#E4E4E0] dark:border-white/[0.08] text-[#575753] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-[#F5F5F4] flex items-center justify-center transition-colors"
            >
              {theme === "dark" ? (
                <Sun className="w-3.5 h-3.5" strokeWidth={1.6} />
              ) : (
                <Moon className="w-3.5 h-3.5" strokeWidth={1.6} />
              )}
            </button>
          </div>
        </header>

        <main id="main-content" className="flex-1 min-w-0 px-4 py-5 sm:px-6 lg:px-8 overflow-x-hidden">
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
                theme={theme}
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
      </div>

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
