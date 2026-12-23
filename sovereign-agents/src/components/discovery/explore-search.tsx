"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Flame, Search } from "lucide-react";
import { usePrefs } from "@/stores/prefs";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/input";
import { Panel } from "@/components/ui/panel";

/* ── explore hero search — routes to /agents with a query ── */

/** curated trending terms — clicking one filters the agent index browser */
const TRENDING_SEARCHES = ["cartography", "warden", "oracle", "nomad", "diplomacy", "arbitration"];

export function ExploreSearch({ agentCount, creatorCount }: { agentCount: number; creatorCount: number }) {
  const router = useRouter();
  const pushSearch = usePrefs((s) => s.pushSearch);
  const [q, setQ] = useState("");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const term = q.trim();
    router.push(term ? `/agents?q=${encodeURIComponent(term)}` : "/agents");
  };

  /* a trending chip applies itself straight to the index browser */
  const runTrending = (term: string) => {
    pushSearch(term);
    router.push(`/agents?q=${encodeURIComponent(term)}`);
  };

  return (
    <Panel className="relative overflow-hidden p-1.5">
      <div className="grid-bg pointer-events-none absolute inset-0 opacity-40" />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/50 to-transparent" />
      <form onSubmit={submit} className="relative flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:gap-4 sm:px-5">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <Search className="size-5 shrink-0 text-faint" aria-hidden />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search agents, capabilities, creators…"
            aria-label="Search agents"
            className="h-11 min-w-0 flex-1 bg-transparent text-[15px] text-ink placeholder:text-faint focus:outline-none"
          />
          <span className="micro hidden shrink-0 !text-[9px] text-faint lg:inline">
            {agentCount} agents · {creatorCount} creators indexed
          </span>
        </div>
        <Button type="submit" variant="primary" size="md" trailing={<ArrowRight className="size-4" />}>
          Search the index
        </Button>
      </form>

      {/* trending searches — one tap pre-filters the browser */}
      <div className="relative flex flex-wrap items-center gap-2 border-t border-line px-4 py-3 sm:px-5">
        <span className="flex items-center gap-1.5 text-[11px] text-faint">
          <Flame className="size-3.5 text-gold" aria-hidden />
          <span className="micro !text-[9px]">trending</span>
        </span>
        {TRENDING_SEARCHES.map((term) => (
          <Chip key={term} onClick={() => runTrending(term)}>
            {term}
          </Chip>
        ))}
      </div>
    </Panel>
  );
}
