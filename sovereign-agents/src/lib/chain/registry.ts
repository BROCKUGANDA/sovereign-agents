/**
 * Chain registry: the single place that knows the active deployment
 * (chain id, name, RPC, contract addresses). Reads the runtime deployment
 * stored in the state document (PostgreSQL) and falls back to env.
 */
import { db } from "@/lib/db";
import { CHAINS } from "@/lib/catalog";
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
  if (d) return { id: d.chainId, name: d.name, symbol: "ETH", color: "#f2c76e", testnet: true };
  const env = envChainDeployment();
  if (env) return { id: env.chainId, name: env.name, symbol: "ETH", color: "#f2c76e", testnet: true };
  return DEVNET_CHAIN;
}

export function chainNameById(id?: number): string {
  const active = activeChain();
  if (id === active.id) return active.name;
  return CHAINS.find((c) => c.id === id)?.name ?? active.name;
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
