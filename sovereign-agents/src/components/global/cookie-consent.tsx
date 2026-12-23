"use client";

import { Cookie } from "lucide-react";
import { usePrefs } from "@/stores/prefs";
import { useIsClient } from "@/lib/client-hooks";

/** GDPR-style consent banner. Stored locally, never blocks the app. */
export function CookieConsent() {
  const isClient = useIsClient();
  const consent = usePrefs((s) => s.consent);
  const setConsent = usePrefs((s) => s.setConsent);
  if (!isClient || consent !== "unknown") return null;

  return (
    <div
      role="region"
      aria-label="Cookie consent"
      className="fixed inset-x-3 bottom-[calc(var(--tabbar-h)+0.75rem)] z-[82] mx-auto max-w-2xl sm:inset-x-6"
    >
      <div className="glass flex flex-col gap-4 rounded-2xl p-4 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8)] sm:flex-row sm:items-center">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-line bg-raised/50 text-gold" aria-hidden="true">
          <Cookie className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold text-ink">Cookies &amp; local preferences</h2>
          <p className="mt-0.5 text-xs leading-relaxed text-muted">
            One required cookie keeps your wallet session signed in (HTTP-only, 12h). Optional local storage keeps theme,
            watchlist, favorites and accessibility preferences in this browser. No third-party trackers, no analytics
            beacons. <a href="/policies/cookies" className="text-cyanx underline-offset-2 hover:underline">Cookie policy</a>
            {" · "}
            <a href="/policies/privacy" className="text-cyanx underline-offset-2 hover:underline">Privacy notice</a>
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <button
            onClick={() => setConsent("declined")}
            className="touch-target rounded-xl border border-line px-4 text-xs font-medium text-muted transition-colors hover:text-ink"
          >
            Essential only
          </button>
          <button
            onClick={() => setConsent("accepted")}
            className="touch-target rounded-xl border border-accent/40 bg-accent/15 px-4 text-xs font-semibold text-accent transition-colors hover:bg-accent/25"
          >
            Accept preferences
          </button>
        </div>
      </div>
    </div>
  );
}
