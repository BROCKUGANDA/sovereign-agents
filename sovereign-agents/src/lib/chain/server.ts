/**
 * Server-side chain access: viem public client, server deployer wallet,
 * contract bootstrap and on-chain receipt verification.
 *
 * No transaction is ever fabricated here. Every hash that reaches the
 * application state must be a confirmed receipt on the configured chain.
 *
 * Multichain: the same helpers work against the configured active network
 * (RPC_URL / CHAIN_ID) and against any network from the registry
 * (src/lib/networks.ts) when a `chainCtx` is supplied.
 */
import {
  createPublicClient,
  createWalletClient,
  http,
  decodeEventLog,
  defineChain,
  getAddress,
  parseAbiItem,
  type PublicClient,
  type TransactionReceipt,
  type WalletClient,
  type Log,
} from "viem";
import { privateKeyToAccount, type PrivateKeyAccount } from "viem/accounts";
import { db, setChainDeployment, isAdminAddress } from "@/lib/db";
import type { ChainDeployment } from "@/lib/db";
import artifacts from "./artifacts.json";
import { NETWORKS, networkByChainId } from "@/lib/networks";
import { rpcUrlForNetwork } from "@/lib/markets";

/** Runtime deployment context for a network: rpc, chain id, name, explorer, symbol. */
export interface ChainCtx {
  chainId: number;
  name: string;
  rpcUrl: string;
  explorerUrl: string;
  symbol: string;
}

/** Context for the active (primary) chain from env / defaults. */
export function getChainCtx(): ChainCtx {
  const net = networkByChainId(chainId());
  return {
    chainId: chainId(),
    name: chainName(),
    rpcUrl: rpcUrl() || "http://127.0.0.1:8545",
    explorerUrl: explorerUrl() || net?.explorerUrl || "",
    symbol: net?.symbol || "ETH",
  };
}

/** Context for a registry network (key) — uses the registry RPC resolution (Alchemy, public RPC or local node). */
export function getNetworkCtx(key: string): ChainCtx | null {
  const net = NETWORKS.find((n) => n.key === key);
  if (!net || net.vm === "cairo") return null;
  if (net.key === "devnet") {
    // The devnet is the primary chain only when the deployment targets chain 31337.
    const ctx = getChainCtx();
    return ctx.chainId === net.chainId ? ctx : null;
  }
  const url = rpcUrlForNetwork(net.key);
  if (!url) return null;
  return {
    chainId: net.chainId as number,
    name: net.name,
    rpcUrl: url,
    explorerUrl: net.explorerUrl,
    symbol: net.symbol,
  };
}

export type ContractName =
  | "AgentIdentityNFT"
  | "AgentIdentityNFTV2"
  | "AgentAssetCollection"
  | "AgentMarketplace"
  | "AgentAuction"
  | "AgentLicenseRegistry"
  | "AgentDelegationRegistry"
  | "PlatformFeeManager";

interface Artifact {
  abi: readonly unknown[];
  bytecode: string;
}

const ARTIFACTS = artifacts as unknown as Record<ContractName, Artifact>;

export function abiOf(name: ContractName): readonly unknown[] {
  return ARTIFACTS[name].abi;
}

export function rpcUrl(): string | null {
  const url = process.env.RPC_URL || process.env.NEXT_PUBLIC_RPC_URL;
  return url && url.trim() ? url.trim() : null;
}

export function chainId(): number {
  const n = Number(process.env.CHAIN_ID ?? process.env.NEXT_PUBLIC_CHAIN_ID ?? 31337);
  return Number.isFinite(n) ? n : 31337;
}

export function chainName(): string {
  return process.env.CHAIN_NAME || process.env.NEXT_PUBLIC_CHAIN_NAME || "Sovereign Devnet";
}

export function explorerUrl(): string {
  return process.env.EXPLORER_URL || process.env.NEXT_PUBLIC_EXPLORER_URL || "";
}

export function getChainDefinition(ctx?: ChainCtx) {
  const c = ctx ?? getChainCtx();
  return defineChain({
    id: c.chainId,
    name: c.name,
    nativeCurrency: { name: "Ether", symbol: c.symbol, decimals: 18 },
    rpcUrls: { default: { http: [c.rpcUrl] } },
    blockExplorers: c.explorerUrl ? { default: { name: "Explorer", url: c.explorerUrl } } : undefined,
    testnet: true,
  });
}

const g = globalThis as unknown as {
  __SA_PUBLIC_CLIENT__?: PublicClient;
  __SA_PUBLIC_CLIENTS__?: Map<string, PublicClient>;
  __SA_ENSURING__?: Promise<ChainStatus>;
};

export interface ChainStatus {
  configured: boolean;
  rpcUrl: string | null;
  chainId: number;
  rpcOk: boolean;
  blockNumber?: number;
  deployed: boolean;
  contracts?: ChainDeployment["contracts"];
  deployerAddress?: string;
  identityVersion?: 1 | 2;
  migrationRequired?: boolean;
  voucherSigner?: string;
  legacyDeployments?: ChainDeployment["legacyDeployments"];
  migration?: ChainDeployment["migration"];
  error?: string;
}

const VOUCHER_SIGNER_ROLE_ABI = [
  { type: "function", name: "VOUCHER_SIGNER_ROLE", stateMutability: "view", inputs: [], outputs: [{ name: "", type: "bytes32" }] },
] as const;

/**
 * Detect whether an identity contract is the legacy V1 (no VOUCHER_SIGNER_ROLE)
 * or the voucher-enforced V2. This is an on-chain probe, not a cached guess.
 */
export async function detectIdentityVersion(identity: string, ctx?: ChainCtx): Promise<1 | 2> {
  const client = getPublicClient(ctx);
  if (!client || !/^0x[0-9a-fA-F]{40}$/.test(identity)) return 1;
  try {
    await client.readContract({
      address: identity as `0x${string}`,
      abi: VOUCHER_SIGNER_ROLE_ABI,
      functionName: "VOUCHER_SIGNER_ROLE",
    });
    return 2;
  } catch {
    return 1;
  }
}

/** Address that will hold VOUCHER_SIGNER_ROLE for a newly deployed V2 identity. */
export function resolveVoucherSigner(fallback: string): string {
  const key = process.env.GENESIS_VOUCHER_PRIVATE_KEY || process.env.DEPLOYER_PRIVATE_KEY;
  if (key && /^0x[0-9a-fA-F]{64}$/.test(key.trim())) {
    try {
      return privateKeyToAccount(key.trim() as `0x${string}`).address;
    } catch {
      /* fall through */
    }
  }
  return fallback;
}

export function getPublicClient(ctx?: ChainCtx): PublicClient | null {
  if (!ctx) {
    const url = rpcUrl();
    if (!url) return null;
    if (!g.__SA_PUBLIC_CLIENT__) {
      g.__SA_PUBLIC_CLIENT__ = createPublicClient({
        chain: getChainDefinition(),
        transport: http(url, { timeout: 10_000, retryCount: 1 }),
      }) as PublicClient;
    }
    return g.__SA_PUBLIC_CLIENT__;
  }
  if (!ctx.rpcUrl) return null;
  g.__SA_PUBLIC_CLIENTS__ ??= new Map();
  let client = g.__SA_PUBLIC_CLIENTS__.get(ctx.rpcUrl);
  if (!client) {
    client = createPublicClient({
      chain: getChainDefinition(ctx),
      transport: http(ctx.rpcUrl, { timeout: 15_000, retryCount: 1 }),
    }) as PublicClient;
    g.__SA_PUBLIC_CLIENTS__.set(ctx.rpcUrl, client);
  }
  return client;
}

function getDeployerKey(): `0x${string}` | null {
  const key = process.env.DEPLOYER_PRIVATE_KEY;
  if (!key || !/^0x[0-9a-fA-F]{64}$/.test(key.trim())) return null;
  return key.trim() as `0x${string}`;
}

export function getDeployerAccount(): PrivateKeyAccount | null {
  const key = getDeployerKey();
  if (!key) return null;
  return privateKeyToAccount(key);
}

export function getDeployerWallet(): WalletClient | null {
  const client = getPublicClient();
  const account = getDeployerAccount();
  if (!client || !account) return null;
  return createWalletClient({
    account,
    chain: getChainDefinition(),
    transport: http(rpcUrl()!),
  }) as WalletClient;
}

/** Current deployment config (from runtime state / Postgres). */
export function getDeployment(): ChainDeployment | null {
  return (globalThis as unknown as { __SA_CHAIN__?: ChainDeployment | null }).__SA_CHAIN__ ?? null;
}

export function setDeployment(d: ChainDeployment | null): void {
  (globalThis as unknown as { __SA_CHAIN__?: ChainDeployment | null }).__SA_CHAIN__ = d;
  setChainDeployment(d);
}

export function isDeployed(): boolean {
  const d = getDeployment();
  return !!d && !!d.contracts.identity && !!d.contracts.marketplace;
}

/** Contract address lookup that throws a clear error when the chain isn't configured. */
export function contractAddress(name: keyof ChainDeployment["contracts"]): `0x${string}` {
  const d = getDeployment();
  const addr = d?.contracts[name];
  if (!addr || !/^0x[0-9a-fA-F]{40}$/.test(addr)) {
    throw new Error(`Chain not deployed: missing contract ${name}`);
  }
  return addr as `0x${string}`;
}

async function codeExists(client: PublicClient, address: string): Promise<boolean> {
  try {
    const code = await client.getCode({ address: address as `0x${string}` });
    return !!code && code !== "0x";
  } catch {
    return false;
  }
}

/**
 * Ensure the contract suite is deployed. Deploys from the compiled artifacts
 * with the server deployer key when nothing is deployed yet, then persists the
 * deployment to the state store (PostgreSQL) so restarts reuse the addresses.
 */
export async function ensureChainReady(): Promise<ChainStatus> {
  if (g.__SA_ENSURING__) return g.__SA_ENSURING__;
  g.__SA_ENSURING__ = ensureChainReadyInner().finally(() => {
    g.__SA_ENSURING__ = undefined;
  });
  return g.__SA_ENSURING__;
}

async function ensureChainReadyInner(): Promise<ChainStatus> {
  const url = rpcUrl();
  if (!url) {
    return { configured: false, rpcUrl: null, chainId: chainId(), rpcOk: false, deployed: false, error: "RPC_URL not configured" };
  }
  const client = getPublicClient()!;
  let blockNumber: number;
  try {
    blockNumber = Number(await client.getBlockNumber());
  } catch (e) {
    return {
      configured: true,
      rpcUrl: url,
      chainId: chainId(),
      rpcOk: false,
      deployed: false,
      error: e instanceof Error ? e.message : String(e),
    };
  }
  const deployer = getDeployerAccount();
  let d = getDeployment();

  // Verify an existing deployment's code is still present (e.g. after a chain reset).
  if (d) {
    const identityOk = await codeExists(client, d.contracts.identity);
    const marketOk = await codeExists(client, d.contracts.marketplace);
    if (identityOk && marketOk && d.chainId === chainId()) {
      const detected = await detectIdentityVersion(d.contracts.identity);
      if (d.identityVersion !== detected) {
        d.identityVersion = detected;
        setDeployment(d);
      }
      return {
        configured: true,
        rpcUrl: url,
        chainId: chainId(),
        rpcOk: true,
        blockNumber,
        deployed: true,
        contracts: d.contracts,
        deployerAddress: deployer?.address,
        identityVersion: detected,
        migrationRequired: detected === 1,
        voucherSigner: d.voucherSigner,
        legacyDeployments: d.legacyDeployments ?? [],
        migration: d.migration,
      };
    }
    // Stored deployment is stale (chain reset) — redeploy below.
    d = null;
    setDeployment(null);
  }

  // When the primary chain was switched to a network whose contract suite was
  // already deployed by the multichain boot (db.chainDeployments[key]), reuse
  // that verified deployment instead of redeploying a second suite.
  if (!d) {
    const activeNet = networkByChainId(chainId());
    const stored = activeNet ? db.chainDeployments?.[activeNet.key] : undefined;
    if (stored && stored.chainId === chainId()) {
      const identityOk = await codeExists(client, stored.contracts.identity);
      const marketOk = await codeExists(client, stored.contracts.marketplace);
      if (identityOk && marketOk) {
        setDeployment(stored);
        const detected = await detectIdentityVersion(stored.contracts.identity);
        if (stored.identityVersion !== detected) {
          stored.identityVersion = detected;
          setDeployment(stored);
        }
        return {
          configured: true,
          rpcUrl: url,
          chainId: chainId(),
          rpcOk: true,
          blockNumber,
          deployed: true,
          contracts: stored.contracts,
          deployerAddress: deployer?.address,
          identityVersion: detected,
          migrationRequired: detected === 1,
          voucherSigner: stored.voucherSigner,
          legacyDeployments: stored.legacyDeployments ?? [],
          migration: stored.migration,
        };
      }
    }
  }

  if (!deployer) {
    return {
      configured: true,
      rpcUrl: url,
      chainId: chainId(),
      rpcOk: true,
      blockNumber,
      deployed: false,
      error: "DEPLOYER_PRIVATE_KEY not configured — contracts are not deployed",
    };
  }

  try {
    const deployed = await deploySuite(deployer);
    setDeployment(deployed);
    return {
      configured: true,
      rpcUrl: url,
      chainId: chainId(),
      rpcOk: true,
      blockNumber: Number(await client.getBlockNumber()),
      deployed: true,
      contracts: deployed.contracts,
      deployerAddress: deployer.address,
      identityVersion: 2,
      migrationRequired: false,
      voucherSigner: deployed.voucherSigner,
      legacyDeployments: deployed.legacyDeployments ?? [],
      migration: deployed.migration,
    };
  } catch (e) {
    return {
      configured: true,
      rpcUrl: url,
      chainId: chainId(),
      rpcOk: true,
      blockNumber,
      deployed: false,
      deployerAddress: deployer.address,
      error: e instanceof Error ? e.message : String(e),
    };
  }
}

async function deployOne(name: ContractName, args: unknown[], deployer: PrivateKeyAccount, ctx?: ChainCtx): Promise<`0x${string}`> {
  const c = ctx ?? getChainCtx();
  const wallet = createWalletClient({
    account: deployer,
    chain: getChainDefinition(c),
    transport: http(c.rpcUrl),
  });
  const client = getPublicClient(ctx)!;
  const hash = await wallet.deployContract({
    abi: ARTIFACTS[name].abi as never,
    bytecode: ARTIFACTS[name].bytecode as `0x${string}`,
    args: args as never,
  });
  const receipt = await client.waitForTransactionReceipt({ hash, timeout: 60_000 });
  if (receipt.status !== "success" || !receipt.contractAddress) {
    throw new Error(`Deployment of ${name} failed (tx ${hash})`);
  }
  return receipt.contractAddress;
}

/** Deploy the entire contract suite (on the active chain, or the given network context). */
export async function deploySuite(deployer: PrivateKeyAccount, ctx?: ChainCtx): Promise<ChainDeployment> {
  const c = ctx ?? getChainCtx();
  const client = getPublicClient(ctx)!;
  const admin = deployer.address;
  const minter = deployer.address;
  const voucherSigner = resolveVoucherSigner(deployer.address);
  const treasury = deployer.address;
  const royaltyReceiver = deployer.address;

  // V2 is the live identity contract: every public mint requires a
  // platform-signed EIP-712 voucher enforcing tier and supply on-chain.
  const identity = await deployOne(
    "AgentIdentityNFTV2",
    ["Sovereign Agents", "SOVAG", admin, voucherSigner, royaltyReceiver, 500, 1000, 0],
    deployer,
    ctx
  );
  const assets = await deployOne(
    "AgentAssetCollection",
    ["https://agents.aiazimara.com/api/ipfs/{id}", admin, minter, 1000],
    deployer,
    ctx
  );
  const marketplace = await deployOne(
    "AgentMarketplace",
    [identity, admin, treasury, 250, 1000],
    deployer,
    ctx
  );
  const auction = await deployOne("AgentAuction", [identity, admin, treasury, 250, 1000], deployer, ctx);
  const license = await deployOne("AgentLicenseRegistry", [admin, identity], deployer, ctx);
  const delegation = await deployOne("AgentDelegationRegistry", [admin, identity], deployer, ctx);
  const fees = await deployOne("PlatformFeeManager", [admin, treasury, 250, 1000, 172800], deployer, ctx);

  // Sanity: identity has code
  const code = await client.getCode({ address: identity });
  if (!code || code === "0x") throw new Error("Identity contract missing after deployment");

  return {
    chainId: c.chainId,
    name: c.name,
    rpcUrl: c.rpcUrl,
    explorerUrl: c.explorerUrl,
    deployedAt: new Date().toISOString(),
    deployer: deployer.address,
    identityVersion: 2,
    voucherSigner,
    legacyDeployments: [],
    contracts: {
      identity,
      assets,
      marketplace,
      auction,
      license,
      delegation,
      fees,
    },
  };
}

/* ── receipt verification ───────────────────────────── */

export interface VerifiedReceipt {
  hash: `0x${string}`;
  blockNumber: number;
  status: "success" | "reverted";
  from: string;
  to: string | null;
  value: bigint;
  gasUsed: bigint;
  effectiveGasPrice: bigint;
  logs: Log[];
  receipt: TransactionReceipt;
}

/** Fetch a receipt and confirm it succeeded, is from `expectedFrom` and targets `expectedTo`. */
export async function verifyReceipt(hash: string, opts: { from?: string; to?: string; allowRevert?: boolean } = {}): Promise<VerifiedReceipt> {
  const client = getPublicClient();
  if (!client) throw new Error("Chain is not configured (missing RPC_URL)");
  if (!/^0x[0-9a-fA-F]{64}$/.test(hash)) throw new Error("Invalid transaction hash");
  const receipt = await client.getTransactionReceipt({ hash: hash as `0x${string}` });
  if (!opts.allowRevert && receipt.status !== "success") {
    throw new Error("Transaction reverted on-chain");
  }
  if (opts.from && receipt.from.toLowerCase() !== opts.from.toLowerCase()) {
    throw new Error("Transaction was not sent by the connected wallet");
  }
  if (opts.to && (!receipt.to || receipt.to.toLowerCase() !== opts.to.toLowerCase())) {
    throw new Error("Transaction did not target the expected contract");
  }
  const tx = await client.getTransaction({ hash: hash as `0x${string}` });
  return {
    hash: receipt.transactionHash,
    blockNumber: Number(receipt.blockNumber),
    status: receipt.status,
    from: receipt.from,
    to: receipt.to,
    value: tx.value,
    gasUsed: receipt.gasUsed,
    effectiveGasPrice: receipt.effectiveGasPrice,
    logs: receipt.logs as unknown as Log[],
    receipt,
  };
}

/**
 * Find and decode the first event matching `eventName` from `contractAddress`
 * in the receipt logs. Returns null if the event was not emitted.
 */
export function decodeFirstEvent<T = Record<string, unknown>>(
  logs: Log[],
  contractAddress: string,
  abi: readonly unknown[],
  eventName: string
): { args: T; log: Log } | null {
  for (const log of logs) {
    if (!log.address || log.address.toLowerCase() !== contractAddress.toLowerCase()) continue;
    try {
      const decoded = decodeEventLog({ abi: abi as never, data: log.data, topics: log.topics });
      if (decoded.eventName === eventName) {
        return { args: decoded.args as unknown as T, log };
      }
    } catch {
      /* not one of our events */
    }
  }
  return null;
}

/** Read the current ERC-721 owner of a token id from the identity contract. */
export async function readTokenOwner(tokenId: string | number | bigint): Promise<string | null> {
  const client = getPublicClient();
  if (!client || !isDeployed()) return null;
  try {
    const owner = await client.readContract({
      address: contractAddress("identity"),
      abi: abiOf("AgentIdentityNFT") as never,
      functionName: "ownerOf",
      args: [BigInt(tokenId)],
    });
    return getAddress(owner as string).toLowerCase();
  } catch {
    return null;
  }
}

export const TRANSFER_EVENT = parseAbiItem(
  "event Transfer(address indexed from, address indexed to, uint256 indexed tokenId)"
);

export function isDeployerAdmin(address: string | null | undefined): boolean {
  const deployer = getDeployerAccount();
  if (!deployer || !address) return false;
  return deployer.address.toLowerCase() === address.toLowerCase() || isAdminAddress(address);
}
