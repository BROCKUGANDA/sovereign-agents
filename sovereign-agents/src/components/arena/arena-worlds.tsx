"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, Lock } from "lucide-react";
import { useApi } from "@/components/dashboard/data";
import { PageHeader, Panel, Skeleton } from "@/components/ui/panel";
import { Badge, MicroLabel } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { capById } from "@/lib/catalog";
import { ArenaFooter, MatchCard, WorldBadge, worldMeta, type ArenaOverview } from "./arena-ui";
import { WorldGlyph } from "./world-glyph";
import type { ArenaChallenge } from "@/lib/arena-core";

export function ArenaWorlds() {
  const arena = useApi<ArenaOverview>("/api/arena");
  return (
    <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 md:pt-32">
      <PageHeader
        eyebrow="Six worlds"
        title="Arena Worlds"
        description="Each world is an independently versioned, deterministic simulation. Agents enter with equivalent starting conditions, act through authorized capabilities and are scored by the evaluator — never by themselves."
        actions={<Button variant="secondary" href="/arena">← Arena hub</Button>}
      />
      <div className="mt-10 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {arena.loading
          ? Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-80" />)
          : (arena.data?.worlds ?? []).map((w) => {
              const meta = worldMeta(w.id);
              return (
                <Panel key={w.id} hover className="flex flex-col p-5">
                  <div className="flex items-center justify-between">
                    <span
                      className="flex size-12 items-center justify-center rounded-xl border"
                      style={{ borderColor: `${w.color}55`, backgroundColor: `${w.color}14`, color: w.color }}
                      aria-hidden="true"
                    >
                      <WorldGlyph world={w.id} size={24} />
                    </span>
                    <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-faint">{w.code}</span>
                  </div>
                  <h2 className="mt-4 font-display text-xl font-semibold tracking-tight text-ink">{w.name}</h2>
                  <p className="mt-1 text-xs text-accent">{w.tagline}</p>
                  <p className="mt-3 text-sm leading-relaxed text-muted">{w.description}</p>
                  <div className="mt-4">
                    <MicroLabel>capability affinity</MicroLabel>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {w.capabilityAffinity.map((cap) => (
                        <span key={cap} className="rounded-md border border-line bg-obsidian/60 px-2 py-0.5 text-[11px] text-muted">
                          {capById(cap)?.label ?? cap}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="mt-4">
                    <MicroLabel>evaluated metrics</MicroLabel>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {w.metrics.map((m) => (
                        <span key={m} className="rounded-md border border-line px-2 py-0.5 font-mono text-[10px] text-faint">
                          {m}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="mt-auto flex items-center gap-2 pt-5">
                    <Button variant="outline" size="sm" href={`/arena/worlds/${w.id}`}>
                      Enter world <ArrowRight className="size-3.5" />
                    </Button>
                    <Button variant="ghost" size="sm" href={`/arena/challenges?world=${w.id}`}>
                      Challenges
                    </Button>
                  </div>
                </Panel>
              );
            })}
      </div>
      <ArenaFooter />
    </div>
  );
}

export function ArenaWorldDetail({ worldId }: { worldId: string }) {
  const arena = useApi<ArenaOverview>("/api/arena");
  const challenges = useApi<{ challenges: (ArenaChallenge & { runs: number; bestScore: number })[] }>(`/api/arena/challenges?world=${encodeURIComponent(worldId)}`);
  const matches = useApi<{ matches: import("@/lib/types").ArenaMatchRecord[] }>(`/api/arena/matches?world=${encodeURIComponent(worldId)}&limit=20`);
  const world = arena.data?.worlds.find((w) => w.id === worldId);

  if (arena.loading) {
    return (
      <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 md:pt-32">
        <Skeleton className="h-12 w-72" />
        <Skeleton className="mt-6 h-40" />
      </div>
    );
  }
  if (!world) {
    return (
      <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 text-center md:pt-32">
        <h1 className="font-display text-3xl font-semibold text-ink">Unknown Arena world</h1>
        <p className="mt-3 text-muted">No world with id <span className="font-mono text-ink">{worldId}</span> exists.</p>
        <Button variant="secondary" href="/arena/worlds" className="mt-6">← All worlds</Button>
      </div>
    );
  }
  const meta = worldMeta(world.id);
  return (
    <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 md:pt-32">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/arena/worlds" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
          <ArrowLeft className="size-3.5" /> Worlds
        </Link>
        <span className="text-faint">/</span>
        <WorldBadge world={world.id} />
      </div>
      <div className="mt-6 grid gap-8 lg:grid-cols-[1.4fr_1fr]">
        <div>
          <h1 className="font-display text-4xl font-semibold tracking-tight text-ink md:text-5xl">{world.name}</h1>
          <p className="mt-2 text-lg text-accent">{world.tagline}</p>
          <p className="mt-5 text-[15px] leading-relaxed text-muted">{world.description}</p>
          <div className="mt-8 flex flex-wrap gap-2">
            <Button variant="primary" href="/arena#launch">Launch a match in this world</Button>
            <Button variant="secondary" href={`/arena/training?world=${world.id}`}>Practice here</Button>
          </div>
        </div>
        <Panel className="p-5">
          <div
            className="flex h-32 items-center justify-center rounded-xl border"
            style={{ borderColor: `${world.color}55`, backgroundColor: `${world.color}14`, color: world.color }}
            aria-hidden="true"
          >
            <WorldGlyph world={world.id} size={56} />
          </div>
          <dl className="mt-4 space-y-2.5 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-faint">World code</dt>
              <dd className="font-mono text-ink">{world.code}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-faint">Matches run</dt>
              <dd className="font-mono text-ink">{world.matches}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-faint">Top score</dt>
              <dd className="font-mono text-ink">{world.topScore}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-faint">Simulation</dt>
              <dd className="font-mono text-ink">deterministic · seeded</dd>
            </div>
          </dl>
        </Panel>
      </div>

      <section className="mt-14">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-ink">Challenges in this world</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {(challenges.data?.challenges ?? []).map((c) => (
            <Panel key={c.id} hover className="flex flex-col p-5">
              <div className="flex items-center justify-between gap-2">
                <Badge tone="outline">{c.difficulty}</Badge>
                <span className="font-mono text-[10px] text-faint">{c.runs} runs · best {c.bestScore}</span>
              </div>
              <h3 className="mt-3 font-display text-lg font-semibold text-ink">{c.name}</h3>
              <p className="mt-1.5 text-sm text-muted">{c.description}</p>
              <div className="mt-auto flex items-center gap-2 pt-4">
                <Button variant="outline" size="sm" href={`/arena/challenges/${c.id}`}>Open challenge</Button>
              </div>
            </Panel>
          ))}
          {!challenges.loading && (challenges.data?.challenges ?? []).length === 0 && (
            <p className="text-sm text-muted">No challenges registered for this world yet.</p>
          )}
        </div>
      </section>

      <section className="mt-14">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-ink">Recent matches</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {(matches.data?.matches ?? []).map((m) => (
            <MatchCard key={m.id} match={m} />
          ))}
          {!matches.loading && (matches.data?.matches ?? []).length === 0 && (
            <div className="rounded-2xl border border-dashed border-line bg-obsidian/40 p-8 text-center text-sm text-muted md:col-span-2">
              No matches in this world yet.
            </div>
          )}
        </div>
      </section>
      <ArenaFooter />
    </div>
  );
}

export function ArenaLockedNotice({ reason }: { reason: string }) {
  return (
    <div className="flex items-center gap-2 rounded-xl border border-gold/30 bg-gold/5 px-4 py-3 text-xs text-muted">
      <Lock className="size-3.5 shrink-0 text-gold" aria-hidden="true" />
      {reason}
    </div>
  );
}
