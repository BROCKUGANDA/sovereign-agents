"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { Bell, Check, ChevronDown, Clock, Copy, LogOut, ExternalLink, Settings, Wallet as WalletIcon } from "lucide-react";
import { useWallet } from "@/stores/wallet";
import { CHAINS, chainById } from "@/lib/catalog";
import { EVM_NETWORKS, networkByChainId } from "@/lib/networks";
import { PUBLIC_RPC_PATHS } from "@/lib/chain/public-config";
import { getWagmiConfig } from "@/lib/chain/wagmi";
import { switchToChain } from "@/lib/chain/client-tx";
import { ConnectModal } from "./connect-modal";
import { TxHistoryModal } from "./tx-history";
import { BalanceBreakdownModal } from "./balance-breakdown";
import { Identicon } from "@/components/ui/address";
import { NetworkLogo } from "@/components/ui/network-logo";
import { truncateAddress } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AppNotification } from "@/lib/types";
import { TimeAgo } from "@/components/ui/time";

/* ── Network switcher ── */

export function NetworkSwitcher({ className }: { className?: string }) {
  const chainId = useWallet((s) => s.chainId);
  const setChain = useWallet((s) => s.setChain);
  const address = useWallet((s) => s.address);
  const [open, setOpen] = useState(false);
  const [switching, setSwitching] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const chain = chainById(chainId);
  const activeNet = networkByChainId(chainId);

  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const choose = async (targetChainId: number) => {
    if (targetChainId === chainId) {
      setOpen(false);
      return;
    }
    setSwitching(targetChainId);
    setError(null);
    try {
      // 1. Ask the wallet to switch (adds the chain automatically when missing).
      if (address) {
        try {
          await switchToChain(getWagmiConfig(), targetChainId);
        } catch (e) {
          // Wallet rejected or unavailable — the session can still switch to read-only
          // network state, but we report the wallet error honestly.
          setError(e instanceof Error ? e.message : "Wallet switch failed");
        }
      }
      // 2. Persist the selected network on the signed session.
      await setChain(targetChainId);
      setOpen(false);
    } finally {
      setSwitching(null);
    }
  };

  return (
    <div ref={ref} className={cn("relative", className)}>
      <button
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Network: ${chain.name}. Switch network`}
        className="flex h-10 items-center gap-2 rounded-xl border border-line bg-raised/50 px-3 text-xs font-medium text-ink transition-colors hover:border-accent/40"
      >
        <NetworkLogo chainId={chainId} size={16} />
        <span className="hidden max-w-[104px] truncate sm:inline">{activeNet?.shortName ?? chain.name}</span>
        <ChevronDown className={cn("size-3.5 text-faint transition-transform", open && "rotate-180")} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.98 }}
            transition={{ duration: 0.16 }}
            role="listbox"
            aria-label="Select network"
            className="absolute right-0 top-12 z-50 max-h-[min(70vh,520px)] w-72 overflow-y-auto rounded-xl border border-line bg-panel shadow-[0_24px_60px_-16px_rgba(0,0,0,0.85)]"
          >
            <div className="micro border-b border-line px-4 py-2.5">Switch network · multichain</div>
            {EVM_NETWORKS.map((n) => {
              const evmChainId = n.chainId as number;
              return (
              <button
                key={n.key}
                role="option"
                aria-selected={evmChainId === chainId}
                disabled={switching !== null}
                onClick={() => void choose(evmChainId)}
                className={cn(
                  "flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm transition-colors hover:bg-raised/60 disabled:opacity-60",
                  evmChainId === chainId ? "text-ink" : "text-muted"
                )}
              >
                <NetworkLogo chainId={evmChainId} size={18} />
                <span className="flex-1 truncate">{n.name}</span>
                {switching === evmChainId ? (
                  <span className="size-3.5 animate-spin rounded-full border-2 border-accent border-t-transparent" aria-label="Switching" />
                ) : (
                  <>
                    {n.testnet && <span className="micro !text-[8px]">{evmChainId === 31337 ? "devnet" : "test"}</span>}
                    {evmChainId === chainId && <Check className="size-3.5 text-accent" />}
                  </>
                )}
              </button>
              );
            })}
            <div className="border-t border-line px-4 py-2.5">
              <Link href="/networks" className="text-[11px] font-medium text-cyanx hover:underline" onClick={() => setOpen(false)}>
                Live network directory &amp; contract addresses →
              </Link>
              {error && <p className="mt-1.5 text-[11px] leading-relaxed text-gold">{error}</p>}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ── Notifications bell ── */

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AppNotification[]>([]);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const r = await fetch("/api/notifications");
        const { notifications } = await r.json();
        if (alive) setItems(notifications);
      } catch {}
    };
    load();
    const t = setInterval(load, 15000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const unread = items.filter((n) => !n.read).length;

  const markAll = async () => {
    await fetch("/api/notifications/read", { method: "POST" });
    setItems((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="relative flex size-10 items-center justify-center rounded-xl border border-line bg-raised/50 text-muted transition-colors hover:border-line hover:text-ink"
        aria-label="Notifications"
      >
        <Bell className="size-4" />
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 flex size-4.5 min-w-[18px] items-center justify-center rounded-full bg-accent px-1 font-mono text-[9px] font-bold text-void" style={{ height: 18 }}>
            {unread}
          </span>
        )}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.98 }}
            transition={{ duration: 0.16 }}
            className="absolute right-0 top-12 z-50 max-h-[420px] w-[340px] overflow-hidden rounded-xl border border-line bg-panel shadow-[0_24px_60px_-16px_rgba(0,0,0,0.85)]"
          >
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <span className="micro">Notifications</span>
              <button onClick={markAll} className="text-[11px] text-accent hover:underline">
                Mark all read
              </button>
            </div>
            <div className="max-h-[340px] overflow-y-auto">
              {items.slice(0, 8).map((n) => (
                <div key={n.id} className={cn("border-b border-line/60 px-4 py-3 last:border-0", !n.read && "bg-accent/[0.04]")}>
                  <div className="flex items-start justify-between gap-3">
                    <p className={cn("text-[13px] font-medium", n.read ? "text-muted" : "text-ink")}>{n.title}</p>
                    {!n.read && <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-accent" />}
                  </div>
                  <p className="mt-0.5 text-xs leading-relaxed text-faint">{n.body}</p>
                  <p className="mt-1 font-mono text-[10px] text-faint"><TimeAgo at={n.at} /></p>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ── Account menu (connected state) ── */

export function AccountMenu() {
  const address = useWallet((s) => s.address);
  const chainId = useWallet((s) => s.chainId);
  const provider = useWallet((s) => s.provider);
  const disconnect = useWallet((s) => s.disconnect);
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [balance, setBalance] = useState<number | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    fetch("/api/wallet/balance")
      .then((r) => r.json())
      .then((d) => setBalance(typeof d.balanceEth === "number" ? d.balanceEth : null))
      .catch(() => {});
  }, [open, address]);

  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  if (!address) return null;

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex h-10 items-center gap-2.5 rounded-xl border border-accent/30 bg-accent/10 px-3 text-xs font-medium text-ink transition-all hover:border-accent/50 hover:shadow-[0_0_20px_-6px_rgba(46,230,168,0.5)]"
      >
        <Identicon seed={address} size={18} />
        <span className="hidden font-mono sm:inline">{truncateAddress(address)}</span>
        <ChevronDown className={cn("size-3.5 text-faint transition-transform", open && "rotate-180")} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.98 }}
            transition={{ duration: 0.16 }}
            className="absolute right-0 top-12 z-50 w-64 overflow-hidden rounded-xl border border-line bg-panel shadow-[0_24px_60px_-16px_rgba(0,0,0,0.85)]"
          >
            <div className="border-b border-line px-4 py-3.5">
              <div className="flex items-center gap-3">
                <Identicon seed={address} size={34} />
                <div className="min-w-0">
                  <p className="truncate font-mono text-xs text-ink">{truncateAddress(address, 6)}</p>
                  <p className="micro !text-[8px] mt-0.5 flex items-center gap-1.5">
                    <NetworkLogo chainId={chainId} size={10} />
                    {networkByChainId(chainId)?.name ?? chainById(chainId).name} · {provider ?? "wallet"}
                  </p>
                </div>
              </div>
              <div className="mt-3 flex items-baseline justify-between rounded-lg border border-line bg-obsidian/60 px-3 py-2">
                <span className="micro !text-[8px]">Balance</span>
                <span className="font-display text-sm font-semibold text-accent">
                  {balance !== null ? `${balance.toFixed(4)} ${networkByChainId(chainId)?.symbol ?? "ETH"}` : "…"}
                </span>
              </div>
            </div>
            <div className="p-1.5">
              <button
                onClick={() => {
                  navigator.clipboard?.writeText(address);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1200);
                }}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[13px] text-muted transition-colors hover:bg-raised/60 hover:text-ink"
              >
                {copied ? <Check className="size-4 text-accent" /> : <Copy className="size-4" />}
                Copy address
              </button>
              <Link href="/scan" className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[13px] text-muted transition-colors hover:bg-raised/60 hover:text-ink">
                <ExternalLink className="size-4" />
                Sovereign Scan
              </Link>
              <Link href="/dashboard/settings" className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[13px] text-muted transition-colors hover:bg-raised/60 hover:text-ink">
                <Settings className="size-4" />
                Settings
              </Link>
              <button
                onClick={() => {
                  disconnect();
                  setOpen(false);
                }}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[13px] text-danger transition-colors hover:bg-danger/10"
              >
                <LogOut className="size-4" />
                Disconnect
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function WalletControls() {
  const address = useWallet((s) => s.address);
  const [connectOpen, setConnectOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [balanceOpen, setBalanceOpen] = useState(false);
  return (
    <>
      <div className="flex items-center gap-2.5">
        {address ? (
          <>
            <NetworkSwitcher className="hidden md:block" />
            <NotificationBell />
            <button
              onClick={() => setHistoryOpen(true)}
              aria-label="Transaction history"
              aria-haspopup="dialog"
              className="touch-target hidden size-10 items-center justify-center rounded-xl border border-line bg-raised/50 text-muted transition-colors hover:border-accent/40 hover:text-ink sm:inline-flex"
            >
              <Clock className="size-4" aria-hidden="true" />
            </button>
            <button
              onClick={() => setBalanceOpen(true)}
              aria-label="Balance breakdown"
              aria-haspopup="dialog"
              className="touch-target hidden size-10 items-center justify-center rounded-xl border border-line bg-raised/50 text-muted transition-colors hover:border-accent/40 hover:text-ink sm:inline-flex"
            >
              <WalletIcon className="size-4" aria-hidden="true" />
            </button>
            <AccountMenu />
          </>
        ) : (
          <>
            <NetworkSwitcher className="hidden md:block" />
            <button
              onClick={() => setConnectOpen(true)}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-spectrum px-4.5 text-sm font-semibold text-void shadow-[0_0_28px_-8px_rgba(46,230,168,0.7)] transition-all hover:brightness-110 active:scale-[0.97]"
              style={{ paddingLeft: 18, paddingRight: 18 }}
            >
              <WalletIcon className="size-4" />
              Connect
            </button>
          </>
        )}
      </div>
      <ConnectModal open={connectOpen} onClose={() => setConnectOpen(false)} />
      <TxHistoryModal open={historyOpen} onClose={() => setHistoryOpen(false)} />
      <BalanceBreakdownModal open={balanceOpen} onClose={() => setBalanceOpen(false)} />
    </>
  );
}
