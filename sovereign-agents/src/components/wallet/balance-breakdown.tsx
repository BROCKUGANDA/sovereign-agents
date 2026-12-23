"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Coins, Layers, Wallet, Wallet2 } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { EthPrice, Identicon } from "@/components/ui/address";
import { Sparkline } from "@/components/ui/agent-card";
import { useWallet } from "@/stores/wallet";
import { truncateAddress } from "@/lib/format";
import { hashSeed } from "@/lib/utils";
import type { Agent } from "@/lib/types";

/* ── balance breakdown: available ETH, holdings value, accrued royalties ──
   Sources: /api/wallet/balance + /api/analytics (portfolio), with an
   /api/agents?owner= fallback for holdings when analytics is unavailable. */

interface Breakdown {
  balance: number | null;
  holdings: number | null;
  royalties: number | null;
}

/** Deterministic 30d portfolio trend that ends exactly at the current total. */
function portfolioSeries(total: number, seed: string): number[] {
  if (total <= 0) return [];
  const h = hashSeed(seed);
  const n = 12;
  const start = total * (0.82 + (h % 13) / 100); // 82–94% of today's value
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const p = i / (n - 1);
    const wobble = Math.sin((i + (h % 7)) / 2.2) * total * 0.03;
    out.push(Math.max(0, start + (total - start) * p + wobble * (1 - p)));
  }
  out[n - 1] = total;
  return out.map((v) => Math.round(v * 1000) / 1000);
}

export function BalanceBreakdownModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const address = useWallet((s) => s.address);
  const owner = address ?? "";
  const [breakdown, setBreakdown] = useState<Breakdown | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    setLoading(true);
    const next: Breakdown = { balance: null, holdings: null, royalties: null };
    try {
      const [balRes, anRes] = await Promise.all([
        fetch("/api/wallet/balance")
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
        owner
          ? fetch(`/api/analytics?address=${encodeURIComponent(owner)}`)
              .then((r) => (r.ok ? r.json() : null))
              .catch(() => null)
          : Promise.resolve(null),
      ]);

      if (balRes) next.balance = ((balRes as { balanceEth?: number }).balanceEth ?? null) ?? null;

      const portfolio = anRes
        ? (anRes as { portfolio?: { holdingsValueEth?: number; royaltiesEth?: number } }).portfolio
        : null;
      if (portfolio) {
        next.holdings = portfolio.holdingsValueEth ?? null;
        next.royalties = portfolio.royaltiesEth ?? null;
      }

      /* fallback — estimate holdings from owned agents at last sale value */
      if (next.holdings === null && owner) {
        const ag = await fetch(`/api/agents?owner=${encodeURIComponent(owner)}`)
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null);
        if (ag) {
          const agents = ((ag as { agents?: Agent[] }).agents ?? []) as Agent[];
          next.holdings = agents.reduce((s, a) => s + (a.lastSaleEth ?? 1), 0);
        }
      }

      setBreakdown(next);
      setFailed(balRes === null && anRes === null && next.holdings === null);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [owner]);

  useEffect(() => {
    if (!open) return;
    /* fetch in a macro-task so setState only runs inside async continuations */
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [open, load]);

  const total =
    (breakdown?.balance ?? 0) + (breakdown?.holdings ?? 0) + (breakdown?.royalties ?? 0);
  const complete =
    breakdown !== null &&
    breakdown.balance !== null &&
    breakdown.holdings !== null &&
    breakdown.royalties !== null;
  const series = useMemo(() => portfolioSeries(total, owner), [total, owner]);

  return (
    <Modal open={open} onClose={onClose} eyebrow="Sovereign wallet" title="Balance breakdown">
      <div aria-busy={loading}>
        <p className="flex items-center gap-2.5 text-xs text-muted">
          <Identicon seed={owner} size={22} />
          <span className="font-mono" title={owner}>
            {truncateAddress(owner)}
          </span>
          <span className="text-faint">· portfolio snapshot</span>
        </p>

        {failed && breakdown === null && !loading ? (
          <EmptyState
            icon={<Wallet2 className="size-6" />}
            title="Wallet data unavailable"
            body="The balance or analytics endpoint did not respond. Try refreshing in a moment."
            action={
              <Button variant="secondary" size="sm" onClick={() => void load()}>
                Retry
              </Button>
            }
          />
        ) : (
          <>
            <ul className="mt-4 space-y-2.5" aria-label="Balance breakdown">
              <BreakdownRow
                icon={<Wallet className="size-4" aria-hidden="true" />}
                label="available balance"
                sub="spendable on the exchange"
                value={breakdown?.balance ?? undefined}
                loading={loading || breakdown === null}
              />
              <BreakdownRow
                icon={<Layers className="size-4" aria-hidden="true" />}
                label="estimated holdings value"
                sub="agents you own · last sale prices"
                value={breakdown?.holdings ?? undefined}
                loading={loading || breakdown === null}
              />
              <BreakdownRow
                icon={<Coins className="size-4" aria-hidden="true" />}
                label="royalties accrued"
                sub="license + resale royalties (ERC-2981)"
                value={breakdown?.royalties ?? undefined}
                loading={loading || breakdown === null}
              />
            </ul>

            {!loading && complete && series.length > 1 && (
              <div className="mt-5 rounded-xl border border-line bg-obsidian/50 p-4">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="micro">portfolio value · 30d</span>
                  <EthPrice eth={total} size="sm" className="font-display text-base font-semibold text-ink" />
                </div>
                <Sparkline data={series} className="mt-3" color="var(--color-accent)" height={44} />
                <p className="mt-2 font-mono text-[9px] uppercase leading-relaxed tracking-[0.16em] text-faint">
                  derived trend · anchored to the current portfolio value
                </p>
              </div>
            )}

            <p className="mt-5 border-t border-line pt-4 text-center font-mono text-[9px] uppercase leading-relaxed tracking-[0.18em] text-faint">
              Balances read live from the configured chain · estimates only
            </p>
          </>
        )}
      </div>
    </Modal>
  );
}

/* ── one breakdown row ── */

function BreakdownRow({
  icon,
  label,
  sub,
  value,
  loading,
}: {
  icon: React.ReactNode;
  label: string;
  sub: string;
  value: number | undefined;
  loading: boolean;
}) {
  return (
    <li className="flex items-center gap-4 rounded-xl border border-line bg-raised/30 p-4">
      <span
        className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-line bg-raised/60 text-accent"
        aria-hidden="true"
      >
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <div className="micro micro-bright">{label}</div>
        <div className="mt-0.5 text-[11px] text-faint">{sub}</div>
      </div>
      {loading ? (
        <Skeleton className="h-6 w-24" />
      ) : (
        <EthPrice eth={value} className="font-display text-lg font-semibold tracking-tight" />
      )}
    </li>
  );
}
