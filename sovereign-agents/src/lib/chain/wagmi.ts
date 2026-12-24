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
import { injected } from "wagmi/connectors";
import { createDevnetProvider } from "./devnet-provider";
import { DEVNET_ACCOUNTS } from "./devnet";
import { PUBLIC_RPC_PATHS, PUBLIC_CHAIN, IS_DEVNET } from "./public-config";
import { EVM_NETWORKS, networkByChainId, type NetworkDef } from "@/lib/networks";

/** viem-compatible chain definition for a registry network (browser RPC = same-origin proxy). */
export function chainDefFor(net: NetworkDef) {
  const rpc = net.key === "devnet" ? PUBLIC_RPC_PATHS.devnet : PUBLIC_RPC_PATHS[net.key] ?? `/api/rpc/${net.key}`;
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
    multiInjectedProviderDiscovery: false,
  } as never) as unknown as Config;
}

let singleton: Config | null = null;

export function getWagmiConfig(): Config {
  if (!singleton) singleton = buildWagmiConfig();
  return singleton;
}
