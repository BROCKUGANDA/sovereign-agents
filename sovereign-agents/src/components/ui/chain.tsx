import { chainById } from "@/lib/catalog";
import { networkByChainId } from "@/lib/networks";
import { cn } from "@/lib/utils";
import { NetworkLogo } from "./network-logo";

export function ChainBadge({ chainId, className, short = true }: { chainId?: number; className?: string; short?: boolean }) {
  const chain = chainById(chainId);
  const net = networkByChainId(chainId);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-line bg-raised/40 px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-muted",
        className
      )}
    >
      {net ? (
        <NetworkLogo chainId={chainId} size={12} />
      ) : (
        <span className="size-1.5 rounded-full" style={{ background: chain.color, boxShadow: `0 0 8px ${chain.color}` }} />
      )}
      {short ? chain.name : `${chain.name} · ${chain.symbol}`}
    </span>
  );
}

export function TxHashChip({ hash, className }: { hash?: string; className?: string }) {
  if (!hash) return null;
  return (
    <a
      href={`/scan/${hash}`}
      target="_blank"
      rel="noreferrer"
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border border-line bg-obsidian/60 px-2 py-1 font-mono text-[10px] text-muted transition-colors hover:border-accent/40 hover:text-accent",
        className
      )}
      title={hash}
    >
      <span className="size-1 rounded-full bg-accent animate-pulse-glow" />
      {hash.slice(0, 8)}…{hash.slice(-6)}
    </a>
  );
}
