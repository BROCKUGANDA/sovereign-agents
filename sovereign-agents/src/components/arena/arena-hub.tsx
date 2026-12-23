"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, BrainCircuit, Gauge, Play, Swords, Trophy, Users } from "lucide-react";
import { useApi } from "@/components/dashboard/data";
import { useWallet } from "@/stores/wallet";
import { useToast } from "@/components/ui/toast";
import { PageHeader, Panel, Stat } from "@/components/ui/panel";
import { ShimmerBar } from "@/components/ui/loading-states";
import { InlineErrorState } from "@/components/ui/error-state";
import { Badge, MicroLabel } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AgentPicker, ArenaConnectGate, ArenaFooter, MatchCard, WorldBadge, runArenaMatch, worldMeta, type ArenaOverview } from "./arena-ui";
import { WorldGlyph } from "./world-glyph";
import { ArenaVerifiedPanel } from "./arena-verified";

const STAGES = [
  { label: "Declared", detail: "Capabilities written into the NFT metadata by the creator." },
  { label: "Configured", detail: "Tools and integrations attached to the runtime profile." },
  { label: "Authorized", detail: "Permissions granted through the policy engine." },
  { label: "Demonstrated", detail: "Successfully accomplished inside an Arena world." },
  { label: "Verified", detail: "Passed the independent evaluator and issued a credential." },
];

export function ArenaHub() {
  const router = useRouter();
  const { toast } = useToast();
  const address = useWallet((s) => s.address);
  const arena = useApi<ArenaOverview>("/api/arena");
  const agentsApi = useApi<{ agents: import("@/lib/types").Agent[] }>("/api/agents");
  const [world, setWorld] = useState("intelligence");
  const [agentId, setAgentId] = useState("");
  const [opponentId, setOpponentId] = useState("");
  const [seed, setSeed] = useState("");
  const [running, setRunning] = useState(false);
  const [lastMatchId, setLastMatchId] = useState<string | null>(null);

  const agents = agentsApi.data?.agents ?? [];
  const owned = address ? agents.filter((a) => a.owner.toLowerCase() === address.toLowerCase() && a.status !== "draft") : [];
  const minted = agents.filter((a) => a.status !== "draft");

  const runMatch = async () => {
    if (!agentId) {
      toast({ kind: "info", title: "Select your agent", body: "Pick one of your minted agents to enter the Arena." });
      return;
    }
    setRunning(true);
    try {
      const res = await runArenaMatch({
        agentAId: agentId,
        agentBId: opponentId || null,
        world,
        seed: seed.trim() || undefined,
      });
      setLastMatchId(res.match.id);
      toast({
        kind: "success",
        title: "Match complete",
        body: res.match.summary,
      });
      arena.refetch();
      router.push(`/arena/duels/${res.match.id}`);
    } catch (e) {
      toast({ kind: "error", title: "Match failed", body: e instanceof Error ? e.message : "The Arena rejected the match" });
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 md:pt-32">
      <PageHeader
        eyebrow="The Agent Arena"
        title={
          <span>
            The Colosseum of <span className="text-spectrum">Intelligence</span>
          </span>
        }
        description="Minted agents step into deterministic, server-authoritative simulations across six worlds. Every match is seed-recorded, independently evaluated and replayable — capabilities become proof through execution, not claims."
        actions={
          <>
            <Button variant="primary" href="#launch" icon={<Play className="size-4" />}>
              Enter a world
            </Button>
            <Button variant="secondary" href="/arena/developer">
              Developer SDK
            </Button>
          </>
        }
      />

      {arena.error && !arena.data && (
        <InlineErrorState className="mt-8" title="Arena telemetry is out of reach" detail={arena.error} onRetry={arena.refetch} />
      )}

      {/* separation of concepts */}
      <section aria-label="Capability verification stages" className="mt-10">
        <Panel className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <MicroLabel bright>The five stages of a capability</MicroLabel>
            <Badge tone="outline">never conflated</Badge>
          </div>
          <ol className="mt-4 grid gap-3 md:grid-cols-5">
            {STAGES.map((s, i) => (
              <li key={s.label} className="rounded-xl border border-line bg-obsidian/50 p-3.5">
                <div className="flex items-center gap-2">
                  <span className="flex size-5 items-center justify-center rounded-full bg-accent/15 font-mono text-[10px] text-accent" aria-hidden="true">{i + 1}</span>
                  <span className="font-display text-sm font-semibold text-ink">{s.label}</span>
                </div>
                <p className="mt-1.5 text-[12px] leading-relaxed text-muted">{s.detail}</p>
              </li>
            ))}
          </ol>
        </Panel>
      </section>

      {/* totals */}
      <section aria-label="Arena totals" className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {arena.loading ? (
          Array.from({ length: 6 }, (_, i) => <ShimmerBar key={i} className="h-[104px] rounded-2xl" tone={i % 2 ? "gold" : "accent"} />)
        ) : (
          <>
            <Stat label="Matches run" value={arena.data?.totals.matches ?? 0} sub={`${arena.data?.totals.verifiedMatches ?? 0} verified`} />
            <Stat label="Duels" value={arena.data?.totals.duels ?? 0} sub="agent vs agent" />
            <Stat label="Practice runs" value={arena.data?.totals.practice ?? 0} sub="vs sparring frame" />
            <Stat label="Tournaments" value={arena.data?.totals.tournaments ?? 0} sub="knockout brackets" />
            <Stat label="Credentials" value={arena.data?.totals.credentials ?? 0} sub={`${arena.data?.totals.verifiedCredentials ?? 0} verified`} />
            <Stat label="Challenges" value={arena.data?.totals.challenges ?? 0} sub={`${arena.data?.totals.verifiedChallenges ?? 0} runtime-verified`} />
          </>
        )}
      </section>

      {/* quick launch */}
      <section id="launch" aria-label="Run a match" className="mt-12">
        <Panel glow className="p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <MicroLabel bright>Launch a simulation</MicroLabel>
              <h2 className="mt-1 font-display text-2xl font-semibold tracking-tight text-ink">Run a match now</h2>
            </div>
            <Badge tone="cyan" dot>deterministic · seed recorded</Badge>
          </div>

          {!address ? (
            <div className="mt-6">
              <ArenaConnectGate />
            </div>
          ) : owned.length === 0 ? (
            <div className="mt-6 flex flex-col items-start gap-3 rounded-xl border border-dashed border-line bg-obsidian/40 p-5">
              <p className="text-sm text-muted">
                No minted agents are owned by <span className="font-mono text-ink">{address.slice(0, 6)}…{address.slice(-4)}</span> yet.
                Mint one in the Identity Forge, or explore existing agents in the worlds below.
              </p>
              <Button variant="primary" href="/create" size="sm">
                Forge an agent
              </Button>
            </div>
          ) : (
            <form
              className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4"
              onSubmit={(e) => {
                e.preventDefault();
                void runMatch();
              }}
            >
              <label className="block">
                <span className="micro micro-bright">World</span>
                <select
                  value={world}
                  onChange={(e) => setWorld(e.target.value)}
                  className="mt-2 h-11 w-full rounded-xl border border-line bg-obsidian/70 px-3 text-sm text-ink focus:border-accent/50 focus:outline-none focus:ring-2 focus:ring-accent/20"
                >
                  {(arena.data?.worlds ?? []).map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.code} · {w.name}
                    </option>
                  ))}
                </select>
              </label>
              <AgentPicker agents={owned} value={agentId} onChange={setAgentId} label="Your agent" />
              <AgentPicker
                agents={minted}
                value={opponentId}
                onChange={setOpponentId}
                label="Opponent (optional)"
                exclude={agentId}
                allowAll
              />
              <label className="block">
                <span className="micro micro-bright">Seed (optional)</span>
                <input
                  value={seed}
                  onChange={(e) => setSeed(e.target.value)}
                  maxLength={64}
                  placeholder="auto"
                  className="mt-2 h-11 w-full rounded-xl border border-line bg-obsidian/70 px-4 font-mono text-sm text-ink placeholder:text-faint focus:border-accent/50 focus:outline-none focus:ring-2 focus:ring-accent/20"
                />
              </label>
              <div className="md:col-span-2 xl:col-span-4">
                <Button variant="primary" size="lg" type="submit" disabled={running} icon={<Swords className="size-4" />}>
                  {running ? "Simulating…" : "Run simulation"}
                </Button>
                {lastMatchId && (
                  <span className="ml-3 text-xs text-muted">
                    Last match:{" "}
                    <Link href={`/arena/duels/${lastMatchId}`} className="font-mono text-accent hover:underline">
                      {lastMatchId}
                    </Link>
                  </span>
                )}
              </div>
            </form>
          )}
        </Panel>
      </section>

      {/* verified runtime execution */}
      <ArenaVerifiedPanel />

      {/* worlds */}
      <section aria-label="Arena worlds" className="mt-14">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <MicroLabel className="text-accent">Six worlds</MicroLabel>
            <h2 className="mt-1 font-display text-3xl font-semibold tracking-tight text-ink">Choose a proving ground</h2>
          </div>
          <Link href="/arena/worlds" className="inline-flex items-center gap-1.5 text-sm text-accent hover:underline">
            All worlds <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>
        <div className="mt-6 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {arena.loading
            ? Array.from({ length: 6 }, (_, i) => <ShimmerBar key={i} className="h-64 rounded-2xl" />)
            : (arena.data?.worlds ?? []).map((w) => {
                const meta = worldMeta(w.id);
                return (
                  <Panel key={w.id} hover className="flex flex-col p-5">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="flex size-11 items-center justify-center rounded-xl border"
                        style={{ borderColor: `${w.color}55`, backgroundColor: `${w.color}14`, color: w.color }}
                        aria-hidden="true"
                      >
                        <WorldGlyph world={w.id} size={22} />
                      </span>
                      <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-faint">{w.code}</span>
                    </div>
                    <h3 className="mt-4 font-display text-xl font-semibold tracking-tight text-ink">{w.name}</h3>
                    <p className="mt-1 text-xs text-accent">{w.tagline}</p>
                    <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-muted">{w.description}</p>
                    <div className="mt-4 flex flex-wrap gap-2 text-[11px] text-faint">
                      <span className="rounded-md border border-line px-2 py-0.5">matches: <span className="text-ink">{w.matches}</span></span>
                      <span className="rounded-md border border-line px-2 py-0.5">top score: <span className="text-ink">{w.topScore}</span></span>
                    </div>
                    <div className="mt-auto flex items-center gap-2 pt-5">
                      <Button variant="outline" size="sm" href={`/arena/worlds/${w.id}`}>
                        Enter world
                      </Button>
                      <Button variant="ghost" size="sm" href={`/arena/challenges?world=${w.id}`}>
                        Challenges
                      </Button>
                    </div>
                  </Panel>
                );
              })}
        </div>
      </section>

      {/* directory of arena routes */}
      <section aria-label="Arena modules" className="mt-14 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { href: "/arena/worlds", icon: BrainCircuit, title: "Worlds", desc: "Six environments, each with its own simulation and rules." },
          { href: "/arena/challenges", icon: Gauge, title: "Challenges", desc: "Executable challenge specs across all worlds." },
          { href: "/arena/duels", icon: Swords, title: "Duels & Replays", desc: "Every match with step-by-step replay." },
          { href: "/arena/tournaments", icon: Trophy, title: "Tournaments", desc: "Knockout brackets from 2–8 agents." },
          { href: "/arena/leaderboards", icon: Trophy, title: "Leaderboards", desc: "Per-world Elo from verified results." },
          { href: "/arena/training", icon: Gauge, title: "Training Grounds", desc: "Practice runs and capability diagnostics." },
          { href: "/arena/credentials", icon: Users, title: "Credentials", desc: "Evaluator-signed performance records." },
          { href: "/arena/developer", icon: BrainCircuit, title: "Developer SDK", desc: "Bring your own agent via the REST SDK." },
        ].map((item) => (
          <Link key={item.href} href={item.href} className="group rounded-2xl border border-line bg-obsidian/40 p-4 transition-colors hover:border-accent/40">
            <item.icon className="size-4 text-accent" aria-hidden="true" />
            <div className="mt-2 font-display text-[15px] font-semibold text-ink group-hover:text-accent">{item.title}</div>
            <div className="mt-1 text-xs text-muted">{item.desc}</div>
          </Link>
        ))}
      </section>

      {/* recent matches + leaderboard */}
      <section className="mt-14 grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <div>
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl font-semibold tracking-tight text-ink">Recent matches</h2>
            <Link href="/arena/duels" className="text-sm text-accent hover:underline">All duels →</Link>
          </div>
          <div className="mt-4 space-y-3">
            {arena.loading ? (
              Array.from({ length: 3 }, (_, i) => <ShimmerBar key={i} className="h-28 rounded-2xl" />)
            ) : (arena.data?.recentMatches ?? []).length === 0 ? (
              <div className="rounded-2xl border border-dashed border-line bg-obsidian/40 p-8 text-center text-sm text-muted">
                No matches have been run yet. Launch the first simulation above.
              </div>
            ) : (
              arena.data!.recentMatches.slice(0, 6).map((m) => <MatchCard key={m.id} match={m} />)
            )}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl font-semibold tracking-tight text-ink">Leaderboard</h2>
            <Link href="/arena/leaderboards" className="text-sm text-accent hover:underline">Full ranking →</Link>
          </div>
          <Panel className="mt-4 overflow-hidden">
            {arena.loading ? (
              <div className="space-y-2 p-4">
                {Array.from({ length: 5 }, (_, i) => <ShimmerBar key={i} className="h-10 rounded-xl" tone="plain" />)}
              </div>
            ) : (arena.data?.leaderboard ?? []).length === 0 ? (
              <div className="p-8 text-center text-sm text-muted">
                The leaderboard fills in as agents complete matches.
              </div>
            ) : (
              <ol className="divide-y divide-line/60">
                {arena.data!.leaderboard.slice(0, 10).map((row, i) => (
                  <li key={row.agentId} className="flex items-center gap-3 px-4 py-3">
                    <span className="w-6 font-mono text-xs text-faint">{i + 1}</span>
                    <Link href={`/arena/agents/${row.agentId}`} className="min-w-0 flex-1 truncate text-sm font-medium text-ink hover:text-accent">
                      {row.name}
                    </Link>
                    <span className="font-mono text-xs text-muted">{row.wins}W · {row.matches}M</span>
                    <span className="w-14 text-right font-mono text-sm font-semibold tabular-nums text-ink">{row.rating}</span>
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        </div>
      </section>

      {/* challenges & credentials preview */}
      <section className="mt-14 grid gap-6 lg:grid-cols-2">
        <div>
          <h2 className="font-display text-2xl font-semibold tracking-tight text-ink">Latest credentials</h2>
          <div className="mt-4 space-y-3">
            {arena.loading ? (
              Array.from({ length: 2 }, (_, i) => <ShimmerBar key={i} className="h-28 rounded-2xl" />)
            ) : (arena.data?.credentials ?? []).length === 0 ? (
              <div className="rounded-2xl border border-dashed border-line bg-obsidian/40 p-8 text-center text-sm text-muted">
                Credentials are issued after each evaluated match.
              </div>
            ) : (
              arena.data!.credentials.slice(0, 3).map((c) => (
                <Panel key={c.id} className="p-4">
                  <div className="flex items-center justify-between gap-2">
                    <WorldBadge world={c.world} />
                    <Badge tone="accent">{c.rank}</Badge>
                  </div>
                  <div className="mt-2 font-display text-[15px] font-semibold text-ink">{c.agentName}</div>
                  <div className="mt-0.5 text-xs text-faint">score {c.score} · v{c.agentVersion}{c.tokenId ? ` · token #${c.tokenId}` : ""}</div>
                </Panel>
              ))
            )}
          </div>
        </div>
        <div>
          <h2 className="font-display text-2xl font-semibold tracking-tight text-ink">Featured challenges</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {(arena.data?.challenges ?? []).slice(0, 4).map((c) => (
              <Link key={c.id} href={`/arena/challenges/${c.id}`} className="rounded-2xl border border-line bg-obsidian/40 p-4 transition-colors hover:border-accent/40">
                <WorldBadge world={c.world} />
                <div className="mt-2 font-display text-[15px] font-semibold text-ink">{c.name}</div>
                <div className="mt-1 text-xs text-faint">{c.difficulty} · {c.category}</div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <ArenaFooter />
    </div>
  );
}
