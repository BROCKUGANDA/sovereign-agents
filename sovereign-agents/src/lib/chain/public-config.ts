/**
 * Chain constants that are safe to bundle into the browser.
 * Read from NEXT_PUBLIC_* env at build time (Render env vars / .env).
 */
export const PUBLIC_CHAIN = {
  chainId: Number(process.env.NEXT_PUBLIC_CHAIN_ID ?? 31337),
  name: process.env.NEXT_PUBLIC_CHAIN_NAME ?? "Sovereign Devnet",
  // Same-origin proxy in the browser (forwards to the configured node).
  rpcUrl: process.env.NEXT_PUBLIC_RPC_URL ?? "/api/rpc",
  explorerUrl: process.env.NEXT_PUBLIC_EXPLORER_URL ?? "",
  contracts: {
    identity: (process.env.NEXT_PUBLIC_IDENTITY_CONTRACT ?? "") as `0x${string}`,
    assets: (process.env.NEXT_PUBLIC_ASSETS_CONTRACT ?? "") as `0x${string}`,
    marketplace: (process.env.NEXT_PUBLIC_MARKETPLACE_CONTRACT ?? "") as `0x${string}`,
    auction: (process.env.NEXT_PUBLIC_AUCTION_CONTRACT ?? "") as `0x${string}`,
    license: (process.env.NEXT_PUBLIC_LICENSE_CONTRACT ?? "") as `0x${string}`,
    delegation: (process.env.NEXT_PUBLIC_DELEGATION_CONTRACT ?? "") as `0x${string}`,
    fees: (process.env.NEXT_PUBLIC_FEES_CONTRACT ?? "") as `0x${string}`,
  },
} as const;

/** Same-origin JSON-RPC proxy path per registry network key. */
export const PUBLIC_RPC_PATHS: Record<string, string> = {
  devnet: "/api/rpc",
};

export const IS_DEVNET = PUBLIC_CHAIN.chainId === 31337;

/** Client-side helper: true when a contract address is configured. */
export function hasAddress(addr: string | undefined | null): addr is `0x${string}` {
  return typeof addr === "string" && /^0x[0-9a-fA-F]{40}$/.test(addr);
}
