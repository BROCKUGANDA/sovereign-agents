"use client";

import { Tabs } from "@/components/ui/tabs";
import { AgentRail, type RailItem } from "./agent-rail";

/* ── tabbed discovery rails: featured / trending / recently minted ── */

export function DiscoveryRails({
  featured,
  trending,
  recent,
}: {
  featured: RailItem[];
  trending: RailItem[];
  recent: RailItem[];
}) {
  return (
    <Tabs
      tabs={[
        { id: "featured", label: "Featured", count: featured.length },
        { id: "trending", label: "Trending", count: trending.length },
        { id: "recent", label: "Recently minted", count: recent.length },
      ]}
    >
      {(active) =>
        active === "featured" ? (
          <AgentRail items={featured} />
        ) : active === "trending" ? (
          <AgentRail items={trending} />
        ) : (
          <AgentRail items={recent} />
        )
      }
    </Tabs>
  );
}
