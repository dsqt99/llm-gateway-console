import React, { useEffect, useMemo, useState } from "react";
import { ArrowRight, Cpu, GitFork, Globe, Moon, Search, Server, Sun, X } from "lucide-react";
import { useI18n } from "../i18n";
import { LiveSnapshot, NavPageId } from "../types";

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
  icon: React.ComponentType<{ className?: string }>;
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
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] bg-zinc-950/60 backdrop-blur-[2px] p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#151821] border border-zinc-200 dark:border-[#252A38] shadow-2xl overflow-hidden cascade-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-zinc-200 dark:border-[#252A38]">
          <Search className="w-4 h-4 text-zinc-400 shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIdx(0);
            }}
            placeholder={t("cmdPlaceholder")}
            className="flex-1 bg-transparent text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2 space-y-1">
          {items.length === 0 ? (
            <div className="py-8 text-center text-xs text-zinc-400">{t("cmdNoMatch")}</div>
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
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left text-xs transition-colors min-h-[44px] sm:min-h-0 ${
                    active
                      ? "bg-brand-soft dark:bg-[#4E5BD6]/20 text-brand dark:text-[#A5B4FC]"
                      : "text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-[#1C202B]"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 shrink-0 opacity-75" />
                    <div className="min-w-0">
                      <div className="font-medium truncate">{item.label}</div>
                      <div className="text-[10.5px] text-zinc-400">{item.group}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 font-mono text-[11px] text-zinc-400">
                    {item.hint && <span>{item.hint}</span>}
                    {active && <ArrowRight className="w-3.5 h-3.5" />}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
