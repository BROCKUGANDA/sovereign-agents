"use client";

import { useEffect } from "react";
import { create } from "zustand";

/**
 * Client-side store for the live multichain directory from GET /api/networks
 * (per-network RPC status, deployment, price). Loaded once and refreshed
 * every 45s.
 */
export interface NetworkRow {
  key: string;
  chainId: number | string;
  chainLabel?: string | null;
  vm?: "evm" | "cairo";
  name: string;
  shortName: string;
  symbol: string;
  coingeckoId: string;
  logo: string;
  color: string;
  explorerUrl: string;
  testnet: boolean;
  deployTarget: boolean;
  rpcSource: "alchemy" | "public" | "local" | "unconfigured";
  wsUrl?: string | null;
  faucetUrl?: string | null;
  rpcUrl: string;
  status: { ok: boolean; blockNumber: number | null; gasGwei: number | null; latencyMs: number | null; error: string | null; checkedAt: string | null };
  deployment: { deployed: boolean; deployedAt: string | null; deployer: string | null; contracts: Record<string, string> | null };
  price: number | null;
  publicRpc?: string | null;
}

export interface NetworksPayload {
  networks: NetworkRow[];
  deployTargets: string[];
  prices: { ETH: number | null; POL: number | null; STRK?: number | null; change24h: { ETH: number | null; POL: number | null; STRK?: number | null }; source: string; fetchedAt: string } | null;
  generatedAt: string;
}

interface NetworksStore {
  data: NetworksPayload | null;
  loading: boolean;
  error: string | null;
  fetchedAt: number;
  load: (force?: boolean) => Promise<void>;
}

let inflight: Promise<void> | null = null;

export const useNetworks = create<NetworksStore>()((set, get) => ({
  data: null,
  loading: false,
  error: null,
  fetchedAt: 0,
  async load(force = false) {
    if (typeof window === "undefined") return;
    if (!force && get().fetchedAt && Date.now() - get().fetchedAt < 40_000) return;
    if (inflight) return inflight;
    set({ loading: true });
    inflight = fetch("/api/networks", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error(`Request failed (${res.status})`);
        const data = (await res.json()) as NetworksPayload;
        set({ data, loading: false, error: null, fetchedAt: Date.now() });
      })
      .catch((e) => {
        set({ loading: false, error: e instanceof Error ? e.message : "Network directory unavailable" });
      })
      .finally(() => {
        inflight = null;
      });
    return inflight;
  },
}));

/** Load network statuses on mount (for any client component that shows network data). */
export function useNetworksLoaded(refreshMs = 45_000): NetworksPayload | null {
  const data = useNetworks((s) => s.data);
  const load = useNetworks((s) => s.load);
  useEffect(() => {
    void load();
    const t = setInterval(() => void load(true), refreshMs);
    return () => clearInterval(t);
  }, [load, refreshMs]);
  return data;
}
