/**
 * Chain-agnostic ownership resolution adapter.
 *
 * Identity tokens are ERC-721 (`ownerOf(uint256)`), while equipment/edition
 * collections are ERC-1155 (`balanceOf(address,uint256) > 0`). Viewers and
 * hooks must depend on this adapter rather than hardcoding a single selector.
 */
import { getAddress, type Address, type PublicClient } from "viem";
import { getPublicClient } from "./server";

export type TokenStandard = "erc721" | "erc1155";

export interface OwnershipQuery {
  standard: TokenStandard;
  contract: string;
  tokenId: string | bigint;
  address: string;
}

export interface OwnershipResult {
  owns: boolean;
  standard: TokenStandard;
  contract: string;
  tokenId: string;
  address: string;
  owner?: string | null;
  balance?: string;
  checkedAt: string;
}

export interface OwnershipReadClient {
  readContract(args: {
    address: Address;
    abi: readonly unknown[];
    functionName: string;
    args: readonly unknown[];
  }): Promise<unknown>;
}

const ERC721_ABI = [
  { type: "function", name: "ownerOf", stateMutability: "view", inputs: [{ name: "tokenId", type: "uint256" }], outputs: [{ name: "", type: "address" }] },
] as const;

const ERC1155_ABI = [
  { type: "function", name: "balanceOf", stateMutability: "view", inputs: [{ name: "account", type: "address" }, { name: "id", type: "uint256" }], outputs: [{ name: "", type: "uint256" }] },
] as const;

export class OwnershipQueryError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

function normalizeHexAddress(v: string): string {
  const trimmed = String(v ?? "").trim();
  // Accept an uppercase `0X` prefix (case-insensitive hex input).
  return trimmed.startsWith("0X") ? `0x${trimmed.slice(2)}` : trimmed;
}

function validateQuery(q: OwnershipQuery) {
  if (q.standard !== "erc721" && q.standard !== "erc1155") throw new OwnershipQueryError("standard must be erc721 or erc1155");
  try {
    getAddress(normalizeHexAddress(q.contract));
  } catch {
    throw new OwnershipQueryError("contract must be a valid 20-byte hex address");
  }
  try {
    getAddress(normalizeHexAddress(q.address));
  } catch {
    throw new OwnershipQueryError("address must be a valid 20-byte hex address");
  }
  let id: bigint;
  try {
    id = BigInt(q.tokenId);
  } catch {
    throw new OwnershipQueryError("tokenId must be an unsigned integer");
  }
  if (id < 0n) throw new OwnershipQueryError("tokenId must be an unsigned integer");
  return { contract: getAddress(normalizeHexAddress(q.contract)), address: getAddress(normalizeHexAddress(q.address)), tokenId: id };
}

/** Resolve ownership through the ERC-721 or ERC-1155 adapter (injectable client for tests). */
export async function checkTokenOwnership(q: OwnershipQuery, client?: OwnershipReadClient | null): Promise<OwnershipResult> {
  const { contract, address, tokenId } = validateQuery(q);
  const rpc = client === undefined ? (getPublicClient() as unknown as OwnershipReadClient | null) : client;
  if (!rpc) throw new OwnershipQueryError("Chain RPC is not configured", 503);
  const checkedAt = new Date().toISOString();

  if (q.standard === "erc721") {
    const ownerRaw = await rpc.readContract({ address: contract, abi: ERC721_ABI, functionName: "ownerOf", args: [tokenId] });
    const owner = typeof ownerRaw === "string" ? getAddress(ownerRaw).toLowerCase() : "";
    return { owns: owner === address.toLowerCase(), standard: "erc721", contract, tokenId: tokenId.toString(), address: address.toLowerCase(), owner: owner || null, checkedAt };
  }

  const balanceRaw = await rpc.readContract({ address: contract, abi: ERC1155_ABI, functionName: "balanceOf", args: [address, tokenId] });
  const balance = BigInt(balanceRaw as bigint | string | number);
  return { owns: balance > 0n, standard: "erc1155", contract, tokenId: tokenId.toString(), address: address.toLowerCase(), balance: balance.toString(), checkedAt };
}

/** Parse a query string for the HTTP adapter. */
export function parseOwnershipQuery(searchParams: URLSearchParams): OwnershipQuery {
  const standard = String(searchParams.get("standard") ?? "").toLowerCase();
  return {
    standard: standard as TokenStandard,
    contract: String(searchParams.get("contract") ?? ""),
    tokenId: String(searchParams.get("tokenId") ?? ""),
    address: String(searchParams.get("address") ?? ""),
  };
}

export type { PublicClient };
