import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { getTxs } from "@/lib/db";
import { TxHashChip } from "@/components/ui/chain";
import { StatusPill } from "@/components/ui/badge";
import { PageHeader, Panel, EmptyState } from "@/components/ui/panel";
import { TimeAgo } from "@/components/ui/time";
import { chainById } from "@/lib/catalog";
import { networkByChainId, explorerTxUrl } from "@/lib/networks";
import { NetworkLogo } from "@/components/ui/network-logo";

export const dynamic = "force-dynamic";

// Request-time rendering: page reads live time-sensitive data.

export const metadata = { title: "Sovereign Scan — Transaction Explorer" };

export default function ScanPage() {
  return (
    <div className="mx-auto max-w-5xl px-6 pb-24 pt-32">
      <Suspense fallback={null}>
        <ScanContent />
      </Suspense>
    </div>
  );
}

async function ScanContent() {
  await connection();
  const txs = getTxs().slice(0, 30);
  return (
    <>
      <PageHeader
        eyebrow="On-chain explorer"
        title="Sovereign Scan"
        description="Every transaction broadcast from the platform — mints, listings, purchases, deployments — with full lifecycle receipts."
      />
      <div className="mt-10">
        {txs.length === 0 ? (
          <EmptyState
            title="No transactions yet"
            description="Mint an agent or make a purchase and its receipt will appear here with full confirmation details."
          />
        ) : (
          <div className="space-y-3">
            {txs.map((tx) => {
              const chain = chainById(tx.chainId);
              const net = networkByChainId(tx.chainId);
              const external = explorerTxUrl(net, tx.hash);
              return (
                <Panel key={tx.hash} hover className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-4">
                    <div className="flex size-10 items-center justify-center rounded-xl border border-line bg-obsidian/60 font-mono text-[10px] uppercase text-accent">
                      {tx.kind.slice(0, 2)}
                    </div>
                    <div>
                      <div className="flex items-center gap-2.5">
                        <span className="text-sm font-semibold text-ink">{tx.title}</span>
                        <StatusPill status={tx.status} />
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-3">
                        <TxHashChip hash={tx.hash} />
                        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] text-faint">
                          <NetworkLogo chainId={tx.chainId} size={12} />
                          {chain.name}
                        </span>
                        {external && (
                          <a href={external} target="_blank" rel="noopener noreferrer" className="font-mono text-[10px] text-cyanx hover:underline">
                            explorer ↗
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="text-left sm:text-right">
                    <div className="font-mono text-sm text-ink">{tx.valueEth > 0 ? `${tx.valueEth} ${net?.symbol ?? "ETH"}` : "—"}</div>
                    <div className="micro mt-1 !text-[8px]"><TimeAgo at={tx.createdAt} /></div>
                  </div>
                </Panel>
              );
            })}
          </div>
        )}
      </div>
      <p className="mt-8 text-center font-mono text-[10px] tracking-wider text-faint">
        ON-CHAIN RECEIPTS · VERIFIED AGAINST THE CONFIGURED CHAIN
      </p>
      <div className="mt-6 text-center">
        <Link href="/create" className="text-xs text-accent hover:underline">
          Forge an agent to generate your first transaction →
        </Link>
      </div>
    </>
  );
}
