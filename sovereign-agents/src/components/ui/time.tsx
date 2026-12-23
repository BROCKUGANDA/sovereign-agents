"use client";

import { useEffect, useState } from "react";
import { timeAgo } from "@/lib/format";

/**
 * SSR-safe relative time: never reads the clock during server render,
 * so pages stay prerenderable. Label appears after hydration and
 * refreshes every 30 seconds.
 */
export function TimeAgo({ at, className }: { at: string | number | Date; className?: string }) {
  const [label, setLabel] = useState<string>("—");
  useEffect(() => {
    const update = () => setLabel(timeAgo(at));
    update();
    const t = setInterval(update, 30_000);
    return () => clearInterval(t);
  }, [at]);
  return (
    <span suppressHydrationWarning className={className}>
      {label}
    </span>
  );
}
