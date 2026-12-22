"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

export interface WalletState {
  address: string | null;
  chainId: number;
  provider: string | null;
  connecting: boolean;
  connect: (address: string, chainId: number, provider: string) => Promise<void>;
  disconnect: () => Promise<void>;
  setChain: (chainId: number) => Promise<void>;
}

export const useWallet = create<WalletState>()(
  persist(
    (set) => ({
      address: null,
      chainId: 1,
      provider: null,
      connecting: false,
      async connect(address, chainId, provider) {
        set({ connecting: true });
        try {
          await fetch("/api/wallet/connect", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ address, chainId, provider }),
          });
        } catch {
          /* offline-safe */
        }
        set({ address, chainId, provider, connecting: false });
      },
      async disconnect() {
        try {
          await fetch("/api/wallet/disconnect", { method: "POST" });
        } catch {
          /* offline-safe */
        }
        set({ address: null, provider: null });
      },
      async setChain(chainId) {
        set({ chainId });
        try {
          await fetch("/api/wallet/chain", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ chainId }),
          });
        } catch {
          /* offline-safe */
        }
      },
    }),
    { name: "sovereign-wallet", skipHydration: true, partialize: (s) => ({ address: s.address, chainId: s.chainId, provider: s.provider }) }
  )
);

/* Simulated balance — mirrors server-side demo balance */
export function useBalance() {
  return useWallet((s) => s.address);
}
