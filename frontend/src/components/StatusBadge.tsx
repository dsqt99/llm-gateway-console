import React from "react";

export const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const s = (status || "").toLowerCase();
  let badgeCls =
    "bg-[#F5F5F3] text-[#575753] border-[#E4E4E0] dark:bg-white/[0.05] dark:text-[#A1A1AA] dark:border-white/[0.09]";
  let dotCls = "bg-[#8A8A84] dark:bg-[#71717A]";

  if (s === "healthy" || s === "success" || s === "completed" || s === "active" || s.startsWith("success")) {
    badgeCls =
      "bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]/70 dark:bg-emerald-500/10 dark:text-emerald-300 dark:border-emerald-500/20";
    dotCls = "bg-[#10B981]";
  } else if (s === "degraded" || s === "starting" || s === "running" || s === "queued") {
    badgeCls =
      "bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]/80 dark:bg-amber-500/10 dark:text-amber-300 dark:border-amber-500/20";
    dotCls = "bg-[#D97706]";
  } else if (s === "offline" || s === "error" || s === "failed" || s === "disabled" || s.startsWith("error")) {
    badgeCls =
      "bg-[#FFF1F2] text-[#BE123C] border-[#FECDD3]/80 dark:bg-rose-500/10 dark:text-rose-300 dark:border-rose-500/20";
    dotCls = "bg-[#E11D48]";
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-medium rounded-md border whitespace-nowrap ${badgeCls}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotCls}`} />
      <span>{status}</span>
    </span>
  );
};
