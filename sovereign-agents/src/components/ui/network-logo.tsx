import { networkByChainId, networkByKey } from "@/lib/networks";
import { cn } from "@/lib/utils";

/**
 * Official network logo (local SVG from the network brand kit under /public/logos).
 * Falls back to a coloured marker when the chain is unknown.
 */
export function NetworkLogo({
  chainId,
  networkKey,
  size = 16,
  className,
}: {
  chainId?: number | null;
  networkKey?: string | null;
  size?: number;
  className?: string;
}) {
  const net = networkKey ? networkByKey(networkKey) : networkByChainId(chainId ?? undefined);
  if (!net) {
    return (
      <span
        aria-hidden="true"
        className={cn("inline-block shrink-0 rounded-full bg-faint", className)}
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={net.logo}
      alt=""
      width={size}
      height={size}
      className={cn("inline-block shrink-0 rounded-[22%]", className)}
      style={{ width: size, height: size }}
      aria-hidden="true"
    />
  );
}

/** Network name for a chain id (registry first, then catalog fallback). */
export function networkName(chainId?: number | null): string {
  return networkByChainId(chainId ?? undefined)?.name ?? "Unknown network";
}
