"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

/** Lightweight scroll controls for a server-rendered horizontal rail. */
export function RailScrollControls({ railId }: { railId: string }) {
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);

  useEffect(() => {
    const el = document.getElementById(railId);
    if (!el) return;
    const measure = () => {
      setCanLeft(el.scrollLeft > 8);
      setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 8);
    };
    measure();
    el.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      el.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, [railId]);

  const nudge = (dir: 1 | -1) => {
    const el = document.getElementById(railId);
    if (!el) return;
    el.scrollBy({ left: dir * Math.max(240, el.clientWidth * 0.72), behavior: "smooth" });
  };

  return (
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
  );
}
