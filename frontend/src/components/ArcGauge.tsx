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
  const stroke = 6;
  const r = (size - stroke) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const halfCircumference = Math.PI * r;
  const dashOffset = halfCircumference * (1 - clamped / 100);

  const toneColor =
    clamped >= 90 ? "#E11D48" : clamped >= 75 ? "#D97706" : "#10B981";

  return (
    <div className="flex flex-col items-center">
      <div className="relative" style={{ width: `${size}px`, height: `${size * 0.62}px` }}>
        <svg viewBox={`0 0 ${size} ${size * 0.65}`} className="w-full h-full overflow-visible">
          <path
            d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
            fill="none"
            className="stroke-[#EAEAE6] dark:stroke-white/[0.08]"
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
            style={{ transition: "stroke-dashoffset 450ms cubic-bezier(0.16, 1, 0.3, 1)" }}
          />
        </svg>
        <div className="absolute inset-x-0 bottom-0 flex flex-col items-center leading-tight">
          <span
            className={`font-mono tabular-nums font-medium tracking-[-0.03em] text-[#111111] dark:text-[#F5F5F4] ${
              size >= 120 ? "text-[22px]" : "text-[16px]"
            }`}
          >
            {clamped.toFixed(0)}%
          </span>
        </div>
      </div>
      {label && (
        <div className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#8A8A84] dark:text-[#6E6E77] mt-1.5 text-center">
          {label}
        </div>
      )}
      {sublabel && (
        <div className="text-[11px] font-mono tabular-nums text-[#575753] dark:text-[#A1A1AA] mt-0.5 text-center">
          {sublabel}
        </div>
      )}
    </div>
  );
};
