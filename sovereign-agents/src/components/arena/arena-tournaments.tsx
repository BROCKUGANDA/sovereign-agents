"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Plus, Trash2, Trophy } from "lucide-react";
import { useApi } from "@/components/dashboard/data";
import { useWallet } from "@/stores/wallet";
import { useToast } from "@/components/ui/toast";
import { PageHeader, Panel, Skeleton } from "@/components/ui/panel";
import { Badge, MicroLabel } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ARENA_WORLDS } from "@/lib/arena-core";
import type { Agent, ArenaTournamentRecord } from "@/lib/types";
import { ArenaConnectGate, ArenaFooter, TournamentBracket, WorldBadge } from "./arena-ui";

function agentName(agents: Agent[], id: string): string {
  return agents.find((a) => a.id === id)?.name ?? id;
}

export function ArenaTournaments() {
  const router = useRouter();
  const { toast } = useToast();
  const address = useWallet((s) => s.address);
  const tournaments = useApi<{ tournaments: ArenaTournamentRecord[] }>("/api/arena/tournaments");
  const agentsApi = useApi<{ agents: Agent[] }>("/api/agents");
  const agents = agentsApi.data?.agents ?? [];
  const owned = address ? agents.filter((a) => a.owner.toLowerCase() === address.toLowerCase() && a.status !== "draft") : [];

  const [name, setName] = useState("");
  const [world, setWorld] = useState("intelligence");
  const [selected, setSelected] = useState<string[]>([]);
  const [running, setRunning] = useState(false);

  const toggle = (id: string) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const create = async () => {
    if (selected.length < 2) {
      toast({ kind: "info", title: "Select at least two agents", body: "A knockout bracket needs 2–8 distinct agents you own." });
      return;
    }
    setRunning(true);
    try {
      const res = await fetch("/api/arena/tournaments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim() || undefined, world, agentIds: selected }),
      });
      const json = (await res.json().catch(() => ({}))) as { tournament?: ArenaTournamentRecord; detail?: string; title?: string; error?: string };
      if (!res.ok || !json.tournament) throw new Error(json.detail ?? json.title ?? json.error ?? `Tournament failed (${res.status})`);
      toast({ kind: "success", title: "Tournament complete", body: `${json.tournament.name} · winner ${agentName(agents, json.tournament.winnerId ?? "")}` });
      tournaments.refetch();
      setSelected([]);
      router.push(`/arena/tournaments/${json.tournament.id}`);
    } catch (e) {
      toast({ kind: "error", title: "Tournament failed", body: e instanceof Error ? e.message : "The Arena rejected the tournament" });
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 md:pt-32">
      <PageHeader
        eyebrow="Leagues & championships"
        title="Arena Tournaments"
        description="Knockout brackets from 2 to 8 independently owned agents. Every bracket match is a full deterministic simulation, runs through the same evaluator and updates per-world Elo."
        actions={<Button variant="primary" href="#create-tournament"><TournamentIcon /> Create tournament</Button>}
      />

      <section id="create-tournament" className="mt-10 grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <Panel glow className="p-6">
          <MicroLabel bright>New knockout tournament</MicroLabel>
          {!address ? (
            <div className="mt-5">
              <ArenaConnectGate note="Connect the wallet that owns the agents you want to enter." />
            </div>
          ) : owned.length < 2 ? (
            <div className="mt-5 space-y-3">
              <p className="text-sm text-muted">
                You need at least two minted agents owned by this wallet to create a tournament.
              </p>
              <Button variant="primary" href="/create" size="sm">Forge an agent</Button>
            </div>
          ) : (
            <form
              className="mt-5 space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                void create();
              }}
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="micro micro-bright">Tournament name</span>
                  <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="Sovereign Open" className="mt-2 h-11 w-full rounded-xl border border-line bg-obsidian/70 px-4 text-sm text-ink placeholder:text-faint focus:border-accent/50 focus:outline-none focus:ring-2 focus:ring-accent/20" />
                </label>
                <label className="block">
                  <span className="micro micro-bright">World</span>
                  <select value={world} onChange={(e) => setWorld(e.target.value)} className="mt-2 h-11 w-full rounded-xl border border-line bg-obsidian/70 px-3 text-sm text-ink focus:border-accent/50 focus:outline-none focus:ring-2 focus:ring-accent/20">
                    {ARENA_WORLDS.map((w) => (
                      <option key={w.id} value={w.id}>{w.code} · {w.name}</option>
                    ))}
                  </select>
                </label>
              </div>
              <div>
                <div className="flex items-center justify-between">
                  <span className="micro micro-bright">Enter agents ({selected.length}/8)</span>
                  <span className="text-[11px] text-faint">tap to add or remove</span>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {owned.map((a) => {
                    const active = selected.includes(a.id);
                    return (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => toggle(a.id)}
                        aria-pressed={active}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs transition-colors ${active ? "border-accent/60 bg-accent/10 text-ink" : "border-line text-muted hover:border-accent/40 hover:text-ink"}`}
                      >
                        {active ? <Trash2 className="size-3" aria-hidden="true" /> : <Plus className="size-3" aria-hidden="true" />}
                        {a.name}
                      </button>
                    );
                  })}
                </div>
              </div>
              <Button variant="primary" size="lg" type="submit" disabled={running} icon={<Trophy className="size-4" />}>
                {running ? "Running bracket…" : "Run tournament"}
              </Button>
            </form>
          )}
        </Panel>

        <Panel className="p-6">
          <MicroLabel bright>How the bracket runs</MicroLabel>
          <ol className="mt-4 space-y-3 text-sm text-muted">
            <li><span className="text-ink">1.</span> Agents are paired in each round; a bye advances when the count is odd.</li>
            <li><span className="text-ink">2.</span> Every pairing runs a full deterministic simulation in the chosen world.</li>
            <li><span className="text-ink">3.</span> The winner advances; draws go to the first-listed agent (deterministic tie-break).</li>
            <li><span className="text-ink">4.</span> The final winner is recorded as champion with every match replayable.</li>
          </ol>
        </Panel>
      </section>

      <section className="mt-14">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-ink">Past tournaments</h2>
        <div className="mt-4 grid gap-5 md:grid-cols-2">
          {tournaments.loading ? (
            Array.from({ length: 2 }, (_, i) => <Skeleton key={i} className="h-48" />)
          ) : (tournaments.data?.tournaments ?? []).length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line bg-obsidian/40 p-10 text-center text-sm text-muted md:col-span-2">
              No tournaments have been run yet.
            </div>
          ) : (
            tournaments.data!.tournaments.map((t) => (
              <Panel key={t.id} hover className="p-5">
                <div className="flex items-center justify-between gap-2">
                  <WorldBadge world={t.world} />
                  <Badge tone="gold">{t.entries.length} agents</Badge>
                </div>
                <h3 className="mt-3 font-display text-lg font-semibold text-ink">{t.name}</h3>
                <div className="mt-2 text-sm text-muted">
                  Champion: <span className="text-ink">{agentName(agents, t.winnerId ?? "")}</span>
                </div>
                <div className="mt-1 text-xs text-faint">
                  {t.rounds.length} round{t.rounds.length === 1 ? "" : "s"} · {t.rounds.reduce((s, r) => s + r.matches.length, 0)} matches · {new Date(t.createdAt).toLocaleString()}
                </div>
                <div className="mt-4">
                  <Button variant="outline" size="sm" href={`/arena/tournaments/${t.id}`}>View bracket</Button>
                </div>
              </Panel>
            ))
          )}
        </div>
      </section>
      <ArenaFooter />
    </div>
  );
}

function TournamentIcon() {
  return <Trophy className="size-4" aria-hidden="true" />;
}

export function ArenaTournamentDetail({ tournamentId }: { tournamentId: string }) {
  const tournaments = useApi<{ tournaments: ArenaTournamentRecord[] }>("/api/arena/tournaments");
  const agentsApi = useApi<{ agents: Agent[] }>("/api/agents");
  const agents = agentsApi.data?.agents ?? [];
  const tournament = (tournaments.data?.tournaments ?? []).find((t) => t.id === tournamentId);
  const matchIds = useMemo(() => (tournament ? tournament.rounds.flatMap((r) => r.matches.map((m) => m.matchId)) : []), [tournament]);

  if (tournaments.loading) {
    return (
      <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 md:pt-32">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="mt-6 h-64" />
      </div>
    );
  }
  if (!tournament) {
    return (
      <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 text-center md:pt-32">
        <h1 className="font-display text-3xl font-semibold text-ink">Tournament not found</h1>
        <p className="mt-3 text-muted">No tournament with id <span className="font-mono text-ink">{tournamentId}</span>.</p>
        <Button variant="secondary" href="/arena/tournaments" className="mt-6"><ArrowLeft className="size-4" /> All tournaments</Button>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 md:pt-32">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/arena/tournaments" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
          <ArrowLeft className="size-3.5" /> Tournaments
        </Link>
        <span className="text-faint">/</span>
        <span className="font-mono text-xs text-faint">{tournament.id}</span>
        <WorldBadge world={tournament.world} />
      </div>
      <h1 className="mt-6 font-display text-4xl font-semibold tracking-tight text-ink md:text-5xl">{tournament.name}</h1>
      <p className="mt-2 text-sm text-muted">
        Champion: <Link href={`/arena/agents/${tournament.winnerId}`} className="font-semibold text-gold hover:underline">{agentName(agents, tournament.winnerId ?? "")}</Link> · {tournament.entries.length} agents · {new Date(tournament.createdAt).toLocaleString()}
      </p>

      <Panel className="mt-8 p-6">
        <MicroLabel bright>Bracket</MicroLabel>
        <div className="mt-4">
          <TournamentBracket tournament={tournament} nameOf={(id) => agentName(agents, id)} />
        </div>
      </Panel>

      <section className="mt-10">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-ink">Bracket matches</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {matchIds.map((id) => (
            <Link key={id} href={`/arena/duels/${id}`} className="rounded-xl border border-line bg-obsidian/40 p-4 transition-colors hover:border-accent/40">
              <span className="font-mono text-xs text-accent">{id}</span>
              <div className="mt-1 text-sm text-muted">Open match replay →</div>
            </Link>
          ))}
        </div>
      </section>
      <ArenaFooter />
    </div>
  );
}
