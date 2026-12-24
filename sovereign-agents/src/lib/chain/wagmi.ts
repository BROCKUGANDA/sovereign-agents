"use client";

/**
 * Wagmi configuration for the Sovereign Agents app.
 *
 * Every network in the multichain registry (src/lib/networks.ts) is
 * registered with the config, so injected wallets can be asked to switch to
 * any of them (`wallet_switchEthereumChain` + automatic `wallet_addEthereumChain`
 * on error 4902 through `addEthereumChainParameter`).
 *
 * Connectors:
 *  - injected(): any browser wallet (MetaMask, Rabby, ...) on the configured chain.
 *  - devnet(): a local EIP-1193 provider backed by the public Anvil test keys,
 *    only registered when the deployment chain id is 31337 (devnet).
 */
import { createConfig, createConnector, createStorage, http, type Config, type CreateConnectorFn } from "wagmi";
import { injected, metaMask, coinbaseWallet, baseAccount, walletConnect } from "wagmi/connectors";
import { createDevnetProvider } from "./devnet-provider";
import { DEVNET_ACCOUNTS } from "./devnet";
import { PUBLIC_RPC_PATHS, PUBLIC_CHAIN, IS_DEVNET } from "./public-config";
import { EVM_NETWORKS, networkByChainId, type NetworkDef } from "@/lib/networks";
import { KNOWN_WALLETS, type ConnectorLike } from "./wallets";

/** viem-compatible chain definition for a registry network (browser RPC = same-origin proxy). */
export function chainDefFor(net: NetworkDef) {
  const rpcPath = net.key === "devnet" ? PUBLIC_RPC_PATHS.devnet : PUBLIC_RPC_PATHS[net.key] ?? `/api/rpc/${net.key}`;
  // `wallet_addEthereumChain` (used when a wallet does not know the chain yet)
  // rejects relative RPC URLs, so resolve the same-origin proxy against the page origin.
  const rpc =
    typeof window !== "undefined" && window.location?.origin
      ? new URL(rpcPath, window.location.origin).toString()
      : rpcPath;
  return {
    id: net.chainId as number,
    name: net.name,
    nativeCurrency: { name: net.symbol === "POL" ? "POL" : "Ether", symbol: net.symbol, decimals: 18 },
    rpcUrls: { default: { http: [rpc] } },
    ...(net.explorerUrl
      ? { blockExplorers: { default: { name: "Explorer", url: net.explorerUrl } } }
      : {}),
    testnet: net.testnet,
  } as const;
}

const activeNet = networkByChainId(PUBLIC_CHAIN.chainId) ?? EVM_NETWORKS[0];
export const APP_CHAIN = chainDefFor(activeNet);

const DEVNET_STORAGE_KEY = "sa-devnet-address";
let currentDevnetAddress: string = DEVNET_ACCOUNTS[0].address;

export function setDevnetAddress(address: string) {
  currentDevnetAddress = address;
  if (typeof window !== "undefined") {
    try {
      if (address) window.localStorage.setItem(DEVNET_STORAGE_KEY, address.toLowerCase());
      else window.localStorage.removeItem(DEVNET_STORAGE_KEY);
    } catch {
      /* storage unavailable */
    }
  }
}

export function getDevnetAddress(): string {
  return currentDevnetAddress;
}

/** Persisted devnet account the user last connected with (null for injected wallets). */
export function getPersistedDevnetAddress(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(DEVNET_STORAGE_KEY);
  } catch {
    return null;
  }
}

/** Connector that signs with a devnet test key in the browser. */
export function devnetConnector(address?: string) {
  return createConnector((config) => ({
    id: address ? `sovereign-devnet-${address.slice(2, 6).toLowerCase()}` : "sovereign-devnet",
    name: "Devnet Account",
    type: "sovereign-devnet",
    async setup() {},
    async connect() {
      const provider = createDevnetProvider(address ?? currentDevnetAddress);
      if (!provider) throw new Error("Not a devnet account");
      const accounts = (await provider.request({ method: "eth_requestAccounts" })) as `0x${string}`[];
      const hex = (await provider.request({ method: "eth_chainId" })) as `0x${string}`;
      const chainId = Number.parseInt(hex, 16);
      return {
        accounts: accounts as never,
        chainId,
      };
    },
    async disconnect() {},
    async getAccounts() {
      const provider = createDevnetProvider(address ?? currentDevnetAddress);
      if (!provider) throw new Error("Not a devnet account");
      return (await provider.request({ method: "eth_accounts" })) as `0x${string}`[];
    },
    async getChainId() {
      const provider = createDevnetProvider(address ?? currentDevnetAddress);
      if (!provider) throw new Error("Not a devnet account");
      const hex = (await provider.request({ method: "eth_chainId" })) as `0x${string}`;
      return Number.parseInt(hex, 16);
    },
    async getProvider() {
      const provider = createDevnetProvider(address ?? currentDevnetAddress);
      if (!provider) throw new Error("Not a devnet account");
      return provider as never;
    },
    async isAuthorized() {
      // Auto-reconnect only the devnet account the user last connected with.
      if (!address) return false;
      return getPersistedDevnetAddress() === address.toLowerCase();
    },
    onAccountsChanged() {},
    onChainChanged() {},
    onDisconnect() {
      config.emitter.emit("disconnect");
    },
  }));
}

/** WalletConnect project id (create one at https://cloud.reown.com). */
function walletConnectProjectId(): string {
  return (process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID ?? "").trim();
}

const APP_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://agents.aiazimara.com";
const APP_NAME = "Sovereign Agents";
const APP_ICON = `${APP_URL.replace(/\/+$/, "")}/icon.svg`;

/**
 * Browser wallet connectors, in the order they are offered in the connect modal.
 *  - MetaMask, Coinbase Wallet, Base Account, WalletConnect: official wagmi
 *    connectors (SDK-backed; work with mobile apps and browser extensions).
 *  - injected(): fallback for any `window.ethereum` when no EIP-6963 wallet
 *    announces itself.
 *  - EIP-6963 wallets (Rabby, Phantom, Trust, Brave, OKX, Zerion, Rainbow…)
 *    are discovered at runtime because `multiInjectedProviderDiscovery` is on.
 */
function browserConnectors(): CreateConnectorFn[] {
  const list: CreateConnectorFn[] = [
    metaMask({
      dapp: { name: APP_NAME, url: APP_URL, iconUrl: APP_ICON },
    }) as unknown as CreateConnectorFn,
    coinbaseWallet({
      appName: APP_NAME,
      appLogoUrl: APP_ICON,
      preference: { options: "all" },
    }) as unknown as CreateConnectorFn,
    baseAccount({
      appName: APP_NAME,
      appLogoUrl: APP_ICON,
    }) as unknown as CreateConnectorFn,
  ];
  const projectId = walletConnectProjectId();
  if (projectId) {
    list.push(
      walletConnect({
        projectId,
        showQrModal: true,
        metadata: {
          name: APP_NAME,
          description: "Agent NFT infrastructure & open metaverse marketplace",
          url: APP_URL,
          icons: [APP_ICON],
        },
      }) as unknown as CreateConnectorFn
    );
  }
  list.push(injected({ shimDisconnect: true }) as unknown as CreateConnectorFn);
  return list;
}

/** Build the wagmi config (browser only; SSR-safe). */
export function buildWagmiConfig(): Config {
  const connectors: CreateConnectorFn[] = [...browserConnectors()];
  if (IS_DEVNET) {
    for (const acct of DEVNET_ACCOUNTS) {
      connectors.push(devnetConnector(acct.address) as unknown as CreateConnectorFn);
    }
  }
  const chains = EVM_NETWORKS.map((n) => chainDefFor(n));
  const transports: Record<number, ReturnType<typeof http>> = {};
  for (const net of EVM_NETWORKS) {
    const rpc = net.key === "devnet" ? PUBLIC_RPC_PATHS.devnet : PUBLIC_RPC_PATHS[net.key] ?? `/api/rpc/${net.key}`;
    transports[net.chainId as number] = http(rpc);
  }
  return createConfig({
    chains: chains as unknown as readonly [ReturnType<typeof chainDefFor>, ...ReturnType<typeof chainDefFor>[]],
    connectors,
    transports: transports as never,
    storage: createStorage({ storage: typeof window !== "undefined" ? window.localStorage : undefined }),
    ssr: true,
    multiInjectedProviderDiscovery: true,
  } as never) as unknown as Config;
}

/**
 * Register EIP-6963 announced wallets with the config and hydrate persisted
 * connector state. The wagmi React provider is not mounted in this app
 * (overlays are lazy-loaded), so this performs the discovery step wagmi's
 * `Hydrate` component would run on mount: rehydrate the store, then add any
 * announced providers that are not yet registered.
 *
 * Idempotent: already-registered reverse-DNS names are skipped.
 */
export function ensureConnectorDiscovery(config: Config): void {
  const internal = config._internal as unknown as {
    store: { persist: { hasHydrated(): boolean; rehydrate(): Promise<void> | void } };
    mipd?: {
      getProviders(): ReadonlyArray<{ info: { rdns: string }; provider: unknown }>;
    };
    connectors: {
      setState: (update: (connectors: unknown[]) => unknown[]) => void;
      setup: (fn: unknown) => unknown;
      providerDetailToConnector: (detail: unknown) => unknown;
    };
  };
  if (!internal.store.persist.hasHydrated()) void internal.store.persist.rehydrate();
  if (!internal.mipd) return;
  const current = config.connectors as unknown as ConnectorLike[];
  const registered = new Set(current.map((c) => c.id));
  const missing = internal.mipd.getProviders().filter((p) => !registered.has(p.info.rdns));
  if (missing.length === 0) return;
  internal.connectors.setState((connectors) => [
    ...connectors,
    ...missing.map((p) => internal.connectors.setup(internal.connectors.providerDetailToConnector(p))),
  ]);
}

/**
 * Resolve the wagmi connector for a catalog wallet id.
 * For EIP-6963 wallets (Rabby, Phantom, …) the connector is the injected
 * connector discovered from the extension's announcement.
 */
export function connectorForWallet(config: Config, walletId: string) {
  const known = KNOWN_WALLETS.find((w) => w.id === walletId);
  if (!known) return undefined;
  const connectors = config.connectors as ReadonlyArray<{ id: string; type: string; name: string; rdns?: string | readonly string[]; icon?: string }>;
  switch (known.connector) {
    case "metaMask":
      return connectors.find((c) => c.type === "metaMask");
    case "coinbaseWallet": {
      // Prefer an EIP-6963 announced Coinbase Wallet extension, else the SDK connector.
      const announced = connectors.find((c) => c.type === "injected" && c.id === "com.coinbase.wallet");
      return announced ?? connectors.find((c) => c.type === "coinbaseWallet");
    }
    case "baseAccount":
      return connectors.find((c) => c.type === "baseAccount");
    case "walletConnect":
      return connectors.find((c) => c.type === "walletConnect");
    case "eip6963":
      return connectors.find((c) => {
        const rdns = c.rdns ? (Array.isArray(c.rdns) ? c.rdns : [c.rdns]) : [];
        return rdns.some((r) => known.rdns?.includes(r)) || known.rdns.includes(c.id);
      });
    default:
      return connectors.find((c) => c.type === "injected");
  }
}

let singleton: Config | null = null;

export function getWagmiConfig(): Config {
  if (!singleton) singleton = buildWagmiConfig();
  return singleton;
}
