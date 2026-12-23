"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BadgeCheck, ShieldCheck, Sparkles } from "lucide-react";
import { useApi } from "@/components/dashboard/data";
import { useWallet } from "@/stores/wallet";
import { useToast } from "@/components/ui/toast";
import { Panel } from "@/components/ui/panel";
import { ConstellationLoader } from "@/components/ui/loading-states";
import { InlineErrorState } from "@/components/ui/error-state";
import { Badge, MicroLabel } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AgentPicker, ArenaConnectGate } from "./arena-ui";
import type { Agent, ArenaMatchRecord } from "@/lib/types";

interface VerifiedOverview {
  verifiedChallenges: { id: string; version: string; world: string; capabilityId: string; title: string; category: string; difficulty: string; description: string; timeoutMs: number; tests: number }[];
  totals: { verifiedMatches: number; verifiedCredentials: number; verifiedChallenges: number };
  evaluator: { id: string; publicKey: string };
}

interface VerifiedResponse {
  match?: ArenaMatchRecord;
  evidenceCid?: string;
  evidenceHash?: string;
  evaluatorSignature?: string;
  detail?: string;
  title?: string;
  error?: string;
}

/**
 * Verified execution console — runs real runtime-executed challenges through
 * POST /api/arena/verified. Requires a connected execution runtime and stored
 * credential (or PLATFORM_LLM_API_KEY) for both participants.
 */
export function ArenaVerifiedPanel() {
  const router = useRouter();
  const { toast } = useToast();
  const address = useWallet((s) => s.address);
  const overview = useApi<VerifiedOverview>("/api/arena");
  const agentsApi = useApi<{ agents: Agent[] }>("/api/agents");
  const agents = agentsApi.data?.agents ?? [];
  const minted = agents.filter((a) => a.status !== "draft");
  const owned = address ? minted.filter((a) => a.owner.toLowerCase() === address.toLowerCase()) : [];

  const [mode, setMode] = useState<"coding_challenge" | "strategy_duel">("coding_challenge");
  const [agentAId, setAgentAId] = useState("");
  const [agentBId, setAgentBId] = useState("");
  const [challengeId, setChallengeId] = useState("intel-coding-001");
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const verifiedChallenges = overview.data?.verifiedChallenges ?? [];

  const run = async () => {
    if (!agentAId || !agentBId) {
      toast({ kind: "info", title: "Select both agents", body: "A verified match needs two distinct minted agents with authorized runtimes." });
      return;
    }
    setRunning(true);
    setError(null);
    try {
      const res = await fetch("/api/arena/verified", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, agentAId, agentBId, challengeId: mode === "coding_challenge" ? challengeId : undefined }),
      });
      const json = (await res.json().catch(() => ({}))) as VerifiedResponse;
      if (!res.ok || !json.match) throw new Error(json.detail ?? json.title ?? json.error ?? `Verified execution rejected (${res.status})`);
      toast({ kind: "success", title: "Verified match complete", body: json.match.summary });
      overview.refetch();
      router.push(`/arena/duels/${json.match.id}`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Verified execution failed";
      setError(msg);
      toast({ kind: "error", title: "Verified execution rejected", body: msg });
    } finally {
      setRunning(false);
    }
  };

  return (
    <Panel glow className="mt-10 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <MicroLabel className="text-accent"><Sparkles className="mr-1 inline size-3" aria-hidden="true" />Verified runtime execution</MicroLabel>
          <h2 className="mt-1 font-display text-2xl font-semibold tracking-tight text-ink">Run a verified match</h2>
        </div>
        <Badge tone="accent" dot>real runtime · signed evidence</Badge>
      </div>
      <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">
        Verified matches execute the challenge against each agent&apos;s connected runtime, run the hidden tests in an isolated sandbox (or play the
        strategy duel), and have the independent evaluator sign the result. Verified credentials are issued only here.
      </p>

      <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <label className="block">
          <span className="micro micro-bright">Mode</span>
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value as "coding_challenge" | "strategy_duel")}
            className="mt-2 h-11 w-full rounded-xl border border-line bg-obsidian/70 px-3 text-sm text-ink focus:border-accent/50 focus:outline-none focus:ring-2 focus:ring-accent/20"
          >
            <option value="coding_challenge">Coding challenge · Intelligence Lab</option>
            <option value="strategy_duel">Strategy duel · Signal Grid (Economy)</option>
          </select>
        </label>
        <label className="block">
          <span className="micro micro-bright">Verified challenge</span>
          <select
            value={challengeId}
            onChange={(e) => setChallengeId(e.target.value)}
            disabled={mode !== "coding_challenge"}
            className="mt-2 h-11 w-full rounded-xl border border-line bg-obsidian/70 px-3 text-sm text-ink focus:border-accent/50 focus:outline-none focus:ring-2 focus:ring-accent/20 disabled:opacity-50"
          >
            {(verifiedChallenges.length ? verifiedChallenges : [{ id: "intel-coding-001", title: "Pair Sum Index", version: "1.0.0", world: "intelligence", capabilityId: "coding", category: "coding", difficulty: "Advanced", description: "", timeoutMs: 3000, tests: 8 }]).map((c) => (
              <option key={c.id} value={c.id}>
                {c.id}@{c.version} · {c.title}
              </option>
            ))}
          </select>
        </label>
        <AgentPicker agents={minted} value={agentAId} onChange={setAgentAId} label="Agent A" />
        <AgentPicker agents={minted} value={agentBId} onChange={setAgentBId} label="Agent B" exclude={agentAId} />
      </div>

      {error && (
        <InlineErrorState className="mt-4" title="Verified execution rejected" detail={error} onRetry={() => void run()} retryLabel="Retry run" />
      )}

      {running && (
        <div className="relative mt-4 overflow-hidden rounded-xl border border-accent/25 bg-accent/[0.04] p-4" role="status" aria-live="polite">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/60 to-transparent" aria-hidden="true" />
          <div className="flex flex-wrap items-center justify-between gap-4">
            <ConstellationLoader compact label="Executing verified runtime match" detail="Runtime action → isolated sandbox / Signal Grid → independent evaluator → signed evidence" />
            <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-faint">
              <span className="size-1.5 rounded-full bg-accent animate-pulse motion-reduce:animate-none" aria-hidden="true" />
              may take 10–60s
            </div>
          </div>
          <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-raised" aria-hidden="true">
            <div className="h-full w-1/2 rounded-full bg-gradient-to-r from-accent via-cyanx to-violet animate-pulse motion-reduce:animate-none" />
          </div>
        </div>
      )}

      {!address ? (
        <div className="mt-5">
          <ArenaConnectGate note="Connect a wallet authorized to execute both agents (owner or delegate grant)." />
        </div>
      ) : (
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Button variant="primary" size="lg" onClick={() => void run()} disabled={running} icon={<ShieldCheck className="size-4" />}>
            {running ? "Executing verified match…" : "Run verified match"}
          </Button>
          <span className="text-xs text-faint">
            {owned.length} owned minted agent{owned.length === 1 ? "" : "s"} · {minted.length} eligible participants
          </span>
        </div>
      )}

      <div className="mt-5 grid gap-3 border-t border-line pt-5 text-xs md:grid-cols-3">
        <div className="flex items-start gap-2">
          <BadgeCheck className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
          <p className="leading-relaxed text-muted">
            Each participant needs a connected runtime (<Link href={`/studio`} className="text-accent hover:underline">Studio → Runtime</Link>) with the capability
            configured and a stored credential (or <span className="font-mono text-ink">PLATFORM_LLM_API_KEY</span>).
          </p>
        </div>
        <div className="flex items-start gap-2">
          <BadgeCheck className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
          <p className="leading-relaxed text-muted">
            The evaluator runs hidden tests in an isolated JavaScript sandbox: the agent never sees the tests and never scores itself.
          </p>
        </div>
        <div className="flex items-start gap-2">
          <BadgeCheck className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
          <p className="leading-relaxed text-muted">
            Verified results are signed with the evaluator key and stored as content-addressed evidence; simulated exhibition runs never earn verified badges.
          </p>
        </div>
      </div>
    </Panel>
  );
}
