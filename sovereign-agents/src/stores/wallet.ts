"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

export interface WalletState {
  address: string | null;
  chainId: number;
  provider: string | null;
  simulated: boolean;
  connecting: boolean;
  connect: (address: string, chainId: number, provider: string, signature?: string, nonce?: string, message?: string) => Promise<{ ok: boolean; error?: string }>;
  disconnect: () => Promise<void>;
  setChain: (chainId: number) => Promise<void>;
}

export const useWallet = create<WalletState>()(
  persist(
    (set) => ({
      address: null,
      chainId: 1,
      provider: null,
      simulated: true,
      connecting: false,
      async connect(address, chainId, provider, signature, nonce, message) {
        set({ connecting: true });
        try {
          const res = await fetch("/api/wallet/connect", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ address, chainId, provider, signature, nonce, message }),
          });
          if (!res.ok) {
            const p = (await res.json().catch(() => ({}))) as { title?: string; detail?: string };
            set({ connecting: false });
            return { ok: false, error: p.detail ?? p.title ?? "Wallet connection failed" };
          }
          const data = (await res.json()) as { simulated?: boolean };
          set({ address, chainId, provider, simulated: data.simulated !== false, connecting: false });
          return { ok: true };
        } catch {
          set({ connecting: false });
          return { ok: false, error: "Network error — the wallet service is unreachable" };
        }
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
    {
      name: "sovereign-wallet",
      skipHydration: true,
      partialize: (s) => ({ address: s.address, chainId: s.chainId, provider: s.provider, simulated: s.simulated }),
    }
  )
);

/* Simulated balance — mirrors server-side demo balance */
export function useBalance() {
  return useWallet((s) => s.address);
}
