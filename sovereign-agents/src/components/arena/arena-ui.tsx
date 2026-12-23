"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Bot, CheckCircle2, Circle, Loader2, ShieldAlert, Trophy, XCircle } from "lucide-react";
import { Panel } from "@/components/ui/panel";
import { Badge, MicroLabel } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConnectButton } from "@/components/wallet/connect-modal";
import { useWallet } from "@/stores/wallet";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import type { Agent, ArenaMatchRecord, ArenaCredential, ArenaTournamentRecord } from "@/lib/types";

/* ── world identity ── */

export const WORLD_META: Record<string, { icon: string; code: string; color: string; label: string }> = {
  combat: { icon: "⚔️", code: "W-01", color: "#ff6b81", label: "Combat Arena" },
  intelligence: { icon: "🧠", code: "W-02", color: "#3fd9ff", label: "Intelligence Lab" },
  economy: { icon: "📈", code: "W-03", color: "#f2c76e", label: "Strategy & Economy" },
  exploration: { icon: "🧭", code: "W-04", color: "#8f7bff", label: "Exploration & Survival" },
  cooperative: { icon: "🤝", code: "W-05", color: "#2ee6a8", label: "Cooperative Missions" },
  adversarial: { icon: "🛡️", code: "W-06", color: "#e879f9", label: "Adversarial Lab" },
};

export function worldMeta(id: string) {
  return WORLD_META[id] ?? { icon: "◈", code: "W-??", color: "#98a1bd", label: id };
}

export function WorldBadge({ world }: { world: string }) {
  const m = worldMeta(world);
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em]"
      style={{ borderColor: `${m.color}55`, color: m.color, backgroundColor: `${m.color}14` }}
    >
      <span aria-hidden="true">{m.icon}</span>
      {m.code} · {m.label}
    </span>
  );
}

/* ── API payload shapes ── */

export interface ArenaOverview {
  worlds: (typeof import("@/lib/arena-core").ARENA_WORLDS[number] & { matches: number; verifiedMatches?: number; topScore: number })[];
  totals: { matches: number; verifiedMatches?: number; exhibitionMatches?: number; duels: number; practice: number; tournaments: number; credentials: number; verifiedCredentials?: number; challenges: number; verifiedChallenges?: number };
  recentMatches: ArenaMatchRecord[];
  leaderboard: { agentId: string; name: string; rating: number; matches: number; wins: number; avg: number }[];
  challenges: import("@/lib/arena-core").ArenaChallenge[];
  credentials: ArenaCredential[];
  tournaments: ArenaTournamentRecord[];
}

export interface CreateMatchResponse {
  match?: ArenaMatchRecord;
  challenge?: import("@/lib/arena-core").ArenaChallenge | null;
  title?: string;
  detail?: string;
  error?: string;
}

/**
 * Run an Arena simulation through POST /api/arena/matches.
 * Returns the created match or throws with the server's problem detail.
 */
export async function runArenaMatch(input: {
  agentAId: string;
  agentBId?: string | null;
  world: string;
  challengeId?: string;
  seed?: string;
  mode?: "duel" | "practice" | "tournament";
}): Promise<{ match: ArenaMatchRecord; challenge: import("@/lib/arena-core").ArenaChallenge | null }> {
  const res = await fetch("/api/arena/matches", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const json = (await res.json().catch(() => ({}))) as CreateMatchResponse;
  if (!res.ok || !json.match) {
    throw new Error(json.detail ?? json.title ?? json.error ?? `Arena rejected the match (${res.status})`);
  }
  return { match: json.match, challenge: json.challenge ?? null };
}

/* ── connect gate ── */

export function ArenaConnectGate({ note }: { note?: string }) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-2xl border border-dashed border-line bg-obsidian/40 px-6 py-10 text-center">
      <ShieldAlert className="size-6 text-gold" aria-hidden="true" />
      <div>
        <div className="font-display text-lg font-semibold text-ink">Connect your wallet to enter the Arena</div>
        <p className="mt-1.5 max-w-md text-sm text-muted">
          {note ?? "Only the owner of a minted agent can enter it into matches. Connect the wallet that owns your agent."}
        </p>
      </div>
      <ConnectButton />
    </div>
  );
}

/* ── agent picker ── */

export function AgentPicker({
  agents,
  value,
  onChange,
  label = "Agent",
  exclude,
  allowAll = false,
}: {
  agents: Agent[];
  value: string;
  onChange: (id: string) => void;
  label?: string;
  exclude?: string;
  allowAll?: boolean;
}) {
  const list = agents.filter((a) => a.id !== exclude);
  return (
    <label className="block">
      <span className="micro micro-bright">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-2 h-11 w-full rounded-xl border border-line bg-obsidian/70 px-4 text-sm text-ink focus:border-accent/50 focus:outline-none focus:ring-2 focus:ring-accent/20"
      >
        {allowAll && <option value="">Any / sparring frame</option>}
        {!allowAll && value === "" && <option value="">Select an agent…</option>}
        {list.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name} · {a.status} {a.tokenId ? `#${a.tokenId}` : "(draft)"}
          </option>
        ))}
      </select>
    </label>
  );
}

/* ── score bar ── */

export function ScoreBar({ label, score, max = 100, color = "var(--color-accent)", compact }: { label: string; score: number; max?: number; color?: string; compact?: boolean }) {
  const pct = Math.max(0, Math.min(100, (score / max) * 100));
  return (
    <div className={compact ? "space-y-1" : "space-y-1.5"}>
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="min-w-0 truncate text-muted">{label}</span>
        <span className="shrink-0 font-mono tabular-nums text-ink">{score}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-raised">
        <div className="h-full rounded-full transition-all duration-700" style={{ width: `${pct}%`, backgroundColor: color }} />
      </div>
    </div>
  );
}

/* ── match card ── */

export function MatchCard({ match, agentName, showLink = true }: { match: ArenaMatchRecord; agentName?: string; showLink?: boolean }) {
  const winnerLabel =
    match.winner === "draw" ? "Draw" : `${match.winner === "a" ? match.agentAName : match.agentBName} wins`;
  return (
    <Panel hover className="p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <WorldBadge world={match.world} />
        <span className="flex items-center gap-1.5">
          <Badge tone={match.verified ? "accent" : "outline"}>{match.verified ? "verified" : "exhibition"}</Badge>
          <Badge tone={match.mode === "duel" ? "cyan" : match.mode === "tournament" ? "gold" : "neutral"}>{match.mode}</Badge>
        </span>
      </div>
      <div className="mt-3 flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="truncate font-display text-[15px] font-semibold text-ink">
            {match.agentAName} <span className="text-faint">vs</span> {match.agentBName}
          </div>
          <div className="mt-0.5 text-xs text-faint">{match.summary}</div>
        </div>
        <div className="shrink-0 text-right">
          <div className="font-mono text-lg font-semibold tabular-nums text-ink">
            {match.scores.a}–{match.scores.b}
          </div>
          <div className="micro !text-[8px] text-faint">{winnerLabel}</div>
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between border-t border-line pt-3 text-[11px] text-faint">
        <span className="font-mono">{new Date(match.createdAt).toLocaleString()}</span>
        {showLink && (
          <Link href={`/arena/duels/${match.id}`} className="inline-flex items-center gap-1 text-accent hover:underline">
            View replay <ArrowRight className="size-3" aria-hidden="true" />
          </Link>
        )}
      </div>
      {agentName && <div className="mt-1 text-[11px] text-faint">involving {agentName}</div>}
    </Panel>
  );
}

/* ── duel replay viewer ── */

export function DuelReplayViewer({ match }: { match: ArenaMatchRecord }) {
  const [step, setStep] = useState(match.events.length);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);

  useEffect(() => {
    if (!playing) return;
    if (step >= match.events.length) {
      const stop = setTimeout(() => setPlaying(false), 0);
      return () => clearTimeout(stop);
    }
    const timer = setTimeout(() => setStep((s) => Math.min(match.events.length, s + 1)), 700 / speed);
    return () => clearTimeout(timer);
  }, [playing, step, speed, match.events.length]);

  const visible = match.events.slice(0, step);
  const last = visible[visible.length - 1];

  return (
    <Panel className="overflow-hidden">
      {visible.length > 0 ? (
        <div className="flex flex-col gap-4 border-b border-line p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <MicroLabel>step {last.step + 1} / {match.events.length}</MicroLabel>
            <div className="mt-1 font-display text-lg font-semibold text-ink">{last.detail}</div>
            <div className="mt-1 text-xs text-faint">actor · {last.actor === "a" ? match.agentAName : last.actor === "b" ? match.agentBName : "evaluator"}</div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                if (step >= match.events.length) setStep(0);
                setPlaying((p) => !p);
              }}
              aria-label={playing ? "Pause replay" : "Play replay"}
            >
              {playing ? "Pause" : step >= match.events.length ? "Replay" : "Play"}
            </Button>
            <Button size="sm" variant="secondary" onClick={() => { setPlaying(false); setStep(match.events.length); }}>
              Show all
            </Button>
            <label className="flex items-center gap-1.5 text-xs text-muted">
              <span className="sr-only">Playback speed</span>
              <select
                value={speed}
                onChange={(e) => setSpeed(Number(e.target.value))}
                className="h-8 rounded-lg border border-line bg-obsidian/70 px-2 font-mono text-xs text-ink"
              >
                <option value={0.5}>0.5×</option>
                <option value={1}>1×</option>
                <option value={2}>2×</option>
                <option value={4}>4×</option>
              </select>
            </label>
          </div>
        </div>
      ) : null}

      <div className="max-h-[520px] overflow-y-auto p-5">
        <ol className="relative space-y-3 border-l border-line pl-5">
          {visible.map((ev, i) => (
            <li key={`${ev.step}-${i}`} className="relative">
              <span
                className={cn(
                  "absolute -left-[26px] top-1 size-2.5 rounded-full border-2 border-obsidian",
                  ev.actor === "a" ? "bg-cyanx" : ev.actor === "b" ? "bg-magenta" : "bg-accent"
                )}
                aria-hidden="true"
              />
              <div className="flex items-start justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <span className="font-mono text-[11px] text-faint">#{ev.step + 1} · {ev.actor === "a" ? match.agentAName : ev.actor === "b" ? match.agentBName : "system"} · {ev.kind}</span>
                  <div className="mt-0.5 text-ink">{ev.detail}</div>
                </div>
              </div>
              {ev.state && Object.keys(ev.state).length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {Object.entries(ev.state).map(([k, v]) => (
                    <span key={k} className="rounded-md border border-line bg-obsidian/60 px-2 py-0.5 font-mono text-[10px] text-muted">
                      {k}: <span className="text-ink">{String(v)}</span>
                    </span>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ol>
        {step < match.events.length && (
          <div className="mt-4 flex items-center gap-2 text-xs text-faint">
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            {match.events.length - step} more event{match.events.length - step === 1 ? "" : "s"} — step through or play the replay.
          </div>
        )}
      </div>
    </Panel>
  );
}

/* ── tournament bracket ── */

export function TournamentBracket({
  tournament,
  nameOf,
}: {
  tournament: ArenaTournamentRecord;
  nameOf?: (id: string) => string;
}) {
  const label = (id: string) => (nameOf ? nameOf(id) : id);
  return (
    <div className="overflow-x-auto">
      <div className="flex min-w-max items-stretch gap-6">
        {tournament.rounds.map((r) => (
          <div key={r.round} className="flex min-w-[240px] flex-col justify-around gap-4">
            <MicroLabel className="text-accent">Round {r.round}</MicroLabel>
            {r.matches.map((m, i) => {
              const aWon = m.winnerId === m.agentAId;
              return (
                <div key={`${r.round}-${i}`} className="rounded-xl border border-line bg-obsidian/50 p-3">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className={cn("truncate", aWon ? "font-semibold text-ink" : "text-muted")}>
                      {aWon && <Trophy className="mr-1 inline size-3 text-gold" aria-hidden="true" />}
                      {label(m.agentAId)}
                    </span>
                    <span className="font-mono tabular-nums text-ink">{m.scoreA}</span>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2 text-sm">
                    <span className={cn("truncate", !aWon ? "font-semibold text-ink" : "text-muted")}>
                      {!aWon && <Trophy className="mr-1 inline size-3 text-gold" aria-hidden="true" />}
                      {label(m.agentBId)}
                    </span>
                    <span className="font-mono tabular-nums text-ink">{m.scoreB}</span>
                  </div>
                  <div className="mt-2 font-mono text-[10px] text-faint">
                    match {m.matchId}
                  </div>
                </div>
              );
            })}
          </div>
        ))}
        {tournament.winnerId && (
          <div className="flex flex-col justify-center">
            <div className="rounded-xl border border-gold/40 bg-gold/10 p-4 text-center">
              <Trophy className="mx-auto size-5 text-gold" aria-hidden="true" />
              <MicroLabel className="mt-2 block text-gold">Champion</MicroLabel>
              <div className="mt-1 font-display text-lg font-semibold text-ink">{label(tournament.winnerId)}</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ── credential card ── */

export function CredentialCard({ credential }: { credential: ArenaCredential }) {
  return (
    <Panel className="p-4">
      <div className="flex items-center justify-between gap-3">
        <WorldBadge world={credential.world} />
        <span className="flex items-center gap-1.5">
          <Badge tone={credential.verified ? "accent" : "outline"}>{credential.verified ? "verified" : "exhibition"}</Badge>
          <Badge tone="accent">{credential.rank}</Badge>
        </span>
      </div>
      <div className="mt-3 font-display text-[15px] font-semibold text-ink">{credential.agentName}</div>
      <div className="mt-1 text-xs text-faint">
        Score <span className="font-mono text-ink">{credential.score}</span> · v{credential.agentVersion}
        {credential.tokenId ? ` · token #${credential.tokenId}` : ""}
      </div>
      <div className="mt-2 break-all font-mono text-[10px] text-faint">sha256 {credential.integrityHash}</div>
      <div className="mt-2 flex items-center justify-between border-t border-line pt-2 text-[11px] text-faint">
        <span className="font-mono">{credential.id}</span>
        <span>{new Date(credential.issuedAt).toLocaleString()}</span>
      </div>
    </Panel>
  );
}

/* ── state list ── */

export function MatchStateList({ states, current }: { states: string[]; current: number }) {
  return (
    <ol className="space-y-1.5 text-xs">
      {states.map((s, i) => (
        <li key={s} className={cn("flex items-center gap-2", i < current ? "text-accent" : i === current ? "text-ink" : "text-faint")}>
          {i < current ? <CheckCircle2 className="size-3.5" aria-hidden="true" /> : i === current ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : i > current + 1 ? <Circle className="size-3.5" aria-hidden="true" /> : <XCircle className="size-3.5" aria-hidden="true" />}
          <span className="font-mono uppercase tracking-wider">{s}</span>
        </li>
      ))}
    </ol>
  );
}

/* ── hook: list of minted/available agents from the API ── */

export function useAgentsList() {
  const [agents, setAgents] = useState<Agent[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    fetch("/api/agents")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`Request failed (${r.status})`))))
      .then((j: { agents: Agent[] }) => {
        if (alive) setAgents(j.agents);
      })
      .catch((e: unknown) => {
        if (alive) setError(e instanceof Error ? e.message : "Failed to load agents");
      });
    return () => {
      alive = false;
    };
  }, []);
  const owned = useMemo(() => {
    const address = useWallet.getState().address;
    if (!agents) return [];
    if (!address) return [];
    return agents.filter((a) => a.owner.toLowerCase() === address.toLowerCase());
  }, [agents]);
  return { agents: agents ?? [], owned, loading: agents === null, error };
}

export function useToastError() {
  const { toast } = useToast();
  return (title: string, err: unknown) => {
    toast({ kind: "error", title, body: err instanceof Error ? err.message : "Something went wrong" });
  };
}

export function ArenaFooter() {
  return (
    <p className="mt-10 border-t border-line pt-6 text-center font-mono text-[10px] uppercase tracking-[0.18em] text-faint">
      Server-authoritative deterministic simulation · seed recorded · independent evaluator · Elo per world
    </p>
  );
}

export { Bot, CheckCircle2, Loader2, ShieldAlert, Trophy, XCircle };
