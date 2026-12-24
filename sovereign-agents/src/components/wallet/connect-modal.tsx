"use client";

import { Wallet, FlaskConical, ChevronRight, ShieldCheck, Radio, ExternalLink, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useWallet } from "@/stores/wallet";
import { Modal } from "@/components/ui/modal";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";
import { ensureConnectorDiscovery, getWagmiConfig, getDevnetAddress, setDevnetAddress } from "@/lib/chain/wagmi";
import {
  connectDevnetAccount,
  connectWalletConnector,
  disconnectWallet as wagmiDisconnect,
  signSiweMessage,
} from "@/lib/chain/client-tx";
import { IS_DEVNET, PUBLIC_CHAIN } from "@/lib/chain/public-config";
import {
  KNOWN_WALLETS,
  resolveWalletOptions,
  type ConnectorLike,
  type WalletOption,
} from "@/lib/chain/wallets";
import type { Config } from "wagmi";
import { WALLET_LOGO_COMPONENTS, WalletBrandLogo, type WalletLogoName } from "@/components/ui/brand-logos";

function WalletLogo({ opt, size = 28 }: { opt: WalletOption; size?: number }) {
  const [broken, setBroken] = useState(false);
  // Brand marks bundled with the app render as inline SVG (no network request,
  // never a broken-image state). EIP-6963 wallets supply their own data-URI or
  // remote icon, which still renders through the <img> fallback.
  const localKey = opt.logo?.match(/^\/wallets\/([a-z0-9-]+)\.svg$/)?.[1];
  if (localKey && localKey in WALLET_LOGO_COMPONENTS) {
    return (
      <WalletBrandLogo
        name={localKey as WalletLogoName}
        size={size}
        className="rounded-lg object-contain"
      />
    );
  }
  if (opt.logo && !broken) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={opt.logo}
        alt=""
        width={size}
        height={size}
        onError={() => setBroken(true)}
        className="size-7 rounded-lg object-contain"
        style={{ width: size, height: size }}
      />
    );
  }
  return opt.address ? <FlaskConical className="size-[18px]" aria-hidden /> : <Wallet className="size-[18px]" aria-hidden />;
}

const badgeTone = (b?: WalletOption["badge"]) =>
  b === "devnet" ? "gold" : b === "qr" ? "cyan" : b === "detected" ? "accent" : "cyan";

export function ConnectModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const connect = useWallet((s) => s.connect);
  const [pending, setPending] = useState<string | null>(null);
  const { toast } = useToast();

  const config = getWagmiConfig() as Config;

  // EIP-6963 providers can announce asynchronously after page load; track the
  // wagmi connector list and the announcement event through an external store.
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (typeof window === "undefined") return () => {};
      const unsubscribe = config._internal.connectors.subscribe(() => onChange());
      const onAnnounce = () => onChange();
      window.addEventListener("eip6963:announceProvider", onAnnounce);
      return () => {
        unsubscribe();
        window.removeEventListener("eip6963:announceProvider", onAnnounce);
      };
    },
    [config]
  );
  const connectors = useSyncExternalStore(
    subscribe,
    () => config.connectors,
    () => config.connectors
  );
  const options = useMemo(
    () =>
      resolveWalletOptions(connectors as unknown as ConnectorLike[], {
        isDevnet: IS_DEVNET,
        hasInjected: typeof window !== "undefined" && !!(window as unknown as { ethereum?: unknown }).ethereum,
      }),
    [connectors]
  );

  useEffect(() => {
    if (open) ensureConnectorDiscovery(config);
  }, [open, config]);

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
    if (opt.installUrl && !opt.connector) {
      window.open(opt.installUrl, "_blank", "noopener,noreferrer");
      return;
    }
    setPending(opt.key);
    try {
      let address: string;
      if (opt.address) {
        address = await connectDevnetAccount(config, opt.address);
        setDevnetAddress(opt.address);
      } else if (opt.connector) {
        address = await connectWalletConnector(config, opt.connector as never);
      } else {
        throw new Error(`${opt.name} is not detected in this browser`);
      }
      await completeSession(address, opt.provider);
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

  const activeDevnet = IS_DEVNET ? getDevnetAddress() : null;
  const available = options.filter((o) => o.detected);
  const installable = options.filter((o) => !o.detected && o.installUrl);

  const renderOption = (w: WalletOption) => {
    const isPending = pending === w.key;
    const notInstalled = !w.detected && !!w.installUrl;
    return (
      <button
        key={w.key}
        onClick={() => handleConnect(w)}
        disabled={!!pending}
        aria-label={`${w.name}${notInstalled ? " (not installed)" : ""}`}
        className="group flex w-full items-center gap-4 rounded-xl border border-line bg-obsidian/50 px-4 py-3.5 text-left transition-all hover:border-accent/40 hover:bg-raised/60 disabled:opacity-50"
      >
        <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-line bg-raised/60">
          {isPending ? (
            <span className="block size-4 animate-spin rounded-full border-2 border-accent border-t-transparent" />
          ) : (
            <WalletLogo opt={w} />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2 text-sm font-semibold text-ink">
            {w.name}
            {w.badge && <Badge tone={badgeTone(w.badge)}>{w.badge}</Badge>}
          </span>
          <span className="mt-0.5 block truncate text-xs text-muted">{w.desc}</span>
        </span>
        {notInstalled ? (
          <span className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.12em] text-faint transition-colors group-hover:text-accent">
            Install <ExternalLink className="size-3" />
          </span>
        ) : (
          <ChevronRight className="size-4 text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-accent" />
        )}
      </button>
    );
  };

  return (
    <Modal open={open} onClose={onClose} eyebrow="Authentication" title="Connect your wallet">
      <div className="mb-4 flex items-start gap-3 rounded-xl border border-accent/25 bg-accent/5 px-4 py-3">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-accent" />
        <p className="text-xs leading-relaxed text-muted">
          Every connection is verified by an EIP-191 signature over a one-time SIWE-style message and a single-use nonce.
          Transactions are signed by your wallet and verified on-chain before the platform records them.
        </p>
      </div>
      {options.length === 0 ? (
        <div className="flex items-center gap-3 rounded-xl border border-line bg-obsidian/50 px-4 py-6 text-xs text-muted">
          <RefreshCw className="size-4 animate-spin text-accent" />
          Detecting wallets in this browser…
        </div>
      ) : (
        <>
          <div className="space-y-2.5">{available.map(renderOption)}</div>
          {installable.length > 0 && (
            <div className="mt-5">
              <p className="micro mb-2.5">Available to install</p>
              <div className="space-y-2.5">{installable.map(renderOption)}</div>
            </div>
          )}
        </>
      )}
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

/** Catalog of known wallets (exported for docs/tests). */
const WALLETS = KNOWN_WALLETS;
export { WALLETS };
