/**
 * Network registry — every EVM network the platform can talk to.
 *
 * Nine EVM public networks: eight served through Alchemy (keyed by
 * ALCHEMY_API_KEY) — Ethereum, Sepolia, Base, Base Sepolia, Arbitrum One,
 * Arbitrum Sepolia, Polygon, Polygon Amoy — plus Base Vibenet (Base's
 * experimental preview network, public RPC https://rpc.vibes.base.org,
 * chain 84538453). Two Starknet (Cairo VM) networks are tracked read-only and
 * one self-hosted devnet (Anvil, chain 31337) is launched alongside the app.
 * Each network entry describes its chain, currency, explorer, logo, RPC host
 * and CoinGecko native-token id.
 *
 * This module is imported by both server and client code, so it reads only
 * NEXT_PUBLIC_* values at build time; the server-side key is resolved in
 * src/lib/markets.ts.
 */

export interface NetworkDef {
  /** Stable key used in URLs (`/api/rpc/<key>`, `/networks#<key>`). */
  key: string;
  /** EVM chain id number, or the Starknet felt chain id string (hex). */
  chainId: number | string;
  /** Optional human-friendly chain id label for non-EVM chains (e.g. SN_SEPOLIA). */
  chainLabel?: string;
  /** Execution environment: EVM (Solidity contracts) or Cairo VM (Starknet). */
  vm?: "evm" | "cairo";
  name: string;
  shortName: string;
  symbol: string;
  /** CoinGecko coin id for the native token (USD price feeds). */
  coingeckoId: string;
  /** Alchemy subdomain (e.g. eth-sepolia) or null for the local devnet. */
  alchemyHost: string | null;
  /** Public JSON-RPC URL used when a network has no Alchemy endpoint (e.g. Base Vibenet). */
  publicRpc?: string;
  /** Public WebSocket JSON-RPC endpoint (eth_subscribe), when the network exposes one. */
  wsUrl?: string;
  /** Public explorer base URL (no trailing slash) when one exists. */
  explorerUrl: string;
  /** Logo served from /public/logos. */
  logo: string;
  /** Brand colour for the network. */
  color: string;
  testnet: boolean;
  /** Default active networks for on-chain deployment / settlement. */
  deployTarget: boolean;
  /** Testnet/devnet faucet URL, when one exists. */
  faucetUrl?: string;
}

export const DEVNET_KEY = "devnet";

export const NETWORKS: NetworkDef[] = [
  {
    key: "devnet",
    chainId: 31337,
    name: "Sovereign Devnet",
    shortName: "Devnet",
    symbol: "ETH",
    coingeckoId: "ethereum",
    alchemyHost: null,
    explorerUrl: "",
    logo: "/logos/sovereign-devnet.svg",
    color: "#2ee6a8",
    testnet: true,
    deployTarget: true,
  },
  {
    key: "ethereum",
    chainId: 1,
    name: "Ethereum",
    shortName: "Ethereum",
    symbol: "ETH",
    coingeckoId: "ethereum",
    alchemyHost: "eth-mainnet",
    explorerUrl: "https://etherscan.io",
    logo: "/logos/ethereum.svg",
    color: "#8f9bff",
    testnet: false,
    deployTarget: false,
  },
  {
    key: "sepolia",
    chainId: 11155111,
    name: "Ethereum Sepolia",
    shortName: "Sepolia",
    symbol: "ETH",
    coingeckoId: "ethereum",
    alchemyHost: "eth-sepolia",
    explorerUrl: "https://sepolia.etherscan.io",
    logo: "/logos/ethereum.svg",
    color: "#8f9bff",
    testnet: true,
    deployTarget: true,
  },
  {
    key: "base",
    chainId: 8453,
    name: "Base",
    shortName: "Base",
    symbol: "ETH",
    coingeckoId: "ethereum",
    alchemyHost: "base-mainnet",
    explorerUrl: "https://basescan.org",
    logo: "/logos/base.svg",
    color: "#0052ff",
    testnet: false,
    deployTarget: false,
  },
  {
    key: "base-sepolia",
    chainId: 84532,
    name: "Base Sepolia",
    shortName: "Base Sepolia",
    symbol: "ETH",
    coingeckoId: "ethereum",
    alchemyHost: "base-sepolia",
    explorerUrl: "https://sepolia.basescan.org",
    logo: "/logos/base.svg",
    color: "#0052ff",
    testnet: true,
    deployTarget: true,
  },
  {
    key: "base-vibenet",
    chainId: 84538453,
    name: "Base Vibenet",
    shortName: "Vibenet",
    symbol: "ETH",
    coingeckoId: "ethereum",
    alchemyHost: null,
    publicRpc: "https://rpc.vibes.base.org",
    wsUrl: "wss://rpc.vibes.base.org/ws",
    explorerUrl: "https://chain.base.org/vibenet/explorer",
    logo: "/logos/base.svg",
    color: "#0052ff",
    testnet: true,
    deployTarget: true,
    faucetUrl: "https://chain.base.org/vibenet/faucet",
  },
  {
    key: "arbitrum",
    chainId: 42161,
    name: "Arbitrum One",
    shortName: "Arbitrum",
    symbol: "ETH",
    coingeckoId: "ethereum",
    alchemyHost: "arb-mainnet",
    explorerUrl: "https://arbiscan.io",
    logo: "/logos/arbitrum.svg",
    color: "#12aaff",
    testnet: false,
    deployTarget: false,
  },
  {
    key: "arbitrum-sepolia",
    chainId: 421614,
    name: "Arbitrum Sepolia",
    shortName: "Arb Sepolia",
    symbol: "ETH",
    coingeckoId: "ethereum",
    alchemyHost: "arb-sepolia",
    explorerUrl: "https://sepolia.arbiscan.io",
    logo: "/logos/arbitrum.svg",
    color: "#12aaff",
    testnet: true,
    deployTarget: true,
  },
  {
    key: "polygon",
    chainId: 137,
    name: "Polygon",
    shortName: "Polygon",
    symbol: "POL",
    coingeckoId: "polygon-ecosystem-token",
    alchemyHost: "polygon-mainnet",
    explorerUrl: "https://polygonscan.com",
    logo: "/logos/polygon.svg",
    color: "#8247e5",
    testnet: false,
    deployTarget: false,
  },
  {
    key: "polygon-amoy",
    chainId: 80002,
    name: "Polygon Amoy",
    shortName: "Amoy",
    symbol: "POL",
    coingeckoId: "polygon-ecosystem-token",
    alchemyHost: "polygon-amoy",
    explorerUrl: "https://amoy.polygonscan.com",
    logo: "/logos/polygon.svg",
    color: "#8247e5",
    testnet: true,
    deployTarget: true,
  },
  {
    key: "starknet",
    chainId: "0x534e5f4d41494e",
    chainLabel: "SN_MAIN",
    vm: "cairo",
    name: "Starknet",
    shortName: "Starknet",
    symbol: "STRK",
    coingeckoId: "starknet",
    alchemyHost: "starknet-mainnet",
    explorerUrl: "https://starkscan.co",
    logo: "/logos/starknet.svg",
    color: "#ec796b",
    testnet: false,
    deployTarget: false,
  },
  {
    key: "starknet-sepolia",
    chainId: "0x534e5f5345504f4c4941",
    chainLabel: "SN_SEPOLIA",
    vm: "cairo",
    name: "Starknet Sepolia",
    shortName: "Starknet Sepolia",
    symbol: "STRK",
    coingeckoId: "starknet",
    alchemyHost: "starknet-sepolia",
    explorerUrl: "https://sepolia.starkscan.co",
    logo: "/logos/starknet.svg",
    color: "#ec796b",
    testnet: true,
    deployTarget: false,
  },
];

/** EVM networks only (wagmi chain config, Solidity suites, EVM wallet controls). */
export const EVM_NETWORKS: NetworkDef[] = NETWORKS.filter((n) => n.vm !== "cairo");

/** Non-EVM networks tracked read-only in the multichain directory (Cairo VM). */
export const CAIRO_NETWORKS: NetworkDef[] = NETWORKS.filter((n) => n.vm === "cairo");

export function networkByKey(key: string | null | undefined): NetworkDef | undefined {
  if (!key) return undefined;
  return NETWORKS.find((n) => n.key === key);
}

export function networkByChainId(chainId: number | string | null | undefined): NetworkDef | undefined {
  if (chainId === null || chainId === undefined) return undefined;
  return NETWORKS.find((n) => n.chainId === chainId);
}

/** Networks where the contract suite is deployed/settled (testnets + devnet). */
export const DEPLOY_TARGETS: NetworkDef[] = NETWORKS.filter((n) => n.deployTarget);

export function explorerTxUrl(net: NetworkDef | undefined, hash: string): string | null {
  if (!net?.explorerUrl || !hash) return null;
  return `${net.explorerUrl}/tx/${hash}`;
}

export function explorerAddressUrl(net: NetworkDef | undefined, address: string): string | null {
  if (!net?.explorerUrl || !address) return null;
  return `${net.explorerUrl}/address/${address}`;
}
