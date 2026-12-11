import React, { useEffect, useRef, useState } from "react";

interface OdometerNumberProps {
  value: string | number;
  className?: string;
}

export const OdometerNumber: React.FC<OdometerNumberProps> = ({ value, className = "" }) => {
  const prevRef = useRef<string | number>(value);
  const [tickKey, setTickKey] = useState(0);

  useEffect(() => {
    if (prevRef.current !== value) {
      prevRef.current = value;
      setTickKey((k) => k + 1);
    }
  }, [value]);

  return (
    <span key={tickKey} className={`inline-block font-mono tabular-nums odometer-pop ${className}`}>
      {value}
    </span>
  );
};
