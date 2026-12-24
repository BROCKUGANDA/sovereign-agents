/**
 * Browser wallet catalog and option resolver.
 *
 * Every entry maps to a real wagmi connector or an EIP-6963 announced
 * provider. The Connect Wallet modal lists:
 *  - SDK-backed wallets (MetaMask, Coinbase Wallet, Base Account,
 *    WalletConnect) through the official wagmi connectors registered in
 *    src/lib/chain/wagmi.ts;
 *  - extension wallets (Rabby, Phantom, Trust, Brave, OKX, Zerion, Rainbow…)
 *    discovered at runtime via EIP-6963 (`multiInjectedProviderDiscovery`);
 *  - any other EIP-6963 announced wallet;
 *  - a plain injected fallback for any `window.ethereum`.
 *
 * Logos live in /public/wallets (official marks from each project's repo).
 */
import { DEVNET_ACCOUNTS } from "./devnet";

export type WalletConnectorKind =
  | "metaMask"
  | "coinbaseWallet"
  | "baseAccount"
  | "walletConnect"
  | "eip6963"
  | "injected";

export interface KnownWallet {
  /** Stable key used in UI and connector lookup. */
  id: string;
  name: string;
  /** Short description shown in the connect modal. */
  desc: string;
  /** Official logo under /public/wallets. */
  icon: string;
  /** wagmi connector family. */
  connector: WalletConnectorKind;
  /** EIP-6963 reverse domain names this wallet announces. */
  rdns: string[];
  /** Wallet only exists as a browser extension (no SDK fallback). */
  extensionOnly?: boolean;
}

export const KNOWN_WALLETS: KnownWallet[] = [
  {
    id: "metamask",
    name: "MetaMask",
    desc: "Browser extension or the MetaMask mobile app",
    icon: "/wallets/metamask.svg",
    connector: "metaMask",
    rdns: ["io.metamask", "io.metamask.mobile"],
  },
  {
    id: "coinbase",
    name: "Coinbase Wallet",
    desc: "Coinbase Wallet extension, mobile app or Smart Wallet",
    icon: "/wallets/coinbase.svg",
    connector: "coinbaseWallet",
    rdns: ["com.coinbase.wallet"],
  },
  {
    id: "base-account",
    name: "Base Account",
    desc: "Passkey-powered Base Account",
    icon: "/wallets/base-account.svg",
    connector: "baseAccount",
    rdns: ["app.base.account"],
  },
  {
    id: "walletconnect",
    name: "WalletConnect",
    desc: "Scan a QR code with any WalletConnect-compatible mobile wallet",
    icon: "/wallets/walletconnect.svg",
    connector: "walletConnect",
    rdns: [],
  },
  {
    id: "rabby",
    name: "Rabby",
    desc: "Multi-chain browser wallet",
    icon: "/wallets/rabby.svg",
    connector: "eip6963",
    rdns: ["io.rabby"],
    extensionOnly: true,
  },
  {
    id: "phantom",
    name: "Phantom",
    desc: "Multi-chain browser wallet",
    icon: "/wallets/phantom.svg",
    connector: "eip6963",
    rdns: ["app.phantom"],
    extensionOnly: true,
  },
  {
    id: "trust",
    name: "Trust Wallet",
    desc: "Trust Wallet browser extension",
    icon: "/wallets/trust.svg",
    connector: "eip6963",
    rdns: ["com.trustwallet.app"],
    extensionOnly: true,
  },
  {
    id: "brave",
    name: "Brave Wallet",
    desc: "Built-in Brave browser wallet",
    icon: "/wallets/brave.svg",
    connector: "eip6963",
    rdns: ["com.brave.wallet"],
    extensionOnly: true,
  },
  {
    id: "okx",
    name: "OKX Wallet",
    desc: "OKX browser wallet",
    icon: "/wallets/okx.svg",
    connector: "eip6963",
    rdns: ["com.okex.wallet"],
    extensionOnly: true,
  },
  {
    id: "zerion",
    name: "Zerion",
    desc: "Zerion browser wallet",
    icon: "/wallets/zerion.svg",
    connector: "eip6963",
    rdns: ["io.zerion.wallet"],
    extensionOnly: true,
  },
  {
    id: "rainbow",
    name: "Rainbow",
    desc: "Rainbow browser extension",
    icon: "/wallets/rainbow.svg",
    connector: "eip6963",
    rdns: ["me.rainbow"],
    extensionOnly: true,
  },
];

/** Install URLs shown for extension wallets that are not present in this browser. */
export const WALLET_INSTALL_URLS: Record<string, string> = {
  metamask: "https://metamask.io/download/",
  coinbase: "https://www.coinbase.com/wallet/downloads",
  "base-account": "https://www.base.org/download",
  walletconnect: "https://walletconnect.network/",
  rabby: "https://rabby.io/",
  phantom: "https://phantom.com/download",
  trust: "https://trustwallet.com/download",
  brave: "https://brave.com/wallet/",
  okx: "https://www.okx.com/web3/dex",
  zerion: "https://zerion.io/download",
  rainbow: "https://rainbow.me/download",
};

/** Shape of the wagmi connectors we inspect (EIP-6963 connectors set `id` to the rdns). */
export type ConnectorLike = {
  id: string;
  type: string;
  name: string;
  rdns?: string | readonly string[];
  icon?: string;
};

/** All reverse-domain names a connector advertises. */
export function connectorRdns(connector: ConnectorLike): string[] {
  if (!connector.rdns) return [];
  return Array.isArray(connector.rdns) ? [...connector.rdns] : [connector.rdns as string];
}

/** Resolve the catalog entry for a wagmi connector (by rdns/id first, then type/name). */
export function knownWalletFor(connector: ConnectorLike): KnownWallet | null {
  // EIP-6963 connectors expose the reverse-DNS name as their `id` (and not as `rdns`).
  const rdns = [...connectorRdns(connector), ...(connector.id ? [connector.id] : [])];
  if (rdns.length) {
    const byRdns = KNOWN_WALLETS.find((w) => w.rdns.some((r) => rdns.includes(r)));
    if (byRdns) return byRdns;
  }
  if (connector.type === "metaMask") return KNOWN_WALLETS.find((w) => w.connector === "metaMask") ?? null;
  if (connector.type === "coinbaseWallet") return KNOWN_WALLETS.find((w) => w.connector === "coinbaseWallet") ?? null;
  if (connector.type === "baseAccount") return KNOWN_WALLETS.find((w) => w.connector === "baseAccount") ?? null;
  if (connector.type === "walletConnect") return KNOWN_WALLETS.find((w) => w.connector === "walletConnect") ?? null;
  const name = (connector.name ?? "").toLowerCase();
  if (name) {
    const byName = KNOWN_WALLETS.find((w) => w.name.toLowerCase() === name);
    if (byName) return byName;
  }
  return null;
}

/** Provider string recorded in the signed session (e.g. "metamask", "eip6963:io.rabby"). */
export function providerIdFor(wallet: KnownWallet, connector?: ConnectorLike): string {
  if (wallet.connector === "eip6963") {
    const rdns = connector ? connector.id || connectorRdns(connector)[0] : wallet.rdns[0];
    return rdns ? `eip6963:${rdns}` : wallet.id;
  }
  return wallet.id;
}

/** Human label for a session provider id. */
export function providerLabel(provider: string | null | undefined): string {
  if (!provider) return "wallet";
  const known = KNOWN_WALLETS.find(
    (w) => w.id === provider || (w.connector === "eip6963" && w.rdns[0] !== undefined && provider === `eip6963:${w.rdns[0]}`)
  );
  if (known) return known.name;
  if (provider.startsWith("eip6963:")) return provider.slice("eip6963:".length);
  if (provider === "browser" || provider === "injected") return "Browser wallet";
  if (provider === "devnet") return "Devnet account";
  return provider;
}

/**
 * A wallet shown in the Connect modal.
 * `connector` is present when the wallet can actually be used in this browser;
 * otherwise `installUrl` points to the official download page.
 */
export interface WalletOption {
  /** Stable option key. */
  key: string;
  /** Catalog id (or `eip6963:<rdns>` for unknown announced wallets). */
  id: string;
  name: string;
  desc: string;
  /** Catalog / announced logo URL. */
  logo?: string;
  /** Provider id recorded in the session. */
  provider: string;
  /** Resolved wagmi connector (absent when not installed). */
  connector?: ConnectorLike;
  /** Devnet account address (devnet options only). */
  address?: string;
  /** Official install page when the extension is not present. */
  installUrl?: string;
  /** Badge shown in the UI. */
  badge?: "recommended" | "detected" | "qr" | "devnet";
  /** True when the wallet is usable right now. */
  detected: boolean;
}

function findConnector(w: KnownWallet, connectors: ConnectorLike[]): ConnectorLike | undefined {
  switch (w.connector) {
    case "metaMask":
      return connectors.find((c) => c.type === "metaMask");
    case "coinbaseWallet": {
      // Prefer an EIP-6963 announced Coinbase Wallet extension, else the SDK connector.
      const announced = connectors.find((c) => c.type === "injected" && w.rdns.includes(c.id));
      return announced ?? connectors.find((c) => c.type === "coinbaseWallet");
    }
    case "baseAccount":
      return connectors.find((c) => c.type === "baseAccount");
    case "walletConnect":
      return connectors.find((c) => c.type === "walletConnect");
    case "eip6963":
      return connectors.find((c) => {
        const rdns = connectorRdns(c);
        return rdns.some((r) => w.rdns.includes(r)) || w.rdns.includes(c.id);
      });
    default:
      return undefined;
  }
}

/** True when the connector is an EIP-6963 announced provider (targeted injected connector). */
function isEip6963Connector(c: ConnectorLike): boolean {
  if (c.type !== "injected") return false;
  return c.rdns !== undefined || (typeof c.id === "string" && c.id.includes("."));
}

/**
 * Resolve the wallet options for a wagmi connector list.
 * `hasInjected` reports whether a legacy `window.ethereum` exists (for the plain fallback).
 */
export function resolveWalletOptions(
  connectors: ConnectorLike[],
  opts: { isDevnet?: boolean; hasInjected?: boolean } = {}
): WalletOption[] {
  const eip6963Announced = connectors.some(isEip6963Connector);
  const options: WalletOption[] = [];

  for (const w of KNOWN_WALLETS) {
    const connector = findConnector(w, connectors);
    if (w.connector === "eip6963") {
      if (connector) {
        options.push({
          key: w.id,
          id: w.id,
          name: w.name,
          desc: w.desc,
          logo: connector.icon || w.icon,
          provider: providerIdFor(w, connector),
          connector,
          badge: "detected",
          detected: true,
        });
      } else {
        options.push({
          key: w.id,
          id: w.id,
          name: w.name,
          desc: w.desc,
          logo: w.icon,
          provider: providerIdFor(w),
          installUrl: WALLET_INSTALL_URLS[w.id],
          detected: false,
        });
      }
      continue;
    }
    if (w.connector === "walletConnect") {
      // Registered only when NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID is configured.
      if (!connector) continue;
      options.push({
        key: w.id,
        id: w.id,
        name: w.name,
        desc: w.desc,
        logo: w.icon,
        provider: providerIdFor(w, connector),
        connector,
        badge: "qr",
        detected: true,
      });
      continue;
    }
    if (!connector) continue;
    options.push({
      key: w.id,
      id: w.id,
      name: w.name,
      desc: w.desc,
      logo: w.icon,
      provider: providerIdFor(w, connector),
      connector,
      badge: w.connector === "metaMask" ? "recommended" : undefined,
      detected: true,
    });
  }

  // Any other EIP-6963 announced wallet not in the catalog (Enkrypt, Frame, TokenPocket…)
  for (const c of connectors) {
    if (!isEip6963Connector(c)) continue;
    if (knownWalletFor(c)) continue;
    const rdns = connectorRdns(c)[0] || c.id;
    options.push({
      key: `eip6963:${rdns}`,
      id: `eip6963:${rdns}`,
      name: c.name || "Browser wallet",
      desc: "Browser wallet detected via EIP-6963",
      logo: c.icon,
      provider: `eip6963:${rdns}`,
      connector: c,
      badge: "detected",
      detected: true,
    });
  }

  // Plain injected fallback for legacy wallets that do not announce via EIP-6963.
  if (!eip6963Announced && opts.hasInjected) {
    const injected = connectors.find((c) => c.type === "injected" && !isEip6963Connector(c));
    if (injected) {
      options.push({
        key: "injected",
        id: "injected",
        name: "Browser Wallet",
        desc: "Connect an injected EVM wallet through window.ethereum",
        provider: "injected",
        connector: injected,
        detected: true,
      });
    }
  }

  // Devnet test accounts (only on the local 31337 devnet deployment).
  if (opts.isDevnet) {
    for (const a of DEVNET_ACCOUNTS) {
      options.push({
        key: `devnet:${a.address}`,
        id: `devnet:${a.address}`,
        name: a.label.split("·")[0].trim(),
        desc: `${a.label.split("·")[1]?.trim() ?? "Test account"} · ${a.address.slice(0, 10)}…${a.address.slice(-4)}`,
        provider: "devnet",
        address: a.address,
        badge: "devnet",
        detected: true,
      });
    }
  }

  return options;
}
