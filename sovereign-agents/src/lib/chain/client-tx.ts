"use client";

/**
 * Client-side on-chain transaction builders (wagmi core actions).
 * Every function broadcasts a real transaction through the connected wallet
 * and returns the transaction hash once the wallet has signed it.
 *
 * Contract addresses are resolved at runtime from /api/chain (the suite is
 * deployed by the server on first boot), so nothing is hard-coded at build.
 */
import {
  connect as wagmiConnect,
  disconnect as wagmiDisconnect,
  getConnection,
  readContract,
  signMessage as wagmiSignMessage,
  signTypedData as wagmiSignTypedData,
  writeContract as wagmiWriteContract,
  waitForTransactionReceipt as wagmiWaitForReceipt,
  switchChain as wagmiSwitchChain,
  getBalance as wagmiGetBalance,
  reconnect as wagmiReconnect,
} from "wagmi/actions";
import type { Config } from "wagmi";
import { parseEther, type Address } from "viem";
import { PUBLIC_CHAIN } from "./public-config";
import { DEVNET_ACCOUNTS, devnetAccountByAddress } from "./devnet";
import {
  IDENTITY_ABI,
  MARKETPLACE_ABI,
  LICENSE_ABI,
  DELEGATION_ABI,
  AUCTION_ABI,
} from "./abis";
import {
  LICENSE_ENUM,
  MARKETPLACE_DOMAIN_NAME,
  MARKETPLACE_DOMAIN_VERSION,
  MARKETPLACE_EIP712_TYPES,
  scopesToBitmask,
  type LicenseTypeId,
} from "./config";
import { loadClientChainConfig, requireContracts, type ClientChainConfig } from "./client-config";

async function contracts() {
  const cfg = await loadClientChainConfig();
  return { cfg, c: requireContracts(cfg) };
}

/* ── wallet connection ─────────────────────────────── */

/**
 * Connect through an explicit wagmi connector (MetaMask, Coinbase Wallet,
 * Base Account, WalletConnect, an EIP-6963 wallet or the injected fallback).
 */
export async function connectWalletConnector(config: Config, connector: (typeof config.connectors)[number]): Promise<string> {
  // An external wallet must not leave a devnet account auto-reconnecting.
  setPersistedDevnet(null);
  if (getConnection(config).isConnected) await wagmiDisconnect(config).catch(() => {});
  const res = await wagmiConnect(config, { connector, chainId: PUBLIC_CHAIN.chainId });
  if (res.accounts.length === 0) throw new Error("Wallet returned no account");
  return res.accounts[0];
}

/** Connect with the first plain injected wallet (fallback when no EIP-6963 wallet is announced). */
export async function connectBrowserWallet(config: Config): Promise<string> {
  const connectors = config.connectors;
  const injected = connectors.find((c: { type: string }) => c.type === "injected");
  if (!injected) throw new Error("No injected wallet available — install MetaMask or another EVM wallet");
  return connectWalletConnector(config, injected);
}

export async function connectDevnetAccount(config: Config, address: string): Promise<string> {
  const acct = devnetAccountByAddress(address);
  if (!acct) throw new Error("Unknown devnet account");
  const connectors = config.connectors;
  const connector = connectors.find(
    (c: { id: string; type: string }) => c.id.toLowerCase().includes(acct.address.slice(2, 6).toLowerCase()) && c.type === "sovereign-devnet"
  );
  if (!connector) throw new Error("Devnet connector not registered");
  const conn = getConnection(config);
  // Already connected as this exact devnet account (auto-reconnected): reuse it.
  if (conn.isConnected && conn.address?.toLowerCase() === acct.address.toLowerCase()) {
    setPersistedDevnet(acct.address);
    return conn.address;
  }
  // Switching accounts: drop any existing wagmi connection first.
  if (conn.isConnected) await wagmiDisconnect(config).catch(() => {});
  setPersistedDevnet(acct.address);
  const res = await wagmiConnect(config, { connector, chainId: PUBLIC_CHAIN.chainId });
  if (res.accounts.length === 0) throw new Error("Devnet connector returned no account");
  return res.accounts[0];
}

function setPersistedDevnet(address: string | null) {
  if (typeof window === "undefined") return;
  try {
    if (address) window.localStorage.setItem("sa-devnet-address", address.toLowerCase());
    else window.localStorage.removeItem("sa-devnet-address");
  } catch {
    /* ignore */
  }
}

export function getConnectionState(config: Config) {
  return getConnection(config);
}

/**
 * Make sure wagmi has an active connection before signing/writing.
 * After a full page navigation the connector is restored asynchronously, so
 * callers await this first. If the connection cannot be restored, throws a
 * clear error prompting the user to reconnect.
 */
export async function ensureChainConnection(config: Config): Promise<string> {
  let conn = getConnection(config);
  if (conn.isConnected && conn.address) return conn.address;
  try {
    await wagmiReconnect(config);
  } catch {
    /* fall through */
  }
  conn = getConnection(config);
  if (conn.isConnected && conn.address) return conn.address;
  throw new Error("Wallet is not connected — reconnect from the Connect button");
}

export async function disconnectWallet(config: Config): Promise<void> {
  await wagmiDisconnect(config);
}

export async function switchToAppChain(config: Config): Promise<void> {
  await switchToChain(config, PUBLIC_CHAIN.chainId);
}

/**
 * Ask the connected wallet to switch to any registry network.
 * Passes an `addEthereumChainParameter` so wallets that do not know the chain
 * yet (error 4902) are offered to add it with the same-origin RPC proxy.
 */
export async function switchToChain(config: Config, chainId: number): Promise<void> {
  const conn = getConnection(config);
  if (conn.chainId === chainId) return;
  const { networkByChainId } = await import("@/lib/networks");
  const net = networkByChainId(chainId);
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const rpcPath = chainId === 31337 ? "/api/rpc" : `/api/rpc/${net?.key ?? "devnet"}`;
  const addEthereumChainParameter = net
    ? {
        chainName: net.name,
        nativeCurrency: { name: net.symbol === "POL" ? "POL" : "Ether", symbol: net.symbol, decimals: 18 },
        rpcUrls: [`${origin}${rpcPath}`],
        ...(net.explorerUrl ? { blockExplorerUrls: [net.explorerUrl] } : {}),
      }
    : undefined;
  try {
    await wagmiSwitchChain(config, { chainId: chainId as never, addEthereumChainParameter });
  } catch (e) {
    if (conn.chainId !== chainId) {
      throw e instanceof Error ? e : new Error("The wallet did not switch network");
    }
  }
}

export async function signSiweMessage(config: Config, message: string): Promise<string> {
  const conn = getConnection(config);
  const address = conn.address as Address | undefined;
  if (!conn.isConnected || !address) throw new Error("Connect a wallet first");
  return wagmiSignMessage(config, { account: address, message });
}

export async function getWalletBalance(config: Config): Promise<{ value: bigint; decimals: number }> {
  const conn = getConnection(config);
  const address = conn.address as Address | undefined;
  if (!conn.isConnected || !address) return { value: 0n, decimals: 18 };
  try {
    const bal = await wagmiGetBalance(config, { address });
    return { value: bal.value, decimals: bal.decimals };
  } catch {
    return { value: 0n, decimals: 18 };
  }
}

export async function waitForReceipt(config: Config, hash: `0x${string}`) {
  return wagmiWaitForReceipt(config, { hash, timeout: 60_000 });
}

/* ── contract reads ───────────────────────────────── */

export async function readIdentityOwner(config: Config, tokenId: bigint): Promise<string | null> {
  try {
    const { c } = await contracts();
    const owner = await readContract(config, {
      address: c.identity,
      abi: IDENTITY_ABI,
      functionName: "ownerOf",
      args: [tokenId],
    });
    return String(owner).toLowerCase();
  } catch {
    return null;
  }
}

export async function readIdentityPaused(config: Config): Promise<boolean | null> {
  try {
    const { c } = await contracts();
    return Boolean(
      await readContract(config, {
        address: c.identity,
        abi: IDENTITY_ABI,
        functionName: "mintingPaused",
      })
    );
  } catch {
    return null;
  }
}

export async function getChainConfig(): Promise<ClientChainConfig> {
  return loadClientChainConfig();
}

/* ── transaction writers ──────────────────────────── */

/** True when `operator` is already approved to move `tokenId`. */
export async function isApprovedForToken(config: Config, tokenId: bigint, operator: Address): Promise<boolean> {
  try {
    const { c } = await contracts();
    const approved = await readContract(config, {
      address: c.identity,
      abi: IDENTITY_ABI,
      functionName: "getApproved",
      args: [tokenId],
    });
    return String(approved).toLowerCase() === operator.toLowerCase();
  } catch {
    return false;
  }
}

/** Request a fresh order nonce from the server and sign an EIP-712 sell order. */
export async function signListingOrder(config: Config, seller: Address, tokenId: bigint, priceEth: number) {
  await ensureChainConnection(config);
  const { c } = await contracts();
  const nonceRes = await fetch("/api/chain/nonce", { method: "POST" });
  if (!nonceRes.ok) throw new Error("Could not obtain an order nonce");
  const { nonce } = (await nonceRes.json()) as { nonce: number };
  const deadline = BigInt(Math.floor(Date.now() / 1000) + 30 * 86400);
  const order: OrderInput = {
    seller,
    tokenId,
    paymentToken: "0x0000000000000000000000000000000000000000",
    price: parseEther(String(priceEth)),
    nonce: BigInt(nonce),
    deadline,
  };
  const signature = await signSellOrder(config, order);
  return {
    seller,
    tokenId: tokenId.toString(),
    paymentToken: order.paymentToken,
    price: order.price.toString(),
    nonce: order.nonce.toString(),
    deadline: order.deadline.toString(),
    signature,
    verifyingContract: c.marketplace,
  };
}

/**
 * Mint an agent identity token to the connected wallet.
 * @deprecated V2 contracts reject unvouchered mints. Use mintIdentityWithVoucherOnChain.
 */
export async function mintIdentityOnChain(config: Config, metadataURI: string, royaltyReceiver: Address, royaltyBps: number): Promise<`0x${string}`> {
  await ensureChainConnection(config);
  const { c } = await contracts();
  await switchToAppChain(config);
  return wagmiWriteContract(config, {
    address: c.identity,
    abi: IDENTITY_ABI,
    functionName: "mintOwn",
    args: [metadataURI, royaltyReceiver, BigInt(royaltyBps)],
  });
}

/** Voucher shape produced by POST /api/agents/[id]/prepare-mint (server-assigned tier and supply). */
export interface MintVoucherInput {
  recipient: string;
  agentIdHash: string;
  collectionIdHash: string;
  tier: number;
  edition: number;
  supplyCap: number;
  collectionSupplyCap: number;
  deadline: string;
  nonce: string;
  chainId?: number;
}

/** Submit a server-signed EIP-712 genesis voucher to AgentIdentityNFTV2. */
export async function mintIdentityWithVoucherOnChain(
  config: Config,
  voucher: MintVoucherInput,
  signature: string,
  metadataURI: string,
  royaltyReceiver: Address,
  royaltyBps: number
): Promise<`0x${string}`> {
  await ensureChainConnection(config);
  const { c } = await contracts();
  await switchToAppChain(config);
  return wagmiWriteContract(config, {
    address: c.identity,
    abi: IDENTITY_ABI,
    functionName: "mintWithVoucher",
    args: [
      {
        recipient: voucher.recipient as Address,
        agentIdHash: voucher.agentIdHash as `0x${string}`,
        collectionIdHash: voucher.collectionIdHash as `0x${string}`,
        tier: voucher.tier,
        edition: voucher.edition,
        supplyCap: voucher.supplyCap,
        collectionSupplyCap: voucher.collectionSupplyCap,
        deadline: BigInt(voucher.deadline),
        nonce: BigInt(voucher.nonce),
      },
      signature as `0x${string}`,
      metadataURI,
      royaltyReceiver,
      BigInt(royaltyBps),
    ],
  });
}

/** Transfer an identity token. */
export async function transferIdentityOnChain(config: Config, to: Address, tokenId: bigint): Promise<`0x${string}`> {
  await ensureChainConnection(config);
  const from = getConnection(config).address;
  if (!from) throw new Error("Connect a wallet first");
  const { c } = await contracts();
  await switchToAppChain(config);
  return wagmiWriteContract(config, {
    address: c.identity,
    abi: IDENTITY_ABI,
    functionName: "transferFrom",
    args: [from, to, tokenId],
  });
}

/** Approve a marketplace operator for a specific token. */
export async function approveIdentityOnChain(config: Config, operator: Address, tokenId: bigint): Promise<`0x${string}`> {
  await ensureChainConnection(config);
  const { c } = await contracts();
  await switchToAppChain(config);
  return wagmiWriteContract(config, {
    address: c.identity,
    abi: IDENTITY_ABI,
    functionName: "approve",
    args: [operator, tokenId],
  });
}

export interface OrderInput {
  seller: Address;
  tokenId: bigint;
  paymentToken: Address;
  price: bigint;
  nonce: bigint;
  deadline: bigint;
}

/** Sign an EIP-712 sell order for the marketplace. */
export async function signSellOrder(config: Config, order: OrderInput): Promise<string> {
  await ensureChainConnection(config);
  const { c } = await contracts();
  return wagmiSignTypedData(config, {
    account: order.seller,
    domain: {
      name: MARKETPLACE_DOMAIN_NAME,
      version: MARKETPLACE_DOMAIN_VERSION,
      chainId: PUBLIC_CHAIN.chainId,
      verifyingContract: c.marketplace,
    },
    types: MARKETPLACE_EIP712_TYPES,
    primaryType: "Order",
    message: {
      seller: order.seller,
      tokenId: order.tokenId,
      paymentToken: order.paymentToken,
      price: order.price,
      nonce: order.nonce,
      deadline: order.deadline,
    },
  });
}

/** Fill a signed sell order by paying `price`. */
export async function fillOrderOnChain(config: Config, order: OrderInput, signature: `0x${string}`): Promise<`0x${string}`> {
  await ensureChainConnection(config);
  const { c } = await contracts();
  await switchToAppChain(config);
  return wagmiWriteContract(config, {
    address: c.marketplace,
    abi: MARKETPLACE_ABI,
    functionName: "fillOrder",
    args: [order, signature],
    value: order.price,
  });
}

/** Cancel a seller's order nonce on-chain. */
export async function cancelOrderOnChain(config: Config, nonce: bigint, tokenId: bigint): Promise<`0x${string}`> {
  await ensureChainConnection(config);
  const { c } = await contracts();
  await switchToAppChain(config);
  return wagmiWriteContract(config, {
    address: c.marketplace,
    abi: MARKETPLACE_ABI,
    functionName: "cancelOrder",
    args: [nonce, tokenId],
  });
}

/** Issue a license on-chain via AgentLicenseRegistry.issueLicense. */
export async function issueLicenseOnChain(
  config: Config,
  tokenId: bigint,
  licensee: Address,
  type: LicenseTypeId,
  scope: string,
  expiresAt: number
): Promise<`0x${string}`> {
  await ensureChainConnection(config);
  const { c } = await contracts();
  await switchToAppChain(config);
  return wagmiWriteContract(config, {
    address: c.license,
    abi: LICENSE_ABI,
    functionName: "issueLicense",
    args: [tokenId, licensee, LICENSE_ENUM[type], scope, BigInt(Math.floor(expiresAt))],
  });
}

/** Grant an operator delegation on-chain via AgentDelegationRegistry.delegate. */
export async function delegateOnChain(
  config: Config,
  tokenId: bigint,
  operator: Address,
  scopes: string[],
  budgetCallsPerDay: number,
  expiresAt: number
): Promise<`0x${string}`> {
  await ensureChainConnection(config);
  const { c } = await contracts();
  await switchToAppChain(config);
  return wagmiWriteContract(config, {
    address: c.delegation,
    abi: DELEGATION_ABI,
    functionName: "delegate",
    args: [tokenId, operator, scopesToBitmask(scopes), BigInt(budgetCallsPerDay), BigInt(Math.floor(expiresAt))],
  });
}

/** Revoke an operator delegation on-chain. */
export async function revokeDelegationOnChain(config: Config, tokenId: bigint, operator: Address): Promise<`0x${string}`> {
  await ensureChainConnection(config);
  const { c } = await contracts();
  await switchToAppChain(config);
  return wagmiWriteContract(config, {
    address: c.delegation,
    abi: DELEGATION_ABI,
    functionName: "revoke",
    args: [tokenId, operator],
  });
}

/** Create an on-chain auction (token must be approved for the auction contract). */
export async function createAuctionOnChain(config: Config, tokenId: bigint, reserveEth: string, durationSec: number): Promise<`0x${string}`> {
  await ensureChainConnection(config);
  const { c } = await contracts();
  await switchToAppChain(config);
  return wagmiWriteContract(config, {
    address: c.auction,
    abi: AUCTION_ABI,
    functionName: "createAuction",
    args: [tokenId, parseEther(reserveEth), BigInt(durationSec)],
  });
}

/** Place a bid on an on-chain auction. */
export async function bidOnChain(config: Config, auctionId: bigint, amountEth: string): Promise<`0x${string}`> {
  await ensureChainConnection(config);
  const { c } = await contracts();
  await switchToAppChain(config);
  return wagmiWriteContract(config, {
    address: c.auction,
    abi: AUCTION_ABI,
    functionName: "placeBid",
    args: [auctionId],
    value: parseEther(amountEth),
  });
}

/** Settle an ended on-chain auction: pays royalty + fee + seller and transfers the NFT. */
export async function settleAuctionOnChain(config: Config, auctionId: bigint): Promise<`0x${string}`> {
  await ensureChainConnection(config);
  const { c } = await contracts();
  await switchToAppChain(config);
  return wagmiWriteContract(config, {
    address: c.auction,
    abi: AUCTION_ABI,
    functionName: "settleAuction",
    args: [auctionId],
  });
}

/** Cancel an on-chain auction (seller only, before any bid). */
export async function cancelAuctionOnChain(config: Config, auctionId: bigint): Promise<`0x${string}`> {
  await ensureChainConnection(config);
  const { c } = await contracts();
  await switchToAppChain(config);
  return wagmiWriteContract(config, {
    address: c.auction,
    abi: AUCTION_ABI,
    functionName: "cancelAuction",
    args: [auctionId],
  });
}

/** Admin: pause/resume minting on-chain. */
export async function setMintingPausedOnChain(config: Config, paused: boolean): Promise<`0x${string}`> {
  await ensureChainConnection(config);
  const { c } = await contracts();
  await switchToAppChain(config);
  return wagmiWriteContract(config, {
    address: c.identity,
    abi: IDENTITY_ABI,
    functionName: "setMintingPaused",
    args: [paused],
  });
}

/** Convert a stored listing.order JSON into a typed OrderInput. */
export function orderFromListing(order: {
  seller: string;
  tokenId: string;
  paymentToken: string;
  price: string;
  nonce: string;
  deadline: string;
  signature: string;
}): { order: OrderInput; signature: `0x${string}` } {
  return {
    order: {
      seller: order.seller as Address,
      tokenId: BigInt(order.tokenId),
      paymentToken: order.paymentToken as Address,
      price: BigInt(order.price),
      nonce: BigInt(order.nonce),
      deadline: BigInt(order.deadline),
    },
    signature: order.signature as `0x${string}`,
  };
}

export { DEVNET_ACCOUNTS };
