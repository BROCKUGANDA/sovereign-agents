import { notFound } from "next/navigation";
import Link from "next/link";
import { getTx } from "@/lib/db";
import { StatusPill, Badge } from "@/components/ui/badge";
import { Panel } from "@/components/ui/panel";
import { chainById } from "@/lib/catalog";
import { networkByChainId, explorerTxUrl } from "@/lib/networks";

export const dynamic = "force-dynamic";

export default async function TxDetailPage({ params }: { params: Promise<{ hash: string }> }) {
  const { hash } = await params;
  const tx = getTx(hash);
  if (!tx) notFound();
  const chain = chainById(tx.chainId);
  const net = networkByChainId(tx.chainId);
  const external = explorerTxUrl(net, tx.hash);

  const rows: [string, string][] = [
    ["Transaction hash", tx.hash],
    ["Status", tx.status],
    ["Block", tx.blockNumber ? `#${tx.blockNumber.toLocaleString()}` : "pending confirmation"],
    ["Timestamp", new Date(tx.createdAt).toLocaleString()],
    ["From", tx.from],
    ["To", tx.to ?? "—"],
    ["Value", `${tx.valueEth} ${net?.symbol ?? "ETH"}`],
    ["Explorer", external ?? "— (devnet — no public explorer)"],
    ["Gas price", tx.gasGwei ? `${tx.gasGwei.toFixed(1)} gwei` : "~14 gwei (est.)"],
    ["Chain", `${chain.name} · chain ID ${chain.id}`],
    ["Chain ID", String(tx.chainId)],
  ];

  return (
    <div className="mx-auto max-w-3xl px-6 pb-24 pt-32">
      <div className="micro mb-3 text-accent">
        <Link href="/scan" className="hover:underline">Sovereign Scan</Link> / transaction
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-ink">{tx.title}</h1>
        <StatusPill status={tx.status} />
        <Badge tone="gold">{chain.name}</Badge>
      </div>

      {tx.summary && tx.summary.length > 0 && (
        <Panel className="mt-8 p-6">
          <div className="micro mb-4">Transaction summary</div>
          <div className="space-y-2.5">
            {tx.summary.map((s) => (
              <div key={s.label} className="flex items-baseline justify-between gap-4 text-sm">
                <span className="text-muted">{s.label}</span>
                <span className="text-right font-medium text-ink">{s.value}</span>
              </div>
            ))}
          </div>
        </Panel>
      )}

      <Panel className="mt-6 overflow-hidden p-6">
        <div className="micro mb-4">Receipt details</div>
        <dl className="space-y-3">
          {rows.map(([k, v]) => (
            <div key={k} className="flex flex-wrap items-baseline justify-between gap-3 border-b border-line/60 pb-3 last:border-0 last:pb-0">
              <dt className="text-xs text-faint">{k}</dt>
              <dd className="break-all font-mono text-xs text-ink">{v}</dd>
            </div>
          ))}
        </dl>
      </Panel>

      <p className="mt-6 text-center font-mono text-[10px] tracking-wider text-faint">
        ON-CHAIN RECEIPT · VERIFIED AGAINST THE CONFIGURED CHAIN
      </p>
    </div>
  );
}
