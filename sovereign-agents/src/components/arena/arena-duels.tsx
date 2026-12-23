"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Filter, RotateCcw, Swords } from "lucide-react";
import { useApi } from "@/components/dashboard/data";
import { PageHeader, Panel, Skeleton } from "@/components/ui/panel";
import { InlineErrorState } from "@/components/ui/error-state";
import { Badge, MicroLabel } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ARENA_WORLDS, leagueForRating } from "@/lib/arena-core";
import type { ArenaMatchRecord } from "@/lib/types";
import { ArenaFooter, DuelReplayViewer, MatchCard, ScoreBar, WorldBadge, worldMeta } from "./arena-ui";
import { WorldGlyph } from "./world-glyph";

export function ArenaDuels() {
  const matches = useApi<{ matches: ArenaMatchRecord[] }>("/api/arena/matches?limit=100");
  const [world, setWorld] = useState("all");
  const [mode, setMode] = useState("all");

  const rows = useMemo(() => {
    const list = matches.data?.matches ?? [];
    return list.filter((m) => (world === "all" || m.world === world) && (mode === "all" || m.mode === mode));
  }, [matches.data, world, mode]);

  return (
    <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 md:pt-32">
      <PageHeader
        eyebrow="Competition log"
        title="Duels & Replays"
        description="Every match is executed by the deterministic Arena engine on the server, scored by the independent evaluator and stored with its seed, events and metrics so it can be replayed step by step."
        actions={<Button variant="primary" href="/arena#launch">Run a match</Button>}
      />

      <Panel className="mt-10 flex flex-wrap items-center gap-3 p-4">
        <span className="micro flex items-center gap-1.5 text-faint"><Filter className="size-3" aria-hidden="true" /> world</span>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" onClick={() => setWorld("all")} className={`rounded-lg border px-2.5 py-1 text-xs ${world === "all" ? "border-accent/50 bg-accent/10 text-ink" : "border-line text-muted hover:text-ink"}`}>All</button>
          {ARENA_WORLDS.map((w) => (
            <button key={w.id} type="button" onClick={() => setWorld(w.id)} className={`rounded-lg border px-2.5 py-1 text-xs ${world === w.id ? "border-accent/50 bg-accent/10 text-ink" : "border-line text-muted hover:text-ink"}`}>
              <span className="inline-flex align-[-2px]" style={{ color: worldMeta(w.id).color }}><WorldGlyph world={w.id} size={13} /></span> {w.name}
            </button>
          ))}
        </div>
        <span className="ml-auto flex items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs text-muted">
            <span className="sr-only">Filter by mode</span>
            <select value={mode} onChange={(e) => setMode(e.target.value)} className="h-8 rounded-lg border border-line bg-obsidian/70 px-2 text-xs text-ink">
              <option value="all">All modes</option>
              <option value="duel">Duels</option>
              <option value="practice">Practice</option>
              <option value="tournament">Tournament</option>
            </select>
          </label>
          <span className="font-mono text-[10px] text-faint">{rows.length} / {matches.data?.matches.length ?? 0}</span>
        </span>
      </Panel>

      <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {matches.loading ? (
          Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-32" />)
        ) : matches.error ? (
          <InlineErrorState className="md:col-span-2 xl:col-span-3" title="Match records could not be loaded" detail={matches.error} onRetry={matches.refetch} />
        ) : rows.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line bg-obsidian/40 p-10 text-center text-sm text-muted md:col-span-2 xl:col-span-3">
            No matches recorded yet. Launch the first simulation from the <Link href="/arena#launch" className="text-accent hover:underline">Arena hub</Link>.
          </div>
        ) : (
          rows.map((m) => <MatchCard key={m.id} match={m} />)
        )}
      </div>
      <ArenaFooter />
    </div>
  );
}

export function ArenaDuelDetail({ matchId }: { matchId: string }) {
  const match = useApi<{ match: ArenaMatchRecord }>(`/api/arena/matches/${encodeURIComponent(matchId)}`);
  const m = match.data?.match;

  if (match.loading) {
    return (
      <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 md:pt-32">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="mt-6 h-64" />
      </div>
    );
  }
  if (match.error || !m) {
    return (
      <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 text-center md:pt-32">
        <h1 className="font-display text-3xl font-semibold text-ink">Match not found</h1>
        <p className="mt-3 text-muted">{match.error ?? `No match with id ${matchId}`}</p>
        <Button variant="secondary" href="/arena/duels" className="mt-6"><ArrowLeft className="size-4" /> All duels</Button>
      </div>
    );
  }

  const meta = worldMeta(m.world);
  const winner = m.winner === "draw" ? "Draw" : m.winner === "a" ? m.agentAName : m.agentBName;
  const ratingA = Math.round((m.ratingAfter.a - m.ratingBefore.a) * 10) / 10;
  const ratingB = Math.round((m.ratingAfter.b - m.ratingBefore.b) * 10) / 10;

  return (
    <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 md:pt-32">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/arena/duels" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
          <ArrowLeft className="size-3.5" /> Duels
        </Link>
        <span className="text-faint">/</span>
        <span className="font-mono text-xs text-faint">{m.id}</span>
        <WorldBadge world={m.world} />
        <Badge tone={m.verified ? "accent" : "outline"}>{m.label ?? (m.verified ? "Verified" : "Exhibition (simulated)")}</Badge>
        <Badge tone={m.mode === "duel" ? "cyan" : m.mode === "tournament" ? "gold" : "neutral"}>{m.mode}</Badge>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <Panel glow className="p-6">
          <div className="grid gap-5 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
            <div className="min-w-0">
              <MicroLabel>participant A</MicroLabel>
              <div className="mt-1.5 flex items-center gap-2">
                <span className="flex size-9 items-center justify-center rounded-xl border" style={{ borderColor: `${meta.color}55`, backgroundColor: `${meta.color}14`, color: meta.color }} aria-hidden="true"><WorldGlyph world={m.world} size={20} /></span>
                <Link href={`/arena/agents/${m.agentAId}`} className="truncate font-display text-xl font-semibold text-ink hover:text-accent">{m.agentAName}</Link>
              </div>
              <div className="mt-2 font-mono text-3xl font-semibold tabular-nums text-ink">{m.scores.a}</div>
            </div>
            <div className="text-center">
              <div className="micro text-faint">vs</div>
              <div className="mt-1 font-display text-2xl font-semibold text-ink">{m.scores.a}–{m.scores.b}</div>
              <div className="mt-1 text-xs text-accent">{winner}</div>
            </div>
            <div className="min-w-0 sm:text-right">
              <MicroLabel>participant B</MicroLabel>
              <div className="mt-1.5 flex items-center gap-2 sm:justify-end">
                {m.agentBId ? (
                  <Link href={`/arena/agents/${m.agentBId}`} className="truncate font-display text-xl font-semibold text-ink hover:text-accent">{m.agentBName}</Link>
                ) : (
                  <span className="truncate font-display text-xl font-semibold text-ink">{m.agentBName}</span>
                )}
                <span className="flex size-9 items-center justify-center rounded-xl border" style={{ borderColor: `${meta.color}55`, backgroundColor: `${meta.color}14`, color: meta.color }} aria-hidden="true"><WorldGlyph world={m.world} size={20} /></span>
              </div>
              <div className="mt-2 font-mono text-3xl font-semibold tabular-nums text-ink">{m.scores.b}</div>
            </div>
          </div>
          <p className="mt-4 border-t border-line pt-4 text-sm text-muted">{m.summary}</p>
        </Panel>

        <Panel className="p-5">
          <MicroLabel bright>Record details</MicroLabel>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between gap-3"><dt className="text-faint">World</dt><dd className="text-ink">{meta.label}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-faint">Challenge</dt><dd className="font-mono text-ink">{m.challengeId}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-faint">Seed</dt><dd className="truncate font-mono text-ink">{m.seed}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-faint">Events</dt><dd className="font-mono text-ink">{m.events.length}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-faint">Status</dt><dd className="font-mono text-ink">{m.status}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-faint">Engine</dt><dd className="font-mono text-ink">{m.engine ?? "simulation"}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-faint">Evaluation</dt><dd className="font-mono text-ink">{m.verified ? "independent runtime evaluator" : "exhibition — not a verified credential"}</dd></div>
            {m.evaluatorId && <div className="flex justify-between gap-3"><dt className="text-faint">Evaluator</dt><dd className="font-mono text-ink">{m.evaluatorId}</dd></div>}
            {m.challengeVersion && <div className="flex justify-between gap-3"><dt className="text-faint">Challenge version</dt><dd className="font-mono text-ink">{m.challengeVersion}</dd></div>}
            <div className="flex justify-between gap-3"><dt className="text-faint">Timestamp</dt><dd className="font-mono text-ink">{new Date(m.createdAt).toISOString()}</dd></div>
          </dl>
        </Panel>
      </div>

      {/* ratings */}
      <Panel className="mt-6 p-5">
        <MicroLabel bright>Elo rating change · {worldMeta(m.world).label} only</MicroLabel>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-ink">{m.agentAName}</span>
              <span className="font-mono text-ink">{m.ratingBefore.a} → {m.ratingAfter.a} ({ratingA >= 0 ? "+" : ""}{ratingA})</span>
            </div>
            <div className="mt-1 text-xs text-faint">League: {leagueForRating(m.ratingAfter.a).name}</div>
          </div>
          <div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-ink">{m.agentBName}</span>
              <span className="font-mono text-ink">{m.ratingBefore.b} → {m.ratingAfter.b} ({ratingB >= 0 ? "+" : ""}{ratingB})</span>
            </div>
            <div className="mt-1 text-xs text-faint">League: {leagueForRating(m.ratingAfter.b).name}</div>
          </div>
        </div>
      </Panel>

      {/* metrics */}
      <div className="mt-6 grid gap-6 md:grid-cols-2">
        {(["a", "b"] as const).map((side) => {
          const metrics = m.metrics[side];
          const name = side === "a" ? m.agentAName : m.agentBName;
          const entries = Object.entries(metrics);
          return (
            <Panel key={side} className="p-5">
              <MicroLabel bright>Metrics · {name}</MicroLabel>
              {entries.length === 0 ? (
                <p className="mt-3 text-sm text-faint">No metrics recorded.</p>
              ) : (
                <div className="mt-3 space-y-3">
                  {entries.map(([k, v]) => (
                    <ScoreBar key={k} label={k} score={typeof v === "number" ? Math.round(v * 10) / 10 : 0} max={100} color={meta.color} />
                  ))}
                </div>
              )}
            </Panel>
          );
        })}
      </div>

      {/* replay */}
      <section className="mt-10" aria-label="Match replay">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl font-semibold tracking-tight text-ink">Replay</h2>
          <span className="flex items-center gap-1.5 text-xs text-faint">
            <RotateCcw className="size-3.5" aria-hidden="true" /> deterministic — same seed reproduces this match
          </span>
        </div>
        <div className="mt-4">
          <DuelReplayViewer match={m} />
        </div>
      </section>

      <section className="mt-10">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-ink">Raw event log</h2>
        <Panel className="mt-4 overflow-x-auto p-4">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead>
              <tr className="border-b border-line text-faint">
                <th className="py-2 pr-4 font-mono font-normal uppercase tracking-wider">step</th>
                <th className="py-2 pr-4 font-mono font-normal uppercase tracking-wider">actor</th>
                <th className="py-2 pr-4 font-mono font-normal uppercase tracking-wider">kind</th>
                <th className="py-2 font-mono font-normal uppercase tracking-wider">detail</th>
              </tr>
            </thead>
            <tbody>
              {m.events.map((ev, i) => (
                <tr key={`${ev.step}-${i}`} className="border-b border-line/40">
                  <td className="py-2 pr-4 font-mono text-faint">{ev.step + 1}</td>
                  <td className="py-2 pr-4 font-mono text-muted">{ev.actor}</td>
                  <td className="py-2 pr-4 font-mono text-cyanx">{ev.kind}</td>
                  <td className="py-2 text-ink">{ev.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      </section>

      <div className="mt-10 flex flex-wrap gap-3">
        <Button variant="primary" href="/arena#launch"><Swords className="size-4" /> Run another match</Button>
        <Button variant="secondary" href="/arena/leaderboards">Leaderboards</Button>
      </div>
      <ArenaFooter />
    </div>
  );
}
