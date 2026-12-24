"use client";

import { useEffect, useState } from "react";
import { Cookie } from "lucide-react";
import { usePrefs } from "@/stores/prefs";

/**
 * GDPR-style consent banner. Stored locally, never blocks the app.
 * Mounted only after hydration + idle so it never competes with the hero's
 * first paint / LCP and returning users don't flash the banner before their
 * stored preference is rehydrated.
 */
export function CookieConsent() {
  const consent = usePrefs((s) => s.consent);
  const setConsent = usePrefs((s) => s.setConsent);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const w = window as typeof window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    const mount = () => setReady(true);
    let idleId: number | undefined;
    let timeoutId: number | undefined;
    if (w.requestIdleCallback) idleId = w.requestIdleCallback(mount, { timeout: 1200 });
    else timeoutId = window.setTimeout(mount, 500);
    return () => {
      if (idleId !== undefined) w.cancelIdleCallback?.(idleId);
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
    };
  }, []);

  if (!ready || consent !== "unknown") return null;

  return (
    <div
      role="region"
      aria-label="Cookie consent"
      className="fixed inset-x-3 bottom-[calc(var(--tabbar-h)+0.75rem)] z-[82] mx-auto max-w-2xl sm:inset-x-6"
    >
      <div className="glass flex flex-col gap-3 rounded-2xl p-3.5 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8)] sm:flex-row sm:items-center">
        <span className="hidden size-9 shrink-0 items-center justify-center rounded-xl border border-line bg-raised/50 text-gold sm:flex" aria-hidden="true">
          <Cookie className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[13px] font-semibold text-ink">Cookies &amp; local preferences</h2>
          <p className="mt-0.5 text-[11px] leading-snug text-muted">
            Required cookie keeps wallet sessions signed in. Optional storage keeps preferences. No third-party
            trackers. <a href="/policies/cookies" className="text-cyanx underline-offset-2 hover:underline">Cookies</a>
            {" · "}
            <a href="/policies/privacy" className="text-cyanx underline-offset-2 hover:underline">Privacy</a>
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <button
            onClick={() => setConsent("declined")}
            className="touch-target rounded-xl border border-line px-3.5 text-xs font-medium text-muted transition-colors hover:text-ink"
          >
            Essential only
          </button>
          <button
            onClick={() => setConsent("accepted")}
            className="touch-target rounded-xl border border-accent/40 bg-accent/15 px-3.5 text-xs font-semibold text-accent transition-colors hover:bg-accent/25"
          >
            Accept preferences
          </button>
        </div>
      </div>
    </div>
  );
}
