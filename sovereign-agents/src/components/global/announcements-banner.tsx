"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { Megaphone, ChevronRight, X } from "lucide-react";
import { useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";
import type { Announcement } from "@/lib/types";

const DISMISS_KEY = "sovereign-announcements-dismissed";
const DISMISS_EVENT = "sovereign:announcements-dismissed";

function subscribeDismiss(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(DISMISS_EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(DISMISS_EVENT, cb);
  };
}

function readDismissed(): string {
  try {
    return localStorage.getItem(DISMISS_KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

/**
 * Public announcement ticker — displays active broadcasts from the admin
 * console (GET /api/announcements). Dismissals persist in localStorage.
 */
export function AnnouncementsBanner() {
  const [items, setItems] = useState<Announcement[]>([]);
  const dismissedRaw = useSyncExternalStore(subscribeDismiss, readDismissed, () => "[]");

  useEffect(() => {
    let cancelled = false;
    fetch("/api/announcements")
      .then((r) => (r.ok ? r.json() : { announcements: [] }))
      .then((d) => {
        if (!cancelled) setItems(d.announcements ?? []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  let dismissed: string[] = [];
  try {
    dismissed = JSON.parse(dismissedRaw);
  } catch {
    /* fresh */
  }

  const dismiss = (id: string) => {
    const next = [...dismissed, id].slice(-20);
    try {
      localStorage.setItem(DISMISS_KEY, JSON.stringify(next));
    } catch {
      /* storage unavailable */
    }
    window.dispatchEvent(new Event(DISMISS_EVENT));
  };

  const visible = items.filter((a) => !dismissed.includes(a.id));
  if (visible.length === 0) return null;

  return (
    <section aria-label="Platform announcements" className="mx-auto max-w-7xl px-6 pt-24">
      <div className="space-y-2.5">
        <AnimatePresence>
          {visible.slice(0, 3).map((a) => (
            <motion.div
              key={a.id}
              layout
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, height: 0, marginBottom: 0 }}
              className={cn(
                "flex items-start gap-3 rounded-xl border px-4 py-3",
                a.kind === "success" && "border-accent/35 bg-accent/8",
                a.kind === "info" && "border-cyanx/30 bg-cyanx/8",
                a.kind === "warning" && "border-gold/35 bg-gold/8"
              )}
            >
              <span
                className={cn(
                  "mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg",
                  a.kind === "success" && "bg-accent/15 text-accent",
                  a.kind === "info" && "bg-cyanx/15 text-cyanx",
                  a.kind === "warning" && "bg-gold/15 text-gold"
                )}
                aria-hidden="true"
              >
                <Megaphone className="size-3.5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-semibold text-ink">{a.title}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted">{a.body}</p>
                {a.cta && (
                  <Link
                    href={a.cta.href}
                    className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
                  >
                    {a.cta.label}
                    <ChevronRight className="size-3" aria-hidden="true" />
                  </Link>
                )}
              </div>
              <button
                onClick={() => dismiss(a.id)}
                aria-label={`Dismiss announcement: ${a.title}`}
                className="touch-target flex size-7 shrink-0 items-center justify-center rounded-lg text-faint transition-colors hover:bg-raised/60 hover:text-ink"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </section>
  );
}
