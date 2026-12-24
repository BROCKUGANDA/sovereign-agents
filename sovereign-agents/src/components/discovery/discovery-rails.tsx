import Link from "next/link";
import { AgentRail, type RailItem } from "./agent-rail";

/* Server-rendered discovery rails: the active rail is chosen via a lightweight
   query param so the heavy card/portrait markup never enters the client bundle. */

export type RailKey = "featured" | "trending" | "recent";

const TABS: { id: RailKey; label: string }[] = [
  { id: "featured", label: "Featured" },
  { id: "trending", label: "Trending" },
  { id: "recent", label: "Recently minted" },
];

export function DiscoveryRails({
  featured,
  trending,
  recent,
  active = "featured",
}: {
  featured: RailItem[];
  trending: RailItem[];
  recent: RailItem[];
  active?: RailKey;
}) {
  const items = active === "trending" ? trending : active === "recent" ? recent : featured;
  const counts: Record<RailKey, number> = {
    featured: featured.length,
    trending: trending.length,
    recent: recent.length,
  };

  return (
    <div>
      <nav
        aria-label="Agent discovery rails"
        className="flex flex-wrap gap-1 rounded-xl border border-line bg-obsidian/60 p-1"
      >
        {TABS.map((t) => {
          const selected = active === t.id;
          return (
            <Link
              key={t.id}
              prefetch={false}
              scroll={false}
              href={t.id === "featured" ? "/explore" : `/explore?rail=${t.id}`}
              aria-current={selected ? "page" : undefined}
              className={
                "relative touch-target rounded-lg px-4 py-2 text-[13px] font-medium transition-colors " +
                (selected ? "border border-accent/30 bg-accent/10 text-ink" : "text-muted hover:text-ink")
              }
            >
              <span className="relative flex items-center gap-2">
                {t.label}
                <span className="rounded-full bg-raised px-1.5 py-0.5 font-mono text-[10px] text-muted">{counts[t.id]}</span>
              </span>
            </Link>
          );
        })}
      </nav>
      <div className="mt-6">
        <AgentRail items={items} railId={`rail-${active}`} />
      </div>
    </div>
  );
}
