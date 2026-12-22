"use client";

import { Bookmark, BookmarkCheck } from "lucide-react";
import { usePrefs } from "@/stores/prefs";
import { cn } from "@/lib/utils";

/* ── watchlist toggle for listings (persisted client pref, gold accent) ── */

export function WatchButton({
  listingId,
  agentName,
  labeled = false,
  className,
}: {
  listingId: string;
  agentName?: string;
  /** show the Watching/Watch text label next to the icon (detail pages) */
  labeled?: boolean;
  className?: string;
}) {
  const watchlist = usePrefs((s) => s.watchlist);
  const toggleWatch = usePrefs((s) => s.toggleWatch);
  const watched = watchlist.includes(listingId);
  const name = agentName ?? "this listing";
  const label = watched ? "Watching" : "Watch";

  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggleWatch(listingId);
      }}
      aria-pressed={watched}
      aria-label={`${watched ? "Stop watching" : "Watch"} ${name} listing`}
      title={watched ? `Watching ${name} — activate to remove from watchlist` : `Add ${name} to watchlist`}
      className={cn(
        "touch-target inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border font-medium tracking-tight transition-all duration-200 active:scale-[0.96]",
        labeled ? "h-10 px-4 text-sm" : "size-10",
        watched
          ? "border-gold/60 bg-gold/15 text-gold"
          : "border-line bg-raised/60 text-muted hover:border-gold/50 hover:text-gold",
        className
      )}
    >
      {watched ? (
        <BookmarkCheck className={labeled ? "size-4" : "size-[18px]"} aria-hidden="true" />
      ) : (
        <Bookmark className={labeled ? "size-4" : "size-[18px]"} aria-hidden="true" />
      )}
      {labeled && <span>{label}</span>}
    </button>
  );
}
