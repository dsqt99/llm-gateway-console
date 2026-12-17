import React from "react";

interface BrandMarkProps {
  size?: number;
  className?: string;
}

export const BrandMark: React.FC<BrandMarkProps> = ({ size = 18, className = "" }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M6.5 7.5C11.2 7.5 12.2 12 16.5 12M6.5 16.5C11.2 16.5 12.2 12 16.5 12"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeOpacity="0.65"
    />
    <circle cx="5" cy="7.5" r="2.1" fill="currentColor" fillOpacity="0.5" />
    <circle cx="5" cy="16.5" r="2.1" fill="currentColor" />
    <circle cx="18.5" cy="12" r="2.6" fill="#10B981" />
  </svg>
);
