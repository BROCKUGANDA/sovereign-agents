"use client";

import { create } from "zustand";

/**
 * Live native-token USD prices from GET /api/prices (CoinGecko, Alchemy
 * Prices fallback). Shared across every EthPrice / USD display so nothing is
 * hard-coded. `load()` is called lazily on first client render and refreshed
 * every 60 seconds.
 */
export interface PriceState {
  ETH: number | null;
  POL: number | null;
  change24h: { ETH: number | null; POL: number | null };
  source: string | null;
  fetchedAt: string | null;
  loaded: boolean;
  load: (force?: boolean) => Promise<void>;
}

let inflight: Promise<void> | null = null;
let timer: ReturnType<typeof setInterval> | null = null;

export const usePrices = create<PriceState>()((set, get) => ({
  ETH: null,
  POL: null,
  change24h: { ETH: null, POL: null },
  source: null,
  fetchedAt: null,
  loaded: false,
  async load(force = false) {
    if (typeof window === "undefined") return;
    const s = get();
    if (!force && s.fetchedAt && Date.now() - new Date(s.fetchedAt).getTime() < 55_000) return;
    if (inflight) return inflight;
    inflight = fetch("/api/prices", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) return;
        const j = (await res.json()) as {
          ETH?: number | null;
          POL?: number | null;
          change24h?: { ETH?: number | null; POL?: number | null };
          source?: string;
          fetchedAt?: string;
        };
        set({
          ETH: typeof j.ETH === "number" ? j.ETH : null,
          POL: typeof j.POL === "number" ? j.POL : null,
          change24h: { ETH: j.change24h?.ETH ?? null, POL: j.change24h?.POL ?? null },
          source: j.source ?? null,
          fetchedAt: j.fetchedAt ?? new Date().toISOString(),
          loaded: true,
        });
      })
      .catch(() => {
        set({ loaded: true });
      })
      .finally(() => {
        inflight = null;
      });
    if (typeof timer === "undefined" || timer === null) {
      timer = setInterval(() => {
        void get().load(true);
      }, 60_000);
    }
    return inflight;
  },
}));
