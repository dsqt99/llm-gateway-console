import React, { useEffect, useMemo, useState } from "react";
import { Play, X } from "lucide-react";
import { apiFetch } from "../api/client";
import { OdometerNumber } from "../components/OdometerNumber";
import { Portal } from "../components/Portal";
import { CardSkeleton } from "../components/Skeleton";
import { StatusBadge } from "../components/StatusBadge";
import { ThemeMode, useI18n } from "../i18n";
import { AuthUser, LiveLink, LiveMachineNode, LiveSnapshot } from "../types";

interface LiveMapPageProps {
  snapshot: LiveSnapshot | null;
  windowMode: "now" | "15m";
  onWindowChange: (w: "now" | "15m") => void;
  onRefresh: () => void;
  user: AuthUser;
  theme?: ThemeMode;
}

type SelectedDetail =
  | { kind: "key"; name: string; calls_15m: number; in_flight: number; failed_15m: number }
  | { kind: "model"; name: string; calls_15m: number; in_flight: number; failed_15m: number }
  | { kind: "machine"; machine: LiveMachineNode };

const KEY_CARD_H = 72;
const MODEL_CARD_H = 68;
const MACHINE_CARD_H = 92;
const CARD_GAP = 14;
const TOP_PAD = 32;

function cubicPath(x1: number, y1: number, x2: number, y2: number): string {
  const dx = (x2 - x1) * 0.48;
  return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
}

function ribbonStrokeWidth(link: LiveLink, mode: "now" | "15m", maxCalls: number): number {
  if (mode === "now") {
    if (link.in_flight > 0) return Math.min(24, 9 + link.in_flight * 5);
    if (link.calls_15m > 0) return Math.min(6, 1.8 + (link.calls_15m / Math.max(1, maxCalls)) * 4);
    return 1.5;
  }
  if (link.calls_15m <= 0) return 1.5;
  return Math.min(22, 2.5 + (link.calls_15m / Math.max(1, maxCalls)) * 18);
}

export const LiveMapPage: React.FC<LiveMapPageProps> = ({
  snapshot,
  windowMode,
  onWindowChange,
  onRefresh,
  user,
  theme = "light",
}) => {
  const { t } = useI18n();
  const isDark = theme === "dark";
  const [showIdle, setShowIdle] = useState(false);
  const [showOffline, setShowOffline] = useState(false);
  const [hoveredLink, setHoveredLink] = useState<{ link: LiveLink; kind: "km" | "mm"; x: number; y: number } | null>(null);
  const [hoveredNode, setHoveredNode] = useState<{ kind: "key" | "model" | "machine"; name: string } | null>(null);
  const [hoveredBucketIdx, setHoveredBucketIdx] = useState<number | null>(null);
  const [hoveredLegendMachine, setHoveredLegendMachine] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<SelectedDetail | null>(null);
  const [probeOpen, setProbeOpen] = useState(false);
  const [probeModel, setProbeModel] = useState("");
  const [probeAlias, setProbeAlias] = useState("console-probe");
  const [probePrompt, setProbePrompt] = useState("Reply with OK in one word.");
  const [probeRunning, setProbeRunning] = useState(false);
  const [probeResult, setProbeResult] = useState<string | null>(null);

  useEffect(() => {
    if (probeModel) return;
    const candidate =
      snapshot?.models?.[0]?.name ||
      snapshot?.machines?.flatMap((m) => m.loaded_models || [])?.[0];
    if (candidate) setProbeModel(candidate);
  }, [probeModel, snapshot]);

  useEffect(() => {
    if (!selectedDetail && !probeOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (probeOpen) setProbeOpen(false);
        else if (selectedDetail) setSelectedDetail(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedDetail, probeOpen]);

  const keys = snapshot?.api_keys || [];
  const models = snapshot?.models || [];
  const allMachines = snapshot?.machines || [];
  const idleMachines = useMemo(
    () => allMachines.filter((m) => !m.is_offline && m.is_idle && !m.is_virtual),
    [allMachines]
  );
  const offlineMachines = useMemo(
    () => allMachines.filter((m) => Boolean(m.is_offline)),
    [allMachines]
  );
  const activeMachines = useMemo(
    () =>
      allMachines.filter(
        (m) =>
          (!m.is_idle && !m.is_offline) ||
          (showIdle && !m.is_offline && m.is_idle && !m.is_virtual) ||
          (showOffline && Boolean(m.is_offline))
      ),
    [allMachines, showIdle, showOffline]
  );

  const SVG_W = 1000;
  const colKeyRight = 212;
  const colModelLeft = 365;
  const colModelRight = 565;
  const colMachineLeft = 755;

  const keyCoords = useMemo(() => {
    const map: Record<string, { y: number; top: number }> = {};
    keys.forEach((k, i) => {
      const top = TOP_PAD + i * (KEY_CARD_H + CARD_GAP);
      map[k.name] = { top, y: top + KEY_CARD_H / 2 };
    });
    return map;
  }, [keys]);

  const modelCoords = useMemo(() => {
    const map: Record<string, { y: number; top: number }> = {};
    models.forEach((m, i) => {
      const top = TOP_PAD + i * (MODEL_CARD_H + CARD_GAP);
      map[m.name] = { top, y: top + MODEL_CARD_H / 2 };
    });
    return map;
  }, [models]);

  const machineCoords = useMemo(() => {
    const map: Record<string, { y: number; top: number }> = {};
    activeMachines.forEach((m, i) => {
      const top = TOP_PAD + i * (MACHINE_CARD_H + CARD_GAP);
      map[m.name] = { top, y: top + MACHINE_CARD_H / 2 };
    });
    return map;
  }, [activeMachines]);

  const diagramHeight = useMemo(() => {
    const hK = TOP_PAD + keys.length * (KEY_CARD_H + CARD_GAP);
    const hM = TOP_PAD + models.length * (MODEL_CARD_H + CARD_GAP);
    const idleBoxH = idleMachines.length > 0 ? 52 : 0;
    const offlineBoxH = offlineMachines.length > 0 ? 52 : 0;
    const hMc = TOP_PAD + activeMachines.length * (MACHINE_CARD_H + CARD_GAP) + idleBoxH + offlineBoxH;
    return Math.max(300, hK, hM, hMc) + 20;
  }, [keys.length, models.length, activeMachines.length, idleMachines.length, offlineMachines.length]);

  const linksKM = snapshot?.links_key_model || [];
  const linksMM = snapshot?.links_model_machine || [];
  const maxCalls = useMemo(() => {
    const all = [...linksKM, ...linksMM].map((l) => l.calls_15m);
    return Math.max(1, ...all);
  }, [linksKM, linksMM]);

  const spotlight = useMemo(() => {
    if (!hoveredLink && !hoveredNode) return null;
    const sKeys = new Set<string>();
    const sModels = new Set<string>();
    const sMachines = new Set<string>();
    const sKm = new Set<string>();
    const sMm = new Set<string>();

    if (hoveredLink) {
      const { link, kind } = hoveredLink;
      if (kind === "km") {
        sKeys.add(link.source);
        sModels.add(link.target);
        sKm.add(`${link.source}->${link.target}`);
        linksMM.forEach((mm) => {
          if (mm.source === link.target) {
            sMachines.add(mm.target);
            sMm.add(`${mm.source}->${mm.target}`);
          }
        });
      } else {
        sModels.add(link.source);
        sMachines.add(link.target);
        sMm.add(`${link.source}->${link.target}`);
        linksKM.forEach((km) => {
          if (km.target === link.source) {
            sKeys.add(km.source);
            sKm.add(`${km.source}->${km.target}`);
          }
        });
      }
    } else if (hoveredNode) {
      if (hoveredNode.kind === "key") {
        sKeys.add(hoveredNode.name);
        linksKM.forEach((km) => {
          if (km.source === hoveredNode.name) {
            sModels.add(km.target);
            sKm.add(`${km.source}->${km.target}`);
          }
        });
        linksMM.forEach((mm) => {
          if (sModels.has(mm.source)) {
            sMachines.add(mm.target);
            sMm.add(`${mm.source}->${mm.target}`);
          }
        });
      } else if (hoveredNode.kind === "model") {
        sModels.add(hoveredNode.name);
        linksKM.forEach((km) => {
          if (km.target === hoveredNode.name) {
            sKeys.add(km.source);
            sKm.add(`${km.source}->${km.target}`);
          }
        });
        linksMM.forEach((mm) => {
          if (mm.source === hoveredNode.name) {
            sMachines.add(mm.target);
            sMm.add(`${mm.source}->${mm.target}`);
          }
        });
      } else {
        sMachines.add(hoveredNode.name);
        linksMM.forEach((mm) => {
          if (mm.target === hoveredNode.name) {
            sModels.add(mm.source);
            sMm.add(`${mm.source}->${mm.target}`);
          }
        });
        linksKM.forEach((km) => {
          if (sModels.has(km.target)) {
            sKeys.add(km.source);
            sKm.add(`${km.source}->${km.target}`);
          }
        });
      }
    }

    return { keys: sKeys, models: sModels, machines: sMachines, km: sKm, mm: sMm };
  }, [hoveredLink, hoveredNode, linksKM, linksMM]);

  const buckets = snapshot?.calls_per_minute?.buckets || [];
  const legend = snapshot?.calls_per_minute?.legend || [];
  const maxBucketTotal = useMemo(() => Math.max(1, ...buckets.map((b) => b.total)), [buckets]);

  const runTestProbe = async (e: React.FormEvent) => {
    e.preventDefault();
    setProbeRunning(true);
    setProbeResult(null);
    try {
      const res = await apiFetch<{ ok: boolean; status_code: number; latency_ms: number; preview: string }>(
        "/api/connect/probe",
        {
          method: "POST",
          body: JSON.stringify({ model: probeModel, prompt: probePrompt, api_key_alias: probeAlias }),
        }
      );
      setProbeResult(`${res.ok ? "OK" : "ERR"} (${res.status_code}) · ${res.latency_ms} ms — ${res.preview}`);
      onRefresh();
    } catch (err) {
      setProbeResult(err instanceof Error ? err.message : "Probe failed");
    } finally {
      setProbeRunning(false);
    }
  };

  if (!snapshot) {
    return (
      <div className="space-y-5">
        <div className="space-y-1.5">
          <h1 className="text-[clamp(1.375rem,2vw,1.625rem)] font-semibold text-[#111111] dark:text-[#F5F5F4] tracking-[-0.03em] leading-[1.15]">
            {t("liveTitle")}
          </h1>
          <p className="text-[13px] text-[#575753] dark:text-[#A1A1AA]">{t("liveSubtitle")}</p>
        </div>
        <CardSkeleton heightClass="h-80" />
        <CardSkeleton heightClass="h-36" />
      </div>
    );
  }

  const ruleStroke = isDark ? "#2DD4BF" : "#0D9488";
  const directStroke = isDark ? "#52525B" : "#A1A1AA";
  const packetDotFill = isDark ? "#F5F5F4" : "#111111";

  return (
    <div className="space-y-5 cascade-in">
      {/* Page Title Bar */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[clamp(1.375rem,2vw,1.625rem)] font-semibold text-[#111111] dark:text-[#F5F5F4] tracking-[-0.03em] leading-[1.15]">
            {t("liveTitle")}
          </h1>
          <p className="text-[13px] text-[#575753] dark:text-[#A1A1AA] mt-1 max-w-[65ch]">
            {t("liveSubtitle")}
          </p>
        </div>
        {(user.role === "admin" || user.role === "operator") && (
          <button
            type="button"
            onClick={() => {
              if (models[0]?.name) setProbeModel(models[0].name);
              setProbeOpen(true);
            }}
            className="btn-primary px-3.5 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 text-[13px]"
          >
            <Play className="w-3.5 h-3.5" strokeWidth={1.6} />
            {t("sendTestCall")}
          </button>
        )}
      </div>

      {/* Card 1: Live routing Sankey */}
      <section className="surface-card overflow-hidden">
        {/* Card Header Bar */}
        <div className="px-5 py-3.5 border-b border-[#EAEAE6] dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#10B981] live-dot" />
              <span className="text-[14px] font-semibold tracking-[-0.01em] text-[#111111] dark:text-[#F5F5F4]">
                {t("liveRouting")}
              </span>
            </div>
            <span className="text-[11px] font-mono uppercase tracking-[0.06em] text-[#8A8A84] dark:text-[#6E6E77]">
              {t("liveBadge")}
            </span>

            <div className="relative inline-grid grid-cols-2 rounded-lg bg-[#F5F5F3] dark:bg-[#161619] p-0.5 border border-[#EAEAE6] dark:border-white/[0.06]">
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 w-[calc(50%-2px)] rounded-md bg-white dark:bg-[#222226] shadow-sm transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                  windowMode === "15m" ? "translate-x-full" : "translate-x-0"
                }`}
              />
              <button
                type="button"
                onClick={() => onWindowChange("now")}
                className={`relative z-10 px-2.5 py-1 text-[12px] font-medium rounded-md transition-colors whitespace-nowrap ${
                  windowMode === "now"
                    ? "text-[#111111] dark:text-[#F5F5F4]"
                    : "text-[#787774] dark:text-[#8E8E95] hover:text-[#111111] dark:hover:text-white"
                }`}
              >
                {t("nowWindow")}
              </button>
              <button
                type="button"
                onClick={() => onWindowChange("15m")}
                className={`relative z-10 px-2.5 py-1 text-[12px] font-medium rounded-md transition-colors whitespace-nowrap ${
                  windowMode === "15m"
                    ? "text-[#111111] dark:text-[#F5F5F4]"
                    : "text-[#787774] dark:text-[#8E8E95] hover:text-[#111111] dark:hover:text-white"
                }`}
              >
                {t("last15mWindow")}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-[#575753] dark:text-[#A1A1AA]">
            <span>
              <OdometerNumber
                value={snapshot.summary.in_flight}
                className="text-[#111111] dark:text-[#F5F5F4] font-semibold"
              />{" "}
              {t("inFlight")}
            </span>
            <span className="hidden sm:inline text-[#D4D4CE] dark:text-white/[0.14]">|</span>
            <span>
              <OdometerNumber
                value={snapshot.summary.waiting}
                className="text-[#111111] dark:text-[#F5F5F4] font-semibold"
              />{" "}
              {t("waiting")}
            </span>
            <span className="hidden sm:inline text-[#D4D4CE] dark:text-white/[0.14]">|</span>
            <span>
              <OdometerNumber
                value={snapshot.summary.calls_per_min}
                className="text-[#111111] dark:text-[#F5F5F4] font-semibold"
              />{" "}
              {t("callsPerMin")}
            </span>
            <span className="hidden sm:inline text-[#D4D4CE] dark:text-white/[0.14]">|</span>
            <span>
              <OdometerNumber
                value={snapshot.summary.failed_15m}
                className={`font-semibold ${
                  snapshot.summary.failed_15m > 0
                    ? "text-[#E11D48]"
                    : "text-[#111111] dark:text-[#F5F5F4]"
                }`}
              />{" "}
              {t("failed15m")}
            </span>
          </div>
        </div>

        {/* Mobile & Tablet Stacked Flow View (< lg) */}
        <div className="lg:hidden p-4 space-y-5 dot-grid-canvas">
          <div className="space-y-2">
            <div className="text-[10.5px] font-medium tracking-[0.08em] uppercase text-[#8A8A84] dark:text-[#6E6E77]">
              {t("colApiKeys")}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {keys.map((k) => (
                <button
                  key={k.name}
                  type="button"
                  onClick={() => setSelectedDetail({ kind: "key", ...k })}
                  className="text-left px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#141417] border border-[#E4E4E0] dark:border-white/[0.08] hover:border-[#111111] dark:hover:border-white/30 transition-all min-h-[44px]"
                >
                  <div className="text-[12.5px] font-semibold text-[#111111] dark:text-[#F5F5F4] truncate">
                    {k.name}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-[#8A8A84] dark:text-[#6E6E77] mt-0.5">
                    {k.calls_15m} {t("calls").toLowerCase()} · {k.in_flight} {t("inFlight")}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-[10.5px] font-medium tracking-[0.08em] uppercase text-[#8A8A84] dark:text-[#6E6E77]">
              {t("colModels")}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {models.map((m) => (
                <button
                  key={m.name}
                  type="button"
                  onClick={() => setSelectedDetail({ kind: "model", ...m })}
                  className="text-left px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#141417] border border-[#E4E4E0] dark:border-white/[0.08] hover:border-[#111111] dark:hover:border-white/30 transition-all min-h-[44px]"
                >
                  <div className="text-[12.5px] font-semibold text-[#111111] dark:text-[#F5F5F4] truncate">
                    {m.name}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-[#8A8A84] dark:text-[#6E6E77] mt-0.5">
                    {m.calls_15m} {t("calls").toLowerCase()} · {m.in_flight} {t("inFlight")}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {linksMM.some((l) => l.routing_mode === "rule" && l.rule_name) && (
            <div className="space-y-1.5">
              <div className="text-[10.5px] font-medium tracking-[0.08em] uppercase text-[#8A8A84] dark:text-[#6E6E77]">
                {t("colPolicies")}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {linksMM
                  .filter((l) => l.routing_mode === "rule" && l.rule_name)
                  .map((l) => (
                    <span
                      key={`mob-pill-${l.source}-${l.target}`}
                      className="px-2.5 py-0.5 rounded-md bg-[#F0FDFA] dark:bg-[#0D9488]/15 border border-[#99F6E4] dark:border-[#2DD4BF]/30 text-[#0F766E] dark:text-[#5EEAD4] text-[11px] font-mono"
                    >
                      {l.source} → {l.target} ({l.rule_name})
                    </span>
                  ))}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <div className="text-[10.5px] font-medium tracking-[0.08em] uppercase text-[#8A8A84] dark:text-[#6E6E77]">
              {t("colMachines")}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {activeMachines.map((mc) => {
                const slotsToRender = mc.is_virtual ? 0 : Math.min(20, Math.max(1, mc.total_slots));
                const filledSlots = Math.min(slotsToRender, mc.busy_slots);
                const statusDotColor =
                  mc.status === "Healthy"
                    ? "bg-[#10B981]"
                    : mc.status === "Starting" || mc.status === "Degraded"
                    ? "bg-[#D97706]"
                    : mc.status === "Offline"
                    ? "bg-zinc-400"
                    : "bg-[#E11D48]";
                return (
                  <button
                    key={mc.id}
                    type="button"
                    onClick={() => setSelectedDetail({ kind: "machine", machine: mc })}
                    className="text-left px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#141417] border border-[#E4E4E0] dark:border-white/[0.08] hover:border-[#111111] dark:hover:border-white/30 transition-all space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusDotColor}`} />
                        <span className="text-[12.5px] font-semibold text-[#111111] dark:text-[#F5F5F4] truncate">
                          {mc.name}
                        </span>
                      </div>
                      <StatusBadge status={mc.status} />
                    </div>
                    {!mc.is_virtual ? (
                      <>
                        <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-[#575753] dark:text-[#A1A1AA]">
                          <span>
                            {mc.busy_slots}/{mc.total_slots} {t("slots")}
                          </span>
                          <span>
                            {t("decode")} {mc.decode_tok_s} tok/s
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-[3px]">
                          {Array.from({ length: slotsToRender }).map((_, idx) => (
                            <span
                              key={idx}
                              className={`w-[8px] h-[8px] rounded-[2px] ${
                                idx < filledSlots
                                  ? "bg-[#10B981]"
                                  : "bg-[#F5F5F3] dark:bg-[#1A1A1E] border border-[#E4E4E0] dark:border-white/[0.08]"
                              }`}
                            />
                          ))}
                        </div>
                      </>
                    ) : (
                      <div className="text-[11px] font-mono tabular-nums text-[#E11D48]">
                        4xx / 5xx gateway sink
                      </div>
                    )}
                    <div className="text-[10.5px] font-mono tabular-nums text-[#8A8A84] dark:text-[#6E6E77]">
                      {mc.calls_15m} {t("calls").toLowerCase()} · {mc.failed_15m} {t("failedIn15m")}
                    </div>
                  </button>
                );
              })}
            </div>

            {idleMachines.length > 0 && (
              <div className="px-3.5 py-2 rounded-xl bg-white dark:bg-[#141417] border border-[#E4E4E0] dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap min-w-0">
                  <span className="text-[11px] font-medium text-[#8A8A84] dark:text-[#6E6E77]">{t("idle")}</span>
                  {idleMachines.map((im) => (
                    <span
                      key={im.id}
                      className="inline-flex items-center gap-1 text-[11px] text-[#575753] dark:text-[#A1A1AA]"
                    >
                      <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: im.color }} />
                      <span>{im.name}</span>
                    </span>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setShowIdle((v) => !v)}
                  className="btn-secondary px-2.5 py-1 text-[11px]"
                >
                  {showIdle ? t("hide") : t("show")}
                </button>
              </div>
            )}

            {offlineMachines.length > 0 && (
              <div className="px-3.5 py-2 rounded-xl bg-white/80 dark:bg-[#141417]/80 border border-[#E4E4E0] dark:border-white/[0.07] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap min-w-0">
                  <span className="text-[11px] font-medium text-[#8A8A84] dark:text-[#6E6E77]">
                    {t("offlineLabel")}
                  </span>
                  {offlineMachines.map((om) => (
                    <span
                      key={om.id}
                      className="inline-flex items-center gap-1 text-[11px] text-[#8A8A84] dark:text-[#6E6E77]"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-zinc-400" />
                      <span>{om.name}</span>
                    </span>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setShowOffline((v) => !v)}
                  className="btn-secondary px-2.5 py-1 text-[11px]"
                >
                  {showOffline ? t("hide") : t("show")}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Desktop 3-Column Sankey Canvas (lg+) */}
        <div className="hidden lg:block px-5 pt-4 pb-3 overflow-x-auto overflow-y-hidden relative dot-grid-canvas">
          <div className="min-w-[740px] relative" style={{ height: `${diagramHeight}px` }}>
            <div className="absolute top-1 left-[1.2%] text-[10.5px] font-medium tracking-[0.08em] uppercase text-[#8A8A84] dark:text-[#6E6E77]">
              {t("colApiKeys")}
            </div>
            <div className="absolute top-1 left-[36.5%] text-[10.5px] font-medium tracking-[0.08em] uppercase text-[#8A8A84] dark:text-[#6E6E77]">
              {t("colModels")}
            </div>
            <div className="absolute top-1 left-[75.5%] text-[10.5px] font-medium tracking-[0.08em] uppercase text-[#8A8A84] dark:text-[#6E6E77]">
              {t("colMachines")}
            </div>

            <svg
              viewBox={`0 0 ${SVG_W} ${diagramHeight}`}
              preserveAspectRatio="none"
              className="absolute inset-0 w-full h-full pointer-events-auto"
            >
              {linksKM.map((link, idx) => {
                const src = keyCoords[link.source];
                const dst = modelCoords[link.target];
                if (!src || !dst) return null;
                const d = cubicPath(colKeyRight, src.y, colModelLeft, dst.y);
                const sw = ribbonStrokeWidth(link, windowMode, maxCalls);
                const isRule = link.routing_mode === "rule";
                const stroke = isRule ? ruleStroke : directStroke;
                const edgeKey = `${link.source}->${link.target}`;
                const isSpotlight = spotlight ? spotlight.km.has(edgeKey) : false;
                const dimmed = Boolean(spotlight) && !isSpotlight;
                const baseOpacity = link.in_flight > 0 ? 0.85 : link.calls_15m > 0 ? 0.44 : 0.22;
                const opacity = isSpotlight ? 0.94 : dimmed ? 0.1 : baseOpacity;
                const pathId = `km-path-${idx}`;

                return (
                  <g
                    key={edgeKey}
                    onMouseEnter={(e) => setHoveredLink({ link, kind: "km", x: e.clientX, y: e.clientY })}
                    onMouseMove={(e) => setHoveredLink((cur) => (cur ? { ...cur, x: e.clientX, y: e.clientY } : null))}
                    onMouseLeave={() => setHoveredLink(null)}
                    className="cursor-pointer"
                  >
                    <path d={d} fill="none" stroke="transparent" strokeWidth={Math.max(18, sw + 10)} />
                    <path
                      id={pathId}
                      d={d}
                      fill="none"
                      stroke={stroke}
                      strokeWidth={isSpotlight ? Math.max(3, sw + 1.5) : sw}
                      strokeOpacity={opacity}
                      strokeLinecap="round"
                      style={{
                        transition:
                          "stroke-opacity 200ms cubic-bezier(0.16,1,0.3,1), stroke-width 200ms cubic-bezier(0.16,1,0.3,1)",
                      }}
                    />
                    {(link.in_flight > 0 || isSpotlight || link.calls_15m > 0) && (
                      <path
                        d={d}
                        fill="none"
                        stroke={isRule ? (isDark ? "#99F6E4" : "#5EEAD4") : isDark ? "#A1A1AA" : "#E4E4E7"}
                        strokeWidth={Math.max(1.4, Math.min(3.2, sw * 0.42))}
                        strokeOpacity={link.in_flight > 0 || isSpotlight ? 0.75 : 0.28}
                        strokeLinecap="round"
                        className={link.in_flight > 0 || isSpotlight ? "ribbon-flow-fast" : "ribbon-flow-slow"}
                      />
                    )}
                    {link.failed_15m > 0 && (
                      <path
                        d={d}
                        pathLength={100}
                        fill="none"
                        stroke="#E11D48"
                        strokeWidth={Math.max(2.2, sw * 0.68)}
                        strokeOpacity={dimmed ? 0.2 : 0.92}
                        strokeDasharray="13 87"
                        strokeDashoffset={-87}
                        strokeLinecap="round"
                      />
                    )}
                    {(link.in_flight > 0 || isSpotlight) && (
                      <circle
                        r={link.in_flight > 0 ? 4.2 : 3.4}
                        fill={isRule ? ruleStroke : packetDotFill}
                        stroke={isDark ? "#0A0A0B" : "#FFFFFF"}
                        strokeWidth="1.6"
                      >
                        <animateMotion dur={link.in_flight > 0 ? "1.5s" : "2.1s"} repeatCount="indefinite">
                          <mpath href={`#${pathId}`} />
                        </animateMotion>
                      </circle>
                    )}
                  </g>
                );
              })}

              {linksMM.map((link, idx) => {
                const src = modelCoords[link.source];
                const dst = machineCoords[link.target];
                if (!src || !dst) return null;
                const d = cubicPath(colModelRight, src.y, colMachineLeft, dst.y);
                const sw = ribbonStrokeWidth(link, windowMode, maxCalls);
                const isRule = link.routing_mode === "rule";
                const stroke = isRule ? ruleStroke : directStroke;
                const edgeKey = `${link.source}->${link.target}`;
                const isSpotlight = spotlight ? spotlight.mm.has(edgeKey) : false;
                const dimmed = Boolean(spotlight) && !isSpotlight;
                const baseOpacity = link.in_flight > 0 ? 0.88 : link.calls_15m > 0 ? 0.5 : 0.25;
                const opacity = isSpotlight ? 0.96 : dimmed ? 0.1 : baseOpacity;
                const pathId = `mm-path-${idx}`;

                return (
                  <g
                    key={edgeKey}
                    onMouseEnter={(e) => setHoveredLink({ link, kind: "mm", x: e.clientX, y: e.clientY })}
                    onMouseMove={(e) => setHoveredLink((cur) => (cur ? { ...cur, x: e.clientX, y: e.clientY } : null))}
                    onMouseLeave={() => setHoveredLink(null)}
                    className="cursor-pointer"
                  >
                    <path d={d} fill="none" stroke="transparent" strokeWidth={Math.max(18, sw + 10)} />
                    <path
                      id={pathId}
                      d={d}
                      fill="none"
                      stroke={stroke}
                      strokeWidth={isSpotlight ? Math.max(3, sw + 1.5) : sw}
                      strokeOpacity={opacity}
                      strokeLinecap="round"
                      style={{
                        transition:
                          "stroke-opacity 200ms cubic-bezier(0.16,1,0.3,1), stroke-width 200ms cubic-bezier(0.16,1,0.3,1)",
                      }}
                    />
                    {(link.in_flight > 0 || isSpotlight || link.calls_15m > 0) && (
                      <path
                        d={d}
                        fill="none"
                        stroke={isRule ? (isDark ? "#99F6E4" : "#5EEAD4") : isDark ? "#A1A1AA" : "#E4E4E7"}
                        strokeWidth={Math.max(1.4, Math.min(3.2, sw * 0.42))}
                        strokeOpacity={link.in_flight > 0 || isSpotlight ? 0.78 : 0.3}
                        strokeLinecap="round"
                        className={link.in_flight > 0 || isSpotlight ? "ribbon-flow-fast" : "ribbon-flow-slow"}
                      />
                    )}
                    {link.failed_15m > 0 && (
                      <path
                        d={d}
                        pathLength={100}
                        fill="none"
                        stroke="#E11D48"
                        strokeWidth={Math.max(2.2, sw * 0.68)}
                        strokeOpacity={dimmed ? 0.2 : 0.92}
                        strokeDasharray="13 87"
                        strokeDashoffset={-87}
                        strokeLinecap="round"
                      />
                    )}
                    {(link.in_flight > 0 || isSpotlight) && (
                      <circle
                        r={link.in_flight > 0 ? 4.2 : 3.4}
                        fill={isRule ? ruleStroke : packetDotFill}
                        stroke={isDark ? "#0A0A0B" : "#FFFFFF"}
                        strokeWidth="1.6"
                      >
                        <animateMotion dur={link.in_flight > 0 ? "1.35s" : "1.9s"} repeatCount="indefinite">
                          <mpath href={`#${pathId}`} />
                        </animateMotion>
                      </circle>
                    )}
                  </g>
                );
              })}
            </svg>

            {linksMM
              .filter((l) => l.routing_mode === "rule" && l.rule_name && modelCoords[l.source] && machineCoords[l.target])
              .map((l) => {
                const sy = modelCoords[l.source].y;
                const dy = machineCoords[l.target].y;
                const midY = (sy + dy) / 2;
                const midX = (colModelRight + colMachineLeft) / 2;
                return (
                  <div
                    key={`pill-${l.source}-${l.target}`}
                    style={{
                      left: `${(midX / SVG_W) * 100}%`,
                      top: `${midY}px`,
                      transform: "translate(-50%, -50%)",
                    }}
                    className="absolute z-10 pointer-events-none px-2 py-0.5 rounded-md bg-[#F0FDFA] dark:bg-[#0D9488]/20 border border-[#99F6E4] dark:border-[#2DD4BF]/35 text-[#0F766E] dark:text-[#5EEAD4] text-[10px] font-mono whitespace-nowrap shadow-sm"
                  >
                    {l.rule_name}
                  </div>
                );
              })}

            {keys.map((k) => {
              const coord = keyCoords[k.name];
              if (!coord) return null;
              const isLit = spotlight ? spotlight.keys.has(k.name) : false;
              const isDim = Boolean(spotlight) && !isLit;
              return (
                <button
                  key={k.name}
                  type="button"
                  onMouseEnter={() => setHoveredNode({ kind: "key", name: k.name })}
                  onMouseLeave={() => setHoveredNode(null)}
                  onClick={() => setSelectedDetail({ kind: "key", ...k })}
                  style={{ left: "1.2%", width: "20%", top: `${coord.top}px`, height: `${KEY_CARD_H}px` }}
                  className={`absolute z-10 text-left px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#141417] border transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] flex flex-col justify-center active:scale-[0.985] ${
                    isLit
                      ? "border-[#111111] dark:border-[#F5F5F4] shadow-md -translate-y-[1px]"
                      : isDim
                      ? "border-[#E4E4E0] dark:border-white/[0.08] opacity-30"
                      : "border-[#E4E4E0] dark:border-white/[0.08] hover:border-[#111111]/45 dark:hover:border-white/25"
                  }`}
                >
                  <div className="text-[12.5px] font-semibold text-[#111111] dark:text-[#F5F5F4] truncate">
                    {k.name}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-[#8A8A84] dark:text-[#6E6E77] mt-0.5">
                    {k.calls_15m} {t("calls").toLowerCase()} · {k.in_flight} {t("inFlight")}
                  </div>
                </button>
              );
            })}

            {models.map((m) => {
              const coord = modelCoords[m.name];
              if (!coord) return null;
              const isLit = spotlight ? spotlight.models.has(m.name) : false;
              const isDim = Boolean(spotlight) && !isLit;
              return (
                <button
                  key={m.name}
                  type="button"
                  onMouseEnter={() => setHoveredNode({ kind: "model", name: m.name })}
                  onMouseLeave={() => setHoveredNode(null)}
                  onClick={() => setSelectedDetail({ kind: "model", ...m })}
                  style={{ left: "36.5%", width: "20%", top: `${coord.top}px`, height: `${MODEL_CARD_H}px` }}
                  className={`absolute z-10 text-left px-3.5 py-2 rounded-xl bg-white dark:bg-[#141417] border transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] flex flex-col justify-center active:scale-[0.985] ${
                    isLit
                      ? "border-[#111111] dark:border-[#F5F5F4] shadow-md -translate-y-[1px]"
                      : isDim
                      ? "border-[#E4E4E0] dark:border-white/[0.08] opacity-30"
                      : "border-[#E4E4E0] dark:border-white/[0.08] hover:border-[#111111]/45 dark:hover:border-white/25"
                  }`}
                >
                  <div className="text-[12.5px] font-semibold text-[#111111] dark:text-[#F5F5F4] truncate" title={m.name}>
                    {m.name}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-[#8A8A84] dark:text-[#6E6E77] mt-0.5">
                    {m.calls_15m} {t("calls").toLowerCase()} · {m.in_flight} {t("inFlight")}
                  </div>
                </button>
              );
            })}

            {activeMachines.map((mc) => {
              const coord = machineCoords[mc.name];
              if (!coord) return null;
              const slotsToRender = mc.is_virtual ? 0 : Math.min(20, Math.max(1, mc.total_slots));
              const filledSlots = Math.min(slotsToRender, mc.busy_slots);
              const isLit = spotlight ? spotlight.machines.has(mc.name) : false;
              const isDim = Boolean(spotlight) && !isLit;
              const statusDotColor =
                mc.status === "Healthy"
                  ? "bg-[#10B981]"
                  : mc.status === "Starting" || mc.status === "Degraded"
                  ? "bg-[#D97706]"
                  : mc.status === "Offline"
                  ? "bg-zinc-400"
                  : "bg-[#E11D48]";

              return (
                <button
                  key={mc.id}
                  type="button"
                  onMouseEnter={() => setHoveredNode({ kind: "machine", name: mc.name })}
                  onMouseLeave={() => setHoveredNode(null)}
                  onClick={() => setSelectedDetail({ kind: "machine", machine: mc })}
                  style={{ left: "75.5%", width: "23.3%", top: `${coord.top}px`, height: `${MACHINE_CARD_H}px` }}
                  className={`absolute z-10 text-left px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#141417] border transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] flex flex-col justify-between overflow-hidden active:scale-[0.985] ${
                    isLit
                      ? "border-[#111111] dark:border-[#F5F5F4] shadow-md -translate-y-[1px]"
                      : isDim
                      ? "border-[#E4E4E0] dark:border-white/[0.08] opacity-30"
                      : "border-[#E4E4E0] dark:border-white/[0.08] hover:border-[#111111]/45 dark:hover:border-white/25"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusDotColor} ${
                          mc.status === "Healthy" ? "live-dot" : ""
                        }`}
                      />
                      <span className="text-[12px] font-semibold text-[#111111] dark:text-[#F5F5F4] truncate">
                        {mc.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {!mc.is_virtual && (
                        <span className="text-[11px] font-mono tabular-nums text-[#8A8A84] dark:text-[#6E6E77]">
                          {mc.busy_slots}/{mc.total_slots}
                        </span>
                      )}
                      <StatusBadge status={mc.status} />
                    </div>
                  </div>

                  {!mc.is_virtual ? (
                    <div className="flex items-center gap-[3px] my-1 overflow-hidden">
                      {Array.from({ length: slotsToRender }).map((_, idx) => (
                        <span
                          key={idx}
                          style={idx < filledSlots ? { animationDelay: `${(idx % 6) * 140}ms` } : undefined}
                          className={`w-[8px] h-[8px] rounded-[2px] shrink-0 transition-colors duration-200 ${
                            idx < filledSlots
                              ? "bg-[#10B981] slot-breathe"
                              : "bg-[#F5F5F3] dark:bg-[#1A1A1E] border border-[#E4E4E0] dark:border-white/[0.08]"
                          }`}
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="text-[10.5px] font-mono tabular-nums text-[#E11D48] my-1 truncate">
                      4xx / 5xx gateway sink
                    </div>
                  )}

                  <div className="text-[10.5px] font-mono tabular-nums text-[#8A8A84] dark:text-[#6E6E77] truncate">
                    {!mc.is_virtual ? `${t("decode")} ${mc.decode_tok_s} tok/s · ` : ""}
                    {mc.failed_15m} {t("failedIn15m")}
                  </div>
                </button>
              );
            })}

            {idleMachines.length > 0 && (
              <div
                style={{
                  left: "75.5%",
                  width: "23.3%",
                  top: `${TOP_PAD + activeMachines.length * (MACHINE_CARD_H + CARD_GAP)}px`,
                }}
                className="absolute z-10 h-[44px] px-3 rounded-xl bg-white/90 dark:bg-[#141417]/90 border border-[#E4E4E0] dark:border-white/[0.08] flex items-center justify-between gap-2 overflow-hidden"
              >
                <div className="flex items-center gap-2 min-w-0 flex-nowrap overflow-hidden">
                  <span className="text-[11px] font-medium text-[#8A8A84] dark:text-[#6E6E77] shrink-0">
                    {t("idle")}
                  </span>
                  {idleMachines.slice(0, 1).map((im) => (
                    <span
                      key={im.id}
                      className="inline-flex items-center gap-1 text-[11px] text-[#575753] dark:text-[#A1A1AA] min-w-0"
                    >
                      <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: im.color }} />
                      <span className="truncate">{im.name}</span>
                    </span>
                  ))}
                  {idleMachines.length > 1 && (
                    <span className="text-[10.5px] font-mono text-[#8A8A84] shrink-0">+{idleMachines.length - 1}</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setShowIdle((v) => !v)}
                  className="btn-secondary px-2 py-0.5 text-[11px] shrink-0"
                >
                  {showIdle ? t("hide") : t("show")}
                </button>
              </div>
            )}

            {offlineMachines.length > 0 && (
              <div
                style={{
                  left: "75.5%",
                  width: "23.3%",
                  top: `${
                    TOP_PAD +
                    activeMachines.length * (MACHINE_CARD_H + CARD_GAP) +
                    (idleMachines.length > 0 ? 52 : 0)
                  }px`,
                }}
                className="absolute z-10 h-[44px] px-3 rounded-xl bg-white/75 dark:bg-[#141417]/75 border border-[#E4E4E0] dark:border-white/[0.06] flex items-center justify-between gap-2 overflow-hidden"
              >
                <div className="flex items-center gap-2 min-w-0 flex-nowrap overflow-hidden">
                  <span className="text-[11px] font-medium text-[#8A8A84] dark:text-[#6E6E77] shrink-0">
                    {t("offlineLabel")}
                  </span>
                  {offlineMachines.slice(0, 1).map((om) => (
                    <span
                      key={om.id}
                      className="inline-flex items-center gap-1 text-[11px] text-[#8A8A84] dark:text-[#6E6E77] min-w-0"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-zinc-400 shrink-0" />
                      <span className="truncate">{om.name}</span>
                    </span>
                  ))}
                  {offlineMachines.length > 1 && (
                    <span className="text-[10.5px] font-mono text-[#8A8A84] shrink-0">
                      +{offlineMachines.length - 1}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setShowOffline((v) => !v)}
                  className="btn-secondary px-2 py-0.5 text-[11px] shrink-0"
                >
                  {showOffline ? t("hide") : t("show")}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Legend Footer */}
        <div className="px-5 py-2.5 border-t border-[#EAEAE6] dark:border-white/[0.06] bg-[#FAFAFA] dark:bg-white/[0.02] flex flex-wrap items-center justify-between gap-3 text-[11px] text-[#8A8A84] dark:text-[#71717A]">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-[2px] rounded-full bg-[#A1A1AA] dark:bg-[#52525B]" />
              {t("legendDirect")}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-[2px] rounded-full bg-[#0D9488] dark:bg-[#2DD4BF]" />
              {t("legendRule")}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-[2px] rounded-full bg-[#E11D48]" />
              {t("legendFailed")}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-[2px] bg-[#10B981]" />
              {t("legendBusy")}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-[2px] bg-[#F5F5F3] dark:bg-[#1A1A1E] border border-[#D4D4CE] dark:border-white/[0.12]" />
              {t("legendFree")}
            </span>
          </div>
          <span>{windowMode === "now" ? t("legendHintNow") : t("legendHint15m")}</span>
        </div>
      </section>

      {/* Card 2: Calls per minute, by machine */}
      <section className="surface-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[#111111] dark:text-[#F5F5F4]">
            {t("callsPerMinuteTitle")}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-3 mb-4">
          {legend.map((item) => {
            const isDimLegend = hoveredLegendMachine && hoveredLegendMachine !== item.name;
            return (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => setHoveredLegendMachine(item.name)}
                onMouseLeave={() => setHoveredLegendMachine(null)}
                className={`inline-flex items-center gap-1.5 text-[11.5px] transition-opacity ${
                  isDimLegend
                    ? "opacity-35 text-[#8A8A84]"
                    : "text-[#575753] dark:text-[#A1A1AA] hover:text-[#111111] dark:hover:text-white"
                }`}
              >
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: item.color }} />
                <span>{item.name}</span>
              </button>
            );
          })}
        </div>

        <div className="relative h-28 flex items-end gap-[3px] sm:gap-[4px] pt-2 border-b border-[#EAEAE6] dark:border-white/[0.06]">
          {/* Subtle architectural baseline guide */}
          <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-[#EAEAE6] dark:border-white/[0.05]" />

          {buckets.map((bucket, idx) => {
            const entries = legend
              .map((lg) => ({ name: lg.name, color: lg.color, count: bucket.by_machine[lg.name] || 0 }))
              .filter((e) => e.count > 0);
            const barPct = bucket.total > 0 ? Math.max(6, Math.round((bucket.total / maxBucketTotal) * 100)) : 2;
            const tooltipPos =
              idx < 6 ? "left-0" : idx >= buckets.length - 6 ? "right-0" : "left-1/2 -translate-x-1/2";
            const isHoveredBar = hoveredBucketIdx === idx;
            const isDimmedBar = hoveredBucketIdx !== null && !isHoveredBar;
            return (
              <div
                key={bucket.timestamp}
                onMouseEnter={() => setHoveredBucketIdx(idx)}
                onMouseLeave={() => setHoveredBucketIdx(null)}
                onClick={() => setHoveredBucketIdx((cur) => (cur === idx ? null : idx))}
                className="flex-1 h-full flex flex-col justify-end group relative cursor-pointer"
              >
                <div
                  style={{ height: `${barPct}%` }}
                  className={`w-full rounded-t-[2px] overflow-hidden flex flex-col-reverse transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                    isHoveredBar ? "-translate-y-[2px] brightness-110" : isDimmedBar ? "opacity-40" : ""
                  }`}
                >
                  {entries.length === 0 ? (
                    <div className="w-full h-full bg-[#EFEFEA] dark:bg-white/[0.04]" />
                  ) : (
                    entries.map((seg) => {
                      const dimSeg = hoveredLegendMachine && hoveredLegendMachine !== seg.name;
                      return (
                        <div
                          key={seg.name}
                          style={{
                            height: `${(seg.count / Math.max(1, bucket.total)) * 100}%`,
                            backgroundColor: seg.color,
                            opacity: dimSeg ? 0.2 : 1,
                          }}
                          className="w-full transition-opacity duration-150"
                        />
                      );
                    })
                  )}
                </div>

                {hoveredBucketIdx === idx && (
                  <div
                    className={`tooltip-pop absolute bottom-full mb-2 ${tooltipPos} z-30 bg-[#111111] dark:bg-[#161619] text-[#F5F5F4] text-[11px] rounded-lg border border-white/[0.1] px-2.5 py-1.5 whitespace-nowrap shadow-xl pointer-events-none`}
                  >
                    <div className="font-mono font-semibold mb-0.5 tabular-nums">
                      {bucket.minute} UTC · {bucket.total} {t("calls").toLowerCase()}
                    </div>
                    {entries.map((e) => (
                      <div key={e.name} className="flex items-center justify-between gap-3 text-zinc-300">
                        <span className="inline-flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: e.color }} />
                          {e.name}
                        </span>
                        <span className="font-mono tabular-nums">{e.count}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <div className="flex items-center justify-between text-[11px] font-mono text-[#8A8A84] dark:text-[#6E6E77] mt-2">
          <span>{t("min30Ago")}</span>
          <span>{t("min15Ago")}</span>
          <span>{t("nowLabel")}</span>
        </div>
      </section>

      {hoveredLink && (
        <div
          style={{ left: hoveredLink.x + 12, top: hoveredLink.y + 12 }}
          className="tooltip-pop fixed z-50 pointer-events-none bg-[#111111] dark:bg-[#161619] text-[#F5F5F4] border border-white/[0.1] text-[11.5px] rounded-lg px-3 py-2 shadow-xl space-y-0.5"
        >
          <div className="font-semibold">
            {hoveredLink.link.source} → {hoveredLink.link.target}
          </div>
          <div className="font-mono text-zinc-300 tabular-nums">
            {t("inFlight")}: {hoveredLink.link.in_flight} · 15m: {hoveredLink.link.calls_15m} · {t("errors")}:{" "}
            {hoveredLink.link.failed_15m}
          </div>
          <div className="text-[#2DD4BF]">
            {hoveredLink.link.routing_mode === "rule"
              ? `${hoveredLink.link.rule_name || t("legendRule")}`
              : t("legendDirect")}
          </div>
        </div>
      )}

      {selectedDetail && (
        <Portal>
          <div
            onClick={() => setSelectedDetail(null)}
            className="fixed inset-0 z-50 flex justify-end bg-black/40 dark:bg-black/65 backdrop-blur-[2px]"
          >
          <div
            onClick={(e) => e.stopPropagation()}
            className="drawer-slide-in w-full max-w-md bg-white dark:bg-[#111113] h-full shadow-2xl border-l border-[#EAEAE6] dark:border-white/[0.08] p-6 overflow-y-auto space-y-5"
          >
            <div className="flex items-center justify-between pb-4 border-b border-[#EAEAE6] dark:border-white/[0.06]">
              <div>
                <div className="text-[10.5px] uppercase tracking-[0.08em] text-[#8A8A84] dark:text-[#6E6E77] font-medium">
                  {selectedDetail.kind === "key"
                    ? t("apiKeyDetails")
                    : selectedDetail.kind === "model"
                    ? t("modelDetails")
                    : t("machineTelemetry")}
                </div>
                <h3 className="text-[16px] font-semibold tracking-[-0.02em] text-[#111111] dark:text-[#F5F5F4] mt-0.5">
                  {selectedDetail.kind === "machine" ? selectedDetail.machine.name : selectedDetail.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDetail(null)}
                className="p-2 rounded-lg text-[#8A8A84] hover:text-[#111111] dark:hover:text-[#F5F5F4] hover:bg-[#F5F5F3] dark:hover:bg-white/[0.06]"
              >
                <X className="w-4 h-4" strokeWidth={1.6} />
              </button>
            </div>

            {selectedDetail.kind !== "machine" ? (
              <div className="surface-card grid grid-cols-3 divide-x divide-[#EAEAE6] dark:divide-white/[0.06]">
                <div className="p-3.5">
                  <div className="text-[11px] text-[#8A8A84] dark:text-[#6E6E77]">{t("inFlight")}</div>
                  <div className="text-lg font-mono font-semibold tabular-nums mt-0.5">{selectedDetail.in_flight}</div>
                </div>
                <div className="p-3.5">
                  <div className="text-[11px] text-[#8A8A84] dark:text-[#6E6E77]">15m {t("calls")}</div>
                  <div className="text-lg font-mono font-semibold tabular-nums mt-0.5">{selectedDetail.calls_15m}</div>
                </div>
                <div className="p-3.5">
                  <div className="text-[11px] text-[#8A8A84] dark:text-[#6E6E77]">15m {t("errors")}</div>
                  <div className="text-lg font-mono font-semibold text-[#E11D48] tabular-nums mt-0.5">
                    {selectedDetail.failed_15m}
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-5 text-[13px]">
                <div className="flex items-center justify-between">
                  <span className="text-[#575753] dark:text-[#A1A1AA]">{t("status")}</span>
                  <StatusBadge status={selectedDetail.machine.status} />
                </div>

                <div className="surface-card grid grid-cols-2 divide-x divide-y divide-[#EAEAE6] dark:divide-white/[0.06]">
                  <div className="p-3.5">
                    <div className="text-[11px] text-[#8A8A84] dark:text-[#6E6E77]">{t("slots")}</div>
                    <div className="text-base font-mono font-semibold tabular-nums mt-0.5">
                      {selectedDetail.machine.busy_slots} / {selectedDetail.machine.total_slots}
                    </div>
                  </div>
                  <div className="p-3.5">
                    <div className="text-[11px] text-[#8A8A84] dark:text-[#6E6E77]">{t("decodeSpeed")}</div>
                    <div className="text-base font-mono font-semibold tabular-nums mt-0.5">
                      {selectedDetail.machine.decode_tok_s} tok/s
                    </div>
                  </div>
                  <div className="p-3.5">
                    <div className="text-[11px] text-[#8A8A84] dark:text-[#6E6E77]">KV Cache</div>
                    <div className="text-base font-mono font-semibold tabular-nums mt-0.5">
                      {selectedDetail.machine.kv_cache_pct}%
                    </div>
                  </div>
                  <div className="p-3.5">
                    <div className="text-[11px] text-[#8A8A84] dark:text-[#6E6E77]">{t("latency")}</div>
                    <div className="text-base font-mono font-semibold tabular-nums mt-0.5">
                      {selectedDetail.machine.probe_latency_ms ?? "--"} ms
                    </div>
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#8A8A84] dark:text-[#6E6E77] mb-2">
                    {t("loadedModels")}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedDetail.machine.loaded_models.map((m) => (
                      <span
                        key={m}
                        className="px-2 py-1 text-[11px] rounded-md bg-[#F5F5F3] dark:bg-[#161619] border border-[#EAEAE6] dark:border-white/[0.07] text-[#111111] dark:text-[#F5F5F4] font-mono"
                      >
                        {m}
                      </span>
                    ))}
                  </div>
                </div>

                {selectedDetail.machine.gpus.length > 0 && (
                  <div>
                    <div className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#8A8A84] dark:text-[#6E6E77] mb-2">
                      {t("attachedGpus")}
                    </div>
                    <div className="surface-card divide-y divide-[#EAEAE6] dark:divide-white/[0.06]">
                      {selectedDetail.machine.gpus.map((g) => (
                        <div key={g.index} className="p-3 text-[12px] space-y-1">
                          <div className="flex justify-between font-medium text-[#111111] dark:text-[#F5F5F4]">
                            <span>
                              GPU {g.index} · {g.name}
                            </span>
                            <span className="font-mono tabular-nums text-[#575753] dark:text-[#A1A1AA]">
                              {g.temperature_c}°C · {g.power_draw_w}W
                            </span>
                          </div>
                          <div className="flex justify-between font-mono text-[11px] text-[#8A8A84] dark:text-[#6E6E77] tabular-nums">
                            <span>
                              VRAM {(g.memory_used_mb / 1024).toFixed(1)} / {(g.memory_total_mb / 1024).toFixed(1)} GB (
                              {g.memory_percent}%)
                            </span>
                            <span>{g.utilization_percent}%</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
        </Portal>
      )}

      {probeOpen && (
        <Portal>
          <div
            onClick={() => setProbeOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 dark:bg-black/70 backdrop-blur-[2px] p-4"
          >
          <div
            onClick={(e) => e.stopPropagation()}
            className="surface-card max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl cascade-in"
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-[15px] font-semibold text-[#111111] dark:text-[#F5F5F4]">
                {t("sendLiveCallTitle")}
              </h3>
              <button
                type="button"
                onClick={() => setProbeOpen(false)}
                className="p-1.5 text-[#8A8A84] hover:text-[#111111] dark:hover:text-[#F5F5F4]"
              >
                <X className="w-4 h-4" strokeWidth={1.6} />
              </button>
            </div>
            <form onSubmit={runTestProbe} className="space-y-3.5 text-[13px]">
              <div>
                <label className="block text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA] mb-1">
                  {t("model")}
                </label>
                <input
                  type="text"
                  value={probeModel}
                  onChange={(e) => setProbeModel(e.target.value)}
                  placeholder="model-name"
                  className="input-field font-mono text-xs"
                  required
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA] mb-1">
                  {t("apiKeyAlias")}
                </label>
                <input
                  type="text"
                  value={probeAlias}
                  onChange={(e) => setProbeAlias(e.target.value)}
                  className="input-field"
                  required
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#575753] dark:text-[#A1A1AA] mb-1">
                  {t("prompt")}
                </label>
                <textarea
                  rows={2}
                  value={probePrompt}
                  onChange={(e) => setProbePrompt(e.target.value)}
                  className="input-field"
                  required
                />
              </div>
              {probeResult && (
                <div className="p-3 rounded-lg bg-[#F5F5F3] dark:bg-[#161619] border border-[#EAEAE6] dark:border-white/[0.08] text-[12px] font-mono text-[#111111] dark:text-[#F5F5F4] break-words">
                  {probeResult}
                </div>
              )}
              <div className="flex justify-end gap-2 pt-3 border-t border-[#EAEAE6] dark:border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => setProbeOpen(false)}
                  className="btn-secondary px-3.5 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 text-[13px]"
                >
                  {t("close")}
                </button>
                <button
                  type="submit"
                  disabled={probeRunning}
                  className="btn-primary px-4 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 text-[13px]"
                >
                  {probeRunning ? t("sending") : t("sendCall")}
                </button>
              </div>
            </form>
          </div>
        </div>
        </Portal>
      )}
    </div>
  );
};
