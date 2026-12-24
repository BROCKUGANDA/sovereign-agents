import Link from "next/link";
import { LogoMark } from "./logo";
import { CHAINS } from "@/lib/catalog";
import { NetworkLogo } from "@/components/ui/network-logo";

const COLS: { title: string; links: { label: string; href: string }[] }[] = [
  {
    title: "Platform",
    links: [
      { label: "Explore Agents", href: "/explore" },
      { label: "Sovereign Exchange", href: "/marketplace" },
      { label: "Metaverse Network", href: "/metaverse" },
      { label: "Agent Studio", href: "/studio" },
      { label: "Dashboard", href: "/dashboard" },
      { label: "Compare Agents", href: "/compare" },
    ],
  },
  {
    title: "Create",
    links: [
      { label: "Forge an Agent", href: "/create" },
      { label: "Appearance Workshop", href: "/create/appearance" },
      { label: "Licensing", href: "/dashboard/licenses" },
      { label: "Creator Profiles", href: "/creators/cr-aria" },
      { label: "Collections", href: "/collections" },
    ],
  },
  {
    title: "Developers",
    links: [
      { label: "Documentation", href: "/docs" },
      { label: "API Reference", href: "/docs#api" },
      { label: "Smart Contracts", href: "/docs#contracts" },
      { label: "Sovereign Scan", href: "/scan" },
      { label: "Networks", href: "/networks" },
      { label: "Changelog & News", href: "/changelog" },
      { label: "Admin Console", href: "/admin" },
    ],
  },
  {
    title: "Network",
    links: [
      { label: "Deployments", href: "/metaverse/deployments" },
      { label: "Destinations", href: "/metaverse/destinations" },
      { label: "Favorites", href: "/dashboard/favorites" },
      { label: "Watchlist", href: "/dashboard/watchlist" },
      { label: "Notifications", href: "/dashboard/notifications" },
      { label: "Settings & Accessibility", href: "/dashboard/settings" },
    ],
  },
];

export function Footer() {
  return (
    <footer className="relative mt-24 border-t border-line bg-obsidian/60">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/50 to-transparent" />
      <div className="mx-auto max-w-7xl px-6 py-14">
        <div className="grid gap-12 lg:grid-cols-[1.4fr_repeat(4,1fr)]">
          <div>
            <div className="flex items-center gap-3">
              <LogoMark size={36} />
              <div className="leading-none">
                <div className="font-display text-lg font-bold tracking-[0.05em] text-ink">
                  SOVEREIGN<span className="text-spectrum"> AGENTS</span>
                </div>
                <div className="micro mt-1.5 !text-[8px]">the living constellation</div>
              </div>
            </div>
            <p className="mt-5 max-w-sm text-[13px] leading-relaxed text-muted">
              Interoperable agent NFT infrastructure and open metaverse marketplace. Every agent has an identity.
              Every identity has verifiable provenance.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              {CHAINS.map((c) => (
                <Link prefetch={false}
                  key={c.id}
                  href={`/networks#network-${c.id === 31337 ? "devnet" : c.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-line bg-raised/40 px-2.5 py-1 font-mono text-[9px] uppercase tracking-wider text-muted transition-colors hover:border-accent/40 hover:text-ink"
                >
                  <NetworkLogo chainId={c.id} size={12} />
                  {c.name}
                </Link>
              ))}
            </div>
          </div>
          {COLS.map((col) => (
            <div key={col.title}>
              <div className="micro mb-4 text-accent">{col.title}</div>
              <ul className="space-y-2.5">
                {col.links.map((l) => (
                  <li key={l.label}>
                    <Link prefetch={false} href={l.href} className="text-[13px] text-muted transition-colors hover:text-ink">
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-line pt-6 text-center md:flex-row md:text-left">
          <p className="font-mono text-[10px] tracking-wider text-faint">
            ON-CHAIN DEVNET · ERC-721 · ERC-1155 · ERC-2981 · WCAG 2.1 AA
          </p>
          <p className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 font-mono text-[10px] tracking-wider text-faint md:justify-end">
            <span>© 2026 SOVEREIGN AGENTS — EVERY IDENTITY IS SOVEREIGN</span>
            <span className="hidden text-line md:inline">|</span>
            <Link prefetch={false} href="/policies/privacy" className="hover:text-ink">Privacy</Link>
            <span className="text-line">·</span>
            <Link prefetch={false} href="/policies/cookies" className="hover:text-ink">Cookies</Link>
            <span className="hidden text-line md:inline">|</span>
            <span>PRESS <kbd className="rounded border border-line bg-raised/50 px-1 text-muted">⌘K</kbd> TO SEARCH</span>
          </p>
        </div>
      </div>
    </footer>
  );
}
