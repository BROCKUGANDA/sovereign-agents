"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Heart, Radio, Share2, ArrowRight } from "lucide-react";
import type { Agent } from "@/lib/types";
import { formatEth, formatNumber, truncateAddress } from "@/lib/format";
import { TimeUntil } from "@/components/ui/time";
import { useWallet } from "@/stores/wallet";
import { useTx } from "@/components/providers";
import { useToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/ui/badge";
import { Field, Input, Select } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Panel } from "@/components/ui/panel";
import { EthPrice } from "@/components/ui/address";
import { cn } from "@/lib/utils";
import { getWagmiConfig } from "@/lib/chain/wagmi";
import { approveIdentityOnChain, transferIdentityOnChain, cancelOrderOnChain, cancelAuctionOnChain, getChainConfig, signListingOrder, isApprovedForToken, createAuctionOnChain, waitForReceipt } from "@/lib/chain/client-tx";
export interface ActionListing {
  id: string;
  type: "fixed" | "auction";
  priceEth: number;
  topOfferEth?: number;
  endsAt?: string;
  seller: string;
  offerCount: number;
  /** On-chain AgentAuction id for auctions. */
  auctionId?: string;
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

const ETH_RE = /^0x[a-fA-F0-9]{40}$/;

/* ── flagship action bar: favorite / share / listing / owner tools ── */

export function AgentActions({
  agent,
  listing,
  liveOn,
}: {
  agent: Agent;
  listing: ActionListing | null;
  liveOn?: { platform: string; region: string } | null;
}) {
  const router = useRouter();
  const address = useWallet((s) => s.address);
  const { runTx } = useTx();
  const { toast } = useToast();

  const [fav, setFav] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);

  const isOwner = !!address && address.toLowerCase() === agent.owner.toLowerCase();
  const isSeller = !!address && !!listing && address.toLowerCase() === listing.seller.toLowerCase();

  const favCount = agent.favorites + (fav ? 1 : 0);

  const share = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast({ kind: "info", title: "Link copied", body: `${agent.name} is ready to share` });
    } catch {
      toast({ kind: "error", title: "Copy failed", body: "Clipboard is unavailable in this context" });
    }
  };

  const cancelListing = () => {
    if (!listing) return;
    const config = getWagmiConfig();
    const order = listing.order;
    const isOnChainAuction = listing.type === "auction" && !!listing.auctionId;
    if (!isOnChainAuction && !order) {
      // Off-chain/seed listings have no on-chain order; cancel via the API.
      void (async () => {
        try {
          const res = await fetch(`/api/marketplace/listings/${listing.id}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "cancel" }),
          });
          if (!res.ok) {
            const problem = (await res.json().catch(() => ({}))) as { title?: string; detail?: string };
            throw new Error(problem.detail ?? problem.title ?? "Cancel failed");
          }
          toast({ kind: "info", title: "Listing cancelled", body: `${agent.name} is off the exchange — ownership is unchanged` });
          router.refresh();
        } catch (e) {
          toast({ kind: "error", title: "Cancel failed", body: e instanceof Error ? e.message : "The exchange rejected the cancellation" });
        }
      })();
      return;
    }
    runTx({
      kind: isOnChainAuction ? "auction-cancel" : "cancel-listing",
      title: `Cancel ${isOnChainAuction ? "auction" : "listing"} — ${agent.name}`,
      summary: [
        { label: "Agent", value: agent.name },
        { label: "Listing", value: isOnChainAuction ? `Auction #${listing.auctionId}` : "Fixed price" },
        { label: "Ask", value: `${formatEth(listing.priceEth)} ETH` },
      ],
      payload: { listingId: listing.id, auctionId: listing.auctionId },
      send: isOnChainAuction
        ? () => cancelAuctionOnChain(config, BigInt(listing.auctionId!))
        : () => cancelOrderOnChain(config, BigInt(order!.nonce), BigInt(order!.tokenId)),
      onSuccess: () => {
        toast({ kind: "chain", title: isOnChainAuction ? "Auction cancelled" : "Listing cancelled", body: `${agent.name} is off the exchange — ownership is unchanged` });
        router.refresh();
      },
    });
  };

  return (
    <>
      <Panel className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          {/* left: engagement */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setFav((v) => !v)}
              aria-pressed={fav}
              aria-label={fav ? "Remove from favorites" : "Add to favorites"}
              className={cn(
                "flex h-10 items-center gap-2 rounded-xl border px-3.5 text-sm transition-all active:scale-95",
                fav
                  ? "border-magenta/50 bg-magenta/10 text-magenta"
                  : "border-line bg-raised/50 text-muted hover:border-magenta/40 hover:text-magenta"
              )}
            >
              <Heart className={cn("size-4", fav && "fill-current")} />
              <span className="font-mono text-xs">{formatNumber(favCount)}</span>
            </button>
            <Button variant="secondary" size="md" icon={<Share2 className="size-4" />} onClick={share}>
              Share
            </Button>
            <Button variant="ghost" size="md" href={`/genesis/reveal/${agent.id}`}>
              Genesis reveal
            </Button>
            <Button variant="ghost" size="md" href={`/agents/${agent.id}/passport`}>
              Agent passport
            </Button>
            <Button variant="ghost" size="md" href={`/arena/agents/${agent.id}`}>
              Arena profile
            </Button>
          </div>

          {/* right: primary paths */}
          <div className="flex flex-wrap items-center gap-3">
            {listing ? (
              <>
                <div className="mr-1 text-right">
                  <div className="micro !text-[9px] text-faint">
                    {listing.type === "auction" ? "current top bid" : "asking price"}
                  </div>
                  <EthPrice
                    eth={listing.type === "auction" ? listing.topOfferEth ?? listing.priceEth : listing.priceEth}
                    size="md"
                    usd
                    className="mt-0.5"
                  />
                </div>
                <Button
                  variant="primary"
                  size="lg"
                  href={`/marketplace?listing=${listing.id}`}
                  trailing={<ArrowRight className="size-4" />}
                >
                  View listing
                </Button>
                {isSeller && !(listing.type === "auction" && (listing.topOfferEth ?? 0) > 0) && (
                  <Button variant="danger" size="md" onClick={cancelListing}>
                    Cancel listing
                  </Button>
                )}
              </>
            ) : isOwner ? (
              <>
                <Button variant="primary" size="lg" onClick={() => setListOpen(true)}>
                  List for sale
                </Button>
                <Button variant="outline" size="md" onClick={() => setTransferOpen(true)}>
                  Transfer
                </Button>
              </>
            ) : (
              <div className="flex flex-col items-end gap-1.5">
                <Button variant="gold" size="lg" disabled>
                  Make offer
                </Button>
                <span className="micro !text-[9px] text-faint">offers open once the owner lists</span>
              </div>
            )}
          </div>
        </div>

        {/* context strip */}
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line pt-4">
          {listing ? (
            <span className="flex items-center gap-2 text-xs text-muted">
              {listing.type === "auction" ? (
                <>
                  <span className="text-gold">auction</span> ends in
                  <span className="font-mono text-ink">{listing.endsAt ? <TimeUntil at={listing.endsAt} ended="ended" /> : "soon"}</span>
                  · {listing.offerCount} active {listing.offerCount === 1 ? "offer" : "offers"}
                </>
              ) : (
                <>
                  fixed ask <span className="font-mono text-ink">{formatEth(listing.priceEth)} ETH</span>
                  · {listing.offerCount} active {listing.offerCount === 1 ? "offer" : "offers"}
                </>
              )}
            </span>
          ) : liveOn ? (
            <span className="flex items-center gap-2 text-xs text-muted">
              <Radio className="size-3.5 text-accent" aria-hidden />
              Live on {liveOn.platform} · {liveOn.region}
              <StatusPill status="live" />
            </span>
          ) : (
            <span className="text-xs text-faint">
              Runtime {agent.runtime.status} · {agent.runtime.provider === "unbound" ? "identity unbound from any model" : `${agent.runtime.provider} / ${agent.runtime.model}`}
            </span>
          )}
          <span className="text-xs text-faint">
            {agent.royaltyBps / 100}% royalty to creator · enforced ERC-2981
          </span>
          {isOwner && !listing && (
            <span className="text-xs text-accent">you hold this identity — it answers to your key</span>
          )}
        </div>
      </Panel>

      <ListForSaleModal
        open={listOpen}
        onClose={() => setListOpen(false)}
        agent={agent}
        address={address}
        onSubmit={(type, priceEth) => {
          setListOpen(false);
          const config = getWagmiConfig();
          const tokenId = agent.tokenId ? BigInt(agent.tokenId) : null;
          const isAuction = type === "auction";
          runTx({
            kind: isAuction ? "auction-create" : "list",
            title: `List ${agent.name} for ${formatEth(priceEth)} ETH`,
            summary: [
              { label: "Agent", value: agent.name },
              { label: "Format", value: isAuction ? "Auction · 24h window · AgentAuction" : "Fixed price" },
              { label: "Ask", value: `${formatEth(priceEth)} ETH` },
              { label: "Creator royalty", value: `${agent.royaltyBps / 100}% · ERC-2981` },
              { label: "Exchange fee", value: "2.5% on sale" },
            ],
            payload: { agentId: agent.id, type, priceEth },
            send: tokenId !== null
              ? async () => {
                  const cfg = await getChainConfig();
                  if (!cfg.contracts) throw new Error("Chain contracts are not deployed yet");
                  if (isAuction) {
                    // Approve the auction contract (operator for settlement), wait for it to mine, then open the auction on-chain.
                    if (!(await isApprovedForToken(config, tokenId, cfg.contracts.auction))) {
                      const approveHash = await approveIdentityOnChain(config, cfg.contracts.auction, tokenId);
                      await waitForReceipt(config, approveHash);
                    }
                    return createAuctionOnChain(config, tokenId, String(priceEth), 24 * 3600);
                  }
                  return approveIdentityOnChain(config, cfg.contracts.marketplace, tokenId);
                }
              : undefined,
            onSuccess: async (tx) => {
              if (isAuction) {
                toast({
                  kind: "success",
                  title: "Auction is live",
                  body: `${agent.name} is open for bids on AgentAuction — bids are escrowed on-chain and settled atomically`,
                });
                router.refresh();
                return;
              }
              try {
                let order:
                  | {
                      seller: string;
                      tokenId: string;
                      paymentToken: string;
                      price: string;
                      nonce: string;
                      deadline: string;
                      signature: string;
                    }
                  | undefined;
                if (type === "fixed") {
                  if (!address || tokenId === null) throw new Error("Connect the owner wallet to sign the sell order");
                  order = await signListingOrder(config, address as `0x${string}`, tokenId, priceEth);
                }
                const res = await fetch("/api/marketplace/listings", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    agentId: agent.id,
                    type,
                    priceEth,
                    seller: address,
                    txHash: tx.hash,
                    order,
                  }),
                });
                if (!res.ok) {
                  const problem = (await res.json().catch(() => ({}))) as { title?: string; detail?: string };
                  throw new Error(problem.detail ?? problem.title ?? "listing failed");
                }
                toast({
                  kind: "success",
                  title: "Listing is live",
                  body: type === "fixed"
                    ? `${agent.name} is listed on the Sovereign Exchange with a signed EIP-712 sell order`
                    : `${agent.name} auction is open on the Sovereign Exchange`,
                });
              } catch (e) {
                toast({ kind: "error", title: "Listing sync failed", body: e instanceof Error ? e.message : "The transaction confirmed but the exchange record was not created" });
              }
              router.refresh();
            },
          });
        }}
      />

      <TransferModal
        open={transferOpen}
        onClose={() => setTransferOpen(false)}
        agent={agent}
        address={address}
        onSubmit={(to) => {
          setTransferOpen(false);
          const config = getWagmiConfig();
          const tokenId = agent.tokenId ? BigInt(agent.tokenId) : null;
          runTx({
            kind: "transfer",
            title: `Transfer ${agent.name}`,
            summary: [
              { label: "Agent", value: agent.name },
              { label: "From", value: address ? truncateAddress(address) : "—" },
              { label: "To", value: truncateAddress(to) },
            ],
            payload: { agentId: agent.id, to },
            send: tokenId !== null ? () => transferIdentityOnChain(config, to as `0x${string}`, tokenId) : undefined,
            onSuccess: () => {
              toast({ kind: "success", title: "Ownership transferred", body: `${agent.name} has a new sovereign holder` });
              router.refresh();
            },
          });
        }}
      />
    </>
  );
}

/* ── list for sale modal ── */

function ListForSaleModal({
  open,
  onClose,
  agent,
  address,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  agent: Agent;
  address: string | null;
  onSubmit: (type: "fixed" | "auction", priceEth: number) => void;
}) {
  const [type, setType] = useState<"fixed" | "auction">("fixed");
  const [price, setPrice] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    const n = Number.parseFloat(price);
    if (!price.trim() || Number.isNaN(n)) {
      setError("Enter a price in ETH");
      return;
    }
    if (n < 0.01) {
      setError("Minimum ask is 0.01 ETH");
      return;
    }
    if (n > 1000) {
      setError("Above 1000 ETH looks like a typo — contact the exchange for high-value sales");
      return;
    }
    setError(null);
    onSubmit(type, n);
    setPrice("");
    setType("fixed");
  };

  const est = Number.parseFloat(price);
  const net = Number.isNaN(est) ? null : est * 0.975;

  return (
    <Modal open={open} onClose={onClose} eyebrow="Exchange" title={`List ${agent.name} for sale`}>
      <div className="space-y-5">
        <Field label="Listing format" hint={type === "auction" ? "24h window · reserve = ask" : undefined}>
          <Select value={type} onChange={(e) => setType(e.target.value as "fixed" | "auction")}>
            <option value="fixed">Fixed price — instant sale at ask</option>
            <option value="auction">Auction — bidders compete upward</option>
          </Select>
        </Field>

        <Field
          label="Asking price"
          required
          error={error ?? undefined}
          hint={type === "auction" ? "reserve price — bidding starts here" : "buy-now price"}
        >
          <Input
            value={price}
            onChange={(e) => {
              setPrice(e.target.value);
              if (error) setError(null);
            }}
            onKeyDown={(e) => e.key === "Enter" && submit()}
            inputMode="decimal"
            placeholder="0.00"
            className="font-mono text-lg"
          />
        </Field>

        <div className="space-y-2 rounded-xl border border-line bg-obsidian/50 p-4 text-sm">
          <div className="flex justify-between">
            <span className="text-muted">You receive on sale</span>
            <span className="font-mono text-ink">{net !== null ? `${formatEth(net)} ETH` : "—"} <span className="text-faint">(after 2.5% fee)</span></span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted">Creator royalty</span>
            <span className="font-mono text-ink">{agent.royaltyBps / 100}% <span className="text-faint">ERC-2981 · on every sale</span></span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted">Seller</span>
            <span className="font-mono text-xs text-faint">{address ? truncateAddress(address) : "—"}</span>
          </div>
        </div>

        <p className="text-xs leading-relaxed text-faint">
          The listing is written to the Sovereign Exchange contract after your transaction confirms. You can cancel
          any time before a sale — the asset never leaves your key.
        </p>

        <div className="flex gap-3">
          <Button variant="secondary" size="md" full onClick={onClose}>
            Discard
          </Button>
          <Button variant="primary" size="md" full onClick={submit}>
            Continue to signing
          </Button>
        </div>
      </div>
    </Modal>
  );
}

/* ── transfer modal ── */

function TransferModal({
  open,
  onClose,
  agent,
  address,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  agent: Agent;
  address: string | null;
  onSubmit: (to: string) => void;
}) {
  const [to, setTo] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    const v = to.trim();
    if (!ETH_RE.test(v)) {
      setError("Enter a valid receiving address — 0x followed by 40 hex characters");
      return;
    }
    if (address && v.toLowerCase() === address.toLowerCase()) {
      setError("That is your own address — nothing would change hands");
      return;
    }
    setError(null);
    onSubmit(v);
    setTo("");
  };

  return (
    <Modal open={open} onClose={onClose} eyebrow="Identity contract" title={`Transfer ${agent.name}`}>
      <div className="space-y-5">
        <Field label="Recipient address" required error={error ?? undefined} hint="double-check — transfers are final">
          <Input
            value={to}
            onChange={(e) => {
              setTo(e.target.value);
              if (error) setError(null);
            }}
            onKeyDown={(e) => e.key === "Enter" && submit()}
            placeholder="0x…"
            className="font-mono"
          />
        </Field>

        <div className="space-y-2 rounded-xl border border-line bg-obsidian/50 p-4 text-sm">
          <div className="flex justify-between">
            <span className="text-muted">Asset</span>
            <span className="text-ink">
              {agent.name} <span className="font-mono text-xs text-faint">#{agent.tokenId ?? "—"}</span>
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted">From</span>
            <span className="font-mono text-xs text-faint">{address ? truncateAddress(address) : "—"}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted">To</span>
            <span className="font-mono text-xs text-ink">{to ? truncateAddress(to) : "0x…"}</span>
          </div>
        </div>

        <p className="text-xs leading-relaxed text-faint">
          The sovereign identity contract re-points to the new holder. Provenance records the hand-off permanently —
          this cannot be undone once confirmed.
        </p>

        <div className="flex gap-3">
          <Button variant="secondary" size="md" full onClick={onClose}>
            Discard
          </Button>
          <Button variant="primary" size="md" full onClick={submit}>
            Continue to signing
          </Button>
        </div>
      </div>
    </Modal>
  );
}
