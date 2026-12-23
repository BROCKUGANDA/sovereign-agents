"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Check, ExternalLink, Loader2, ShieldCheck, X } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { EthPrice, Identicon } from "@/components/ui/address";
import { truncateAddress } from "@/lib/format";
import { getWagmiConfig } from "@/lib/chain/wagmi";
import { fillOrderOnChain, orderFromListing } from "@/lib/chain/client-tx";
import { PUBLIC_CHAIN } from "@/lib/chain/public-config";
import type { Listing } from "@/lib/types";

type Phase = "review" | "signing" | "confirming" | "done" | "error";

/**
 * Dedicated purchase confirmation dialog for the Sovereign Exchange.
 * Shows the exact order (seller, token, price, royalty, fee, seller proceeds),
 * then asks the wallet to broadcast `AgentMarketplace.fillOrder` and waits for
 * on-chain confirmation before reporting success.
 */
export function BuyConfirmModal({
  open,
  onClose,
  listing,
  agentName,
  royaltyBps,
  platformFeeBps,
  onPurchased,
}: {
  open: boolean;
  onClose: () => void;
  listing: Listing | null;
  agentName: string;
  royaltyBps: number;
  platformFeeBps: number;
  onPurchased?: () => void;
}) {
  const [phase, setPhase] = useState<Phase>("review");
  const [error, setError] = useState<string | null>(null);
  const [txHash, setTxHash] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      const t = setTimeout(() => {
        setPhase("review");
        setError(null);
        setTxHash(null);
      }, 0);
      return () => clearTimeout(t);
    }
  }, [open, listing?.id]);

  if (!listing) return null;

  const price = listing.order ? Number(listing.order.price) / 1e18 : listing.priceEth;
  const royalty = (price * royaltyBps) / 10000;
  const fee = (price * platformFeeBps) / 10000;
  const proceeds = Math.max(0, price - royalty - fee);
  const disarmed = phase === "signing" || phase === "confirming";

  const confirm = async () => {
    if (!listing.order) {
      setError("This listing has no signed on-chain order yet. Ask the seller to re-list.");
      setPhase("error");
      return;
    }
    setError(null);
    setPhase("signing");
    try {
      const config = getWagmiConfig();
      const { order, signature } = orderFromListing(listing.order);
      const hash = await fillOrderOnChain(config, order, signature);
      setTxHash(hash);
      setPhase("confirming");
      // wait for the on-chain receipt through the platform verifier
      const started = Date.now();
      for (;;) {
        if (Date.now() - started > 120_000) throw new Error("Timed out waiting for on-chain confirmation");
        const res = await fetch("/api/tx", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ kind: "buy", hash, title: `Purchase ${agentName}`, payload: { listingId: listing.id } }),
        });
        if (res.status === 404 || res.status === 425) {
          await new Promise((r) => setTimeout(r, 1500));
          continue;
        }
        if (!res.ok) {
          const p = (await res.json().catch(() => ({}))) as { detail?: string; title?: string };
          throw new Error(p.detail ?? p.title ?? "Purchase verification failed");
        }
        setPhase("done");
        onPurchased?.();
        return;
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Transaction failed");
      setPhase("error");
    }
  };

  return (
    <Modal
      open={open}
      onClose={disarmed ? undefined : onClose}
      eyebrow="Sovereign Exchange"
      title={`Confirm purchase · ${agentName}`}
    >
      {phase === "done" ? (
        <div className="py-3 text-center">
          <div className="mx-auto flex size-14 items-center justify-center rounded-full border border-accent/50 bg-accent/10">
            <Check className="size-6 text-accent" />
          </div>
          <p className="mt-4 font-display text-lg font-semibold text-ink">Purchase finalized</p>
          <p className="mt-1 text-xs text-muted">Ownership transferred on-chain and recorded by the platform.</p>
          {txHash && (
            <p className="mt-3 break-all font-mono text-[10px] text-faint">{txHash}</p>
          )}
          <div className="mt-5 flex gap-3">
            {txHash && (
              <a
                href={`/scan/${txHash}`}
                className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-line text-sm font-medium text-muted hover:text-cyanx"
              >
                Receipt <ExternalLink className="size-3.5" />
              </a>
            )}
            <Button variant="primary" className="h-11 flex-1" onClick={onClose}>
              Done
            </Button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-3 rounded-xl border border-line bg-obsidian/50 p-4">
            <Identicon seed={listing.seller} size={30} />
            <div className="min-w-0 flex-1">
              <div className="micro !text-[9px] text-faint">seller</div>
              <div className="truncate font-mono text-xs text-ink">{truncateAddress(listing.seller, 6)}</div>
            </div>
            <div className="text-right">
              <div className="micro !text-[9px] text-faint">token</div>
              <div className="font-mono text-xs text-ink">#{listing.order?.tokenId ?? "—"}</div>
            </div>
          </div>

          <div className="mt-4 space-y-2.5 rounded-xl border border-line bg-obsidian/50 p-4 text-sm">
            <Row label="Price" value={<EthPrice eth={price} size="sm" className="font-semibold text-ink" />} />
            <Row label={`Creator royalty (ERC-2981 · ${royaltyBps / 100}%)`} value={<span className="font-mono text-xs text-ink">{royalty.toFixed(4)} ETH</span>} />
            <Row label={`Platform fee (${platformFeeBps / 100}%)`} value={<span className="font-mono text-xs text-ink">{fee.toFixed(4)} ETH</span>} />
            <Row label="Seller proceeds" value={<span className="font-mono text-xs text-ink">{proceeds.toFixed(4)} ETH</span>} />
            <div className="flex items-baseline justify-between gap-3 border-t border-line pt-2.5">
              <span className="micro micro-bright">You pay</span>
              <span className="font-mono text-base font-semibold text-ink">{price} ETH</span>
            </div>
          </div>

          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-line bg-raised/30 px-4 py-3">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-accent" />
            <p className="text-[11px] leading-relaxed text-muted">
              Your wallet will broadcast <span className="font-mono text-ink">AgentMarketplace.fillOrder</span> on {PUBLIC_CHAIN.name} (chain {PUBLIC_CHAIN.chainId}).
              Payment, royalty, fee and NFT transfer settle atomically in one transaction.
            </p>
          </div>

          {phase === "error" && (
            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-danger/40 bg-danger/10 px-4 py-3">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-danger" />
              <p className="text-[11px] leading-relaxed text-danger">{error ?? "The transaction failed."}</p>
            </div>
          )}

          {(phase === "signing" || phase === "confirming") && (
            <div className="mt-4 flex items-center gap-3 rounded-xl border border-accent/30 bg-accent/5 px-4 py-3 text-xs text-muted">
              <Loader2 className="size-4 animate-spin text-accent" />
              {phase === "signing" ? "Waiting for wallet signature…" : "Waiting for on-chain confirmation…"}
            </div>
          )}

          <div className="mt-5 flex gap-3">
            <button
              onClick={onClose}
              disabled={disarmed}
              className="h-11 flex-1 rounded-xl border border-line text-sm font-medium text-muted transition-colors hover:text-ink disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              onClick={confirm}
              disabled={disarmed || !listing.order}
              className="h-11 flex-[1.6] rounded-xl bg-spectrum text-sm font-semibold text-void transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {phase === "signing" ? "Signing…" : phase === "confirming" ? "Confirming…" : `Sign & pay ${price} ETH`}
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className="text-muted">{label}</span>
      {value}
    </div>
  );
}

export { X };
