import { networkByChainId, networkByKey } from "@/lib/networks";
import { cn } from "@/lib/utils";
import { NetworkBrandLogo, NETWORK_LOGO_COMPONENTS, type NetworkLogoName } from "./brand-logos";

/**
 * Official network logo, rendered as an inline SVG component from
 * src/components/ui/brand-logos.tsx so it needs no network request and can
 * never show a broken-image state. Falls back to a coloured marker when the
 * chain is unknown.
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
  const key = net.logo.replace(/^.*\//, "").replace(/\.svg$/, "");
  if (key in NETWORK_LOGO_COMPONENTS) {
    return <NetworkBrandLogo name={key as NetworkLogoName} size={size} className={cn("inline-block shrink-0", className)} />;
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
