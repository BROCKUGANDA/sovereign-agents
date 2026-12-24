/**
 * Server-side verification of EIP-712 marketplace sell orders.
 * The signature must come from the current on-chain token owner.
 */
import { verifyTypedData, getAddress, parseEther, zeroAddress } from "viem";
import { db } from "@/lib/db";
import { abiOf, contractAddress, getPublicClient, isDeployed, readTokenOwner } from "@/lib/chain/server";
import {
  MARKETPLACE_DOMAIN_NAME,
  MARKETPLACE_DOMAIN_VERSION,
  MARKETPLACE_EIP712_TYPES,
} from "./config";
import type { SignedListingOrder } from "@/lib/types";

export interface OrderVerificationResult {
  ok: boolean;
  error?: string;
  order?: SignedListingOrder;
}

/**
 * Validate a signed order against the current chain state:
 *  - signature recovers to the seller
 *  - seller is the current on-chain owner of tokenId
 *  - tokenId, price and deadline match what the listing asks for
 *  - nonce has not been used on-chain (orderUsed)
 */
export async function verifyListingOrder(input: {
  order: unknown;
  expectedSeller: string;
  expectedTokenId: string;
  expectedPriceEth: number;
}): Promise<OrderVerificationResult> {
  if (!isDeployed()) return { ok: false, error: "Chain not deployed" };
  const raw = input.order as Partial<SignedListingOrder> | null;
  if (!raw || typeof raw !== "object") return { ok: false, error: "Missing signed order" };
  const { seller, tokenId, paymentToken, price, nonce, deadline, signature } = raw;
  if (
    typeof seller !== "string" || typeof tokenId !== "string" || typeof paymentToken !== "string" ||
    typeof price !== "string" || typeof nonce !== "string" || typeof deadline !== "string" || typeof signature !== "string"
  ) {
    return { ok: false, error: "Signed order fields must be strings" };
  }
  if (!/^0x[a-fA-F0-9]{40}$/.test(seller) || !/^0x[a-fA-F0-9]{40}$/.test(paymentToken)) {
    return { ok: false, error: "Invalid address in order" };
  }
  if (!/^\d+$/.test(tokenId) || !/^\d+$/.test(price) || !/^\d+$/.test(nonce) || !/^\d+$/.test(deadline)) {
    return { ok: false, error: "Numeric order fields must be decimal strings" };
  }
  if (!/^0x[a-fA-F0-9]+$/.test(signature)) return { ok: false, error: "Invalid signature encoding" };
  if (seller.toLowerCase() !== input.expectedSeller.toLowerCase()) {
    return { ok: false, error: "Order seller must be the connected wallet" };
  }
  if (BigInt(tokenId) !== BigInt(input.expectedTokenId)) {
    return { ok: false, error: "Order tokenId does not match the agent" };
  }
  // Convert the expected ETH price exactly the same way the wallet signs it
  // (parseEther(String(priceEth))), so high-precision or floating-point prices
  // such as 0.30000000000000004 do not fail verification.
  const expectedWei = parseEther(String(input.expectedPriceEth));
  if (BigInt(price) !== expectedWei) {
    return { ok: false, error: "Order price does not match the listing price" };
  }
  if (BigInt(deadline) <= BigInt(Math.floor(Date.now() / 1000))) {
    return { ok: false, error: "Order deadline is in the past" };
  }
  if (paymentToken.toLowerCase() !== zeroAddress) {
    return { ok: false, error: "Only native ETH orders are supported" };
  }

  // Current on-chain owner must be the seller
  const onChainOwner = await readTokenOwner(tokenId);
  if (!onChainOwner || onChainOwner.toLowerCase() !== seller.toLowerCase()) {
    return { ok: false, error: "Seller is not the current on-chain owner of this token (approval transfer not confirmed?)" };
  }

  // Nonce must not be used on-chain
  const client = getPublicClient();
  if (!client) return { ok: false, error: "RPC unavailable" };
  try {
    const used = await client.readContract({
      address: contractAddress("marketplace"),
      abi: abiOf("AgentMarketplace") as never,
      functionName: "orderUsed",
      args: [getAddress(seller), BigInt(nonce)],
    });
    if (used) return { ok: false, error: "Order nonce has already been used" };
  } catch {
    return { ok: false, error: "Could not read marketplace order state" };
  }

  // Verify EIP-712 signature
  const deployment = db.chain;
  if (!deployment) return { ok: false, error: "Chain deployment missing" };
  let valid = false;
  try {
    valid = await verifyTypedData({
      address: getAddress(seller),
      domain: {
        name: MARKETPLACE_DOMAIN_NAME,
        version: MARKETPLACE_DOMAIN_VERSION,
        chainId: deployment.chainId,
        verifyingContract: contractAddress("marketplace"),
      },
      types: MARKETPLACE_EIP712_TYPES,
      primaryType: "Order",
      message: {
        seller: getAddress(seller),
        tokenId: BigInt(tokenId),
        paymentToken: getAddress(paymentToken),
        price: BigInt(price),
        nonce: BigInt(nonce),
        deadline: BigInt(deadline),
      },
      signature: signature as `0x${string}`,
    });
  } catch {
    valid = false;
  }
  if (!valid) return { ok: false, error: "EIP-712 signature does not match the seller address" };

  return {
    ok: true,
    order: { seller, tokenId, paymentToken, price, nonce, deadline, signature },
  };
}
