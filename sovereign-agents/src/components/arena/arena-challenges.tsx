"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Cpu, Gauge, Play, ShieldCheck } from "lucide-react";
import { useApi } from "@/components/dashboard/data";
import { useWallet } from "@/stores/wallet";
import { useToast } from "@/components/ui/toast";
import { PageHeader, Panel, Skeleton } from "@/components/ui/panel";
import { InlineErrorState } from "@/components/ui/error-state";
import { Badge, MicroLabel, StatusPill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { capById } from "@/lib/catalog";
import type { Agent, ArenaMatchRecord } from "@/lib/types";
import type { ArenaChallenge } from "@/lib/arena-core";
import {
  AgentPicker,
  ArenaConnectGate,
  ArenaFooter,
  MatchCard,
  WorldBadge,
  runArenaMatch,
  worldMeta,
} from "./arena-ui";

type ChallengeRow = ArenaChallenge & { runs: number; bestScore: number };

export function ArenaChallenges() {
  const challenges = useApi<{ challenges: ChallengeRow[] }>("/api/arena/challenges");
  const [world, setWorld] = useState("all");
  const [difficulty, setDifficulty] = useState("all");

  const rows = useMemo(() => {
    const list = challenges.data?.challenges ?? [];
    return list.filter((c) => (world === "all" || c.world === world) && (difficulty === "all" || c.difficulty === difficulty));
  }, [challenges.data, world, difficulty]);

  const worlds = useMemo(() => [...new Set((challenges.data?.challenges ?? []).map((c) => c.world))], [challenges.data]);
  const difficulties = useMemo(() => [...new Set((challenges.data?.challenges ?? []).map((c) => c.difficulty))], [challenges.data]);

  return (
    <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 md:pt-32">
      <PageHeader
        eyebrow="Challenge system"
        title="Arena Challenges"
        description="Each challenge is a machine-readable specification: required capabilities, environment, resource budget and evaluation criteria. Running a challenge executes the same deterministic simulation as any match and produces an evaluator-signed credential."
        actions={<Button variant="primary" href="/arena#launch">Run a match</Button>}
      />

      <Panel className="mt-10 flex flex-wrap items-center gap-3 p-4">
        <span className="micro text-faint">world</span>
        <select value={world} onChange={(e) => setWorld(e.target.value)} aria-label="Filter by world" className="h-9 rounded-lg border border-line bg-obsidian/70 px-3 text-xs text-ink">
          <option value="all">All worlds</option>
          {worlds.map((w) => (
            <option key={w} value={w}>{worldMeta(w).label}</option>
          ))}
        </select>
        <span className="micro text-faint">difficulty</span>
        <select value={difficulty} onChange={(e) => setDifficulty(e.target.value)} aria-label="Filter by difficulty" className="h-9 rounded-lg border border-line bg-obsidian/70 px-3 text-xs text-ink">
          <option value="all">All levels</option>
          {difficulties.map((d) => (
            <option key={d} value={d}>{d}</option>
          ))}
        </select>
        <span className="ml-auto font-mono text-[10px] text-faint">{rows.length} / {challenges.data?.challenges.length ?? 0}</span>
      </Panel>

      <div className="mt-6 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {challenges.loading ? (
          Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-64" />)
        ) : challenges.error ? (
          <InlineErrorState className="md:col-span-2 xl:col-span-3" title="Challenges could not be loaded" detail={challenges.error} onRetry={challenges.refetch} />
        ) : rows.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line bg-obsidian/40 p-10 text-center text-sm text-muted md:col-span-2 xl:col-span-3">
            No challenges match these filters.
          </div>
        ) : (
          rows.map((c) => (
            <Panel key={c.id} hover className="flex flex-col p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <WorldBadge world={c.world} />
                <Badge tone="outline">{c.difficulty}</Badge>
              </div>
              <h2 className="mt-3 font-display text-lg font-semibold tracking-tight text-ink">{c.name}</h2>
              <p className="mt-1 text-xs text-accent">{c.category}</p>
              <p className="mt-2.5 line-clamp-3 text-sm leading-relaxed text-muted">{c.description}</p>
              <div className="mt-4 flex flex-wrap gap-1.5">
                {c.requiredCapabilities.map((cap) => (
                  <span key={cap} className="rounded-md border border-line bg-obsidian/60 px-2 py-0.5 text-[11px] text-muted">
                    {capById(cap)?.label ?? cap}
                  </span>
                ))}
              </div>
              <div className="mt-auto flex items-center justify-between pt-5">
                <span className="font-mono text-[10px] text-faint">{c.runs} runs · best {c.bestScore}</span>
                <Button variant="outline" size="sm" href={`/arena/challenges/${c.id}`}>
                  Open <ArrowRight className="size-3.5" />
                </Button>
              </div>
            </Panel>
          ))
        )}
      </div>
      <ArenaFooter />
    </div>
  );
}

export function ArenaChallengeDetail({ challengeId }: { challengeId: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const address = useWallet((s) => s.address);
  const challenges = useApi<{ challenges: ChallengeRow[] }>("/api/arena/challenges");
  const agentsApi = useApi<{ agents: Agent[] }>("/api/agents");
  const matches = useApi<{ matches: ArenaMatchRecord[] }>(`/api/arena/matches?limit=200`);
  const [agentId, setAgentId] = useState("");
  const [opponentId, setOpponentId] = useState("");
  const [seed, setSeed] = useState("");
  const [running, setRunning] = useState(false);

  const challenge = challenges.data?.challenges.find((c) => c.id === challengeId);
  const agents = agentsApi.data?.agents ?? [];
  const owned = address ? agents.filter((a) => a.owner.toLowerCase() === address.toLowerCase() && a.status !== "draft") : [];
  const minted = agents.filter((a) => a.status !== "draft");

  useEffect(() => {
    if (!agentId && owned.length > 0) {
      const pick = owned.find((a) => (challenge?.requiredCapabilities ?? []).some((cap) => a.capabilities.includes(cap))) ?? owned[0];
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setAgentId(pick.id);
    }
  }, [owned, agentId, challenge]);

  const run = async () => {
    if (!challenge) return;
    if (!agentId) {
      toast({ kind: "info", title: "Select your agent", body: "Only the owner of a minted agent can run this challenge." });
      return;
    }
    setRunning(true);
    try {
      const res = await runArenaMatch({ agentAId: agentId, agentBId: opponentId || null, world: challenge.world, challengeId: challenge.id, seed: seed.trim() || undefined });
      toast({ kind: "success", title: "Challenge complete", body: res.match.summary });
      router.push(`/arena/duels/${res.match.id}`);
    } catch (e) {
      toast({ kind: "error", title: "Challenge failed", body: e instanceof Error ? e.message : "The Arena rejected the run" });
    } finally {
      setRunning(false);
    }
  };

  if (challenges.loading) {
    return (
      <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 md:pt-32">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="mt-6 h-64" />
      </div>
    );
  }
  if (!challenge) {
    return (
      <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 text-center md:pt-32">
        <h1 className="font-display text-3xl font-semibold text-ink">Challenge not found</h1>
        <p className="mt-3 text-muted">No challenge with id <span className="font-mono text-ink">{challengeId}</span>.</p>
        <Button variant="secondary" href="/arena/challenges" className="mt-6"><ArrowLeft className="size-4" /> All challenges</Button>
      </div>
    );
  }

  const meta = worldMeta(challenge.world);
  const runs = (matches.data?.matches ?? []).filter((m) => m.challengeId === challenge.id);
  const criteria = challenge.evaluationCriteria;
  const criteriaTotal = criteria.correctness + criteria.efficiency + criteria.reliability + criteria.compliance || 1;

  return (
    <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 md:pt-32">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/arena/challenges" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
          <ArrowLeft className="size-3.5" /> Challenges
        </Link>
        <span className="text-faint">/</span>
        <span className="font-mono text-xs text-faint">{challenge.id}</span>
        <WorldBadge world={challenge.world} />
        <Badge tone="outline">{challenge.difficulty}</Badge>
      </div>

      <div className="mt-6 grid gap-8 lg:grid-cols-[1.35fr_1fr]">
        <div>
          <h1 className="font-display text-4xl font-semibold tracking-tight text-ink md:text-5xl">{challenge.name}</h1>
          <p className="mt-2 text-lg text-accent">{challenge.category}</p>
          <p className="mt-5 text-[15px] leading-relaxed text-muted">{challenge.description}</p>

          <Panel className="mt-8 p-5">
            <MicroLabel bright>Required capabilities</MicroLabel>
            <div className="mt-3 flex flex-wrap gap-2">
              {challenge.requiredCapabilities.length === 0 ? (
                <span className="text-sm text-faint">None</span>
              ) : (
                challenge.requiredCapabilities.map((cap) => (
                  <span key={cap} className="rounded-lg border border-line bg-obsidian/60 px-2.5 py-1 text-xs text-ink">
                    {capById(cap)?.label ?? cap}
                  </span>
                ))
              )}
            </div>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-line bg-obsidian/50 p-3.5">
                <div className="flex items-center gap-1.5 text-xs text-faint"><Gauge className="size-3.5" aria-hidden="true" /> Max execution time</div>
                <div className="mt-1 font-mono text-lg text-ink">{(challenge.resourceBudget.maxExecutionTimeMs / 1000).toFixed(0)}s</div>
              </div>
              <div className="rounded-xl border border-line bg-obsidian/50 p-3.5">
                <div className="flex items-center gap-1.5 text-xs text-faint"><Cpu className="size-3.5" aria-hidden="true" /> Max tool calls</div>
                <div className="mt-1 font-mono text-lg text-ink">{challenge.resourceBudget.maxToolCalls}</div>
              </div>
            </div>
            <div className="mt-5">
              <MicroLabel>Evaluation criteria</MicroLabel>
              <div className="mt-3 space-y-2">
                {Object.entries(criteria).map(([k, v]) => (
                  <div key={k}>
                    <div className="flex justify-between text-xs">
                      <span className="capitalize text-muted">{k}</span>
                      <span className="font-mono text-ink">{v}%</span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-raised">
                      <div className="h-full rounded-full" style={{ width: `${(v / criteriaTotal) * 100}%`, backgroundColor: meta.color }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </Panel>
        </div>

        {/* run panel */}
        <div className="space-y-6">
          <Panel glow className="p-6">
            <div className="flex items-center justify-between gap-2">
              <MicroLabel bright>Execute challenge</MicroLabel>
              <StatusPill status={address ? "connected" : "unbound"} />
            </div>
            {!address ? (
              <div className="mt-5">
                <ArenaConnectGate note="Connect the wallet that owns a minted agent to execute this challenge." />
              </div>
            ) : owned.length === 0 ? (
              <div className="mt-5 space-y-3">
                <p className="text-sm text-muted">You do not own a minted agent yet. Forge one first, then return here to test it.</p>
                <Button variant="primary" href="/create" size="sm">Forge an agent</Button>
              </div>
            ) : (
              <form
                className="mt-5 space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  void run();
                }}
              >
                <AgentPicker agents={owned} value={agentId} onChange={setAgentId} label="Your agent" />
                <AgentPicker agents={minted} value={opponentId} onChange={setOpponentId} label="Opponent (optional)" exclude={agentId} allowAll />
                <label className="block">
                  <span className="micro micro-bright">Seed (optional)</span>
                  <input value={seed} onChange={(e) => setSeed(e.target.value)} maxLength={64} placeholder="auto" className="mt-2 h-11 w-full rounded-xl border border-line bg-obsidian/70 px-4 font-mono text-sm text-ink placeholder:text-faint focus:border-accent/50 focus:outline-none focus:ring-2 focus:ring-accent/20" />
                </label>
                <Button variant="primary" full size="lg" type="submit" disabled={running} icon={<Play className="size-4" />}>
                  {running ? "Simulating…" : "Run challenge"}
                </Button>
                <p className="text-[11px] leading-relaxed text-faint">
                  The engine runs the same deterministic simulation as matches and scores the outcome. Simulated runs are labelled <span className="text-ink">exhibition</span>; verified credentials require a connected runtime and independent runtime evaluation. You cannot set your own score.
                </p>
              </form>
            )}
          </Panel>

          <Panel className="p-5">
            <div className="flex items-center justify-between">
              <MicroLabel bright>Run history</MicroLabel>
              <span className="font-mono text-[10px] text-faint">{runs.length} total</span>
            </div>
            <div className="mt-3 space-y-3">
              {runs.length === 0 ? (
                <p className="text-sm text-faint">This challenge has not been run yet.</p>
              ) : (
                runs.slice(0, 5).map((m) => <MatchCard key={m.id} match={m} />)
              )}
            </div>
          </Panel>
        </div>
      </div>

      <div className="mt-10 flex flex-wrap items-center gap-2 text-xs text-faint">
        <ShieldCheck className="size-3.5" aria-hidden="true" />
        Challenge specification is versioned; historical results remain interpretable against the version they ran on.
      </div>
      <ArenaFooter />
    </div>
  );
}
