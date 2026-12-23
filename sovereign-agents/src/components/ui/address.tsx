"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { truncateAddress } from "@/lib/format";
import { cn, hashSeed } from "@/lib/utils";
import { usePrices } from "@/stores/prices";

function Identicon({ seed, size = 20 }: { seed: string; size?: number }) {
  const h = hashSeed(seed);
  const h1 = h % 360;
  const h2 = (h1 + 60 + (h % 120)) % 360;
  const h3 = (h1 + 240) % 360;
  return (
    <span
      className="inline-block shrink-0 rounded-full"
      style={{
        width: size,
        height: size,
        background: `conic-gradient(from ${h % 360}deg, hsl(${h1} 80% 60%), hsl(${h2} 80% 55%), hsl(${h3} 80% 60%), hsl(${h1} 80% 60%))`,
        boxShadow: `0 0 ${size / 2.2}px hsla(${h1}, 80%, 60%, 0.45)`,
      }}
    />
  );
}

export function AddressChip({
  address,
  className,
  label,
  copyable = true,
  size = 20,
}: {
  address?: string;
  className?: string;
  label?: string;
  copyable?: boolean;
  size?: number;
}) {
  const [copied, setCopied] = useState(false);
  if (!address) return <span className={cn("font-mono text-xs text-faint", className)}>—</span>;
  return (
    <button
      type="button"
      disabled={!copyable}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        navigator.clipboard?.writeText(address).catch(() => {});
        setCopied(true);
        setTimeout(() => setCopied(false), 1400);
      }}
      className={cn(
        "group inline-flex items-center gap-2 rounded-full border border-line bg-raised/40 py-1 pl-1.5 pr-3 font-mono text-xs text-muted transition-colors hover:border-accent/40 hover:text-ink",
        className
      )}
      title={address}
    >
      <Identicon seed={address} size={size} />
      {label ?? truncateAddress(address)}
      {copied ? <Check className="size-3 text-accent" /> : copyable ? <Copy className="size-3 opacity-0 transition-opacity group-hover:opacity-60" /> : null}
    </button>
  );
}

export function EthPrice({
  eth,
  className,
  size = "md",
  usd,
}: {
  eth?: number;
  className?: string;
  size?: "sm" | "md" | "lg";
  usd?: boolean;
}) {
  // Live ETH/USD from the price store (CoinGecko) — hooks must run unconditionally.
  const ethUsd = usePrices((s) => s.ETH);
  if (eth === undefined || eth === null) return <span className={cn("text-faint", className)}>—</span>;
  const sizes = { sm: "text-xs", md: "text-sm", lg: "font-display text-2xl font-semibold tracking-tight" };
  const usdValue = typeof ethUsd === "number" ? eth * ethUsd : null;
  return (
    <span className={cn("inline-flex items-baseline gap-1.5", sizes[size], className)}>
      <span className="text-ink">{eth.toLocaleString("en-US", { maximumFractionDigits: 3 })}</span>
      <span className="text-[0.72em] font-medium text-accent">ETH</span>
      {usd && usdValue !== null && (
        <span className="font-sans text-[0.65em] text-faint">
          ≈ ${usdValue >= 1000 ? usdValue.toLocaleString("en-US", { maximumFractionDigits: 0 }) : usdValue.toLocaleString("en-US", { maximumFractionDigits: 2 })}
        </span>
      )}
    </span>
  );
}

export { Identicon };
