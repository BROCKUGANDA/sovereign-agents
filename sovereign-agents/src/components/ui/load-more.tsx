"use client";

import { Plus, Loader2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Load-more button with optional infinite scroll (IntersectionObserver).
 * Announces loaded count to screen readers.
 */
export function LoadMore({
  onLoad,
  hasMore,
  pending,
  label = "Load more",
  auto = true,
  className,
}: {
  onLoad: () => void;
  hasMore: boolean;
  pending?: boolean;
  label?: string;
  auto?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [loadedAnnouncement, setLoadedAnnouncement] = useState("");

  const handle = useCallback(() => {
    if (hasMore && !pending) {
      onLoad();
      setLoadedAnnouncement("Loading more results");
    }
  }, [hasMore, pending, onLoad]);

  useEffect(() => {
    if (!auto || !ref.current || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) handle();
      },
      { rootMargin: "320px" }
    );
    io.observe(ref.current);
    return () => io.disconnect();
  }, [auto, handle]);

  if (!hasMore) return null;

  return (
    <div ref={ref} className={cn("flex justify-center pt-2", className)}>
      <span aria-live="polite" className="sr-only">{loadedAnnouncement}</span>
      <button
        type="button"
        onClick={handle}
        disabled={pending}
        className="inline-flex touch-target items-center gap-2 rounded-xl border border-line bg-raised/60 px-6 text-sm font-medium text-muted transition-all hover:border-accent/40 hover:text-ink disabled:opacity-50"
      >
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Plus className="size-4" aria-hidden="true" />}
        {label}
      </button>
    </div>
  );
}
