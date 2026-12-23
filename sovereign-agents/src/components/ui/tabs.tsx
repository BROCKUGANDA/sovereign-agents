"use client";

import { motion } from "framer-motion";
import { useId, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * WAI-ARIA tabs pattern: roving tabindex, arrow/Home/End keys,
 * aria-selected + aria-controls wiring.
 */
export function Tabs({
  tabs,
  children,
  className,
  initial = 0,
  label = "Section tabs",
}: {
  tabs: { id: string; label: string; count?: number }[];
  children: (active: string) => ReactNode;
  className?: string;
  initial?: number;
  label?: string;
}) {
  const [active, setActive] = useState(tabs[initial]?.id ?? tabs[0]?.id);
  const baseId = useId();

  const move = (dir: 1 | -1) => {
    const i = tabs.findIndex((t) => t.id === active);
    const next = tabs[(i + dir + tabs.length) % tabs.length];
    setActive(next.id);
  };

  return (
    <div className={className}>
      <div
        role="tablist"
        aria-label={label}
        className="flex flex-wrap gap-1 rounded-xl border border-line bg-obsidian/60 p-1"
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") { e.preventDefault(); move(1); }
          if (e.key === "ArrowLeft") { e.preventDefault(); move(-1); }
          if (e.key === "Home") { e.preventDefault(); setActive(tabs[0].id); }
          if (e.key === "End") { e.preventDefault(); setActive(tabs[tabs.length - 1].id); }
        }}
      >
        {tabs.map((t) => {
          const selected = active === t.id;
          return (
            <button
              key={t.id}
              role="tab"
              id={`${baseId}-tab-${t.id}`}
              aria-selected={selected}
              aria-controls={`${baseId}-panel-${t.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActive(t.id)}
              className={cn(
                "relative touch-target rounded-lg px-4 py-2 text-[13px] font-medium transition-colors",
                selected ? "text-ink" : "text-muted hover:text-ink"
              )}
            >
              {selected && (
                <motion.span
                  layoutId={`${baseId}-tab-pill`}
                  className="absolute inset-0 rounded-lg border border-accent/30 bg-accent/10"
                  transition={{ type: "spring", stiffness: 400, damping: 32 }}
                />
              )}
              <span className="relative flex items-center gap-2">
                {t.label}
                {t.count !== undefined && (
                  <span className="rounded-full bg-raised px-1.5 py-0.5 font-mono text-[10px] text-muted">{t.count}</span>
                )}
              </span>
            </button>
          );
        })}
      </div>
      <div
        role="tabpanel"
        id={`${baseId}-panel-${active}`}
        aria-labelledby={`${baseId}-tab-${active}`}
        tabIndex={0}
        className="mt-6 focus-visible:outline-offset-4"
      >
        {children(active)}
      </div>
    </div>
  );
}

export function Stepper({
  steps,
  current,
  className,
}: {
  steps: { id: string; label: string; hint?: string }[];
  current: number;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-1 overflow-x-auto hide-scrollbar", className)} aria-label={`Step ${current + 1} of ${steps.length}`}>
      {steps.map((s, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <div key={s.id} className="flex shrink-0 items-center gap-1">
            {i > 0 && (
              <div className={cn("h-px w-8 md:w-14", done ? "bg-accent/60" : "bg-line")} aria-hidden="true" />
            )}
            <div
              aria-current={active ? "step" : undefined}
              className={cn(
                "flex items-center gap-2.5 rounded-full border px-3.5 py-2 transition-all duration-300",
                active
                  ? "border-accent/50 bg-accent/10 shadow-[0_0_24px_-8px_rgba(46,230,168,0.6)]"
                  : done
                    ? "border-accent/25 bg-accent/5"
                    : "border-line bg-obsidian/50"
              )}
            >
              <span
                className={cn(
                  "flex size-5 items-center justify-center rounded-full font-mono text-[10px]",
                  active ? "bg-accent text-void" : done ? "bg-accent/25 text-accent" : "bg-raised text-faint"
                )}
                aria-hidden="true"
              >
                {done ? "✓" : i + 1}
              </span>
              <span className={cn("text-xs font-medium", active ? "text-ink" : done ? "text-muted" : "text-faint")}>
                {s.label}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
