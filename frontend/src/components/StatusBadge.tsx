import React from "react";

export const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const s = (status || "").toLowerCase();
  let cls =
    "bg-zinc-100 text-zinc-700 border-zinc-200 dark:bg-[#1C202B] dark:text-zinc-300 dark:border-[#2A3042]";
  if (s === "healthy" || s === "success" || s === "completed" || s === "active" || s.startsWith("success")) {
    cls =
      "bg-[#ECFDF3] text-[#15803D] border-[#BBF7D0] dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60";
  } else if (s === "degraded" || s === "starting" || s === "running" || s === "queued") {
    cls =
      "bg-[#FFFBEB] text-[#B45309] border-[#FDE68A] dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60";
  } else if (s === "offline" || s === "error" || s === "failed" || s === "disabled" || s.startsWith("error")) {
    cls =
      "bg-[#FFF1F2] text-[#BE123C] border-[#FECDD3] dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/60";
  }
  return (
    <span className={`inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded-full border ${cls}`}>
      {status}
    </span>
  );
};
