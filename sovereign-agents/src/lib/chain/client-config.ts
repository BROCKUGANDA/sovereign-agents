"use client";

/**
 * Runtime chain configuration fetched from /api/chain.
 * Contract addresses are deployed at boot (first server start) so the client
 * cannot know them at build time — this module caches the first successful
 * fetch for the lifetime of the page.
 */
export interface ClientChainConfig {
  configured: boolean;
  rpcOk: boolean;
  chainId: number;
  name: string;
  explorerUrl: string;
  rpcUrl: string;
  contracts: {
    identity: `0x${string}`;
    assets: `0x${string}`;
    marketplace: `0x${string}`;
    auction: `0x${string}`;
    license: `0x${string}`;
    delegation: `0x${string}`;
    fees: `0x${string}`;
  } | null;
}

let cached: ClientChainConfig | null = null;
let inflight: Promise<ClientChainConfig> | null = null;

export async function loadClientChainConfig(force = false): Promise<ClientChainConfig> {
  if (cached && !force) return cached;
  if (inflight && !force) return inflight;
  inflight = fetch("/api/chain", { cache: "no-store" })
    .then(async (res) => {
      if (!res.ok) throw new Error(`Chain config unavailable (${res.status})`);
      const json = (await res.json()) as ClientChainConfig;
      cached = json;
      return json;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

export function getCachedChainConfig(): ClientChainConfig | null {
  return cached;
}

export function requireContracts(cfg: ClientChainConfig) {
  if (!cfg.contracts || !cfg.contracts.identity || !cfg.contracts.marketplace) {
    throw new Error("Chain contracts are not deployed yet");
  }
  return cfg.contracts;
}
