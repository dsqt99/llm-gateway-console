import React from "react";

export const SkeletonBox: React.FC<{ className?: string }> = ({ className = "" }) => (
  <div
    className={`shimmer-skeleton rounded-lg bg-[#EAEAE6] dark:bg-white/[0.06] ${className}`}
    aria-hidden="true"
  />
);

export const KpiStripSkeleton: React.FC<{ count?: number }> = ({ count = 6 }) => (
  <div
    className={`surface-card grid grid-cols-2 sm:grid-cols-3 ${
      count === 4 ? "lg:grid-cols-4" : count === 5 ? "lg:grid-cols-5" : "xl:grid-cols-6"
    } divide-y sm:divide-y-0 sm:divide-x divide-[#EAEAE6] dark:divide-white/[0.06]`}
  >
    {Array.from({ length: count }).map((_, idx) => (
      <div key={idx} className="p-4 space-y-2.5">
        <SkeletonBox className="h-3 w-20" />
        <SkeletonBox className="h-7 w-24" />
        <SkeletonBox className="h-3 w-16" />
      </div>
    ))}
  </div>
);

export const CardSkeleton: React.FC<{ heightClass?: string }> = ({ heightClass = "h-64" }) => (
  <div className="surface-card p-5 space-y-3">
    <div className="flex items-center justify-between">
      <SkeletonBox className="h-4 w-40" />
      <SkeletonBox className="h-6 w-28" />
    </div>
    <SkeletonBox className={`w-full ${heightClass}`} />
  </div>
);

export const TableSkeleton: React.FC<{ rows?: number }> = ({ rows = 6 }) => (
  <div className="surface-card overflow-hidden">
    <div className="px-5 py-3.5 border-b border-[#EAEAE6] dark:border-white/[0.06] flex justify-between">
      <SkeletonBox className="h-4 w-36" />
      <SkeletonBox className="h-4 w-20" />
    </div>
    <div className="p-4 space-y-2.5">
      {Array.from({ length: rows }).map((_, i) => (
        <SkeletonBox key={i} className="h-9 w-full" />
      ))}
    </div>
  </div>
);
