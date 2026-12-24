"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { AgentCardData } from "@/components/ui/agent-card";
import { AgentCard } from "@/components/ui/agent-card";
import { cn } from "@/lib/utils";

export interface RailItem {
  agent: AgentCardData;
  creatorName?: string;
  priceEth?: number;
  listType?: "fixed" | "auction";
}

/* ── horizontally scrollable rail of agent cards with edge-aware controls ── */

export function AgentRail({ items, className }: { items: RailItem[]; className?: string }) {
  const scroller = useRef<HTMLDivElement>(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);

  const measure = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    setCanLeft(el.scrollLeft > 8);
    setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 8);
  }, []);

  useEffect(() => {
    measure();
    const el = scroller.current;
    if (!el) return;
    el.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      el.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, [measure]);

  const nudge = (dir: 1 | -1) => {
    const el = scroller.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.max(240, el.clientWidth * 0.72), behavior: "smooth" });
  };

  if (!items.length) return null;

  return (
    <div className={cn("group/rail relative", className)}>
      <div
        ref={scroller}
        className="hide-scrollbar -mx-1 flex snap-x snap-mandatory gap-4 overflow-x-auto px-1 pb-1"
      >
        {items.map((it) => (
          <div key={it.agent.id} className="cv-card w-[248px] shrink-0 snap-start sm:w-[272px]">
            <AgentCard
              agent={it.agent}
              creatorName={it.creatorName}
              priceEth={it.priceEth}
              listType={it.listType}
              className="h-full"
            />
          </div>
        ))}
      </div>

      <div className="pointer-events-none absolute -top-12 right-0 hidden items-center gap-1.5 md:flex">
        <button
          type="button"
          onClick={() => nudge(-1)}
          disabled={!canLeft}
          aria-label="Scroll rail left"
          className={cn(
            "pointer-events-auto flex size-9 items-center justify-center rounded-lg border transition-all",
            canLeft
              ? "border-line bg-obsidian/80 text-muted hover:border-accent/50 hover:text-accent"
              : "border-line/50 bg-obsidian/40 text-faint/50"
          )}
        >
          <ChevronLeft className="size-4" />
        </button>
        <button
          type="button"
          onClick={() => nudge(1)}
          disabled={!canRight}
          aria-label="Scroll rail right"
          className={cn(
            "pointer-events-auto flex size-9 items-center justify-center rounded-lg border transition-all",
            canRight
              ? "border-line bg-obsidian/80 text-muted hover:border-accent/50 hover:text-accent"
              : "border-line/50 bg-obsidian/40 text-faint/50"
          )}
        >
          <ChevronRight className="size-4" />
        </button>
      </div>
    </div>
  );
}
