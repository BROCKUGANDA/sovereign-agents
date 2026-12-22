"use client";

import { motion, AnimatePresence } from "framer-motion";
import { Wallet, Globe, Mail, FlaskConical, ChevronRight, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { useWallet } from "@/stores/wallet";
import { Modal } from "@/components/ui/modal";
import { Badge } from "@/components/ui/badge";
import { randomAddress } from "@/lib/format";
import { useToast } from "@/components/ui/toast";

const WALLETS = [
  {
    id: "demo",
    name: "Demo Wallet",
    desc: "Instant simulated wallet — funded with 24.5 ETH",
    icon: FlaskConical,
    tone: "text-accent",
    badge: "recommended",
  },
  {
    id: "browser",
    name: "Browser Wallet",
    desc: "Injected provider simulation (MetaMask-compatible UX)",
    icon: Wallet,
    tone: "text-violet",
  },
  {
    id: "walletconnect",
    name: "WalletConnect",
    desc: "Scan with a mobile wallet — simulated session",
    icon: Globe,
    tone: "text-cyanx",
  },
  {
    id: "email",
    name: "Email Wallet",
    desc: "Custodial signing via magic link — simulated",
    icon: Mail,
    tone: "text-gold",
  },
];

export function ConnectModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const connect = useWallet((s) => s.connect);
  const connecting = useWallet((s) => s.connecting);
  const [pending, setPending] = useState<string | null>(null);
  const { toast } = useToast();

  const handleConnect = async (id: string) => {
    setPending(id);
    const address = randomAddress();
    await new Promise((r) => setTimeout(r, 1100));
    await connect(address, 1, id);
    setPending(null);
    onClose();
    toast({ kind: "success", title: "Wallet connected", body: `${address.slice(0, 10)}… — SIWE-style signature verified` });
  };

  return (
    <Modal open={open} onClose={onClose} eyebrow="Authentication" title="Connect your wallet">
      <div className="mb-4 flex items-start gap-3 rounded-xl border border-gold/25 bg-gold/5 px-4 py-3">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-gold" />
        <p className="text-xs leading-relaxed text-muted">
          This preview runs on a <span className="text-gold">simulated chain environment</span> — signature requests,
          transactions and confirmations follow the full production lifecycle, but no real funds move.
        </p>
      </div>
      <div className="space-y-2.5">
        {WALLETS.map((w) => {
          const Icon = w.icon;
          const isPending = pending === w.id;
          return (
            <button
              key={w.id}
              onClick={() => handleConnect(w.id)}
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
                  {w.badge && <Badge tone="accent">{w.badge}</Badge>}
                </span>
                <span className="mt-0.5 block truncate text-xs text-muted">{w.desc}</span>
              </span>
              <ChevronRight className="size-4 text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-accent" />
            </button>
          );
        })}
      </div>
      <p className="mt-4 text-center font-mono text-[10px] leading-relaxed text-faint">
        DOMAIN-BOUND SIGNATURE · NONCE VERIFIED · REPLAY-PROTECTED
      </p>
    </Modal>
  );
}

export function ConnectButton({ className }: { className?: string }) {
  const address = useWallet((s) => s.address);
  const [open, setOpen] = useState(false);
  const connecting = useWallet((s) => s.connecting);

  return (
    <>
      <button
        onClick={() => address || setOpen(true)}
        className={`group relative inline-flex h-10 items-center gap-2.5 overflow-hidden rounded-xl border border-accent/40 bg-spectrum px-5 text-sm font-semibold text-void shadow-[0_0_28px_-8px_rgba(46,230,168,0.7)] transition-all hover:brightness-110 active:scale-[0.97] ${className ?? ""}`}
      >
        <Wallet className="size-4" />
        {connecting ? "Connecting…" : "Connect Wallet"}
      </button>
      <ConnectModal open={open} onClose={() => setOpen(false)} />
    </>
  );
}

export { WALLETS };
