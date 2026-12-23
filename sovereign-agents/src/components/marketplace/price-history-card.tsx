"use client";

import { useEffect, useMemo, useState } from "react";
import { LineChart } from "lucide-react";
import { Panel } from "@/components/ui/panel";
import { Skeleton } from "@/components/ui/skeleton";
import { AreaChart } from "@/components/ui/area-chart";
import { formatEth } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { PricePoint } from "@/lib/types";

/* ── price history: seeded AreaChart with a 7/30/90-day range toggle ── */

type Range = "7d" | "30d" | "90d";
const RANGES: { id: Range; days: number }[] = [
  { id: "7d", days: 7 },
  { id: "30d", days: 30 },
  { id: "90d", days: 90 },
];

export function PriceHistoryCard({
  points,
  agentName,
  className,
}: {
  points: PricePoint[];
  agentName?: string;
  className?: string;
}) {
  const [range, setRange] = useState<Range>("90d");
  /* clock is only read after mount — keeps the render SSR/prerender-safe */
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const start = () => setNow(Date.now());
    const t0 = setTimeout(start, 0);
    return () => clearTimeout(t0);
  }, []);

  const days = RANGES.find((r) => r.id === range)?.days ?? 90;
  const data = useMemo(() => {
    if (now === null) return [];
    const cutoff = now - days * 86_400_000;
    return points
      .filter((p) => p.t >= cutoff)
      .map((p) => ({ t: p.t, v: p.priceEth }));
  }, [points, days, now]);

  const latest = data.length ? data[data.length - 1].v : null;

  return (
    <Panel className={cn("p-6", className)}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <LineChart className="size-4 text-accent" aria-hidden="true" />
          <span className="micro micro-bright">Price history</span>
        </div>
        <div className="flex items-center gap-1.5" role="group" aria-label="Price history range">
          {RANGES.map((r) => (
            <button
              key={r.id}
              type="button"
              aria-pressed={range === r.id}
              onClick={() => setRange(r.id)}
              className={cn(
                "rounded-full border px-3 py-1 text-[11px] font-medium transition-colors",
                range === r.id
                  ? "border-accent/60 bg-accent/15 text-accent"
                  : "border-line bg-raised/40 text-muted hover:border-line hover:text-ink"
              )}
            >
              {r.id}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4">
        {now === null ? (
          <Skeleton className="h-[188px] w-full" />
        ) : data.length >= 2 ? (
          <AreaChart
            data={data}
            height={188}
            color="var(--color-accent)"
            formatValue={(v) => `${formatEth(v)} ETH`}
            ariaLabel={`Price history for ${agentName ?? "this listing"} over the last ${range}, currently ${formatEth(latest ?? 0)} ETH`}
          />
        ) : (
          <p className="flex h-[188px] items-center justify-center px-6 text-center text-xs text-faint">
            Not enough recorded price movement in this range — try a wider window.
          </p>
        )}
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-line pt-3 font-mono text-[10px] uppercase tracking-[0.16em] text-faint">
        <span>{data.length} points · {range} window</span>
        <span>recorded listing prices</span>
      </div>
    </Panel>
  );
}
