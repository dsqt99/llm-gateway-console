import React from "react";

interface ArcGaugeProps {
  percent: number;
  label?: string;
  sublabel?: string;
  size?: number;
}

export const ArcGauge: React.FC<ArcGaugeProps> = ({
  percent,
  label,
  sublabel,
  size = 112,
}) => {
  const clamped = Math.max(0, Math.min(100, percent));
  const stroke = 9;
  const r = (size - stroke) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const halfCircumference = Math.PI * r;
  const dashOffset = halfCircumference * (1 - clamped / 100);

  const toneColor =
    clamped >= 90 ? "#E11D48" : clamped >= 75 ? "#D97706" : "#16A34A";

  return (
    <div className="flex flex-col items-center">
      <div className="relative" style={{ width: `${size}px`, height: `${size * 0.62}px` }}>
        <svg viewBox={`0 0 ${size} ${size * 0.65}`} className="w-full h-full overflow-visible">
          <path
            d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
            fill="none"
            className="stroke-zinc-200 dark:stroke-[#252A38]"
            strokeWidth={stroke}
            strokeLinecap="round"
          />
          <path
            d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
            fill="none"
            stroke={toneColor}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={halfCircumference}
            strokeDashoffset={dashOffset}
            style={{ transition: "stroke-dashoffset 400ms cubic-bezier(0.22, 1, 0.36, 1)" }}
          />
        </svg>
        <div className="absolute inset-x-0 bottom-0 flex flex-col items-center leading-tight">
          <span className="font-mono tabular-nums text-[15px] font-semibold text-zinc-900 dark:text-zinc-100">
            {clamped.toFixed(0)}%
          </span>
        </div>
      </div>
      {label && <div className="text-[11px] font-medium text-zinc-700 dark:text-zinc-300 mt-1">{label}</div>}
      {sublabel && <div className="text-[10.5px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">{sublabel}</div>}
    </div>
  );
};
