import React, { useId } from "react";

interface SparklineProps {
  values: number[];
  color?: string;
  height?: number;
  className?: string;
}

export const Sparkline: React.FC<SparklineProps> = ({
  values,
  color = "#10B981",
  height = 24,
  className = "",
}) => {
  const gradId = useId();
  const safeValues = values.length >= 2 ? values : [0, values[0] ?? 0];
  const minVal = Math.min(...safeValues);
  const maxVal = Math.max(...safeValues);
  const span = Math.max(1, maxVal - minVal);
  const width = 96;

  const pts = safeValues.map((v, idx) => {
    const x = (idx / Math.max(1, safeValues.length - 1)) * (width - 3);
    const y = height - 3 - ((v - minVal) / span) * (height - 6);
    return { x, y };
  });

  const linePath = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const last = pts[pts.length - 1];
  const areaPath = `${linePath} L ${last.x.toFixed(1)} ${height} L 0 ${height} Z`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={`overflow-visible shrink-0 ${className}`}
      style={{ height: `${height}px` }}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.18" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradId})`} />
      <path d={linePath} fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={last.x} cy={last.y} r="2" fill={color} />
    </svg>
  );
};
