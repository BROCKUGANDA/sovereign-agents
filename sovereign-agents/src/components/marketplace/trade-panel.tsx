"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Gavel, Info, Tag, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, MicroLabel, StatusPill } from "@/components/ui/badge";
import { Panel } from "@/components/ui/panel";
import { AddressChip, EthPrice, Identicon } from "@/components/ui/address";
import { Field, Input, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { useTx } from "@/components/providers";
import { useWallet } from "@/stores/wallet";
import { ConnectButton } from "@/components/wallet/connect-modal";
import { formatEth, truncateAddress } from "@/lib/format";
import { TimeUntil } from "@/components/ui/time";
import type { Listing, Offer } from "@/lib/types";
import { Countdown, useCountdownMs } from "./countdown";
import { BuyConfirmModal } from "./buy-confirm";
import { PUBLIC_CHAIN } from "@/lib/chain/public-config";
import { minimumAuctionBid } from "@/lib/marketplace-math";
import { getWagmiConfig } from "@/lib/chain/wagmi";
import { bidOnChain, cancelAuctionOnChain, cancelOrderOnChain, orderFromListing, settleAuctionOnChain, transferIdentityOnChain } from "@/lib/chain/client-tx";

const BID_STEP = 0.05;
const PLATFORM_FEE = 0.025;

/* ── trade panel: fixed-price buy / auction bids / offers ── */

export function TradePanel({
  listing,
  agentName,
  royaltyBps,
}: {
  listing: Listing;
  agentName: string;
  royaltyBps: number;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const { runTx } = useTx();
  const address = useWallet((s) => s.address);

  const [offers, setOffers] = useState<Offer[]>(listing.offers);
  const [topBid, setTopBid] = useState<number>(listing.topOfferEth ?? 0);
  const [bidAmount, setBidAmount] = useState("");
  const [bidError, setBidError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);
  const [offerOpen, setOfferOpen] = useState(false);
  const [buyOpen, setBuyOpen] = useState(false);
  const [offerAmount, setOfferAmount] = useState("");
  const [offerMessage, setOfferMessage] = useState("");
  const [offerError, setOfferError] = useState<string | undefined>();

  /* re-sync when the server ships fresh listing state (adjust during render) */
  const [syncedListing, setSyncedListing] = useState(listing);
  if (listing !== syncedListing) {
    setSyncedListing(listing);
    setOffers(listing.offers);
    setTopBid(listing.topOfferEth ?? 0);
  }

  const isSeller = !!address && address === listing.seller;
  const isActive = listing.status === "active";
  const isAuction = listing.type === "auction";
  const endsInMs = useCountdownMs(listing.endsAt);
  const auctionEnded = !!listing.endsAt && endsInMs !== null && endsInMs <= 0;
  const openBids = useMemo(() => offers.filter((o) => o.status === "active"), [offers]);
  const topOffer = useMemo(
    () => openBids.reduce<Offer | undefined>((best, o) => (!best || o.amountEth > best.amountEth ? o : best), undefined),
    [openBids]
  );
  const minBid = useMemo(() => {
    if (!isAuction) return (listing.topOfferEth ?? 0) + BID_STEP;
    if (listing.auctionId) return minimumAuctionBid(topBid, listing.priceEth);
    return (topBid || listing.priceEth) + BID_STEP;
  }, [isAuction, listing.auctionId, listing.priceEth, listing.topOfferEth, topBid]);

  const royalty = (listing.priceEth * royaltyBps) / 10000;
  const fee = listing.priceEth * PLATFORM_FEE;
  const proceeds = listing.priceEth - royalty - fee;

  /* ── flows ── */

  const buy = () => setBuyOpen(true);

  const cancel = () => {
    const config = getWagmiConfig();
    const order = listing.order;
    const isOnChainAuction = isAuction && !!listing.auctionId;
    if (!isOnChainAuction && !order) {
      // Off-chain/seed listings have no signed order or AgentAuction record;
      // cancel through the exchange API instead of asking the wallet to sign nothing.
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
          toast({ kind: "info", title: "Listing cancelled", body: `${agentName} returns to your portfolio, unlisted.` });
          router.refresh();
        } catch (e) {
          toast({ kind: "error", title: "Cancel failed", body: e instanceof Error ? e.message : "The exchange rejected the cancellation" });
        }
      })();
      return;
    }
    runTx({
      kind: isOnChainAuction ? "auction-cancel" : "cancel-listing",
      title: isOnChainAuction ? "Cancel on-chain auction" : "Cancel listing",
      summary: [
        { label: "Listing", value: listing.id },
        { label: "Action", value: isOnChainAuction ? "Cancel AgentAuction auction on-chain" : "Burn order nonce on-chain + withdraw" },
      ],
      payload: { listingId: listing.id, auctionId: listing.auctionId },
      send: isOnChainAuction
        ? () => cancelAuctionOnChain(config, BigInt(listing.auctionId!))
        : () => cancelOrderOnChain(config, orderFromListing(order!).order.nonce, orderFromListing(order!).order.tokenId),
      onSuccess: () => {
        toast({ kind: "info", title: isOnChainAuction ? "Auction cancelled" : "Listing cancelled", body: `${agentName} returns to your portfolio, unlisted.` });
        router.refresh();
      },
    });
  };

  const settleAuction = () => {
    if (!listing.auctionId) return;
    const config = getWagmiConfig();
    runTx({
      kind: "auction-settle",
      title: `Settle auction · ${agentName}`,
      summary: [
        { label: "Listing", value: listing.id },
        { label: "Auction ID", value: `#${listing.auctionId}` },
        { label: "Action", value: "Pay royalty, fee and seller; transfer NFT to winner" },
        { label: "Top bid", value: `${formatEth(topBid)} ETH` },
      ],
      payload: { listingId: listing.id, auctionId: listing.auctionId },
      send: () => settleAuctionOnChain(config, BigInt(listing.auctionId!)),
      onSuccess: () => {
        toast({ kind: "success", title: "Auction settled", body: `${agentName} transferred to the winner with royalties settled on-chain.` });
        router.refresh();
      },
    });
  };

  const acceptOfferTx = (offer: Offer) => {
    const config = getWagmiConfig();
    const tokenId = listing.order ? BigInt(listing.order.tokenId) : null;
    runTx({
      kind: "accept-offer",
      title: `Accept offer · ${formatEth(offer.amountEth)} ETH`,
      valueEth: offer.amountEth,
      summary: [
        { label: "Operation", value: `Transfer ownership to the offerer` },
        { label: "Amount", value: `${formatEth(offer.amountEth)} ETH` },
        { label: "Buyer", value: truncateAddress(offer.from) },
      ],
      payload: { offerId: offer.id },
      send: tokenId !== null ? () => transferIdentityOnChain(config, offer.from as `0x${string}`, tokenId) : undefined,
      onSuccess: () => {
        toast({ kind: "success", title: "Offer accepted", body: "Ownership transferred on-chain to the offerer." });
        router.refresh();
      },
    });
  };

  const postOffer = async (amount: number, isBid: boolean, message?: string) => {
    const res = await fetch(`/api/marketplace/listings/${listing.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "offer", from: address, amountEth: amount, message }),
    });
    if (!res.ok) {
      const problem = (await res.json().catch(() => ({}))) as { detail?: string; title?: string; error?: string };
      throw new Error(problem.detail ?? problem.title ?? problem.error ?? "submission failed");
    }
    const { offer } = (await res.json()) as { offer: Offer };
    setOffers((prev) => [offer, ...prev]);
    if (amount > topBid) setTopBid(amount);
    toast({
      kind: "chain",
      title: isBid ? "Bid signed & submitted" : "Offer signed & submitted",
      body: isBid
        ? `${formatEth(amount)} ETH on ${agentName} — you are the top bidder.`
        : `${formatEth(amount)} ETH offered for ${agentName} — the seller has 48h to respond.`,
    });
  };

  const placeBid = async () => {
    const amount = Number(bidAmount);
    if (!address) return;
    if (!Number.isFinite(amount) || amount < minBid) {
      setBidError(`Minimum bid is ${formatEth(minBid, 2)} ETH`);
      return;
    }
    setBidError(undefined);
    if (listing.auctionId) {
      // On-chain auction: bid is escrowed by AgentAuction (5% increment enforced on-chain).
      const config = getWagmiConfig();
      const auctionId = BigInt(listing.auctionId);
      runTx({
        kind: "auction-bid",
        title: `Bid ${formatEth(amount)} ETH on ${agentName}`,
        valueEth: amount,
        summary: [
          { label: "Auction", value: `#${listing.auctionId}` },
          { label: "Bid", value: `${formatEth(amount)} ETH (escrowed on-chain)` },
          { label: "Minimum increment", value: "+5% over the previous bid" },
        ],
        payload: { listingId: listing.id, auctionId: listing.auctionId, amountEth: amount },
        send: () => bidOnChain(config, auctionId, String(amount)),
        onSuccess: () => {
          toast({ kind: "success", title: "Bid placed on-chain", body: `You are the top bidder on ${agentName}.` });
          router.refresh();
        },
      });
      setBidAmount("");
      return;
    }
    setSubmitting(true);
    try {
      await postOffer(amount, true);
      setBidAmount("");
    } catch {
      toast({ kind: "error", title: "Bid rejected", body: "The exchange rejected the signature — try again." });
    } finally {
      setSubmitting(false);
    }
  };

  const submitOffer = async () => {
    const amount = Number(offerAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setOfferError("Enter an amount above 0 ETH");
      return;
    }
    if (isAuction && amount < minBid) {
      setOfferError(`Auction bids start at ${formatEth(minBid, 2)} ETH`);
      return;
    }
    setOfferError(undefined);
    setSubmitting(true);
    try {
      await postOffer(amount, isAuction, offerMessage.trim() || undefined);
      setOfferAmount("");
      setOfferMessage("");
      setOfferOpen(false);
    } catch {
      toast({ kind: "error", title: "Offer rejected", body: "The exchange rejected the signature — try again." });
    } finally {
      setSubmitting(false);
    }
  };

  const decline = async (offer: Offer) => {
    setOffers((prev) => prev.map((o) => (o.id === offer.id ? { ...o, status: "declined" } : o)));
    toast({ kind: "info", title: "Offer declined", body: `${truncateAddress(offer.from)} was notified.` });
    await fetch(`/api/marketplace/listings/${listing.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "decline", offerId: offer.id }),
    }).catch(() => {});
  };

  return (
    <>
      <Panel glow className="p-6">
        <div className="flex items-center justify-between gap-3">
          <MicroLabel bright>{isAuction ? "On-chain auction" : "Fixed price sale"}</MicroLabel>
          <StatusPill status={listing.status} />
        </div>

        {/* ── fixed price ── */}
        {!isAuction && (
          <>
            <EthPrice eth={listing.priceEth} size="lg" usd className="mt-4" />
            <div className="mt-5 space-y-2.5 rounded-xl border border-line bg-obsidian/50 p-4 font-mono text-xs">
              <FeeRow label="Creator royalty (ERC-2981)" value={`${royalty.toFixed(3)} ETH`} note={`${royaltyBps / 100}%`} />
              <FeeRow label="Platform fee" value={`${fee.toFixed(3)} ETH`} note="2.5%" />
              <FeeRow label="Seller proceeds" value={`${proceeds.toFixed(3)} ETH`} note="at close" />
              <div className="mt-1 flex items-center justify-between border-t border-line pt-2.5 text-sm text-ink">
                <span className="micro micro-bright">You pay</span>
                <span className="tabular-nums">{formatEth(listing.priceEth)} ETH</span>
              </div>
            </div>
          </>
        )}

        {/* ── auction ── */}
        {isAuction && (
          <>
            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              <div>
                <div className="micro">current {topBid > 0 ? "bid" : "opening"}</div>
                <EthPrice eth={topBid > 0 ? topBid : listing.priceEth} size="lg" className="mt-1.5" />
              </div>
              <div>
                <div className="micro">ends in</div>
                <Countdown
                  iso={listing.endsAt}
                  className="mt-1.5 block font-display text-2xl font-semibold text-ink"
                />
              </div>
            </div>
            {topOffer && (
              <div className="mt-4 flex items-center gap-2 text-xs text-muted">
                <span className="micro">top bidder</span>
                <AddressChip address={topOffer.from} size={16} />
              </div>
            )}
            {isActive && !auctionEnded && (
              <div className="mt-5">
                <Field
                  label="Your bid"
                  hint={`min ${formatEth(minBid, 2)} ETH`}
                  error={bidError}
                >
                  <Input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min={minBid}
                    value={bidAmount}
                    onChange={(e) => setBidAmount(e.target.value)}
                    placeholder={`${formatEth(minBid, 2)}`}
                    disabled={!address || isSeller}
                  />
                </Field>
              </div>
            )}
          </>
        )}

        {/* ── action area ── */}
        <div className="mt-6 space-y-3">
          {!isActive ? (
            <div className="flex items-start gap-3 rounded-xl border border-line bg-obsidian/50 p-4">
              <Info className="mt-0.5 size-4 shrink-0 text-faint" />
              <p className="text-xs leading-relaxed text-muted">
                This listing is {listing.status === "sold" ? "settled — the agent found a new owner" : `no longer active (${listing.status})`}.
                Its full provenance remains verifiable below.
              </p>
            </div>
          ) : auctionEnded && isAuction ? (
            <div className="space-y-3">
              <div className="flex items-start gap-3 rounded-xl border border-gold/30 bg-gold/5 p-4">
                <Gavel className="mt-0.5 size-4 shrink-0 text-gold" />
                <p className="text-xs leading-relaxed text-muted">
                  {topBid > 0
                    ? "Auction window closed. The top bid awaits settlement by the seller."
                    : "Auction window closed with no bids. The seller can cancel it to release the listing."}
                </p>
              </div>
              {isSeller && listing.auctionId ? (
                topBid > 0 ? (
                  <Button variant="gold" size="lg" full onClick={settleAuction}>
                    Settle auction on-chain · {formatEth(topBid)} ETH
                  </Button>
                ) : (
                  <Button variant="danger" size="lg" full onClick={cancel}>
                    <XCircle className="size-4" /> Cancel ended auction (no bids)
                  </Button>
                )
              ) : (
                <p className="text-center text-xs text-faint">
                  {listing.auctionId
                    ? topBid > 0
                      ? "Waiting for the seller to settle on AgentAuction."
                      : "No bids were placed — the seller can cancel the auction."
                    : "The top bid awaits settlement by the seller."}
                </p>
              )}
            </div>
          ) : !address ? (
            <ConnectPrompt
              note={
                isAuction
                  ? "Connect a wallet to bid on this auction — bids are signed with your key and settle atomically."
                  : "Connect a wallet to trade on the Sovereign Exchange."
              }
            />
          ) : isSeller ? (
            <div className="space-y-3">
              <div className="flex items-center gap-2 rounded-xl border border-accent/25 bg-accent/5 px-4 py-3">
                <Tag className="size-4 shrink-0 text-accent" />
                <p className="text-xs text-muted">
                  You own this listing{isAuction && topBid > 0 ? ` — current top bid ${formatEth(topBid)} ETH` : ""}.
                </p>
              </div>
              <div className="flex flex-col gap-3 sm:flex-row">
                {isAuction && (listing.auctionId ? topBid > 0 : !!topOffer) ? (
                  <p className="w-full rounded-xl border border-line bg-obsidian/50 p-4 text-xs leading-relaxed text-muted">
                    {listing.auctionId
                      ? "Bids have been placed on-chain. This auction can no longer be cancelled — it settles to the top bidder after the window closes."
                      : "This auction has bids. Review the bid history below before closing it."}
                  </p>
                ) : (
                  <Button variant="danger" size="lg" full onClick={cancel}>
                    <XCircle className="size-4" /> Cancel listing
                  </Button>
                )}
              </div>
            </div>
          ) : !isAuction ? (
            <Button variant="primary" size="lg" full onClick={buy}>
              Buy now · {formatEth(listing.priceEth)} ETH
            </Button>
          ) : (
            <Button variant="primary" size="lg" full onClick={placeBid} disabled={submitting}>
              {submitting ? "Signing bid…" : `Place bid${bidAmount ? ` · ${formatEth(Number(bidAmount), 2)} ETH` : ""}`}
            </Button>
          )}

          {isActive && address && !isSeller && !(isAuction && auctionEnded) && (
            <Button variant="secondary" full onClick={() => setOfferOpen(true)}>
              {isAuction ? "Bid with a message" : "Make offer"}
            </Button>
          )}
        </div>

        <p className="mt-5 border-t border-line pt-4 text-center font-mono text-[9px] uppercase leading-relaxed tracking-[0.18em] text-faint">
          Settlement is atomic · royalties enforced via ERC-2981 during settlement
        </p>
      </Panel>

      {/* ── offers / bid history ── */}
      <Panel className="p-6">
        <div className="flex items-center justify-between">
          <div className="micro micro-bright">{isAuction ? "Bid history" : "Offers"}</div>
          <span className="font-mono text-[10px] text-faint">{offers.length} total</span>
        </div>
        <div className="mt-4 divide-y divide-line/60">
          {offers.length === 0 ? (
            <p className="py-8 text-center text-sm text-faint">
              No {isAuction ? "bids" : "offers"} yet — {isAuction ? "open the auction" : "make the first move"}.
            </p>
          ) : (
            offers.map((o) => (
              <OfferRow
                key={o.id}
                offer={o}
                isYours={!!address && o.from === address}
                canManage={isSeller && !isAuction && isActive && o.status === "active"}
                onAccept={() => acceptOfferTx(o)}
                onDecline={() => decline(o)}
              />
            ))
          )}
        </div>
      </Panel>

      {/* ── dedicated purchase confirmation dialog ── */}
      <BuyConfirmModal
        open={buyOpen}
        onClose={() => setBuyOpen(false)}
        listing={listing}
        agentName={agentName}
        royaltyBps={royaltyBps}
        platformFeeBps={PUBLIC_CHAIN.chainId ? Math.round(PLATFORM_FEE * 10000) : 250}
        onPurchased={() => {
          toast({
            kind: "success",
            title: "Purchase confirmed",
            body: `${agentName} is now yours — ownership transferred and royalties settled atomically.`,
          });
          router.refresh();
        }}
      />

      {/* ── make offer modal ── */}
      <Modal
        open={offerOpen}
        onClose={() => setOfferOpen(false)}
        eyebrow="Sovereign exchange"
        title={isAuction ? "Place a signed bid" : "Make an offer"}
      >
        <div className="space-y-5">
          <Field label="Amount (ETH)" hint={isAuction ? `minimum ${formatEth(minBid, 2)} ETH` : "any amount above 0"} error={offerError}>
            <Input
              type="number"
              inputMode="decimal"
              step="0.01"
              value={offerAmount}
              onChange={(e) => setOfferAmount(e.target.value)}
              placeholder={isAuction ? formatEth(minBid, 2) : "2.50"}
              autoFocus
            />
          </Field>
          <Field label="Message to seller" hint="optional · visible on-chain">
            <Textarea
              value={offerMessage}
              onChange={(e) => setOfferMessage(e.target.value)}
              placeholder="Why this agent belongs in your fleet…"
              rows={3}
              className="min-h-20"
            />
          </Field>
          <div className="rounded-xl border border-line bg-obsidian/50 p-3.5 font-mono text-[10px] leading-relaxed text-faint">
            OFFERS EXPIRE IN 48H · SIGNED WITH YOUR SESSION KEY · SETTLEMENT VIA ERC-2981 ROYALTY SPLIT
          </div>
          <Button variant="primary" full disabled={submitting} onClick={submitOffer}>
            {submitting ? "Signing…" : "Sign & submit"}
          </Button>
        </div>
      </Modal>
    </>
  );
}

/* ── pieces ── */

function FeeRow({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-muted">{label}</span>
      <span className="flex items-baseline gap-2 tabular-nums text-ink">
        {value}
        <span className="text-[10px] text-faint">{note}</span>
      </span>
    </div>
  );
}

function ConnectPrompt({ note }: { note: string }) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-xl border border-dashed border-line bg-obsidian/40 p-6 text-center">
      <p className="max-w-sm text-xs leading-relaxed text-muted">{note}</p>
      <ConnectButton />
    </div>
  );
}

function OfferRow({
  offer,
  isYours,
  canManage,
  onAccept,
  onDecline,
}: {
  offer: Offer;
  isYours: boolean;
  canManage: boolean;
  onAccept: () => void;
  onDecline: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3.5">
      <Identicon seed={offer.from} size={22} />
      <span className="flex items-center gap-2">
        <AddressChip address={offer.from} size={16} />
        {isYours && <Badge tone="accent">yours</Badge>}
      </span>
      {offer.message && (
        <p className="min-w-0 flex-1 truncate text-xs italic text-faint" title={offer.message}>
          “{offer.message}”
        </p>
      )}
      <span className="ml-auto flex items-center gap-3">
        <EthPrice eth={offer.amountEth} size="sm" />
        <span className="hidden font-mono text-[10px] text-faint sm:inline">
          {offer.status === "active" ? <TimeUntil at={offer.expiresAt} prefix="expires in " ended="expired" /> : "—"}
        </span>
        <StatusPill status={offer.status} />
      </span>
      {canManage && (
        <span className="flex w-full gap-2 sm:w-auto">
          <Button variant="outline" size="sm" onClick={onAccept}>
            Accept
          </Button>
          <Button variant="ghost" size="sm" onClick={onDecline}>
            Decline
          </Button>
        </span>
      )}
    </div>
  );
}
