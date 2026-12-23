"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

/* ── ticking countdown, shared across marketplace surfaces ── */

/**
 * Milliseconds until `iso`, or `null` before the clock has been read on the
 * client. Starting as `null` keeps server-rendered markup and the first
 * client render identical (no hydration mismatch across clocks/timezones).
 */
export function useCountdownMs(iso?: string): number | null {
  const [remaining, setRemaining] = useState<number | null>(null);
  useEffect(() => {
    if (!iso) return;
    const target = new Date(iso).getTime();
    const tick = () => setRemaining(Math.max(0, target - Date.now()));
    const t0 = setTimeout(tick, 0);
    const t = setInterval(tick, 1000);
    return () => {
      clearTimeout(t0);
      clearInterval(t);
    };
  }, [iso]);
  /* undefined iso ⇒ 0 once mounted; null only until the clock has been read */
  return remaining;
}

export function formatCountdown(ms: number, withSeconds = true): string {
  if (ms <= 0) return "ended";
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return withSeconds ? `${h}h ${m}m ${String(sec).padStart(2, "0")}s` : `${h}h ${m}m`;
  if (m > 0) return withSeconds ? `${m}m ${String(sec).padStart(2, "0")}s` : `${m}m`;
  return `${sec}s`;
}

/* ── structured parts (days / hours / minutes / seconds) ── */

export interface CountdownParts {
  d: number;
  h: number;
  m: number;
  s: number;
}

export function countdownParts(ms: number): CountdownParts {
  const total = Math.max(0, Math.floor(ms / 1000));
  return {
    d: Math.floor(total / 86400),
    h: Math.floor((total % 86400) / 3600),
    m: Math.floor((total % 3600) / 60),
    s: total % 60,
  };
}

const pad2 = (n: number) => String(n).padStart(2, "0");

/** Compact segmented label, e.g. `2d 04h 12m 09s` — leading zero units dropped. */
function visibleLabel(ms: number, withSeconds: boolean): string {
  if (ms <= 0) return "ended";
  const { d, h, m, s } = countdownParts(ms);
  const seg: string[] = [];
  if (d > 0) seg.push(`${d}d`);
  if (d > 0 || h > 0) seg.push(`${pad2(h)}h`);
  if (d > 0 || h > 0 || m > 0) seg.push(`${pad2(m)}m`);
  if (withSeconds) seg.push(`${pad2(s)}s`);
  return seg.join(" ") || "0m";
}

const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"}`;

/** Screen-reader sentence, e.g. `Time remaining: 2 days, 4 hours, 12 minutes, 9 seconds`. */
function ariaLabelFor(ms: number): string {
  if (ms <= 0) return "Countdown ended";
  const { d, h, m, s } = countdownParts(ms);
  return `Time remaining: ${plural(d, "day")}, ${plural(h, "hour")}, ${plural(m, "minute")}, ${plural(s, "second")}`;
}

/** Flash threshold — final 10 minutes of a live countdown. */
const URGENT_MS = 10 * 60_000;

export function Countdown({
  iso,
  className,
  withSeconds = true,
}: {
  iso?: string;
  className?: string;
  withSeconds?: boolean;
}) {
  const ms = useCountdownMs(iso);
  if (!iso) return null;
  if (ms === null) {
    return (
      <span className={cn("font-mono tabular-nums tracking-tight text-faint", className)} aria-label="Time remaining">
        …
      </span>
    );
  }
  const ended = ms <= 0;
  const urgent = !ended && ms <= URGENT_MS;
  return (
    <span
      suppressHydrationWarning
      role="timer"
      aria-live="off"
      aria-label={ariaLabelFor(ms)}
      className={cn(
        "font-mono tabular-nums tracking-tight",
        className,
        urgent && "text-gold animate-pulse-glow",
        ended && "text-faint"
      )}
    >
      {visibleLabel(ms, withSeconds)}
    </span>
  );
}
