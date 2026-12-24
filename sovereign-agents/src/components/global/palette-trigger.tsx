"use client";

import { Search } from "lucide-react";
import { useUi } from "@/stores/ui";
import { cn } from "@/lib/utils";

/** Lightweight navbar trigger for the lazily loaded command palette. */
export function PaletteTrigger({ className }: { className?: string }) {
  const setOpen = useUi((s) => s.setPaletteOpen);
  const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  return (
    <button
      type="button"
      onClick={() => setOpen(true)}
      aria-label="Open command palette (search)"
      className={cn(
        "flex h-10 items-center gap-2 rounded-xl border border-line bg-raised/40 px-3 text-muted transition-all hover:border-accent/40 hover:text-ink",
        className
      )}
    >
      <Search className="size-4" aria-hidden="true" />
      <span className="hidden text-[13px] min-[1536px]:inline">Search…</span>
      <kbd className="hidden rounded-md border border-line bg-raised/60 px-1.5 py-0.5 font-mono text-[10px] text-muted min-[1536px]:block">
        {isMac ? "⌘K" : "Ctrl K"}
      </kbd>
    </button>
  );
}
