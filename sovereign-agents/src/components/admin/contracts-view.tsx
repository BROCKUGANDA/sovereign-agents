"use client";

import { useEffect, useState } from "react";
import { Check, Copy, ExternalLink, PauseCircle, ShieldCheck } from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { formatDate } from "@/lib/format";
import { useApi } from "@/components/dashboard/data";
import { PageHeader, Panel } from "@/components/ui/panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ChainBadge } from "@/components/ui/chain";
import { Modal } from "@/components/ui/modal";
import { getWagmiConfig } from "@/lib/chain/wagmi";
import { setMintingPausedOnChain } from "@/lib/chain/client-tx";

type ContractKey = "identity" | "assets" | "marketplace" | "auction" | "license" | "delegation" | "fees";

interface ContractMeta {
  key: ContractKey;
  name: string;
  standard: string;
  purpose: string;
}

const REGISTRY: ContractMeta[] = [
  { key: "identity", name: "Sovereign Identity", standard: "ERC-721", purpose: "Agent identity, ownership, provenance and royalty configuration (ERC-2981)." },
  { key: "assets", name: "Sovereign Assets", standard: "ERC-1155", purpose: "Equipment, skins and capability modules bound to agent identities." },
  { key: "marketplace", name: "Sovereign Exchange", standard: "Marketplace", purpose: "EIP-712 signed orders, atomic settlement and royalty/fee routing." },
  { key: "auction", name: "Auction House", standard: "Auction", purpose: "English auctions with bid escrow and automatic settlement." },
  { key: "license", name: "License Registry", standard: "License", purpose: "On-chain license issuance, scopes, terms and expiry enforcement." },
  { key: "delegation", name: "Delegation Controller", standard: "Delegation", purpose: "Delegate runtime and deployment rights without transferring ownership." },
  { key: "fees", name: "Fee Router", standard: "Fees", purpose: "Protocol fee collection, splits and timelocked parameter updates." },
];

interface ChainInfo {
  configured: boolean;
  rpcOk: boolean;
  blockNumber: number | null;
  chainId: number;
  name: string;
  explorerUrl: string;
  deployedAt: string | null;
  deployer: string | null;
  contracts: Record<ContractKey, string> | null;
  indexer: { enabled: boolean; lastBlock: number | null; eventCount: number };
}

interface PlatformConfig {
  platformFeeBps: number;
  mintingPaused: boolean;
  isAdmin: boolean;
  role: string | null;
}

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

/** Live on-chain status for the contract suite (block height, deploy info, indexer). */
function useChainInfo() {
  const { data } = useApi<ChainInfo>("/api/chain");
  return data;
}

export function AdminContracts() {
  const { toast } = useToast();
  const config = useApi<PlatformConfig>("/api/platform/config");
  const chain = useChainInfo();
  const [pausedOverride, setPausedOverride] = useState<boolean | null>(null);
  const paused = pausedOverride ?? config.data?.mintingPaused ?? false;
  const [pauseOpen, setPauseOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [now, setNow] = useState<string>("");

  useEffect(() => {
    const t = setTimeout(() => setNow(formatDate(new Date())), 0);
    return () => clearTimeout(t);
  }, []);

  const setMintingPaused = async (next: boolean) => {
    setPending(true);
    try {
      // 1. Broadcast the on-chain admin transaction (setMintingPaused) if the wallet is connected.
      const wa = config.data;
      if (wa?.isAdmin) {
        const hash = await setMintingPausedOnChain(getWagmiConfig(), next);
        // verify the receipt on the server before updating the record
        const verify = await fetch("/api/platform/mint-pause", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ paused: next, hash }),
        });
        if (!verify.ok) {
          const p = (await verify.json().catch(() => ({}))) as { detail?: string; title?: string };
          throw new Error(p.detail ?? p.title ?? "On-chain pause transaction failed");
        }
        setPausedOverride(next);
      } else {
        const res = await fetch("/api/platform/config", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mintingPaused: next }),
        });
        if (!res.ok) {
          const p = (await res.json().catch(() => ({}))) as { title?: string; detail?: string };
          throw new Error(p.detail ?? p.title ?? "Update failed");
        }
        if (res.status === 202) {
          toast({ kind: "info", title: "Approval requested", body: "An owner must approve this change before it applies." });
          config.refetch();
          return;
        }
        setPausedOverride(next);
      }
      config.refetch();
      toast({
        kind: "chain",
        title: next ? "Minting paused" : "Minting resumed",
        body: next
          ? "AgentIdentityNFT.setMintingPaused(true) confirmed on-chain and recorded in the audit log."
          : "AgentIdentityNFT.setMintingPaused(false) confirmed on-chain — new mints are accepted again.",
      });
    } catch (e) {
      toast({ kind: "error", title: "Minting control failed", body: e instanceof Error ? e.message : "Try again." });
    } finally {
      setPending(false);
    }
  };

  const contracts = chain?.contracts ?? null;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Registry"
        title="Contracts"
        description="The on-chain backbone of the platform — seven contracts deployed on the configured chain, with live status from the RPC."
        actions={
          <div className="flex items-center gap-2">
            {chain?.configured ? <Badge tone="accent" dot>live</Badge> : <Badge tone="gold" dot>not configured</Badge>}
            {chain && <ChainBadge chainId={chain.chainId} />}
          </div>
        }
      />

      {/* live network strip */}
      <Panel className="p-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <div className="micro !text-[9px] text-faint">Chain</div>
            <div className="mt-1 text-sm font-semibold text-ink">{chain ? `${chain.name} · ${chain.chainId}` : "…"}</div>
          </div>
          <div>
            <div className="micro !text-[9px] text-faint">Block height</div>
            <div className="mt-1 font-mono text-sm text-ink">{chain?.blockNumber != null ? `#${chain.blockNumber.toLocaleString()}` : chain?.rpcOk === false ? "RPC unreachable" : "…"}</div>
          </div>
          <div>
            <div className="micro !text-[9px] text-faint">Indexer</div>
            <div className="mt-1 font-mono text-sm text-ink">
              {chain?.indexer?.enabled ? `${chain.indexer.eventCount} events · block ${chain.indexer.lastBlock ?? "—"}` : "inactive"}
            </div>
          </div>
          <div>
            <div className="micro !text-[9px] text-faint">Deployer</div>
            <div className="mt-1 truncate font-mono text-xs text-ink">{chain?.deployer ?? "—"}</div>
          </div>
        </div>
      </Panel>

      <div className="grid gap-5 md:grid-cols-2">
        {REGISTRY.map((c) => {
          const address = contracts?.[c.key] ?? "";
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
                  {chain && <ChainBadge chainId={chain.chainId} />}
                </div>
              </div>

              <div className="mt-4 flex items-center gap-2 rounded-xl border border-line bg-void/60 px-3 py-2.5">
                <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-cyanx">{address || "not deployed"}</span>
                {address && <CopyButton value={address} />}
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2 text-[11px] text-faint">
                <span className={`inline-flex items-center gap-1.5 ${address ? "text-accent" : "text-gold"}`}>
                  <ShieldCheck className="size-3.5" />
                  {address ? "Deployed" : "Pending"}
                </span>
                {chain?.deployedAt && (
                  <>
                    <span>·</span>
                    <span>deployed {formatDate(chain.deployedAt)}</span>
                  </>
                )}
                <span>·</span>
                <span>chain id {chain?.chainId ?? "—"}</span>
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

      <Modal open={pauseOpen} onClose={() => setPauseOpen(false)} eyebrow="Emergency control" title="Pause minting?">
        <div className="space-y-5">
          <p className="text-sm leading-relaxed text-muted">
            Calls <span className="font-mono text-ink">AgentIdentityNFT.setMintingPaused(true)</span> on-chain. Existing agents,
            transfers and royalties continue to function. Resumption is instant and permissioned.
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
      {now && <span className="sr-only">chain view loaded {now}</span>}
    </div>
  );
}
