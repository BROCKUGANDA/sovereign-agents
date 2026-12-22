"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { Compass, GitCompare, X } from "lucide-react";
import type { Agent, Creator } from "@/lib/types";
import { capById } from "@/lib/catalog";
import { usePrefs } from "@/stores/prefs";
import { Button } from "@/components/ui/button";
import { Badge, StatusPill } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Panel } from "@/components/ui/panel";
import { SkeletonRows } from "@/components/ui/skeleton";
import { EthPrice } from "@/components/ui/address";
import { AgentPortrait } from "@/components/ui/portrait";
import { cn } from "@/lib/utils";

/* ── comparison bench ────────────────────────────────────
   Reads the persisted usePrefs().compare bench (max 4 agent
   ids, filled by the compare toggles on index cards) and
   renders a side-by-side attribute table. Server passes the
   full agent + creator pools; the client filters to the bench. */

const emptySubscribe = () => () => {};
function useMounted() {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

const STAT_ROWS: { key: keyof Agent["stats"]; label: string }[] = [
  { key: "autonomy", label: "Autonomy" },
  { key: "reasoning", label: "Reasoning" },
  { key: "creativity", label: "Creativity" },
  { key: "interaction", label: "Interaction" },
  { key: "reliability", label: "Reliability" },
];

export function CompareView({ agents, creators }: { agents: Agent[]; creators: Creator[] }) {
  const mounted = useMounted();
  const compare = usePrefs((s) => s.compare);
  const toggleCompare = usePrefs((s) => s.toggleCompare);
  const clearCompare = usePrefs((s) => s.clearCompare);

  const creatorById = new Map(creators.map((c) => [c.id, c]));

  /* hydrate the bench after mount so SSR and first paint match */
  const selected: Agent[] = mounted
    ? compare
        .map((id) => agents.find((a) => a.id === id))
        .filter((a): a is Agent => !!a)
    : [];

  if (!mounted) {
    return (
      <Panel className="p-6" aria-busy="true">
        <div className="micro mb-5 text-faint">loading comparison bench…</div>
        <SkeletonRows count={4} />
      </Panel>
    );
  }

  if (selected.length === 0) {
    return (
      <EmptyState
        icon={<GitCompare className="size-7" />}
        title="The comparison bench is empty"
        body="Add up to four agents from the index — hit the compare icon on any card — and line them up side by side: stats, capabilities, pricing and runtime."
        action={
          <Button href="/explore" variant="primary" icon={<Compass className="size-4" />}>
            Explore agents
          </Button>
        }
      />
    );
  }

  /* best-in-row highlighting only makes sense with a contest */
  const contest = selected.length > 1;
  const bestOf = (values: number[]) => Math.max(...values);

  /* border-separate tables only paint cell borders — row rules go on the cells */
  const cell = "border-l border-t border-line p-3 align-top";

  return (
    <div className="space-y-4">
      {/* bench toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <Badge tone={selected.length > 1 ? "accent" : "neutral"} dot={selected.length > 1}>
            {selected.length} of 4 slots
          </Badge>
          <span className="text-xs text-faint">
            {contest
              ? "the best value in every stat row glows"
              : "add a second agent to start the contest"}
          </span>
        </div>
        <Button variant="ghost" size="sm" icon={<X className="size-3.5" />} onClick={clearCompare}>
          Clear comparison
        </Button>
      </div>

      {/* comparison table — scrolls horizontally on small screens */}
      <Panel className="overflow-hidden p-0">
        <div className="scroll-region" tabIndex={0} role="region" aria-label="Agent comparison table">
          <table className="w-full min-w-[680px] border-separate border-spacing-0 text-left text-sm">
            <caption className="sr-only">
              Side-by-side comparison of {selected.length} sovereign agents across stats, capabilities, pricing and runtime
            </caption>
            <thead>
              <tr>
                <th scope="col" className="w-36 p-4 align-bottom">
                  <span className="micro !text-[9px] text-faint">attribute</span>
                </th>
                {selected.map((a) => (
                  <th scope="col" key={a.id} className="min-w-[180px] border-l border-line p-4 align-top">
                    <div className="flex flex-col items-center gap-2.5 text-center">
                      <div className="size-16 overflow-hidden rounded-xl border border-line bg-void/60">
                        <AgentPortrait form={a.form} seed={a.id} className="size-full" />
                      </div>
                      <Link
                        href={`/agents/${a.id}`}
                        className="font-display text-[15px] font-semibold tracking-tight text-ink transition-colors hover:text-accent"
                      >
                        {a.name}
                      </Link>
                      <button
                        type="button"
                        onClick={() => toggleCompare(a.id)}
                        className="inline-flex touch-target items-center gap-1 rounded-lg text-[11px] text-faint transition-colors hover:text-danger"
                        aria-label={`Remove ${a.name} from comparison`}
                      >
                        <X className="size-3.5" aria-hidden />
                        Remove
                      </button>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <CompareRow label="Tagline">
                {selected.map((a) => (
                  <td key={a.id} className={cell}>
                    <p className="max-w-[220px] text-xs leading-relaxed text-muted">{a.tagline}</p>
                  </td>
                ))}
              </CompareRow>

              <CompareRow label="Creator">
                {selected.map((a) => (
                  <td key={a.id} className={cell}>
                    <span className="text-xs text-ink">{creatorById.get(a.creatorId)?.name ?? "unknown"}</span>
                  </td>
                ))}
              </CompareRow>

              <CompareRow label="Rarity">
                {selected.map((a) => (
                  <td key={a.id} className={cell}>
                    <StatusPill status={a.rarity} />
                  </td>
                ))}
              </CompareRow>

              {STAT_ROWS.map(({ key, label }) => {
                const best = contest ? bestOf(selected.map((a) => a.stats[key])) : null;
                return (
                  <CompareRow key={key} label={label}>
                    {selected.map((a) => {
                      const v = a.stats[key];
                      const isBest = best !== null && v === best;
                      return (
                        <td key={a.id} className={cn(cell, isBest && "bg-accent/5")}>
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 w-20 overflow-hidden rounded-full bg-raised" aria-hidden>
                              <div
                                className={cn("h-full rounded-full", isBest ? "bg-spectrum" : "bg-accent/70")}
                                style={{ width: `${Math.round(v)}%` }}
                              />
                            </div>
                            <span className={cn("font-mono text-xs", isBest ? "text-accent" : "text-muted")}>{v}</span>
                            {isBest && <span className="micro !text-[8px] text-accent">best</span>}
                          </div>
                        </td>
                      );
                    })}
                  </CompareRow>
                );
              })}

              <CompareRow label="Capabilities">
                {selected.map((a) => (
                  <td key={a.id} className={cell}>
                    <div className="flex max-w-[220px] flex-wrap gap-1">
                      {a.capabilities.map((c) => (
                        <Badge key={c} tone="outline">
                          {capById(c)?.short ?? c}
                        </Badge>
                      ))}
                    </div>
                  </td>
                ))}
              </CompareRow>

              <CompareRow label="Last sale">
                {selected.map((a) => (
                  <td key={a.id} className={cell}>
                    <EthPrice eth={a.lastSaleEth} size="sm" usd />
                  </td>
                ))}
              </CompareRow>

              <CompareRow label="Availability">
                {selected.map((a) => (
                  <td key={a.id} className={cell}>
                    <span className="text-xs text-muted">{a.availability}</span>
                  </td>
                ))}
              </CompareRow>

              <CompareRow label="Runtime model">
                {selected.map((a) => (
                  <td key={a.id} className={cell}>
                    <span className="font-mono text-[11px] text-muted">
                      {a.runtime.provider === "unbound" ? "unbound — identity only" : a.runtime.model}
                    </span>
                  </td>
                ))}
              </CompareRow>
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

function CompareRow({ label, children }: { label: string; children: ReactNode[] }) {
  return (
    <tr>
      <th scope="row" className="border-t border-line p-3 align-top">
        <span className="micro !text-[9px] text-faint">{label}</span>
      </th>
      {children}
    </tr>
  );
}
