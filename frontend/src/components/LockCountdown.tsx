import React, { useEffect, useState } from "react";
import { Mono } from "@/src/components/ui";
import { COLORS } from "@/src/theme/tokens";

const p = (n: number) => `${n}`.padStart(2, "0");

function fmt(ms: number): string {
  if (ms <= 0) return "00:00:00";
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${p(h)}:${p(m)}:${p(s)}`;
}

interface Props {
  until: number;
  size?: number;
  color?: string;
  weight?: "reg" | "med" | "semi" | "bold";
  prefix?: string;
}

/** Live HH:MM:SS countdown to an absolute unlock timestamp. */
export default function LockCountdown({ until, size, color = COLORS.error, weight = "bold", prefix = "" }: Props) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const iv = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(iv);
  }, []);
  return (
    <Mono size={size} color={color} weight={weight}>
      {prefix}{fmt(until - now)}
    </Mono>
  );
}
