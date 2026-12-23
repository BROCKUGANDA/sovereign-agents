/**
 * Live chain configuration shared by server and client.
 *
 * Values come from environment variables set at deploy time (Render) or by
 * scripts/deploy-local.sh (Anvil devnet). When no deployment is configured
 * the chain layer reports `configured: false` and chain-backed actions
 * fail with an explicit error instead of simulating a transaction.
 */
import type { ChainDeployment } from "@/lib/db";

export const DEVNET_CHAIN_ID = 31337;

export function envChainDeployment(): ChainDeployment | null {
  const idHex = process.env.NEXT_PUBLIC_IDENTITY_CONTRACT;
  const market = process.env.NEXT_PUBLIC_MARKETPLACE_CONTRACT;
  const rpc = process.env.NEXT_PUBLIC_RPC_URL;
  if (!idHex || !market || !rpc) return null;
  const contracts = {
    identity: idHex,
    assets: process.env.NEXT_PUBLIC_ASSETS_CONTRACT || "",
    marketplace: market,
    auction: process.env.NEXT_PUBLIC_AUCTION_CONTRACT || "",
    license: process.env.NEXT_PUBLIC_LICENSE_CONTRACT || "",
    delegation: process.env.NEXT_PUBLIC_DELEGATION_CONTRACT || "",
    fees: process.env.NEXT_PUBLIC_FEES_CONTRACT || "",
  };
  if (!contracts.identity || !contracts.marketplace) return null;
  const chainId = Number(process.env.NEXT_PUBLIC_CHAIN_ID ?? DEVNET_CHAIN_ID);
  return {
    chainId: Number.isFinite(chainId) ? chainId : DEVNET_CHAIN_ID,
    name: process.env.NEXT_PUBLIC_CHAIN_NAME || "Sovereign Devnet",
    rpcUrl: rpc,
    explorerUrl: process.env.NEXT_PUBLIC_EXPLORER_URL || "",
    deployedAt: process.env.NEXT_PUBLIC_DEPLOYED_AT || "",
    deployer: process.env.NEXT_PUBLIC_DEPLOYER_ADDRESS || "",
    contracts,
  };
}

export function isContract(v: string | undefined | null): v is `0x${string}` {
  return typeof v === "string" && /^0x[0-9a-fA-F]{40}$/.test(v) && v !== "0x0000000000000000000000000000000000000000";
}

export type LicenseTypeId = "personal" | "commercial" | "game" | "metaverse" | "media" | "developer" | "exclusive";

/** Enum order in AgentLicenseRegistry.LicenseType */
export const LICENSE_ENUM: Record<LicenseTypeId, number> = {
  personal: 0,
  commercial: 1,
  game: 2,
  metaverse: 3,
  media: 4,
  developer: 5,
  exclusive: 6,
};

/** Bit masks in AgentDelegationRegistry */
export const SCOPE_BITS = {
  Run: 1,
  Speak: 2,
  Transact: 4,
  Deploy: 8,
} as const;

export function scopesToBitmask(scopes: string[]): number {
  let mask = 0;
  for (const s of scopes) {
    const bit = (SCOPE_BITS as Record<string, number>)[s];
    if (bit) mask |= bit;
  }
  return mask;
}

/** EIP-712 typed data for AgentMarketplace.Order */
export const MARKETPLACE_EIP712_TYPES = {
  Order: [
    { name: "seller", type: "address" },
    { name: "tokenId", type: "uint256" },
    { name: "paymentToken", type: "address" },
    { name: "price", type: "uint256" },
    { name: "nonce", type: "uint256" },
    { name: "deadline", type: "uint256" },
  ],
} as const;

export const MARKETPLACE_DOMAIN_NAME = "SovereignAgentMarketplace";
export const MARKETPLACE_DOMAIN_VERSION = "1";

export interface SignedOrder {
  seller: `0x${string}`;
  tokenId: bigint;
  paymentToken: `0x${string}`;
  price: bigint;
  nonce: bigint;
  deadline: bigint;
}

export interface SignedOrderJSON {
  seller: string;
  tokenId: string;
  paymentToken: string;
  price: string;
  nonce: string;
  deadline: string;
  signature: string;
}

export function orderToJSON(o: SignedOrder, signature: string): SignedOrderJSON {
  return {
    seller: o.seller,
    tokenId: o.tokenId.toString(),
    paymentToken: o.paymentToken,
    price: o.price.toString(),
    nonce: o.nonce.toString(),
    deadline: o.deadline.toString(),
    signature,
  };
}
