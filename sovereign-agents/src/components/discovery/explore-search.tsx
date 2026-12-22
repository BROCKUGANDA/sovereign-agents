"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";
import { cn } from "@/lib/utils";

/* ── explore hero search — routes to /agents with a query ── */

export function ExploreSearch({ agentCount, creatorCount }: { agentCount: number; creatorCount: number }) {
  const router = useRouter();
  const [q, setQ] = useState("");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const term = q.trim();
    router.push(term ? `/agents?q=${encodeURIComponent(term)}` : "/agents");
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
            className={cn(
              "h-11 min-w-0 flex-1 bg-transparent text-[15px] text-ink",
              "placeholder:text-faint focus:outline-none"
            )}
          />
          <span className="micro hidden shrink-0 !text-[9px] text-faint lg:inline">
            {agentCount} agents · {creatorCount} creators indexed
          </span>
        </div>
        <Button type="submit" variant="primary" size="md" trailing={<ArrowRight className="size-4" />}>
          Search the index
        </Button>
      </form>
    </Panel>
  );
}
