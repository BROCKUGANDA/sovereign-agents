"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Package, Plus, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Panel, EmptyState } from "@/components/ui/panel";
import { Field, Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { EthPrice } from "@/components/ui/address";
import { useWallet } from "@/stores/wallet";
import { ConnectButton } from "@/components/wallet/connect-modal";
import { getWagmiConfig } from "@/lib/chain/wagmi";
import {
  approveIdentityOnChain,
  fillOrderOnChain,
  getChainConfig,
  isApprovedForToken,
  orderFromListing,
  signListingOrder,
  waitForReceipt,
} from "@/lib/chain/client-tx";
import type { Agent } from "@/lib/types";

export interface BundleItemView {
  agentId: string;
  name: string;
  tagline: string;
  rarity: string;
  tokenId?: string;
  priceEth: number;
  hasOrder: boolean;
  order?: {
    seller: string;
    tokenId: string;
    paymentToken: string;
    price: string;
    nonce: string;
    deadline: string;
    signature: string;
  };
}

export interface BundleView {
  id: string;
  name: string;
  description?: string;
  seller: string;
  priceEth: number;
  status: string;
  createdAt: string;
  items: BundleItemView[];
}

export function BundlesMarket({ initialBundles }: { initialBundles: BundleView[] }) {
  const router = useRouter();
  const { toast } = useToast();
  const address = useWallet((s) => s.address);
  const [createOpen, setCreateOpen] = useState(false);
  const [owned, setOwned] = useState<Agent[]>([]);
  const [loadingOwned, setLoadingOwned] = useState(false);
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const total = useMemo(
    () => Object.values(selected).reduce((sum, v) => sum + (Number(v) || 0), 0),
    [selected]
  );

  const loadOwned = async () => {
    if (!address) return;
    setLoadingOwned(true);
    try {
      const res = await fetch(`/api/agents?owner=${address}`);
      const j = (await res.json()) as { agents?: Agent[] };
      setOwned((j.agents ?? []).filter((a) => a.status !== "draft" && !!a.tokenId));
    } catch {
      setOwned([]);
    } finally {
      setLoadingOwned(false);
    }
  };

  const openCreate = async () => {
    setError(null);
    setSelected({});
    setName("");
    setDescription("");
    setCreateOpen(true);
    await loadOwned();
  };

  const toggle = (agentId: string) => {
    setSelected((prev) => {
      const next = { ...prev };
      if (next[agentId]) delete next[agentId];
      else next[agentId] = "1.00";
      return next;
    });
  };

  const setPrice = (agentId: string, value: string) => {
    setSelected((prev) => ({ ...prev, [agentId]: value }));
  };

  const createBundle = async () => {
    if (!address) return;
    setError(null);
    const entries = Object.entries(selected);
    if (name.trim().length < 2) return setError("Give the bundle a name (2–60 characters)");
    if (entries.length < 2) return setError("Select at least two agents");
    for (const [id, raw] of entries) {
      const n = Number(raw);
      if (!Number.isFinite(n) || n <= 0) return setError(`Enter a valid price for ${owned.find((a) => a.id === id)?.name ?? id}`);
    }
    setBusy("create");
    try {
      const config = getWagmiConfig();
      const cfg = await getChainConfig();
      if (!cfg.contracts) throw new Error("Chain contracts are not deployed yet");
      const items: { agentId: string; priceEth: number; order: unknown }[] = [];
      for (const [agentId, raw] of entries) {
        const agent = owned.find((a) => a.id === agentId);
        if (!agent?.tokenId) throw new Error(`No token id for ${agentId}`);
        const tokenId = BigInt(agent.tokenId);
        if (!(await isApprovedForToken(config, tokenId, cfg.contracts.marketplace))) {
          const approveHash = await approveIdentityOnChain(config, cfg.contracts.marketplace, tokenId);
          await waitForReceipt(config, approveHash);
        }
        const priceEth = Number(raw);
        const order = await signListingOrder(config, address as `0x${string}`, tokenId, priceEth);
        items.push({ agentId, priceEth, order });
      }
      const res = await fetch("/api/marketplace/bundles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), description: description.trim() || undefined, items }),
      });
      const j = (await res.json().catch(() => ({}))) as { detail?: string; title?: string; error?: string };
      if (!res.ok) throw new Error(j.detail ?? j.title ?? j.error ?? `Request failed (${res.status})`);
      setCreateOpen(false);
      toast({ kind: "success", title: "Bundle listed", body: `${name.trim()} is live with ${items.length} signed orders.` });
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Bundle creation failed");
    } finally {
      setBusy(null);
    }
  };

  const buyBundle = async (bundle: BundleView) => {
    if (!address) return;
    setBusy(bundle.id);
    try {
      const config = getWagmiConfig();
      const hashes: string[] = [];
      for (const item of bundle.items) {
        if (!item.order) throw new Error(`${item.name} has no signed order`);
        const { order, signature } = orderFromListing(item.order);
        const hash = await fillOrderOnChain(config, order, signature);
        hashes.push(hash);
      }
      const res = await fetch(`/api/marketplace/bundles/${bundle.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "buy", txHashes: hashes }),
      });
      const j = (await res.json().catch(() => ({}))) as { detail?: string; title?: string; error?: string };
      if (!res.ok) throw new Error(j.detail ?? j.title ?? j.error ?? `Request failed (${res.status})`);
      toast({ kind: "success", title: "Bundle purchased", body: `${bundle.items.length} agents transferred to your wallet.` });
      router.refresh();
    } catch (e) {
      toast({ kind: "error", title: "Bundle purchase failed", body: e instanceof Error ? e.message : "Transaction failed" });
    } finally {
      setBusy(null);
    }
  };

  const cancelBundle = async (bundle: BundleView) => {
    setBusy(bundle.id);
    try {
      const res = await fetch(`/api/marketplace/bundles/${bundle.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cancel" }),
      });
      const j = (await res.json().catch(() => ({}))) as { detail?: string; title?: string; error?: string };
      if (!res.ok) throw new Error(j.detail ?? j.title ?? j.error ?? `Request failed (${res.status})`);
      toast({ kind: "info", title: "Bundle cancelled", body: `${bundle.name} is no longer active.` });
      router.refresh();
    } catch (e) {
      toast({ kind: "error", title: "Cancel failed", body: e instanceof Error ? e.message : "Request failed" });
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <div className="flex justify-end">
        {address ? (
          <Button variant="primary" icon={<Plus className="size-4" />} onClick={openCreate}>
            Create bundle
          </Button>
        ) : (
          <ConnectButton />
        )}
      </div>

      {initialBundles.length === 0 ? (
        <div className="mt-8">
          <EmptyState
            icon={<Package className="size-7" />}
            title="No active bundles"
            description="Group two or more minted agents into one sale. Each item carries its own signed EIP-712 order and settles via AgentMarketplace.fillOrder."
            action={address ? <Button variant="primary" onClick={openCreate}>Create the first bundle</Button> : <ConnectButton />}
          />
        </div>
      ) : (
        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          {initialBundles.map((bundle) => {
            const isSeller = !!address && address.toLowerCase() === bundle.seller.toLowerCase();
            return (
              <Panel key={bundle.id} className="p-6" data-testid="bundle-card">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="micro text-accent">Agent bundle · {bundle.items.length} items</div>
                    <h2 className="mt-1 font-display text-xl font-semibold text-ink">{bundle.name}</h2>
                    {bundle.description && <p className="mt-1 text-sm text-muted">{bundle.description}</p>}
                  </div>
                  <Badge tone="violet">{bundle.status}</Badge>
                </div>

                <div className="mt-4 divide-y divide-line/60 rounded-xl border border-line bg-obsidian/40">
                  {bundle.items.map((item) => (
                    <div key={item.agentId} className="flex items-center justify-between gap-3 px-4 py-3">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-ink">{item.name}</div>
                        <div className="truncate text-xs text-faint">
                          {item.rarity} · {item.tokenId ? `ERC-721 #${item.tokenId}` : "unminted"}
                        </div>
                      </div>
                      <EthPrice eth={item.priceEth} size="sm" />
                    </div>
                  ))}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="micro text-faint">Bundle total</div>
                    <EthPrice eth={bundle.priceEth} size="md" />
                  </div>
                  {isSeller ? (
                    <Button variant="danger" disabled={busy === bundle.id} onClick={() => cancelBundle(bundle)}>
                      <XCircle className="size-4" /> Cancel bundle
                    </Button>
                  ) : address ? (
                    <Button variant="primary" disabled={busy === bundle.id} onClick={() => buyBundle(bundle)}>
                      {busy === bundle.id ? "Settling bundle…" : `Buy bundle · ${bundle.priceEth} ETH`}
                    </Button>
                  ) : (
                    <ConnectButton />
                  )}
                </div>
                <p className="mt-4 border-t border-line pt-3 font-mono text-[9px] uppercase tracking-[0.16em] text-faint">
                  {bundle.items.length} on-chain fillOrder settlements · ERC-2981 royalties enforced per item
                </p>
              </Panel>
            );
          })}
        </div>
      )}

      <Modal open={createOpen} onClose={() => (busy === "create" ? undefined : setCreateOpen(false))} eyebrow="Sovereign Exchange" title="Create an agent bundle" wide>
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Bundle name" required>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Coder Squad" maxLength={60} />
            </Field>
            <Field label="Description" hint="optional">
              <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Why these agents belong together" maxLength={240} />
            </Field>
          </div>

          <div>
            <div className="micro mb-2 text-faint">Select at least two minted agents you own</div>
            {loadingOwned ? (
              <div className="h-24 animate-pulse rounded-xl bg-raised/60" />
            ) : owned.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line p-4 text-sm text-faint">
                No minted agents owned by this wallet. Forge and mint agents first.
              </p>
            ) : (
              <div className="space-y-2">
                {owned.map((agent) => {
                  const active = agent.id in selected;
                  return (
                    <div key={agent.id} className={`flex flex-wrap items-center gap-3 rounded-xl border px-4 py-3 ${active ? "border-accent/40 bg-accent/5" : "border-line bg-obsidian/40"}`}>
                      <input type="checkbox" checked={active} onChange={() => toggle(agent.id)} aria-label={`Include ${agent.name}`} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium text-ink">{agent.name}</div>
                        <div className="truncate text-xs text-faint">ERC-721 #{agent.tokenId} · {agent.rarity}</div>
                      </div>
                      {active && (
                        <div className="w-32">
                          <Input
                            type="number"
                            inputMode="decimal"
                            step="0.01"
                            min="0.01"
                            value={selected[agent.id]}
                            onChange={(e) => setPrice(agent.id, e.target.value)}
                            aria-label={`${agent.name} price in ETH`}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between rounded-xl border border-line bg-obsidian/50 px-4 py-3 text-sm">
            <span className="text-muted">Bundle total</span>
            <span className="font-mono text-ink">{Number.isFinite(total) ? total.toFixed(4) : "0"} ETH</span>
          </div>
          {error && <p className="text-xs text-danger">{error}</p>}
          <p className="text-[11px] leading-relaxed text-faint">
            Each agent is approved for the marketplace and signed independently. Buyers settle every item through
            AgentMarketplace.fillOrder; the platform verifies each receipt before transferring ownership records.
          </p>
          <div className="flex gap-3">
            <Button variant="secondary" full onClick={() => setCreateOpen(false)} disabled={busy === "create"}>
              Discard
            </Button>
            <Button variant="primary" full onClick={createBundle} disabled={busy === "create"}>
              {busy === "create" ? "Signing orders…" : "Approve + sign bundle"}
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
