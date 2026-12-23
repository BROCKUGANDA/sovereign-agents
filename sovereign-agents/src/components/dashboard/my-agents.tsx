"use client";

import { useState } from "react";
import { ArrowUpRight, Bot, Copy, Eye, Hammer, Loader2, Send, Wrench } from "lucide-react";
import { useWallet } from "@/stores/wallet";
import { useTx } from "@/components/providers";
import { useToast } from "@/components/ui/toast";
import { DEMO_ADDRESS } from "@/lib/seed";
import { formatNumber } from "@/lib/format";
import { useApi } from "@/components/dashboard/data";
import { PageHeader, Panel, Skeleton, EmptyState } from "@/components/ui/panel";
import { AgentCard, Sparkline } from "@/components/ui/agent-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Tabs } from "@/components/ui/tabs";
import { EthPrice } from "@/components/ui/address";
import { hashSeed } from "@/lib/utils";
import { getWagmiConfig } from "@/lib/chain/wagmi";
import { transferIdentityOnChain } from "@/lib/chain/client-tx";
import type { Agent } from "@/lib/types";

const ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/;

/* deterministic 14-day view series synthesized from the agent's total views */
function viewsSeries(agent: Agent): number[] {
  let s = hashSeed(agent.id) || 1;
  const next = () => {
    s = (s * 16807 + 49297) % 233280;
    return s / 233280;
  };
  const daily = Math.max(1, agent.views / 14);
  return Array.from({ length: 14 }, () => Math.max(0, Math.round(daily * (0.55 + next() * 0.95))));
}

export function MyAgents() {
  const address = useWallet((s) => s.address);
  const owner = address ?? DEMO_ADDRESS;
  const { toast } = useToast();
  const { runTx } = useTx();

  const { data, loading, refetch } = useApi<{ agents: Agent[] }>(`/api/agents?owner=${owner}`);
  const [transferAgent, setTransferAgent] = useState<Agent | null>(null);
  const [toAddress, setToAddress] = useState("");
  const [touched, setTouched] = useState(false);

  /* clone flow */
  const [cloneTarget, setCloneTarget] = useState<Agent | null>(null);
  const [cloning, setCloning] = useState(false);
  const [cloned, setCloned] = useState<Agent | null>(null);

  const owned = (data?.agents ?? []).filter((a) => a.status !== "draft");
  const drafts = (data?.agents ?? []).filter((a) => a.status === "draft");
  const portfolioValue = owned.reduce((s, a) => s + (a.lastSaleEth ?? 1), 0);
  const addressValid = ADDRESS_RE.test(toAddress);
  const addressError = touched && !addressValid ? "Enter a valid 0x address (40 hex characters)" : undefined;

  const openTransfer = (agent: Agent) => {
    setTransferAgent(agent);
    setToAddress("");
    setTouched(false);
  };

  const submitTransfer = () => {
    setTouched(true);
    if (!transferAgent || !addressValid) return;
    if (!address) {
      toast({
        kind: "error",
        title: "Wallet not connected",
        body: "Connect a wallet to sign the transfer — the dashboard is showing the demo portfolio.",
      });
      return;
    }
    const agent = transferAgent;
    const config = getWagmiConfig();
    const tokenId = agent.tokenId ? BigInt(agent.tokenId) : null;
    runTx({
      kind: "transfer",
      title: `Transfer ${agent.name}`,
      summary: [
        { label: "Agent", value: `${agent.name}${agent.tokenId ? ` · #${agent.tokenId}` : ""}` },
        { label: "To", value: `${toAddress.slice(0, 10)}…${toAddress.slice(-6)}` },
        { label: "Standard", value: "ERC-721 · AgentIdentityNFT" },
      ],
      payload: { agentId: agent.id, to: toAddress },
      send: tokenId !== null ? () => transferIdentityOnChain(config, toAddress as `0x${string}`, tokenId) : undefined,
      onSuccess: () => {
        toast({ kind: "success", title: "Agent transferred", body: `${agent.name} has a new owner on-chain.` });
        void refetch();
      },
    });
    setTransferAgent(null);
  };

  const cloneAgent = async () => {
    if (!cloneTarget || cloning) return;
    setCloning(true);
    try {
      const res = await fetch("/api/agents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: `${cloneTarget.name} (copy)`,
          creatorId: cloneTarget.creatorId,
          tagline: cloneTarget.tagline,
          description: cloneTarget.description,
          category: cloneTarget.category,
          capabilities: cloneTarget.capabilities,
          traits: cloneTarget.traits,
          stats: cloneTarget.stats,
          languages: cloneTarget.languages,
          availability: cloneTarget.availability,
          runtime: cloneTarget.runtime,
          royaltyBps: cloneTarget.royaltyBps,
          licenseTerms: cloneTarget.licenseTerms,
          form: cloneTarget.form,
          rarity: cloneTarget.rarity,
        }),
      });
      if (!res.ok) {
        const problem = (await res.json().catch(() => ({}))) as { title?: string; error?: string };
        throw new Error(problem.title ?? problem.error ?? "The registry refused the draft.");
      }
      const { agent } = (await res.json()) as { agent: Agent };
      setCloned(agent);
      refetch();
      toast({
        kind: "success",
        title: "Agent cloned",
        body: `${agent.name} was created as a draft — pick it up in the Drafts tab or the Studio.`,
      });
    } catch (e) {
      toast({ kind: "error", title: "Clone failed", body: e instanceof Error ? e.message : "Try again in a moment." });
    } finally {
      setCloning(false);
    }
  };

  const renderGrid = (list: Agent[]) =>
    list.length === 0 ? (
      <EmptyState
        icon={<Bot className="size-8" />}
        title="Nothing here yet"
        description="Agents you forge in the Identity Forge appear here — drafts until minted, then as full sovereign identities."
        action={<Button href="/create" variant="primary" size="sm" icon={<Hammer className="size-3.5" />}>Forge an agent</Button>}
      />
    ) : (
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {list.map((agent) => (
          <div key={agent.id} className="space-y-2.5">
            <AgentCard agent={agent} priceEth={agent.lastSaleEth} />
            <div className="panel px-4 py-3">
              <div className="flex items-center justify-between gap-3">
                <span className="micro !text-[9px]">views · last 14 days</span>
                <span className="font-mono text-[10px] text-faint">{formatNumber(agent.views)} total</span>
              </div>
              <div className="mt-1.5" aria-hidden="true">
                <Sparkline data={viewsSeries(agent)} height={30} color="var(--color-cyanx)" />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button href={`/agents/${agent.id}`} size="sm" variant="secondary" icon={<Eye className="size-3.5" />} className="min-w-0 flex-1">
                View
              </Button>
              <Button href={`/studio/${agent.id}`} size="sm" variant="secondary" icon={<Wrench className="size-3.5" />} className="min-w-0 flex-1">
                Studio
              </Button>
              <Button
                size="sm"
                variant="outline"
                icon={<Send className="size-3.5" />}
                className="min-w-0 flex-1"
                onClick={() => openTransfer(agent)}
              >
                Transfer
              </Button>
              <Button href={`/agents/${agent.id}`} size="sm" variant="ghost" icon={<ArrowUpRight className="size-3.5" />} className="min-w-0 flex-1">
                List
              </Button>
              <Button
                size="sm"
                variant="ghost"
                icon={<Copy className="size-3.5" />}
                className="min-w-0 flex-1"
                onClick={() => {
                  setCloned(null);
                  setCloneTarget(agent);
                }}
                aria-label={`Clone ${agent.name}`}
              >
                Clone
              </Button>
            </div>
          </div>
        ))}
      </div>
    );

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Holdings"
        title="My Agents"
        description="Every sovereign identity you own — minted agents, runtime status and market actions in one place."
        actions={
          <Button href="/create" variant="primary" icon={<Hammer className="size-4" />}>
            Forge agent
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <Panel className="p-5">
          <div className="micro">Portfolio value</div>
          <div className="mt-2"><EthPrice eth={Math.round(portfolioValue * 100) / 100} size="lg" /></div>
          <div className="mt-1.5 text-xs text-faint">last sale basis</div>
        </Panel>
        <Panel className="p-5">
          <div className="micro">Minted agents</div>
          <div className="mt-2 font-display text-2xl font-semibold text-ink">{owned.length}</div>
          <div className="mt-1.5 text-xs text-faint">across {new Set(owned.map((a) => a.collectionId).filter(Boolean)).size} collections</div>
        </Panel>
        <Panel className="p-5">
          <div className="micro">Drafts in forge</div>
          <div className="mt-2 font-display text-2xl font-semibold text-ink">{drafts.length}</div>
          <div className="mt-1.5 text-xs text-faint">awaiting mint</div>
        </Panel>
      </div>

      {loading && !data ? (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="space-y-2.5">
              <Skeleton className="aspect-[5/4]" />
              <Skeleton className="h-8" />
            </div>
          ))}
        </div>
      ) : (
        <Tabs
          tabs={[
            { id: "owned", label: "Owned", count: owned.length },
            { id: "drafts", label: "Drafts", count: drafts.length },
          ]}
        >
          {(active) => renderGrid(active === "drafts" ? drafts : owned)}
        </Tabs>
      )}

      {/* clone modal */}
      <Modal
        open={!!cloneTarget}
        onClose={() => setCloneTarget(null)}
        eyebrow="Quick actions"
        title={cloneTarget ? `Clone ${cloneTarget.name}?` : ""}
      >
        {cloned ? (
          <div className="space-y-5">
            <p className="text-sm leading-relaxed text-muted">
              <span className="font-medium text-ink">{cloned.name}</span> was registered as a fresh draft — identity,
              vessel, capabilities and license terms all carried over. Nothing is on-chain until you mint.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="neutral">draft</Badge>
              <Badge tone="outline">v{cloned.version}</Badge>
              <Badge tone="violet">{cloned.capabilities.length} capabilities</Badge>
            </div>
            <div className="flex gap-3">
              <Button variant="ghost" full onClick={() => setCloneTarget(null)}>
                Done
              </Button>
              <Button variant="primary" full href={`/studio/${cloned.id}`} icon={<Wrench className="size-4" />}>
                Open in Studio
              </Button>
            </div>
          </div>
        ) : (
          cloneTarget && (
            <div className="space-y-5">
              <p className="text-sm leading-relaxed text-muted">
                This creates <span className="font-medium text-ink">{cloneTarget.name} (copy)</span> as a new draft with
                the same vessel, capabilities, runtime binding and license terms. The clone starts at v0.1.0 with a fresh
                provenance chain — nothing is minted or listed automatically.
              </p>
              <div className="rounded-xl border border-line bg-obsidian/50 p-4 text-xs leading-relaxed text-faint">
                Source: {cloneTarget.name} · v{cloneTarget.version} · {cloneTarget.capabilities.length} capabilities ·{" "}
                {cloneTarget.royaltyBps / 100}% royalty
              </div>
              <div className="flex gap-3">
                <Button variant="ghost" full onClick={() => setCloneTarget(null)} disabled={cloning}>
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  full
                  onClick={() => void cloneAgent()}
                  disabled={cloning}
                  icon={cloning ? <Loader2 className="size-4 animate-spin" /> : <Copy className="size-4" />}
                >
                  {cloning ? "Cloning…" : "Create clone draft"}
                </Button>
              </div>
            </div>
          )
        )}
      </Modal>

      <Modal
        open={!!transferAgent}
        onClose={() => setTransferAgent(null)}
        eyebrow="Transfer ownership"
        title={transferAgent ? `Transfer ${transferAgent.name}` : ""}
      >
        <div className="space-y-5">
          <p className="text-sm leading-relaxed text-muted">
            Moves the ERC-721 identity to a new owner. The transfer is signed through your wallet and settles on the
            Sovereign Identity contract with a full provenance record.
          </p>
          <Field label="Recipient address" hint="0x followed by 40 hex characters" error={addressError} required>
            <Input
              value={toAddress}
              onChange={(e) => setToAddress(e.target.value)}
              onBlur={() => setTouched(true)}
              placeholder="0x…"
              className="font-mono"
              spellCheck={false}
            />
          </Field>
          <div className="rounded-xl border border-line bg-obsidian/50 p-4 text-xs leading-relaxed text-faint">
            Royalty terms (ERC-2981) stay attached to the agent. Runtime bindings are unaffected — only on-chain
            ownership changes.
          </div>
          <div className="flex gap-3">
            <Button variant="ghost" full onClick={() => setTransferAgent(null)}>
              Cancel
            </Button>
            <Button variant="primary" full onClick={submitTransfer} icon={<Send className="size-4" />}>
              Review transaction
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
