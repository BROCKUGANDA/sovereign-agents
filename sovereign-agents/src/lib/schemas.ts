/**
 * Zod schemas for API request bodies (runtime validation).
 * Used through `parseWithSchema` in src/lib/api-utils.ts.
 */
import { z } from "zod";

const address = z.string().regex(/^0x[0-9a-fA-F]{40}$/, "must be a 0x-prefixed 40-hex address");
const txHash = z.string().regex(/^0x[0-9a-fA-F]{64}$/, "must be a 32-byte 0x-prefixed hash");

export const walletConnectSchema = z.object({
  address,
  chainId: z.number().int().positive().optional(),
  // Wallet family, optionally scoped with a connector reverse-DNS name (e.g. "eip6963:io.rabby")
  provider: z
    .string()
    .regex(/^(browser|devnet|metamask|coinbase|base-account|walletconnect|eip6963|injected)(:[a-z0-9.-]+){0,1}$/i, "unsupported wallet provider")
    .max(120)
    .optional(),
  nonce: z.string().min(8).max(128),
  message: z.string().min(20).max(4000),
  signature: z.string().regex(/^0x[0-9a-fA-F]+$/, "must be a hex signature"),
});

export const platformConfigSchema = z.object({
  platformFeeBps: z.number().finite().min(0).max(10000).optional(),
  mintingPaused: z.boolean().optional(),
  approvalId: z.string().max(64).optional(),
  decision: z.enum(["approved", "rejected"]).optional(),
});

export const adminRoleSchema = z.object({
  address,
  role: z.enum(["owner", "admin", "operator", "viewer"]).nullable(),
});

const signedOrderSchema = z.object({
  seller: address,
  tokenId: z.string().regex(/^\d+$/),
  paymentToken: address,
  price: z.string().regex(/^\d+$/),
  nonce: z.string().regex(/^\d+$/),
  deadline: z.string().regex(/^\d+$/),
  signature: z.string().regex(/^0x[0-9a-fA-F]+$/),
});

export const listingCreateSchema = z.object({
  agentId: z.string().min(1).max(64),
  priceEth: z.number().finite().positive().max(100_000),
  type: z.enum(["fixed", "auction"]).optional(),
  seller: address.optional(),
  txHash: z.string().max(80).optional(),
  auctionId: z.string().regex(/^\d+$/).optional(),
  order: signedOrderSchema.optional(),
});

export const bundleCreateSchema = z.object({
  name: z.string().min(2).max(60),
  description: z.string().max(240).optional(),
  items: z
    .array(
      z.object({
        agentId: z.string().min(1).max(64),
        priceEth: z.number().finite().positive().max(100_000),
        order: signedOrderSchema.optional(),
      })
    )
    .min(2)
    .max(10),
});

export const bundleActionSchema = z.object({
  action: z.enum(["buy", "cancel"]),
  /** One transaction hash per item, in item order (required for action=buy). */
  txHashes: z.array(txHash).min(2).max(10).optional(),
});

export const equipmentListingCreateSchema = z.object({
  itemId: z.string().min(1).max(64),
  priceEth: z.number().finite().positive().max(100_000),
  quantity: z.number().int().min(1).max(100000).optional(),
});

export const equipmentListingActionSchema = z.object({
  action: z.enum(["buy", "cancel"]),
});

export const offerActionSchema = z.object({
  action: z.enum(["offer", "decline", "cancel"]),
  amountEth: z.number().finite().positive().max(100_000).optional(),
  from: z.string().max(64).optional(),
  message: z.string().max(300).optional(),
  offerId: z.string().max(64).optional(),
});

export const txVerifySchema = z.object({
  kind: z.enum([
    "mint",
    "list",
    "buy",
    "accept-offer",
    "deploy",
    "transfer",
    "cancel-listing",
    "approve",
    "license-issue",
    "delegate-grant",
    "delegate-revoke",
    "listing-cancel-onchain",
    "auction-create",
    "auction-bid",
    "auction-settle",
    "auction-cancel",
  ]),
  hash: txHash,
  title: z.string().max(140).optional(),
  valueEth: z.number().finite().min(0).max(100_000).optional(),
  chainId: z.number().int().positive().optional(),
  summary: z.array(z.object({ label: z.string().max(60), value: z.string().max(200) })).max(12).optional(),
  payload: z.record(z.string(), z.unknown()).optional(),
});

export const assetsStateSchema = z.object({
  optimizedCid: z.string().max(120).optional(),
  thumbnailCid: z.string().max(120).optional(),
  manifestCid: z.string().max(120).optional(),
});

export const rpcCallSchema = z.object({
  jsonrpc: z.string().optional(),
  id: z.union([z.string(), z.number(), z.null()]).optional(),
  method: z.string().min(1).max(80),
  params: z.array(z.unknown()).max(20).optional(),
});

export const rpcRequestSchema = z.union([rpcCallSchema, z.array(rpcCallSchema).min(1).max(20)]);

export type WalletConnectInput = z.infer<typeof walletConnectSchema>;
export type PlatformConfigInput = z.infer<typeof platformConfigSchema>;
export type TxVerifyInput = z.infer<typeof txVerifySchema>;
