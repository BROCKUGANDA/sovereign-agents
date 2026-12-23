/**
 * Chain registry: the single place that knows the active deployment
 * (chain id, name, RPC, contract addresses). Reads the runtime deployment
 * stored in the state document (PostgreSQL) and falls back to env.
 */
import { db } from "@/lib/db";
import { CHAINS } from "@/lib/catalog";
import { NETWORKS, networkByChainId } from "@/lib/networks";
import { envChainDeployment, DEVNET_CHAIN_ID } from "./config";

export const DEVNET_CHAIN = {
  id: DEVNET_CHAIN_ID,
  name: "Sovereign Devnet",
  symbol: "ETH",
  color: "#f2c76e",
  testnet: true,
} as const;

export function activeChain() {
  const d = db.chain;
  if (d) {
    const net = networkByChainId(d.chainId);
    return { id: d.chainId, name: d.name, symbol: net?.symbol ?? "ETH", color: net?.color ?? "#f2c76e", testnet: net?.testnet ?? true };
  }
  const env = envChainDeployment();
  if (env) {
    const net = networkByChainId(env.chainId);
    return { id: env.chainId, name: env.name, symbol: net?.symbol ?? "ETH", color: net?.color ?? "#f2c76e", testnet: net?.testnet ?? true };
  }
  return DEVNET_CHAIN;
}

export function chainNameById(id?: number): string {
  const active = activeChain();
  if (id === active.id) return active.name;
  return networkByChainId(id)?.name ?? CHAINS.find((c) => c.id === id)?.name ?? active.name;
}

/** Networks in the registry (all EVM networks the platform knows). */
export function registryNetworks() {
  return NETWORKS;
}

export function activeContracts() {
  const d = db.chain;
  if (d) return d.contracts;
  const env = envChainDeployment();
  return env?.contracts ?? null;
}

export function isChainConfigured(): boolean {
  const c = activeContracts();
  return !!c && !!c.identity && !!c.marketplace;
}
