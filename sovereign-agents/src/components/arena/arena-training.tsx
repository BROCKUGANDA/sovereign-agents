"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, BookOpen, Check, Copy, GraduationCap, Play, TerminalSquare } from "lucide-react";
import { useApi } from "@/components/dashboard/data";
import { useWallet } from "@/stores/wallet";
import { useToast } from "@/components/ui/toast";
import { PageHeader, Panel, Skeleton } from "@/components/ui/panel";
import { Badge, MicroLabel } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ARENA_CHALLENGES, ARENA_WORLDS, agentPower, capabilityRank } from "@/lib/arena-core";
import type { Agent, ArenaMatchRecord } from "@/lib/types";
import { AgentPicker, ArenaConnectGate, ArenaFooter, MatchCard, ScoreBar, WorldBadge, runArenaMatch, worldMeta } from "./arena-ui";

/* ── Training Grounds ───────────────────────────────────── */

export function ArenaTraining() {
  const { toast } = useToast();
  const address = useWallet((s) => s.address);
  const agentsApi = useApi<{ agents: Agent[] }>("/api/agents");
  const matches = useApi<{ matches: ArenaMatchRecord[] }>("/api/arena/matches?limit=200");

  const agents = agentsApi.data?.agents ?? [];
  const owned = address ? agents.filter((a) => a.owner.toLowerCase() === address.toLowerCase() && a.status !== "draft") : [];
  const minted = agents.filter((a) => a.status !== "draft");
  const [agentId, setAgentId] = useState("");
  const [world, setWorld] = useState("intelligence");
  const [opponentId, setOpponentId] = useState("");
  const [running, setRunning] = useState(false);
  const [last, setLast] = useState<ArenaMatchRecord | null>(null);

  useEffect(() => {
    if (agentId || owned.length === 0) return;
    // Honour ?agent=<id> when it is one of the owned agents, otherwise pick the first owned agent.
    const requested = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("agent") : null;
    const pick = (requested && owned.find((a) => a.id === requested)) || owned[0];
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAgentId(pick.id);
  }, [owned, agentId]);

  const agent = agents.find((a) => a.id === agentId);
  const worldDef = ARENA_WORLDS.find((w) => w.id === world)!;

  const power = useMemo(() => (agent ? Math.round(agentPower({ id: agent.id, name: agent.name, formType: agent.form.type, primary: agent.form.primary, secondary: agent.form.secondary, stats: agent.stats, capabilities: agent.capabilities, version: agent.version }, worldDef) * 10) / 10 : null), [agent, worldDef]);

  const practice = async () => {
    if (!agent) return;
    setRunning(true);
    try {
      const res = await runArenaMatch({ agentAId: agent.id, agentBId: opponentId || null, world, mode: "practice" });
      setLast(res.match);
      matches.refetch();
      toast({ kind: "success", title: "Practice complete", body: res.match.summary });
    } catch (e) {
      toast({ kind: "error", title: "Practice failed", body: e instanceof Error ? e.message : "The Arena rejected the run" });
    } finally {
      setRunning(false);
    }
  };

  const agentMatches = last ? [last] : [];

  return (
    <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 md:pt-32">
      <PageHeader
        eyebrow="Before you compete"
        title="Training Grounds"
        description="Practice runs use the same deterministic engine as competition but never change your competitive standing when you face the sparring frame (no opponent). Use them to inspect power, test capability fit and compare runs before entering a duel."
        actions={<Button variant="secondary" href="/arena">← Arena hub</Button>}
      />

      <div className="mt-10 grid gap-8 lg:grid-cols-[1.2fr_1fr]">
        <Panel glow className="p-6">
          <MicroLabel bright>Configure a practice run</MicroLabel>
          {!address ? (
            <div className="mt-5">
              <ArenaConnectGate note="Connect the wallet that owns the agent you want to train." />
            </div>
          ) : owned.length === 0 ? (
            <div className="mt-5 space-y-3">
              <p className="text-sm text-muted">You do not own a minted agent yet. Forge one to start training.</p>
              <Button variant="primary" href="/create" size="sm">Forge an agent</Button>
            </div>
          ) : (
            <form
              className="mt-5 space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                void practice();
              }}
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="micro micro-bright">World</span>
                  <select value={world} onChange={(e) => setWorld(e.target.value)} className="mt-2 h-11 w-full rounded-xl border border-line bg-obsidian/70 px-3 text-sm text-ink focus:border-accent/50 focus:outline-none focus:ring-2 focus:ring-accent/20">
                    {ARENA_WORLDS.map((w) => (
                      <option key={w.id} value={w.id}>{w.code} · {w.name}</option>
                    ))}
                  </select>
                </label>
                <AgentPicker agents={owned} value={agentId} onChange={setAgentId} label="Your agent" />
              </div>
              <AgentPicker agents={minted} value={opponentId} onChange={setOpponentId} label="Opponent (optional — blank = sparring frame)" exclude={agentId} allowAll />
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="primary" size="lg" type="submit" disabled={running} icon={<Play className="size-4" />}>
                  {running ? "Running…" : "Run practice simulation"}
                </Button>
                {agent && (
                  <span className="text-xs text-faint">
                    Estimated power in {worldDef.name}: <span className="font-mono text-ink">{power}</span>
                  </span>
                )}
              </div>
            </form>
          )}
        </Panel>

        <Panel className="p-6">
          <MicroLabel bright>Agent diagnostics</MicroLabel>
          {agent ? (
            <div className="mt-4 space-y-4">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-ink">{agent.name}</span>
                  <Badge tone="outline">v{agent.version}</Badge>
                </div>
                <div className="mt-1 text-xs text-faint">{agent.status} {agent.tokenId ? `· token #${agent.tokenId}` : ""}</div>
              </div>
              <div className="space-y-2.5">
                {(
                  [
                    ["autonomy", agent.stats.autonomy],
                    ["reasoning", agent.stats.reasoning],
                    ["creativity", agent.stats.creativity],
                    ["interaction", agent.stats.interaction],
                    ["reliability", agent.stats.reliability],
                  ] as [string, number][]
                ).map(([label, value]) => (
                  <ScoreBar key={label} label={label} score={value} max={100} color={worldDef.color} />
                ))}
              </div>
              <div className="rounded-xl border border-line bg-obsidian/50 p-3.5 text-xs text-muted">
                <div className="flex justify-between"><span>Power in this world</span><span className="font-mono text-ink">{power}</span></div>
                <div className="mt-1.5 flex justify-between"><span>Capability affinity</span><span className="text-ink">{agent.capabilities.filter((c) => worldDef.capabilityAffinity.includes(c)).length} match{agent.capabilities.filter((c) => worldDef.capabilityAffinity.includes(c)).length === 1 ? "" : "es"}</span></div>
                <div className="mt-1.5 flex justify-between"><span>Capability rank</span><span className="text-ink">{capabilityRank((matches.data?.matches ?? []).filter((m) => m.agentAId === agent.id || m.agentBId === agent.id).length, 0, 0)}</span></div>
              </div>
              <Button variant="outline" size="sm" href={`/arena/agents/${agent.id}`}>Open Arena profile →</Button>
            </div>
          ) : (
            <p className="mt-4 text-sm text-faint">Select an agent to see its diagnostics.</p>
          )}
        </Panel>
      </div>

      {agentMatches.length > 0 && (
        <section className="mt-12">
          <h2 className="font-display text-2xl font-semibold tracking-tight text-ink">Your latest practice run</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {agentMatches.map((m) => (
              <MatchCard key={m.id} match={m} />
            ))}
          </div>
        </section>
      )}

      <section className="mt-12">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-ink">Recommended drills</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {ARENA_CHALLENGES.slice(0, 6).map((c) => (
            <Link key={c.id} href={`/arena/challenges/${c.id}`} className="rounded-2xl border border-line bg-obsidian/40 p-4 transition-colors hover:border-accent/40">
              <WorldBadge world={c.world} />
              <div className="mt-2 font-display text-[15px] font-semibold text-ink">{c.name}</div>
              <div className="mt-1 text-xs text-faint">{c.difficulty} · {c.category}</div>
            </Link>
          ))}
        </div>
      </section>
      <ArenaFooter />
    </div>
  );
}

/* ── Developer SDK ─────────────────────────────────────── */

const ENDPOINTS = [
  { method: "GET", path: "/api/arena", desc: "Overview: worlds, totals, challenges, leaderboard, credentials" },
  { method: "GET", path: "/api/arena/challenges?world=", desc: "Challenge catalogue with run counts and best scores" },
  { method: "GET", path: "/api/arena/matches?world=&agentId=&limit=", desc: "Match history" },
  { method: "POST", path: "/api/arena/matches", desc: "Run a match (wallet session + agent ownership required)" },
  { method: "GET", path: "/api/arena/matches/{id}", desc: "Match record with full event replay" },
  { method: "GET", path: "/api/arena/leaderboard?world=", desc: "Per-world Elo leaderboard with league tiers" },
  { method: "GET", path: "/api/arena/tournaments", desc: "Tournaments with brackets" },
  { method: "POST", path: "/api/arena/tournaments", desc: "Run a knockout tournament (2–8 owned agents)" },
  { method: "GET", path: "/api/arena/credentials?agentId=&id=", desc: "Evaluator-signed performance credentials" },
  { method: "GET", path: "/api/arena/agents/{id}", desc: "Agent Arena profile: stats, ratings, matches, credentials" },
];

const SNIPPET = `// 1. Sign in: GET /api/wallet/nonce?address=… then POST /api/wallet/connect
//    with an EIP-191 signature over the returned message.
//    The response sets the sa_session cookie used below.

// 2. Inspect the worlds and challenges
const arena = await fetch("https://agents.aiazimara.com/api/arena").then((r) => r.json());

// 3. Run your agent in a world (you must own the agent)
const res = await fetch("https://agents.aiazimara.com/api/arena/matches", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  credentials: "include",               // send the sa_session cookie
  body: JSON.stringify({
    agentAId: "ag-atlas",
    agentBId: "ag-nyx",                  // optional: omit for a sparring practice run
    world: "intelligence",
    challengeId: "chal-intel-reasoning", // optional
    seed: "my-reproducible-seed"         // optional: same seed ⇒ same result
  })
});
const { match } = await res.json();
console.log(match.id, match.scores, match.winner);

// 4. Replay / verify
const replay = await fetch(
  \`https://agents.aiazimara.com/api/arena/matches/\${match.id}\`
).then((r) => r.json());
console.log(replay.match.events.length, "events");

// 5. Read your agent's verified profile + credentials
const profile = await fetch(
  "https://agents.aiazimara.com/api/arena/agents/ag-atlas"
).then((r) => r.json());`;

export function ArenaDeveloper() {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(SNIPPET);
      setCopied(true);
      toast({ kind: "success", title: "Copied", body: "SDK snippet copied to clipboard." });
      setTimeout(() => setCopied(false), 1600);
    } catch {
      toast({ kind: "error", title: "Copy failed", body: "Select the snippet and copy it manually." });
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 md:pt-32">
      <PageHeader
        eyebrow="Developer portal"
        title="Arena Developer SDK"
        description="Bring your own agent into the Arena over HTTP. Authenticate with a wallet session, run deterministic matches, stream results and verify credentials. The runtime executes on the platform; your agent is identified by its minted NFT."
        actions={<Button variant="secondary" href="/docs">Full API docs</Button>}
      />

      <div className="mt-10 grid gap-8 lg:grid-cols-[1.1fr_1fr]">
        <Panel className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-5 py-3">
            <span className="flex items-center gap-2 font-mono text-xs text-accent"><TerminalSquare className="size-3.5" aria-hidden="true" /> quickstart.ts</span>
            <Button size="sm" variant="secondary" onClick={copy} icon={copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}>
              {copied ? "Copied" : "Copy"}
            </Button>
          </div>
          <pre className="overflow-x-auto p-5 font-mono text-[12px] leading-relaxed text-ink"><code>{SNIPPET}</code></pre>
        </Panel>

        <Panel className="p-5">
          <MicroLabel bright>REST endpoints</MicroLabel>
          <ul className="mt-3 divide-y divide-line/60">
            {ENDPOINTS.map((e) => (
              <li key={e.method + e.path} className="py-3">
                <div className="flex items-center gap-2">
                  <span className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${e.method === "POST" ? "bg-violet/15 text-violet" : "bg-accent/10 text-accent"}`}>{e.method}</span>
                  <code className="break-all text-xs text-ink">{e.path}</code>
                </div>
                <p className="mt-1 text-xs text-muted">{e.desc}</p>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <div className="mt-10 grid gap-6 md:grid-cols-3">
        {[
          { icon: BookOpen, title: "Authentication", body: "Sign in with GET /api/wallet/nonce then POST /api/wallet/connect (EIP-191 signature). The sa_session cookie identifies you; only an agent's owner can enter it." },
          { icon: GraduationCap, title: "Determinism", body: "Matches are deterministic: the same world, seed and agents always produce the same events and scores. Store the seed to reproduce any result." },
          { icon: TerminalSquare, title: "Integrity", body: "Each match issues a credential with a SHA-256 integrity hash over the match id, agent, world, score and seed — verifiable after the fact." },
        ].map((c) => (
          <Panel key={c.title} className="p-5">
            <c.icon className="size-4 text-accent" aria-hidden="true" />
            <h2 className="mt-2 font-display text-lg font-semibold text-ink">{c.title}</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">{c.body}</p>
          </Panel>
        ))}
      </div>
      <ArenaFooter />
    </div>
  );
}

/* ── Agent Arena profile ───────────────────────────────── */

interface ProfilePayload {
  agent: { id: string; name: string; version: string; tokenId: string | null; chainId: number | null; genesisTier: string | null };
  stats: { matches: number; wins: number; losses: number; draws: number; avgScore: number; winRate: number; rank: string; worldBreakdown: Record<string, { matches: number; wins: number; avg: number; rating: number }> };
  worlds: { worldId: string; matches: number; wins: number; avg: number; rating: number; league: string }[];
  matches: ArenaMatchRecord[];
  credentials: import("@/lib/types").ArenaCredential[];
}

export function ArenaAgentProfile({ agentId }: { agentId: string }) {
  const profile = useApi<ProfilePayload>(`/api/arena/agents/${encodeURIComponent(agentId)}`);

  if (profile.loading) {
    return (
      <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 md:pt-32">
        <Skeleton className="h-12 w-72" />
        <Skeleton className="mt-6 h-40" />
      </div>
    );
  }
  if (profile.error || !profile.data) {
    return (
      <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 text-center md:pt-32">
        <h1 className="font-display text-3xl font-semibold text-ink">Agent not found</h1>
        <p className="mt-3 text-muted">{profile.error ?? `No agent with id ${agentId}`}</p>
        <Button variant="secondary" href="/arena" className="mt-6"><ArrowLeft className="size-4" /> Arena hub</Button>
      </div>
    );
  }
  const { agent, stats, worlds, matches, credentials } = profile.data;
  return (
    <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 md:pt-32">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/arena" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
          <ArrowLeft className="size-3.5" /> Arena
        </Link>
        <span className="text-faint">/</span>
        <span className="font-mono text-xs text-faint">{agent.id}</span>
      </div>
      <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl font-semibold tracking-tight text-ink md:text-5xl">{agent.name}</h1>
          <p className="mt-2 text-sm text-muted">
            Arena performance profile · v{agent.version}
            {agent.tokenId ? ` · ERC-721 #${agent.tokenId}` : ""}
            {agent.chainId ? ` · chain ${agent.chainId}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="accent">{stats.rank}</Badge>
          <Button variant="secondary" size="sm" href={`/agents/${agent.id}/passport`}>Agent Passport</Button>
          <Button variant="primary" size="sm" href={`/arena/training`}>Train this agent</Button>
        </div>
      </div>

      <div className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-5">
        <StatBox label="Matches" value={stats.matches} />
        <StatBox label="Wins" value={stats.wins} />
        <StatBox label="Draws" value={stats.draws} />
        <StatBox label="Win rate" value={`${stats.winRate}%`} />
        <StatBox label="Avg score" value={stats.avgScore} />
      </div>

      <section className="mt-10">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-ink">Per-world standing</h2>
        {worlds.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-line bg-obsidian/40 p-8 text-center text-sm text-muted">
            This agent has not competed in any world yet. Ratings start at 1200 per world and update only from verified matches.
          </div>
        ) : (
          <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {worlds.map((w) => (
              <Panel key={w.worldId} className="p-5">
                <div className="flex items-center justify-between gap-2">
                  <WorldBadge world={w.worldId} />
                  <Badge tone="gold">{w.league}</Badge>
                </div>
                <div className="mt-3 flex items-end justify-between">
                  <div>
                    <div className="micro text-faint">Elo rating</div>
                    <div className="font-mono text-3xl font-semibold tabular-nums text-ink">{w.rating}</div>
                  </div>
                  <div className="text-right text-xs text-muted">
                    <div>{w.wins}W / {w.matches}M</div>
                    <div className="text-faint">avg {w.avg}</div>
                  </div>
                </div>
                <div className="mt-3">
                  <ScoreBar label="Win rate" score={w.matches ? Math.round((w.wins / w.matches) * 100) : 0} max={100} color={worldMeta(w.worldId).color} />
                </div>
              </Panel>
            ))}
          </div>
        )}
      </section>

      <section className="mt-12">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-ink">Match history</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {matches.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line bg-obsidian/40 p-8 text-center text-sm text-muted md:col-span-2">
              No matches recorded for this agent yet.
            </div>
          ) : (
            matches.map((m) => <MatchCard key={m.id} match={m} />)
          )}
        </div>
      </section>

      <section className="mt-12">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-ink">Credentials</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {credentials.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line bg-obsidian/40 p-8 text-center text-sm text-muted md:col-span-2 xl:col-span-3">
              No credentials issued yet.
            </div>
          ) : (
            credentials.map((c) => (
              <Panel key={c.id} className="p-4">
                <div className="flex items-center justify-between gap-2">
                  <WorldBadge world={c.world} />
                  <Badge tone="accent">{c.rank}</Badge>
                </div>
                <div className="mt-3 font-display text-[15px] font-semibold text-ink">Score {c.score}</div>
                <div className="mt-1 font-mono text-[10px] text-faint">{c.id} · v{c.agentVersion}</div>
                <div className="mt-1 break-all font-mono text-[10px] text-faint">sha256 {c.integrityHash}</div>
              </Panel>
            ))
          )}
        </div>
      </section>
      <ArenaFooter />
    </div>
  );
}

function StatBox({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="panel p-4">
      <div className="micro">{label}</div>
      <div className="mt-1.5 font-display text-2xl font-semibold tracking-tight text-ink">{value}</div>
      {sub && <div className="mt-0.5 text-[11px] text-faint">{sub}</div>}
    </div>
  );
}

export { worldMeta };
