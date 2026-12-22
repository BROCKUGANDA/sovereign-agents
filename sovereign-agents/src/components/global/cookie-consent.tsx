"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Cookie } from "lucide-react";
import { usePrefs } from "@/stores/prefs";
import { useEffect, useState } from "react";

/** GDPR-style consent banner. Stored locally, never blocks the app. */
export function CookieConsent() {
  const consent = usePrefs((s) => s.consent);
  const setConsent = usePrefs((s) => s.setConsent);
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);
  if (!mounted || consent !== "unknown") return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: 60 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 40 }}
        role="region"
        aria-label="Cookie consent"
        className="fixed inset-x-3 bottom-[calc(var(--tabbar-h)+0.75rem)] z-[110] mx-auto max-w-2xl sm:inset-x-6"
      >
        <div className="glass flex flex-col gap-4 rounded-2xl p-4 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8)] sm:flex-row sm:items-center">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-line bg-raised/50 text-gold" aria-hidden="true">
            <Cookie className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-semibold text-ink">Local-only preferences</h2>
            <p className="mt-0.5 text-xs leading-relaxed text-muted">
              Sovereign Agents stores theme, watchlist and accessibility preferences in your browser only.
              No third-party trackers, no analytics beacons, nothing leaves this device.
            </p>
          </div>
          <div className="flex shrink-0 gap-2">
            <button
              onClick={() => setConsent("declined")}
              className="touch-target rounded-xl border border-line px-4 text-xs font-medium text-muted transition-colors hover:text-ink"
            >
              Decline
            </button>
            <button
              onClick={() => setConsent("accepted")}
              className="touch-target rounded-xl border border-accent/40 bg-accent/15 px-4 text-xs font-semibold text-accent transition-colors hover:bg-accent/25"
            >
              Accept
            </button>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
