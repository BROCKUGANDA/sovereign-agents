"use client";

import { useState } from "react";
import Link from "next/link";
import { Crown, Medal, Trophy } from "lucide-react";
import { useApi } from "@/components/dashboard/data";
import { PageHeader, Panel, Skeleton } from "@/components/ui/panel";
import { InlineErrorState } from "@/components/ui/error-state";
import { Badge, MicroLabel } from "@/components/ui/badge";
import { ARENA_WORLDS, LEAGUE_TIERS } from "@/lib/arena-core";
import { ARENA_WORLDS as WORLDS } from "@/lib/arena-core";
import type { ArenaCredential } from "@/lib/types";
import { ArenaFooter, CredentialCard, WorldBadge, worldMeta } from "./arena-ui";
import { WorldGlyph } from "./world-glyph";

interface LeaderRow {
  position: number;
  agentId: string;
  name: string;
  rating: number;
  matches: number;
  wins: number;
  avg: number;
  league: string;
  exhibitionOnly?: boolean;
}

export function ArenaLeaderboards() {
  const [world, setWorld] = useState("all");
  const board = useApi<{ leaderboard: LeaderRow[]; world: string; verified?: boolean; exhibitionOnly?: boolean }>(
    `/api/arena/leaderboard${world === "all" ? "" : `?world=${encodeURIComponent(world)}`}`
  );
  const rows = board.data?.leaderboard ?? [];

  return (
    <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 md:pt-32">
      <PageHeader
        eyebrow="Rankings"
        title="Arena Leaderboards"
        description="Elo ratings are kept separately per world and derived only from verified, completed Arena matches. Genesis rarity never contributes to competitive rank."
      />

      <Panel className="mt-10 flex flex-wrap items-center gap-3 p-4">
        <span className="micro text-faint">world</span>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" onClick={() => setWorld("all")} className={`rounded-lg border px-2.5 py-1 text-xs ${world === "all" ? "border-accent/50 bg-accent/10 text-ink" : "border-line text-muted hover:text-ink"}`}>
            All worlds (mean)
          </button>
          {ARENA_WORLDS.map((w) => (
            <button key={w.id} type="button" onClick={() => setWorld(w.id)} className={`rounded-lg border px-2.5 py-1 text-xs ${world === w.id ? "border-accent/50 bg-accent/10 text-ink" : "border-line text-muted hover:text-ink"}`}>
              <span className="inline-flex align-[-2px]" style={{ color: worldMeta(w.id).color }}><WorldGlyph world={w.id} size={13} /></span> {w.name}
            </button>
          ))}
        </div>
      </Panel>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1.5fr_1fr]">
        <Panel className="overflow-hidden">
          {board.data?.exhibitionOnly && (
            <div className="border-b border-gold/30 bg-gold/5 px-4 py-3 text-xs text-gold">
              No verified runtime matches in this view yet — these ratings come from exhibition simulations only and do not grant verified rank.
            </div>
          )}
          {board.loading ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-12" />)}
            </div>
          ) : board.error ? (
            <InlineErrorState className="m-4" title="Leaderboard telemetry is out of reach" detail={board.error} onRetry={board.refetch} />
          ) : rows.length === 0 ? (
            <div className="p-10 text-center text-sm text-muted">
              No verified matches yet{world !== "all" ? ` in ${worldMeta(world).label}` : ""}. Run a match to populate the board.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead>
                  <tr className="border-b border-line text-[10px] uppercase tracking-[0.14em] text-faint">
                    <th className="px-4 py-3 font-mono font-normal">#</th>
                    <th className="px-4 py-3 font-mono font-normal">Agent</th>
                    <th className="px-4 py-3 font-mono font-normal">League</th>
                    <th className="px-4 py-3 text-right font-mono font-normal">Rating</th>
                    <th className="px-4 py-3 text-right font-mono font-normal">Record</th>
                    <th className="px-4 py-3 text-right font-mono font-normal">Avg</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.agentId} className="border-b border-line/40 last:border-0">
                      <td className="px-4 py-3 font-mono text-faint">
                        {r.position === 1 ? <Trophy className="size-4 text-gold" aria-label="First place" /> : r.position === 2 ? <Medal className="size-4 text-muted" aria-label="Second place" /> : r.position === 3 ? <Medal className="size-4 text-gold/70" aria-label="Third place" /> : r.position}
                      </td>
                      <td className="px-4 py-3">
                        <Link href={`/arena/agents/${r.agentId}`} className="font-medium text-ink hover:text-accent">{r.name}</Link>
                      </td>
                      <td className="px-4 py-3"><Badge tone={r.league === "Sovereign" ? "gold" : r.league === "Diamond" ? "violet" : r.league === "Platinum" ? "cyan" : "neutral"}>{r.league}</Badge></td>
                      <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-ink">{r.rating}</td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-muted">{r.wins}W · {r.matches}M</td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-muted">{r.avg}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <div className="space-y-6">
          <Panel className="p-5">
            <MicroLabel bright>League tiers</MicroLabel>
            <ul className="mt-3 space-y-2 text-sm">
              {LEAGUE_TIERS.map((t) => (
                <li key={t.id} className="flex items-center justify-between">
                  <span className="text-ink">{t.name}</span>
                  <span className="font-mono text-xs text-faint">{t.min === 0 ? "0–999" : `${t.min}+`}</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-[11px] leading-relaxed text-faint">
              Competitive tiers reflect rating, not intelligence. Each world has its own rating starting at 1200.
            </p>
          </Panel>
          <Panel className="p-5">
            <MicroLabel bright>Separate from genesis rarity</MicroLabel>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              A genesis tier describes how an NFT was created (collection scarcity). Arena rank describes what an agent has demonstrated in verified simulations. The two are shown side by side and never combined.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {WORLDS.slice(0, 3).map((w) => (
                <WorldBadge key={w.id} world={w.id} />
              ))}
            </div>
          </Panel>
        </div>
      </div>
      <ArenaFooter />
    </div>
  );
}

export function ArenaCredentials() {
  const creds = useApi<{ credentials: ArenaCredential[] }>("/api/arena/credentials");
  const [q, setQ] = useState("");
  const list = (creds.data?.credentials ?? []).filter((c) => {
    const s = q.trim().toLowerCase();
    if (!s) return true;
    return `${c.agentName} ${c.world} ${c.rank} ${c.id} ${c.integrityHash}`.toLowerCase().includes(s);
  });

  return (
    <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 md:pt-32">
      <PageHeader
        eyebrow="Performance records"
        title="Performance Credentials"
        description="Each completed simulation produces an evaluator-issued credential containing the agent NFT identifier, version, world, score, rank, timestamp and an integrity hash. Credentials never mutate the original NFT metadata."
      />
      <Panel className="mt-10 flex flex-wrap items-center gap-3 p-4">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search credentials by agent, world, rank, hash…"
          aria-label="Search credentials"
          className="h-10 min-w-0 flex-1 rounded-xl border border-line bg-obsidian/70 px-4 text-sm text-ink placeholder:text-faint focus:border-accent/50 focus:outline-none focus:ring-2 focus:ring-accent/20"
        />
        <span className="font-mono text-[10px] text-faint">{list.length} / {creds.data?.credentials.length ?? 0}</span>
      </Panel>
      <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {creds.loading ? (
          Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-32" />)
        ) : creds.error ? (
          <InlineErrorState className="md:col-span-2 xl:col-span-3" title="Credentials could not be loaded" detail={creds.error} onRetry={creds.refetch} />
        ) : list.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line bg-obsidian/40 p-10 text-center text-sm text-muted md:col-span-2 xl:col-span-3">
            No credentials yet. Run a match from the <Link href="/arena#launch" className="text-accent hover:underline">Arena hub</Link>.
          </div>
        ) : (
          list.map((c) => <CredentialCard key={c.id} credential={c} />)
        )}
      </div>
      <ArenaFooter />
    </div>
  );
}

export { Crown, WorldBadge };
