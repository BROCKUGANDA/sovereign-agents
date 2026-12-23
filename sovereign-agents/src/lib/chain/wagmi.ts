"use client";

/**
 * Wagmi configuration for the Sovereign Agents app.
 *
 * Connectors:
 *  - injected(): any browser wallet (MetaMask, Rabby, ...) on the configured chain.
 *  - devnet(): a local EIP-1193 provider backed by the public Anvil test keys,
 *    only registered when the deployment chain id is 31337 (devnet).
 */
import { createConfig, createConnector, createStorage, http, type Config, type CreateConnectorFn } from "wagmi";
import { injected } from "wagmi/connectors";
import { createDevnetProvider } from "./devnet-provider";
import { DEVNET_ACCOUNTS } from "./devnet";
import { PUBLIC_CHAIN, IS_DEVNET } from "./public-config";

export const APP_CHAIN = {
  id: PUBLIC_CHAIN.chainId,
  name: PUBLIC_CHAIN.name,
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: { default: { http: [PUBLIC_CHAIN.rpcUrl] } },
  ...(PUBLIC_CHAIN.explorerUrl
    ? { blockExplorers: { default: { name: "Explorer", url: PUBLIC_CHAIN.explorerUrl } } }
    : {}),
  testnet: true,
} as const;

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

/** Build the wagmi config (browser only; SSR-safe). */
export function buildWagmiConfig(): Config {
  const connectors: CreateConnectorFn[] = [
    injected({ shimDisconnect: true }) as unknown as CreateConnectorFn,
  ];
  if (IS_DEVNET) {
    for (const acct of DEVNET_ACCOUNTS) {
      connectors.push(devnetConnector(acct.address) as unknown as CreateConnectorFn);
    }
  }
  return createConfig({
    chains: [APP_CHAIN] as unknown as readonly [typeof APP_CHAIN, ...(typeof APP_CHAIN)[]],
    connectors,
    transports: {
      [APP_CHAIN.id]: http(PUBLIC_CHAIN.rpcUrl),
    },
    storage: createStorage({ storage: typeof window !== "undefined" ? window.localStorage : undefined }),
    ssr: true,
    multiInjectedProviderDiscovery: false,
  } as never) as unknown as Config;
}

let singleton: Config | null = null;

export function getWagmiConfig(): Config {
  if (!singleton) singleton = buildWagmiConfig();
  return singleton;
}
