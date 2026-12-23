"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeftRight,
  ArrowUpRight,
  Handshake,
  History,
  Rocket,
  RotateCw,
  ScrollText,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Tag,
  XCircle,
  Zap,
} from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { SkeletonRows } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusPill } from "@/components/ui/badge";
import { EthPrice, Identicon } from "@/components/ui/address";
import { TimeAgo } from "@/components/ui/time";
import { useWallet } from "@/stores/wallet";
import { truncateAddress, truncateHash } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ActivityEvent, TxRecord } from "@/lib/types";

/* ── wallet transaction history — live from the simulated chain ──
   Primary source: GET /api/tx (recent transactions).
   When that endpoint is unavailable, the wallet's tx hashes are resolved
   through the activity feed + GET /api/tx/[hash] instead. */

type KindId = "all" | "mint" | "list" | "buy" | "deploy" | "transfer";

const KIND_GROUPS: { id: KindId; label: string; match: (k: string) => boolean }[] = [
  { id: "all", label: "All", match: () => true },
  { id: "mint", label: "Mint", match: (k) => k === "mint" },
  { id: "list", label: "List", match: (k) => k === "list" || k === "cancel-listing" },
  { id: "buy", label: "Buy", match: (k) => k === "buy" || k === "accept-offer" },
  { id: "deploy", label: "Deploy", match: (k) => k === "deploy" },
  { id: "transfer", label: "Transfer", match: (k) => k === "transfer" || k === "approve" },
];

const KIND_ICONS: Record<string, React.ReactNode> = {
  mint: <Sparkles className="size-4" aria-hidden="true" />,
  list: <Tag className="size-4" aria-hidden="true" />,
  "cancel-listing": <XCircle className="size-4" aria-hidden="true" />,
  buy: <ShoppingBag className="size-4" aria-hidden="true" />,
  "accept-offer": <Handshake className="size-4" aria-hidden="true" />,
  deploy: <Rocket className="size-4" aria-hidden="true" />,
  transfer: <ArrowLeftRight className="size-4" aria-hidden="true" />,
  approve: <ShieldCheck className="size-4" aria-hidden="true" />,
  "license-issue": <ScrollText className="size-4" aria-hidden="true" />,
};

export function TxHistoryModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const address = useWallet((s) => s.address);
  const [txs, setTxs] = useState<TxRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState<KindId>("all");
  const hashesRef = useRef<string[]>([]);

  const load = useCallback(async () => {
    setFailed(false);
    setLoading(true);
    try {
      /* primary — recent transactions straight from the ledger */
      let list: TxRecord[] = [];
      try {
        const res = await fetch("/api/tx");
        if (res.ok) {
          const d = (await res.json()) as { txs?: TxRecord[] } | TxRecord[];
          list = Array.isArray(d) ? d : d.txs ?? [];
        }
      } catch {
        /* fall through to the scan ledger */
      }

      /* fallback — resolve this wallet's hashes via the per-tx endpoint */
      if (list.length === 0) {
        try {
          const r = await fetch("/api/activity?limit=80");
          if (!r.ok) throw new Error("activity feed unavailable");
          const { activity } = (await r.json()) as { activity: ActivityEvent[] };
          if (hashesRef.current.length === 0) {
            hashesRef.current = [
              ...new Set(activity.map((e) => e.txHash).filter((h): h is string => !!h)),
            ].slice(0, 24);
          }
          const settled = await Promise.all(
            hashesRef.current.map((h) =>
              fetch(`/api/tx/${h}`)
                .then((x) => (x.ok ? x.json() : null))
                .catch(() => null)
            )
          );
          list = settled.flatMap((x) => {
            if (!x) return [];
            const t = (x as { tx?: TxRecord }).tx ?? (x as TxRecord);
            return t && typeof t.hash === "string" ? [t] : [];
          });
        } catch {
          /* offline-safe */
        }
      }

      /* this wallet's history — signed by or received at this address */
      const mine = address ? list.filter((t) => t.from === address || t.to === address) : list;
      mine.sort((a, b) => b.createdAt - a.createdAt);
      setTxs(mine.slice(0, 40));
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [address]);

  useEffect(() => {
    if (!open) return;
    /* fetch in a macro-task so setState only runs inside async continuations */
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [open, load]);

  /* poll only while something is pending/confirming so statuses advance live */
  useEffect(() => {
    if (!open) return;
    const unsettled = txs.some((t) => t.status === "pending" || t.status === "confirming");
    if (!unsettled) return;
    const timer = setTimeout(() => void load(), 6000);
    return () => clearTimeout(timer);
  }, [open, txs, load]);

  const group = KIND_GROUPS.find((g) => g.id === filter) ?? KIND_GROUPS[0];
  const visible = txs.filter((t) => group.match(t.kind));

  return (
    <Modal open={open} onClose={onClose} eyebrow="Sovereign scan" title="Transaction history" wide>
      <div aria-busy={loading}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="flex items-center gap-2.5 text-xs text-muted">
            <Identicon seed={address ?? "0xguest"} size={22} />
            <span className="font-mono" title={address ?? undefined}>
              {truncateAddress(address ?? "0xguest")}
            </span>
            <span className="text-faint">· scoped to your address</span>
          </p>
          <button
            type="button"
            onClick={() => void load()}
            aria-label="Refresh transaction history"
            className="touch-target flex size-9 items-center justify-center rounded-xl border border-line text-muted transition-colors hover:border-accent/40 hover:text-ink"
          >
            <RotateCw className={cn("size-3.5", loading && "animate-spin")} aria-hidden="true" />
          </button>
        </div>

        {/* kind filter chips */}
        <div className="mt-4 flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter transactions by kind">
          {KIND_GROUPS.map((g) => {
            const count = g.id === "all" ? txs.length : txs.filter((t) => g.match(t.kind)).length;
            return (
              <button
                key={g.id}
                type="button"
                aria-pressed={filter === g.id}
                onClick={() => setFilter(g.id)}
                className={cn(
                  "rounded-full border px-3 py-1 text-[11px] font-medium transition-colors",
                  filter === g.id
                    ? "border-accent/60 bg-accent/15 text-accent"
                    : "border-line bg-raised/40 text-muted hover:border-line hover:text-ink"
                )}
              >
                {g.label} · {count}
              </button>
            );
          })}
        </div>

        <div className="mt-4">
          {loading && txs.length === 0 ? (
            <SkeletonRows count={5} />
          ) : failed && txs.length === 0 ? (
            <EmptyState
              icon={<History className="size-6" />}
              title="Ledger unreachable"
              body="The scan endpoint did not respond. Try refreshing in a moment."
              action={
                <Button variant="secondary" size="sm" onClick={() => void load()}>
                  Retry
                </Button>
              }
            />
          ) : txs.length === 0 ? (
            <EmptyState
              icon={<Zap className="size-6" />}
              title="No transactions yet"
              body="Purchases, listings, deployments and transfers you sign will appear here with live confirmation status."
            />
          ) : visible.length === 0 ? (
            <p className="py-10 text-center text-xs text-faint">No transactions in this view.</p>
          ) : (
            <ul className="space-y-2.5" aria-label="Transaction history">
              {visible.map((t) => (
                <li key={t.hash}>
                  <Link
                    href={`/scan/${t.hash}`}
                    aria-label={`${t.title} — view on Sovereign Scan`}
                    className="group flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-line bg-raised/30 p-4 transition-colors hover:border-accent/40"
                  >
                    <span
                      className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-line bg-raised/60 text-muted transition-colors group-hover:text-accent"
                      aria-hidden="true"
                    >
                      {KIND_ICONS[t.kind] ?? <Zap className="size-4" aria-hidden="true" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-ink">{t.title}</span>
                      <span className="mt-0.5 flex items-center gap-2 font-mono text-[11px] text-faint">
                        <span className="truncate">{truncateHash(t.hash)}</span>
                        <span aria-hidden="true">·</span>
                        <TimeAgo at={t.createdAt} />
                      </span>
                    </span>
                    <span className="flex items-center gap-3 sm:ml-auto">
                      {t.valueEth > 0 ? <EthPrice eth={t.valueEth} size="sm" /> : <span className="text-xs text-faint">—</span>}
                      <StatusPill status={t.status} />
                      <ArrowUpRight className="size-3.5 text-faint transition-colors group-hover:text-accent" aria-hidden="true" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        <p className="mt-5 border-t border-line pt-4 text-center font-mono text-[9px] uppercase leading-relaxed tracking-[0.18em] text-faint">
          Simulated chain environment · statuses advance pending → confirming → confirmed
        </p>
      </div>
    </Modal>
  );
}
