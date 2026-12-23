import type { Metadata } from "next";
import Link from "next/link";
import { Cookie, ShieldCheck } from "lucide-react";
import { Panel } from "@/components/ui/panel";

export const metadata: Metadata = {
  title: "Cookie Policy",
  description: "Which cookies and local storage keys Sovereign Agents uses, why, and how to control them.",
};

const STORAGE = [
  {
    name: "sa_session",
    kind: "Cookie",
    purpose: "Signed wallet session (HttpOnly, SameSite=Lax, 12-hour lifetime). Holds the connected wallet address and chain id — required to sign in.",
    duration: "12 hours",
    required: true,
  },
  {
    name: "sovereign-prefs",
    kind: "Local storage",
    purpose: "Theme, text size, contrast, motion preference, consent choice, favorites, watchlist, compare set, recently viewed, recent searches.",
    duration: "Until cleared",
    required: false,
  },
  {
    name: "sovereign-wallet",
    kind: "Local storage",
    purpose: "UI mirror of the connected wallet (address, chain id, provider) so the interface renders your state on reload.",
    duration: "Until cleared",
    required: false,
  },
  {
    name: "sa-devnet-address",
    kind: "Local storage",
    purpose: "Devnet only: which public test account to auto-reconnect on the local devnet chain.",
    duration: "Until cleared",
    required: false,
  },
  {
    name: "sovereign-announcements-dismissed",
    kind: "Local storage",
    purpose: "Which platform announcements you have dismissed.",
    duration: "Until cleared",
    required: false,
  },
  {
    name: "sovereign-draft",
    kind: "Local storage",
    purpose: "Identity Forge draft so work survives a browser refresh.",
    duration: "Until cleared",
    required: false,
  },
] as const;

export default function CookiePolicyPage() {
  return (
    <div className="mx-auto max-w-4xl px-6 pb-24 pt-28 md:pt-32">
      <div className="micro text-accent">Legal</div>
      <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight text-ink">
        Cookie <span className="text-spectrum">Policy</span>
      </h1>
      <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted">
        Sovereign Agents uses no advertising or analytics trackers. The only storage is the signed session cookie and
        local preferences kept in your own browser.
      </p>

      <Panel className="mt-10 p-6">
        <div className="flex items-center gap-3">
          <Cookie className="size-5 text-gold" aria-hidden="true" />
          <h2 className="font-display text-xl font-semibold text-ink">What we store</h2>
        </div>
        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className="border-b border-line">
                {["Name", "Type", "Purpose", "Duration", "Required"].map((h) => (
                  <th key={h} className="micro px-3 py-3 font-medium">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {STORAGE.map((s) => (
                <tr key={s.name} className="border-b border-line/60 align-top last:border-0">
                  <td className="px-3 py-3 font-mono text-[11px] text-cyanx">{s.name}</td>
                  <td className="px-3 py-3 text-xs text-muted">{s.kind}</td>
                  <td className="px-3 py-3 text-xs leading-relaxed text-muted">{s.purpose}</td>
                  <td className="px-3 py-3 text-xs text-muted">{s.duration}</td>
                  <td className="px-3 py-3 text-xs">{s.required ? <span className="text-accent">yes</span> : <span className="text-faint">no</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel className="mt-6 p-6">
        <div className="flex items-center gap-3">
          <ShieldCheck className="size-5 text-accent" aria-hidden="true" />
          <h2 className="font-display text-xl font-semibold text-ink">Your choices</h2>
        </div>
        <ul className="mt-4 space-y-2.5 text-sm leading-relaxed text-muted">
          <li>Declining the consent banner keeps only the strictly necessary session cookie and stops optional local preferences from being stored.</li>
          <li>Disconnecting your wallet clears the session cookie immediately; clearing site data removes all local preferences.</li>
          <li>No third-party cookies, pixels or cross-site trackers are loaded. Fonts are bundled and served from this origin.</li>
          <li>Theme, text size, contrast and motion preferences are applied locally and can be changed in <Link className="text-cyanx hover:underline" href="/dashboard/settings">Settings</Link>.</li>
        </ul>
      </Panel>

      <p className="mt-8 text-xs text-faint">
        See also the <Link href="/policies/privacy" className="text-cyanx hover:underline">Privacy notice</Link>.
      </p>
    </div>
  );
}
