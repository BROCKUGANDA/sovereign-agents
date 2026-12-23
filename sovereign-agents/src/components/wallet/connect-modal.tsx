"use client";

import { Wallet, FlaskConical, ChevronRight, ShieldCheck, Radio } from "lucide-react";
import { useState } from "react";
import { useWallet } from "@/stores/wallet";
import { Modal } from "@/components/ui/modal";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";
import { getWagmiConfig, getDevnetAddress, setDevnetAddress } from "@/lib/chain/wagmi";
import { connectBrowserWallet, connectDevnetAccount, disconnectWallet as wagmiDisconnect, signSiweMessage } from "@/lib/chain/client-tx";
import { DEVNET_ACCOUNTS } from "@/lib/chain/devnet";
import { PUBLIC_CHAIN, IS_DEVNET } from "@/lib/chain/public-config";
import type { Config } from "wagmi";

const WALLETS = [
  {
    id: "browser",
    name: "Browser Wallet",
    desc: "Connect an injected EVM wallet (MetaMask, Rabby…) with a signed SIWE message",
    icon: Wallet,
    tone: "text-violet",
    badge: "recommended",
  },
] as const;

type WalletOption = {
  id: string;
  name: string;
  desc: string;
  icon: typeof Wallet;
  tone: string;
  badge?: string;
  address?: string;
};

function devnetOptions(): WalletOption[] {
  if (!IS_DEVNET) return [];
  return DEVNET_ACCOUNTS.map((a) => ({
    id: `devnet:${a.address}`,
    name: a.label.split("·")[0].trim(),
    desc: `${a.label.split("·")[1]?.trim() ?? "Test account"} · ${a.address.slice(0, 10)}…${a.address.slice(-4)}`,
    icon: FlaskConical,
    tone: "text-gold",
    badge: "devnet",
    address: a.address,
  }));
}

export function ConnectModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const connect = useWallet((s) => s.connect);
  const [pending, setPending] = useState<string | null>(null);
  const { toast } = useToast();

  const config = getWagmiConfig() as Config;

  /** Common: request a nonce, sign with the connected wagmi account, create session. */
  const completeSession = async (address: string, provider: string) => {
    const nonceRes = await fetch(`/api/wallet/nonce?address=${encodeURIComponent(address)}&chainId=${PUBLIC_CHAIN.chainId}`);
    if (!nonceRes.ok) throw new Error("Could not obtain a sign-in nonce");
    const { nonce, message } = (await nonceRes.json()) as { nonce: string; message: string };
    const signature = await signSiweMessage(config, message);
    const result = await connect(address, PUBLIC_CHAIN.chainId, provider, signature, nonce, message);
    if (!result.ok) throw new Error(result.error ?? "Wallet connection failed");
  };

  const handleConnect = async (opt: WalletOption) => {
    setPending(opt.id);
    try {
      let address: string;
      let provider: string;
      if (opt.id === "browser") {
        address = await connectBrowserWallet(config);
        provider = "browser";
      } else if (opt.address) {
        address = await connectDevnetAccount(config, opt.address);
        setDevnetAddress(opt.address);
        provider = "devnet";
      } else {
        throw new Error("Unknown wallet option");
      }
      await completeSession(address, provider);
      onClose();
      toast({
        kind: "success",
        title: "Wallet connected",
        body: `${address.slice(0, 10)}… — signature verified`,
      });
    } catch (e) {
      try {
        await wagmiDisconnect(config);
      } catch {
        /* ignore */
      }
      toast({ kind: "error", title: "Connection failed", body: e instanceof Error ? e.message : "Try again." });
    } finally {
      setPending(null);
    }
  };

  const options: WalletOption[] = [...WALLETS, ...devnetOptions()];
  const activeDevnet = IS_DEVNET ? getDevnetAddress() : null;

  return (
    <Modal open={open} onClose={onClose} eyebrow="Authentication" title="Connect your wallet">
      <div className="mb-4 flex items-start gap-3 rounded-xl border border-accent/25 bg-accent/5 px-4 py-3">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-accent" />
        <p className="text-xs leading-relaxed text-muted">
          Every connection is verified by an EIP-191 signature over a one-time SIWE-style message and a single-use nonce.
          Transactions are signed by your wallet and verified on-chain before the platform records them.
        </p>
      </div>
      <div className="space-y-2.5">
        {options.map((w) => {
          const Icon = w.icon;
          const isPending = pending === w.id;
          return (
            <button
              key={w.id}
              onClick={() => handleConnect(w)}
              disabled={!!pending}
              className="group flex w-full items-center gap-4 rounded-xl border border-line bg-obsidian/50 px-4 py-4 text-left transition-all hover:border-accent/40 hover:bg-raised/60 disabled:opacity-50"
            >
              <span className={`flex size-10 items-center justify-center rounded-xl border border-line bg-raised/60 ${w.tone}`}>
                {isPending ? (
                  <span className="block size-4 animate-spin rounded-full border-2 border-accent border-t-transparent" />
                ) : (
                  <Icon className="size-[18px]" />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2 text-sm font-semibold text-ink">
                  {w.name}
                  {w.badge && <Badge tone={w.badge === "devnet" ? "gold" : "accent"}>{w.badge}</Badge>}
                </span>
                <span className="mt-0.5 block truncate text-xs text-muted">{w.desc}</span>
              </span>
              <ChevronRight className="size-4 text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-accent" />
            </button>
          );
        })}
      </div>
      {IS_DEVNET && activeDevnet && (
        <p className="mt-4 flex items-center justify-center gap-2 font-mono text-[10px] leading-relaxed text-faint">
          <Radio className="size-3 text-gold" aria-hidden />
          DEVNET ACCOUNTS USE PUBLIC ANVIL TEST KEYS · NO REAL VALUE
        </p>
      )}
      <p className="mt-4 text-center font-mono text-[10px] leading-relaxed text-faint">
        DOMAIN-BOUND SIGNATURE · SINGLE-USE NONCE · HTTPONLY SESSION
      </p>
    </Modal>
  );
}

export function ConnectButton({ className }: { className?: string }) {
  const address = useWallet((s) => s.address);
  const connecting = useWallet((s) => s.connecting);
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        onClick={() => address || setOpen(true)}
        className={`group relative inline-flex h-10 items-center gap-2.5 overflow-hidden rounded-xl border border-accent/40 bg-spectrum px-5 text-sm font-semibold text-void shadow-[0_0_28px_-8px_rgba(46,230,168,0.7)] transition-all hover:brightness-110 active:scale-[0.97] ${className ?? ""}`}
      >
        <Wallet className="size-4" />
        {connecting ? "Connecting…" : address ? "Wallet connected" : "Connect Wallet"}
      </button>
      <ConnectModal open={open} onClose={() => setOpen(false)} />
    </>
  );
}

export { WALLETS };
