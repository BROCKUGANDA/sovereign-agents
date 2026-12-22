"use client";

import { CAPABILITIES, capById } from "@/lib/catalog";
import { CapIcon } from "./cap-icon";
import { cn } from "@/lib/utils";

/* ── capability matrix tiles with lucide icons + hover state ── */

export function CapabilitiesGrid({ ids, className }: { ids: string[]; className?: string }) {
  const known = ids.map((id) => capById(id)).filter((c): c is NonNullable<typeof c> => !!c);
  if (!known.length) return null;
  return (
    <div className={cn("grid grid-cols-2 gap-2.5 sm:grid-cols-3", className)}>
      {known.map((c) => (
        <div
          key={c.id}
          className="group flex items-center gap-3 rounded-xl border border-line bg-obsidian/50 p-3.5 transition-all duration-300 hover:border-accent/40 hover:bg-raised/40"
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-line bg-void/60 text-muted transition-colors duration-300 group-hover:border-accent/50 group-hover:text-accent">
            <CapIcon id={c.id} className="size-5" />
          </span>
          <div className="min-w-0">
            <div className="truncate text-sm font-medium text-ink">{c.short}</div>
            <div className="mt-0.5 truncate text-[11px] leading-tight text-faint">
              {CAPABILITIES.find((x) => x.id === c.id)?.label ?? c.label}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
