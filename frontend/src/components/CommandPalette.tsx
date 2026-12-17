import React, { useEffect, useMemo, useState } from "react";
import { ArrowRight, Cpu, GitFork, Globe, type LucideIcon, Moon, Search, Server, Sun, X } from "lucide-react";
import { useI18n } from "../i18n";
import { LiveSnapshot, NavPageId } from "../types";
import { Portal } from "./Portal";

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (page: NavPageId) => void;
  onToggleTheme: () => void;
  theme: "light" | "dark";
  snapshot: LiveSnapshot | null;
}

interface CmdItem {
  id: string;
  group: string;
  label: string;
  hint?: string;
  icon: LucideIcon;
  run: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  onNavigate,
  onToggleTheme,
  theme,
  snapshot,
}) => {
  const { t, toggleLocale } = useI18n();
  const [query, setQuery] = useState("");
  const [selectedIdx, setSelectedIdx] = useState(0);

  useEffect(() => {
    if (open) {
      setQuery("");
      setSelectedIdx(0);
    }
  }, [open]);

  const items: CmdItem[] = useMemo(() => {
    const pages: { id: NavPageId; label: string }[] = [
      { id: "live", label: t("nav_live") },
      { id: "overview", label: t("nav_overview") },
      { id: "performance", label: t("nav_performance") },
      { id: "usage", label: t("nav_usage") },
      { id: "routing-rules", label: t("nav_routing_rules") },
      { id: "requests", label: t("nav_requests") },
      { id: "upstreams", label: t("nav_upstreams") },
      { id: "machines", label: t("nav_machines") },
      { id: "benchmarks", label: t("nav_benchmarks") },
      { id: "api-keys", label: t("nav_api_keys") },
      { id: "connect", label: t("nav_connect") },
      { id: "users", label: t("nav_users") },
      { id: "audit-log", label: t("nav_audit_log") },
      { id: "account", label: t("nav_account") },
      { id: "settings", label: t("nav_settings") },
    ];

    const list: CmdItem[] = [
      {
        id: "act-theme",
        group: t("cmdActions"),
        label: t("cmdToggleTheme"),
        hint: theme === "dark" ? t("lightMode") : t("darkMode"),
        icon: theme === "dark" ? Sun : Moon,
        run: () => {
          onToggleTheme();
          onClose();
        },
      },
      {
        id: "act-lang",
        group: t("cmdActions"),
        label: t("cmdToggleLang"),
        hint: "EN / VI",
        icon: Globe,
        run: () => {
          toggleLocale();
          onClose();
        },
      },
      ...pages.map((p) => ({
        id: `page-${p.id}`,
        group: t("cmdPages"),
        label: p.label,
        hint: `#/${p.id}`,
        icon: GitFork,
        run: () => {
          onNavigate(p.id);
          onClose();
        },
      })),
      ...(snapshot?.machines || []).map((m) => ({
        id: `mc-${m.id}`,
        group: t("cmdMachines"),
        label: m.name,
        hint: `${m.status} · ${m.busy_slots}/${m.total_slots}`,
        icon: Cpu,
        run: () => {
          onNavigate("machines");
          onClose();
        },
      })),
      ...(snapshot?.models || []).map((md) => ({
        id: `mdl-${md.name}`,
        group: t("cmdModels"),
        label: md.name,
        hint: `${md.calls_15m} ${t("calls")}`,
        icon: Server,
        run: () => {
          onNavigate("upstreams");
          onClose();
        },
      })),
    ];

    const q = query.trim().toLowerCase();
    if (!q) return list.slice(0, 14);
    return list.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        (item.hint || "").toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q)
    );
  }, [query, snapshot, theme, t, onNavigate, onToggleTheme, toggleLocale, onClose]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIdx((i) => Math.min(Math.max(0, items.length - 1), i + 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIdx((i) => Math.max(0, i - 1));
      } else if (e.key === "Enter" && items[selectedIdx]) {
        e.preventDefault();
        items[selectedIdx].run();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, items, selectedIdx, onClose]);

  if (!open) return null;

  return (
    <Portal>
      <div
        className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] bg-black/45 dark:bg-black/70 backdrop-blur-[2px] p-4"
        onClick={onClose}
      >
      <div
        className="bezel-shell w-full max-w-lg shadow-2xl cascade-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bezel-core overflow-hidden">
          <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[#EAEAE6] dark:border-white/[0.06]">
            <Search className="w-4 h-4 text-[#8A8A84] dark:text-[#6E6E77] shrink-0" strokeWidth={1.6} />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setSelectedIdx(0);
              }}
              placeholder={t("cmdPlaceholder")}
              className="flex-1 bg-transparent text-[13px] text-[#111111] dark:text-[#F5F5F4] placeholder:text-[#8A8A84] dark:placeholder:text-[#6E6E77] focus:outline-none"
            />
            <kbd className="hidden sm:inline-block kbd-chip">ESC</kbd>
            <button
              type="button"
              onClick={onClose}
              aria-label={t("close")}
              className="p-1 rounded-md text-[#8A8A84] hover:text-[#111111] dark:hover:text-[#F5F5F4]"
            >
              <X className="w-4 h-4" strokeWidth={1.6} />
            </button>
          </div>

          <div className="max-h-80 overflow-y-auto p-1.5 space-y-0.5">
            {items.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#8A8A84] dark:text-[#6E6E77]">
                {t("cmdNoMatch")}
              </div>
            ) : (
              items.map((item, idx) => {
                const Icon = item.icon;
                const active = idx === selectedIdx;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onMouseEnter={() => setSelectedIdx(idx)}
                    onClick={item.run}
                    className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-left text-xs transition-colors min-h-[44px] sm:min-h-0 ${
                      active
                        ? "bg-[#F2F2EF] dark:bg-white/[0.08] text-[#111111] dark:text-white"
                        : "text-[#575753] dark:text-[#A1A1AA] hover:bg-[#F7F7F5] dark:hover:bg-white/[0.04]"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        strokeWidth={1.6}
                        className={`w-3.5 h-3.5 shrink-0 ${
                          active ? "text-[#111111] dark:text-[#F5F5F4]" : "text-[#8A8A84] dark:text-[#6E6E77]"
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="font-medium truncate">{item.label}</div>
                        <div className="text-[10.5px] text-[#8A8A84] dark:text-[#6E6E77]">{item.group}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0 font-mono text-[11px] text-[#8A8A84] dark:text-[#6E6E77]">
                      {item.hint && <span>{item.hint}</span>}
                      {active && <ArrowRight className="w-3.5 h-3.5 text-[#111111] dark:text-[#F5F5F4]" strokeWidth={1.6} />}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div className="px-3.5 py-2 border-t border-[#EAEAE6] dark:border-white/[0.06] bg-[#FAFAFA] dark:bg-white/[0.02] flex items-center justify-between text-[10.5px] text-[#8A8A84] dark:text-[#6E6E77]">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <kbd className="kbd-chip">↑↓</kbd> {t("cmdNavigate")}
              </span>
              <span className="inline-flex items-center gap-1">
                <kbd className="kbd-chip">↵</kbd> {t("cmdOpen")}
              </span>
              <span className="inline-flex items-center gap-1">
                <kbd className="kbd-chip">ESC</kbd> {t("cmdClose")}
              </span>
            </div>
            <span className="font-mono">{items.length}</span>
          </div>
        </div>
      </div>
    </div>
    </Portal>
  );
};
