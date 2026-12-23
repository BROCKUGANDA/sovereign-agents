"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

/**
 * Client wallet state. The authenticated identity is the server-side
 * HMAC-signed session cookie created by /api/wallet/connect after a
 * real EIP-191 signature over a one-time nonce. Address/chainId/provider
 * mirror that session in the UI store.
 */
export interface WalletState {
  address: string | null;
  chainId: number;
  provider: string | null;
  connecting: boolean;
  connect: (address: string, chainId: number, provider: string, signature?: string, nonce?: string, message?: string) => Promise<{ ok: boolean; error?: string }>;
  disconnect: () => Promise<void>;
  setChain: (chainId: number) => Promise<void>;
  setIdentity: (address: string | null, chainId: number, provider: string | null) => void;
}

export const useWallet = create<WalletState>()(
  persist(
    (set, get) => ({
      address: null,
      chainId: 31337,
      provider: null,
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
          set({ address, chainId, provider, connecting: false });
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
        try {
          window.localStorage.removeItem("sa-devnet-address");
        } catch {
          /* ignore */
        }
        set({ address: null, provider: null });
      },
      async setChain(chainId) {
        const prev = get().chainId;
        set({ chainId });
        try {
          const res = await fetch("/api/wallet/chain", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ chainId }),
          });
          if (!res.ok) set({ chainId: prev });
        } catch {
          set({ chainId: prev });
        }
      },
      setIdentity(address, chainId, provider) {
        set({ address, chainId, provider });
      },
    }),
    {
      name: "sovereign-wallet",
      skipHydration: true,
      partialize: (s) => ({ address: s.address, chainId: s.chainId, provider: s.provider }),
    }
  )
);
