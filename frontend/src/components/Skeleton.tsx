import React from "react";

export const SkeletonBox: React.FC<{ className?: string }> = ({ className = "" }) => (
  <div
    className={`shimmer-skeleton rounded-lg bg-zinc-200/75 dark:bg-zinc-800/80 ${className}`}
    aria-hidden="true"
  />
);

export const KpiStripSkeleton: React.FC<{ count?: number }> = ({ count = 6 }) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
    {Array.from({ length: count }).map((_, idx) => (
      <div
        key={idx}
        className="bg-white dark:bg-[#151821] rounded-2xl border border-zinc-200 dark:border-[#252A38] p-4 space-y-2.5"
      >
        <SkeletonBox className="h-3 w-24" />
        <SkeletonBox className="h-7 w-20" />
        <SkeletonBox className="h-3 w-28" />
      </div>
    ))}
  </div>
);

export const CardSkeleton: React.FC<{ heightClass?: string }> = ({ heightClass = "h-64" }) => (
  <div className="bg-white dark:bg-[#151821] rounded-2xl border border-zinc-200 dark:border-[#252A38] p-4 space-y-3">
    <div className="flex items-center justify-between">
      <SkeletonBox className="h-4 w-40" />
      <SkeletonBox className="h-6 w-28" />
    </div>
    <SkeletonBox className={`w-full ${heightClass}`} />
  </div>
);

export const TableSkeleton: React.FC<{ rows?: number }> = ({ rows = 6 }) => (
  <div className="bg-white dark:bg-[#151821] rounded-2xl border border-zinc-200 dark:border-[#252A38] overflow-hidden">
    <div className="px-4 py-3 border-b border-zinc-100 dark:border-[#252A38] flex justify-between">
      <SkeletonBox className="h-4 w-36" />
      <SkeletonBox className="h-4 w-20" />
    </div>
    <div className="p-4 space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <SkeletonBox key={i} className="h-9 w-full" />
      ))}
    </div>
  </div>
);
