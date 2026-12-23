"use client";

import { useEffect, useState } from "react";
import { timeAgo, timeUntil } from "@/lib/format";

/**
 * SSR-safe relative time: never reads the clock during server render,
 * so pages stay prerenderable. Label appears after hydration and
 * refreshes every 30 seconds.
 */
export function TimeAgo({ at, className }: { at: string | number | Date; className?: string }) {
  const [label, setLabel] = useState<string>("—");
  useEffect(() => {
    const update = () => setLabel(timeAgo(at));
    const t0 = setTimeout(update, 0);
    const t = setInterval(update, 30_000);
    return () => {
      clearTimeout(t0);
      clearInterval(t);
    };
  }, [at]);
  return (
    <span suppressHydrationWarning className={className}>
      {label}
    </span>
  );
}

/**
 * SSR-safe "time until" label (e.g. `ends in 2h 15m`). Renders a placeholder
 * until mounted so server HTML and the first client render always match.
 */
export function TimeUntil({
  at,
  prefix = "",
  ended = "ended",
  className,
}: {
  at: string | number | Date;
  prefix?: string;
  ended?: string;
  className?: string;
}) {
  const [label, setLabel] = useState<string>("—");
  useEffect(() => {
    const update = () => {
      const remaining = new Date(at).getTime() - Date.now();
      setLabel(remaining <= 0 ? ended : `${prefix}${timeUntil(at)}`);
    };
    const t0 = setTimeout(update, 0);
    const t = setInterval(update, 30_000);
    return () => {
      clearTimeout(t0);
      clearInterval(t);
    };
  }, [at, prefix, ended]);
  return (
    <span suppressHydrationWarning className={className}>
      {label}
    </span>
  );
}
