"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Handshake, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, StatusPill } from "@/components/ui/badge";
import { Panel } from "@/components/ui/panel";
import { EthPrice, Identicon } from "@/components/ui/address";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { SkeletonRows } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { TimeAgo } from "@/components/ui/time";
import { useWallet } from "@/stores/wallet";
import { formatEth, timeUntil, truncateAddress } from "@/lib/format";
import type { Offer } from "@/lib/types";
import { getWagmiConfig } from "@/lib/chain/wagmi";
import { transferIdentityOnChain } from "@/lib/chain/client-tx";

/* ── offer desk: live offers via the offers API + server-seeded history ── */

const OFFER_STATUSES = ["active", "accepted", "declined", "cancelled"] as const;
const EXPIRY_CHOICES = [1, 3, 7, 14] as const;
const MIN_OFFER = 0.01;
const MAX_OFFER = 10_000;

/** Union by id — fetched records win (fresher status); newest first. */
function mergeOffers(base: Offer[], fetched: Offer[]): Offer[] {
  const byId = new Map<string, Offer>();
  for (const o of base) byId.set(o.id, o);
  for (const o of fetched) byId.set(o.id, o);
  return [...byId.values()].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
}

/** Ticking "expires in" label — SSR-safe (label appears after hydration). */
function ExpiresIn({ at, className }: { at: string; className?: string }) {
  const [label, setLabel] = useState("—");
  useEffect(() => {
    let alive = true;
    const update = () => {
      if (alive) setLabel(timeUntil(at));
    };
    const t0 = setTimeout(update, 0);
    const t = setInterval(update, 30_000);
    return () => {
      alive = false;
      clearTimeout(t0);
      clearInterval(t);
    };
  }, [at]);
  return (
    <span suppressHydrationWarning className={className}>
      {label}
    </span>
  );
}

export function OffersPanel({
  listingId,
  agentName,
  active = true,
  initialOffers = [],
  tokenId,
}: {
  listingId: string;
  agentName: string;
  /** listing is active — controls whether new offers / accept / decline are offered */
  active?: boolean;
  initialOffers?: Offer[];
  /** ERC-721 tokenId of the agent — used to transfer ownership on-chain when an offer is accepted */
  tokenId?: string;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const address = useWallet((s) => s.address);

  const [offers, setOffers] = useState<Offer[]>(initialOffers);
  const [loading, setLoading] = useState(true);
  const [pendingId, setPendingId] = useState<string | null>(null);

  /* make-offer modal state */
  const [makeOpen, setMakeOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [message, setMessage] = useState("");
  const [expiryDays, setExpiryDays] = useState<number>(7);
  const [amountError, setAmountError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);

  /* re-sync when the server ships fresh listing state (router.refresh) */
  const [syncedInitial, setSyncedInitial] = useState(initialOffers);
  if (initialOffers !== syncedInitial) {
    setSyncedInitial(initialOffers);
    setOffers(initialOffers);
  }

  /* fetch every status bucket from the offers API on mount */
  const load = useCallback(async () => {
    try {
      const results = await Promise.all(
        OFFER_STATUSES.map((s) =>
          fetch(`/api/offers?listingId=${encodeURIComponent(listingId)}&status=${s}`)
            .then((r) => (r.ok ? r.json() : { offers: [] }))
            .catch(() => ({ offers: [] as Offer[] }))
        )
      );
      const fetched = results.flatMap((r) => ((r as { offers?: Offer[] }).offers ?? []) as Offer[]);
      setOffers((prev) => mergeOffers(prev, fetched));
    } catch {
      /* offline-safe — keep whatever is already on the desk */
    } finally {
      setLoading(false);
    }
  }, [listingId]);

  useEffect(() => {
    /* fetch in a macro-task so setState only runs inside async continuations */
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  /* ── make offer ── */
  const submitOffer = async () => {
    const n = Number(amount);
    if (!Number.isFinite(n) || n < MIN_OFFER || n > MAX_OFFER) {
      setAmountError(`Enter an amount between ${MIN_OFFER} and ${MAX_OFFER.toLocaleString("en-US")} ETH`);
      return;
    }
    setAmountError(undefined);
    setSubmitting(true);
    try {
      const res = await fetch("/api/offers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          listingId,
          from: address ?? "0xguest",
          amountEth: n,
          message: message.trim() || undefined,
          expiresInDays: expiryDays,
        }),
      });
      if (!res.ok) {
        const p = (await res.json().catch(() => ({}))) as { title?: string; detail?: string };
        toast({ kind: "error", title: p.title ?? "Offer rejected", body: p.detail });
        return;
      }
      const { offer } = (await res.json()) as { offer: Offer };
      setOffers((prev) => mergeOffers(prev, [offer]));
      toast({
        kind: "success",
        title: "Offer submitted",
        body: `${formatEth(n, 2)} ETH offered for ${agentName} — open for ${expiryDays} day${expiryDays === 1 ? "" : "s"}.`,
      });
      setMakeOpen(false);
      setAmount("");
      setMessage("");
      void load();
      router.refresh();
    } catch {
      toast({ kind: "error", title: "Network error", body: "Could not reach the exchange — try again." });
    } finally {
      setSubmitting(false);
    }
  };

  /* ── accept / decline / cancel ── */
  const act = async (offer: Offer, action: "accept" | "decline" | "cancel") => {
    setPendingId(offer.id);
    try {
      let txHash: string | undefined;
      if (action === "accept") {
        if (tokenId === undefined) throw new Error("This listing has no on-chain token id yet");
        const config = getWagmiConfig();
        txHash = await transferIdentityOnChain(config, offer.from as `0x${string}`, BigInt(tokenId));
      }
      const res = await fetch("/api/offers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: offer.id, action, txHash }),
      });
      if (!res.ok) {
        const p = (await res.json().catch(() => ({}))) as { title?: string; detail?: string };
        toast({ kind: "error", title: p.title ?? "Request failed", body: p.detail ?? "The offer could not be updated." });
        return;
      }
      if (action === "accept") {
        toast({
          kind: "success",
          title: "Offer accepted",
          body: `${formatEth(offer.amountEth, 2)} ETH accepted for ${agentName} — the listing is settled.`,
        });
      } else if (action === "decline") {
        toast({ kind: "info", title: "Offer declined", body: `${truncateAddress(offer.from)} was notified.` });
      } else {
        toast({ kind: "info", title: "Offer cancelled", body: "Your offer was withdrawn from the desk." });
      }
      void load();
      router.refresh();
    } catch (e) {
      toast({ kind: "error", title: "Offer action failed", body: e instanceof Error ? e.message : "Could not reach the exchange — try again." });
    } finally {
      setPendingId(null);
    }
  };

  const connected = !!address;
  const openCount = offers.filter((o) => o.status === "active").length;

  return (
    <>
      <Panel className="p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <span className="micro micro-bright">Offer desk</span>
            <span className="font-mono text-[10px] text-faint">
              {openCount} open · {offers.length} total
            </span>
            {loading && offers.length > 0 && (
              <span className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.18em] text-faint">
                <Loader2 className="size-3 animate-spin" aria-hidden="true" /> syncing
              </span>
            )}
          </div>
          {active && (
            <Button variant="secondary" size="sm" onClick={() => setMakeOpen(true)}>
              Make offer
            </Button>
          )}
        </div>

        <div className="mt-4">
          {loading && offers.length === 0 ? (
            <div aria-busy="true" aria-label="Loading offers">
              <SkeletonRows count={4} />
            </div>
          ) : offers.length === 0 ? (
            <EmptyState
              icon={<Handshake className="size-6" />}
              title="No offers yet"
              body={
                active
                  ? "Be the first to name a price — the seller can accept, decline or let it expire."
                  : "This listing has closed — no offers were recorded before it settled."
              }
            />
          ) : (
            <ul className="space-y-2.5" aria-label={`Offers on ${agentName}`}>
              {offers.map((o) => (
                <OfferRow
                  key={o.id}
                  offer={o}
                  isYours={!!address && o.from === address}
                  connected={connected}
                  active={active}
                  pending={pendingId === o.id}
                  onAccept={() => act(o, "accept")}
                  onDecline={() => act(o, "decline")}
                  onCancel={() => act(o, "cancel")}
                />
              ))}
            </ul>
          )}
        </div>
      </Panel>

      {/* ── make offer modal ── */}
      <Modal open={makeOpen} onClose={() => setMakeOpen(false)} eyebrow="Sovereign exchange" title="Make an offer">
        <div className="space-y-5">
          <Field label="Amount (ETH)" hint={`${MIN_OFFER} – ${MAX_OFFER.toLocaleString("en-US")} ETH`} required>
            <Input
              type="number"
              inputMode="decimal"
              step="0.01"
              min={MIN_OFFER}
              max={MAX_OFFER}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="2.50"
              autoFocus
            />
          </Field>
          {amountError && (
            <p role="alert" className="-mt-3.5 text-xs text-danger">
              {amountError}
            </p>
          )}
          <Field label="Message to seller" hint="optional · max 300 chars">
            <Textarea
              rows={3}
              maxLength={300}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Why this agent belongs in your fleet…"
              className="min-h-20"
            />
          </Field>
          <Field label="Expiry" hint="auto-cancel after">
            <Select value={expiryDays} onChange={(e) => setExpiryDays(Number(e.target.value))}>
              {EXPIRY_CHOICES.map((d) => (
                <option key={d} value={d}>
                  {d} day{d === 1 ? "" : "s"}
                </option>
              ))}
            </Select>
          </Field>
          <div className="rounded-xl border border-line bg-obsidian/50 p-3.5 font-mono text-[10px] leading-relaxed text-faint">
            SIGNS AS {truncateAddress(address ?? "0xguest").toUpperCase()} · SETTLES VIA ERC-2981 ROYALTY SPLIT ON ACCEPT
          </div>
          <Button variant="primary" full disabled={submitting} onClick={submitOffer}>
            {submitting ? "Submitting…" : `Submit offer${amount ? ` · ${formatEth(Number(amount), 2)} ETH` : ""}`}
          </Button>
        </div>
      </Modal>
    </>
  );
}

/* ── one offer row ── */

function OfferRow({
  offer,
  isYours,
  connected,
  active,
  pending,
  onAccept,
  onDecline,
  onCancel,
}: {
  offer: Offer;
  isYours: boolean;
  connected: boolean;
  active: boolean;
  pending: boolean;
  onAccept: () => void;
  onDecline: () => void;
  onCancel: () => void;
}) {
  const canManage = connected && active && offer.status === "active";
  const canCancel = connected && isYours && offer.status === "active";
  return (
    <li className="rounded-xl border border-line bg-raised/30 p-4 transition-colors hover:border-line">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Identicon seed={offer.from} size={26} />
        <span className="font-mono text-xs text-muted" title={offer.from}>
          {truncateAddress(offer.from)}
        </span>
        {isYours && <Badge tone="gold">yours</Badge>}
        {offer.message && (
          <p className="min-w-0 flex-1 truncate text-xs italic text-faint" title={offer.message}>
            “{offer.message}”
          </p>
        )}
        <TimeAgo at={offer.createdAt} className="ml-auto font-mono text-[10px] text-faint" />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line/60 pt-3">
        <EthPrice eth={offer.amountEth} size="sm" />
        <span className="text-[11px] text-faint">
          {offer.status === "active" ? (
            <>
              expires in <ExpiresIn at={offer.expiresAt} />
            </>
          ) : (
            "—"
          )}
        </span>
        <span className="sm:ml-auto">
          <StatusPill status={offer.status} />
        </span>
      </div>
      {(canManage || canCancel) && (
        <div className="mt-3 flex flex-wrap gap-2">
          {canManage && (
            <>
              <Button variant="outline" size="sm" disabled={pending} onClick={onAccept}>
                Accept
              </Button>
              <Button variant="ghost" size="sm" disabled={pending} onClick={onDecline}>
                Decline
              </Button>
            </>
          )}
          {canCancel && (
            <Button variant="danger" size="sm" disabled={pending} onClick={onCancel}>
              Cancel
            </Button>
          )}
        </div>
      )}
    </li>
  );
}
