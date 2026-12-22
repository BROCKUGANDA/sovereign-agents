"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { useApi } from "@/components/dashboard/data";
import { PageHeader, Panel, Skeleton, EmptyState } from "@/components/ui/panel";
import { ActivityRow } from "@/components/ui/agent-card";
import { Chip, Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import type { ActivityEvent, Agent } from "@/lib/types";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "mint", label: "Mints" },
  { id: "sale", label: "Sales" },
  { id: "list", label: "Lists" },
  { id: "offer", label: "Offers" },
  { id: "transfer", label: "Transfers" },
  { id: "deploy", label: "Deploys" },
  { id: "license", label: "Licenses" },
];

/* relative date windows — id maps to a millisecond cutoff (0 = all time) */
const RANGES = [
  { id: "24h", label: "Last 24 hours", ms: 24 * 3_600_000 },
  { id: "7d", label: "Last 7 days", ms: 7 * 86_400_000 },
  { id: "30d", label: "Last 30 days", ms: 30 * 86_400_000 },
  { id: "all", label: "All time", ms: 0 },
];

const PAGE = 15;

export function ActivityFeed() {
  const activity = useApi<{ activity: ActivityEvent[] }>("/api/activity?limit=100");
  const agents = useApi<{ agents: Agent[] }>("/api/agents");

  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  /* range + its absolute cutoff, captured when the user picks a window —
     keeps Date.now() out of the render path */
  const [rangeState, setRangeState] = useState<{ id: string; since: number }>({ id: "all", since: 0 });
  const [visible, setVisible] = useState(PAGE);

  const applyRange = (id: string) => {
    const r = RANGES.find((x) => x.id === id);
    setRangeState({ id, since: r && r.ms > 0 ? Date.now() - r.ms : 0 });
    setVisible(PAGE);
  };

  const nameMap = useMemo(
    () => new Map((agents.data?.agents ?? []).map((a) => [a.id, a.name])),
    [agents.data]
  );

  const filtered = useMemo(() => {
    let list = activity.data?.activity ?? [];
    if (filter !== "all") list = list.filter((e) => e.type === filter);
    if (rangeState.since > 0) {
      list = list.filter((e) => new Date(e.at).getTime() >= rangeState.since);
    }
    const q = query.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (e) =>
          (e.agentId ? (nameMap.get(e.agentId) ?? "").toLowerCase().includes(q) : false) ||
          e.actor.toLowerCase().includes(q) ||
          (e.detail ?? "").toLowerCase().includes(q)
      );
    }
    return list;
  }, [activity.data, filter, query, rangeState, nameMap]);

  const shown = filtered.slice(0, visible);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Network pulse"
        title="Activity"
        description="Every mint, sale, listing, offer, transfer, deployment and license across the Sovereign network — filterable and searchable."
      />

      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <Chip key={f.id} active={filter === f.id} onClick={() => { setFilter(f.id); setVisible(PAGE); }}>
              {f.label}
            </Chip>
          ))}
        </div>
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative w-full sm:w-60">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-faint" />
            <input
              value={query}
              onChange={(e) => { setQuery(e.target.value); setVisible(PAGE); }}
              placeholder="Search agent, actor or detail…"
              aria-label="Search activity"
              className="h-11 w-full rounded-xl border border-line bg-obsidian/70 pl-10 pr-4 text-sm text-ink placeholder:text-faint transition-colors focus:border-accent/50 focus:outline-none focus:ring-2 focus:ring-accent/20"
            />
          </div>
          <div className="w-full sm:w-44">
            <Select
              value={rangeState.id}
              onChange={(e) => applyRange(e.target.value)}
              aria-label="Filter activity by time range"
            >
              {RANGES.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </div>

      <Panel className="p-2">
        {activity.loading && !activity.data ? (
          <div className="space-y-2 p-2">
            {Array.from({ length: 8 }, (_, i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : shown.length > 0 ? (
          <div>
            {shown.map((event) => (
              <ActivityRow key={event.id} event={event} agentName={event.agentId ? nameMap.get(event.agentId) : undefined} />
            ))}
          </div>
        ) : (
          <EmptyState
            title="No matching events"
            description="Try a different type filter, widen the time range, or clear the search to see the full network feed."
          />
        )}
      </Panel>

      {filtered.length > visible && (
        <div className="flex justify-center">
          <Button variant="secondary" onClick={() => setVisible((v) => v + PAGE)}>
            Load more — {filtered.length - visible} remaining
          </Button>
        </div>
      )}

      {!activity.loading && (
        <p className="text-center font-mono text-[10px] uppercase tracking-[0.14em] text-faint">
          showing {shown.length} of {filtered.length} events
        </p>
      )}
    </div>
  );
}
