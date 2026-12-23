"use client";

import { useState } from "react";
import { Check, Copy, ExternalLink, Lock, PauseCircle, ShieldCheck } from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { CONTRACTS } from "@/lib/catalog";
import { formatDate } from "@/lib/format";
import { useApi } from "@/components/dashboard/data";
import { PageHeader, Panel, SectionHeading } from "@/components/ui/panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ChainBadge } from "@/components/ui/chain";
import { Modal } from "@/components/ui/modal";

interface ContractMeta {
  key: keyof typeof CONTRACTS;
  name: string;
  standard: string;
  purpose: string;
  deployedAt: string;
}

const REGISTRY: ContractMeta[] = [
  { key: "identity", name: "Sovereign Identity", standard: "ERC-721", purpose: "Agent identity, ownership, provenance and royalty configuration.", deployedAt: "2024-03-14" },
  { key: "assets", name: "Sovereign Assets", standard: "ERC-1155", purpose: "Equipment, skins and capability modules bound to agent identities.", deployedAt: "2024-04-02" },
  { key: "marketplace", name: "Sovereign Exchange", standard: "Marketplace", purpose: "Fixed-price listings, escrow and fee routing for agent sales.", deployedAt: "2024-05-21" },
  { key: "auction", name: "Auction House", standard: "Auction", purpose: "English auctions with bid escrow and automatic settlement.", deployedAt: "2024-06-09" },
  { key: "license", name: "License Registry", standard: "License", purpose: "On-chain license issuance, scopes, terms and ERC-2981 enforcement.", deployedAt: "2024-07-18" },
  { key: "delegation", name: "Delegation Controller", standard: "Delegation", purpose: "Delegate runtime and deployment rights without transferring ownership.", deployedAt: "2024-08-27" },
  { key: "fees", name: "Fee Router", standard: "Fees", purpose: "Protocol fee collection, splits and timelocked parameter updates.", deployedAt: "2024-09-11" },
];

const PIPELINE = [
  { label: "Local tests", state: "done" as const, detail: "4,182 passing · 0 flaky" },
  { label: "Static analysis", state: "done" as const, detail: "slither · 0 critical findings" },
  { label: "Fuzz tests", state: "done" as const, detail: "2.1M sequences · invariants held" },
  { label: "Testnet beta", state: "done" as const, detail: "6 weeks · 3 chains · 14,204 txs" },
  { label: "External audit", state: "done" as const, detail: "Trailfox Security · all issues resolved" },
  { label: "Mainnet", state: "live" as const, detail: "LIVE — 412 days without incident" },
];

function CopyButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard?.writeText(value).catch(() => {});
        setCopied(true);
        setTimeout(() => setCopied(false), 1400);
      }}
      className="rounded-lg border border-line bg-raised/40 p-1.5 text-faint transition-colors hover:border-accent/40 hover:text-ink"
      aria-label="Copy address"
      title="Copy address"
    >
      {copied ? <Check className="size-3.5 text-accent" /> : <Copy className="size-3.5" />}
    </button>
  );
}

interface PlatformConfig {
  platformFeeBps: number;
  mintingPaused: boolean;
}

export function AdminContracts() {
  const { toast } = useToast();
  const config = useApi<PlatformConfig>("/api/platform/config");
  const [pausedOverride, setPausedOverride] = useState<boolean | null>(null);
  const paused = pausedOverride ?? config.data?.mintingPaused ?? false;
  const [pauseOpen, setPauseOpen] = useState(false);
  const [pending, setPending] = useState(false);

  const setMintingPaused = async (next: boolean) => {
    setPending(true);
    try {
      const res = await fetch("/api/platform/config", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mintingPaused: next }),
      });
      if (!res.ok) {
        const p = (await res.json().catch(() => ({}))) as { title?: string };
        throw new Error(p.title ?? "Update failed");
      }
      setPausedOverride(next);
      config.refetch();
      toast({
        kind: "chain",
        title: next ? "Minting paused" : "Minting resumed",
        body: next
          ? "Sovereign Identity minting frozen — admin action recorded in the audit log."
          : "Sovereign Identity minting resumed — new mints are accepted again.",
      });
    } catch (e) {
      toast({ kind: "error", title: "Minting control failed", body: e instanceof Error ? e.message : "Try again." });
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Registry"
        title="Contracts"
        description="The on-chain backbone of the platform — seven verified contracts, one registry, zero custody."
        actions={
          <div className="flex items-center gap-2">
            <Badge tone="accent" dot>all verified</Badge>
            <Badge tone="neutral">v2.1.0</Badge>
          </div>
        }
      />

      <div className="grid gap-5 md:grid-cols-2">
        {REGISTRY.map((c) => {
          const address = CONTRACTS[c.key];
          const isIdentity = c.key === "identity";
          return (
            <Panel key={c.key} className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-display text-lg font-semibold tracking-tight text-ink">{c.name}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-muted">{c.purpose}</p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1.5">
                  <Badge tone="cyan">{c.standard}</Badge>
                  <ChainBadge chainId={1} />
                </div>
              </div>

              <div className="mt-4 flex items-center gap-2 rounded-xl border border-line bg-void/60 px-3 py-2.5">
                <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-cyanx">{address}</span>
                <CopyButton value={address} />
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2 text-[11px] text-faint">
                <span className="inline-flex items-center gap-1.5 text-accent">
                  <ShieldCheck className="size-3.5" />
                  Verified
                </span>
                <span>·</span>
                <span>deployed {formatDate(c.deployedAt)}</span>
                <span>·</span>
                <span className="inline-flex items-center gap-1">
                  <Lock className="size-3" />
                  immutable
                </span>
                {isIdentity && paused && (
                  <>
                    <span>·</span>
                    <Badge tone="gold">minting paused</Badge>
                  </>
                )}
              </div>

              <div className="mt-4 flex gap-2">
                <Button href="/scan" size="sm" variant="secondary" icon={<ExternalLink className="size-3.5" />} className="flex-1">
                  View on scan
                </Button>
                {isIdentity && (
                  <Button
                    size="sm"
                    variant={paused ? "outline" : "danger"}
                    icon={<PauseCircle className="size-3.5" />}
                    className="flex-1"
                    disabled={pending}
                    onClick={() => (paused ? void setMintingPaused(false) : setPauseOpen(true))}
                  >
                    {paused ? "Resume minting" : "Pause minting"}
                  </Button>
                )}
              </div>
            </Panel>
          );
        })}
      </div>

      <section className="space-y-4">
        <SectionHeading eyebrow="Assurance" title="Deployment pipeline" description="Every mainnet release passes the same gauntlet." className="max-w-lg" />
        <Panel className="p-6">
          <ol className="relative space-y-0">
            {PIPELINE.map((step, i) => (
              <li key={step.label} className="relative flex gap-4 pb-6 last:pb-0">
                {i < PIPELINE.length - 1 && (
                  <div className={`absolute left-[15px] top-8 h-full w-px ${step.state === "live" ? "bg-line" : "bg-accent/50"}`} />
                )}
                <span
                  className={`z-10 flex size-8 shrink-0 items-center justify-center rounded-full border text-xs ${
                    step.state === "live"
                      ? "border-gold/60 bg-gold/15 text-gold shadow-[0_0_16px_-4px_rgba(242,199,110,0.7)]"
                      : "border-accent/50 bg-accent/10 text-accent"
                  }`}
                >
                  {step.state === "live" ? "▲" : "✓"}
                </span>
                <div className="min-w-0 pt-0.5">
                  <div className="flex flex-wrap items-baseline gap-2.5">
                    <span className={`text-sm font-semibold ${step.state === "live" ? "text-gold" : "text-ink"}`}>{step.label}</span>
                    {step.state === "live" && <Badge tone="gold" dot>live</Badge>}
                  </div>
                  <p className="mt-1 text-xs text-muted">{step.detail}</p>
                </div>
              </li>
            ))}
          </ol>
        </Panel>
      </section>

      <Modal open={pauseOpen} onClose={() => setPauseOpen(false)} eyebrow="Emergency control" title="Pause minting?">
        <div className="space-y-5">
          <p className="text-sm leading-relaxed text-muted">
            Freezes new agent mints on the Sovereign Identity contract. Existing agents, transfers and royalties continue
            to function. Resumption is instant and permissioned.
          </p>
          <div className="rounded-xl border border-danger/30 bg-danger/5 p-4 text-xs leading-relaxed text-danger">
            Emergency pauses are broadcast immediately and recorded in the audit log with your admin key.
          </div>
          <div className="flex gap-3">
            <Button variant="ghost" full onClick={() => setPauseOpen(false)}>
              Keep minting
            </Button>
            <Button
              variant="danger"
              full
              disabled={pending}
              onClick={() => {
                void setMintingPaused(true);
                setPauseOpen(false);
              }}
            >
              Pause minting
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
