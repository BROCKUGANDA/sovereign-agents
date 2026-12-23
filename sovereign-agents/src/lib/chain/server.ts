/**
 * Server-side chain access: viem public client, server deployer wallet,
 * contract bootstrap and on-chain receipt verification.
 *
 * No transaction is ever fabricated here. Every hash that reaches the
 * application state must be a confirmed receipt on the configured chain.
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
import { setChainDeployment, isAdminAddress } from "@/lib/db";
import type { ChainDeployment } from "@/lib/db";
import artifacts from "./artifacts.json";

export type ContractName =
  | "AgentIdentityNFT"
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

export function getChainDefinition() {
  return defineChain({
    id: chainId(),
    name: chainName(),
    nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
    rpcUrls: { default: { http: [rpcUrl() || "http://127.0.0.1:8545"] } },
    blockExplorers: explorerUrl() ? { default: { name: "Explorer", url: explorerUrl() } } : undefined,
    testnet: true,
  });
}

const g = globalThis as unknown as {
  __SA_PUBLIC_CLIENT__?: PublicClient;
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
  error?: string;
}

export function getPublicClient(): PublicClient | null {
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
      return {
        configured: true,
        rpcUrl: url,
        chainId: chainId(),
        rpcOk: true,
        blockNumber,
        deployed: true,
        contracts: d.contracts,
        deployerAddress: deployer?.address,
      };
    }
    // Stored deployment is stale (chain reset) — redeploy below.
    d = null;
    setDeployment(null);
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

async function deployOne(name: ContractName, args: unknown[], deployer: PrivateKeyAccount): Promise<`0x${string}`> {
  const wallet = createWalletClient({
    account: deployer,
    chain: getChainDefinition(),
    transport: http(rpcUrl()!),
  });
  const client = getPublicClient()!;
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

/** Deploy the entire contract suite. */
export async function deploySuite(deployer: PrivateKeyAccount): Promise<ChainDeployment> {
  const client = getPublicClient()!;
  const admin = deployer.address;
  const minter = deployer.address;
  const treasury = deployer.address;
  const royaltyReceiver = deployer.address;

  const identity = await deployOne(
    "AgentIdentityNFT",
    ["Sovereign Agents", "SOVAG", admin, minter, royaltyReceiver, 500, 1000, 0],
    deployer
  );
  const assets = await deployOne(
    "AgentAssetCollection",
    ["https://agents.aiazimara.com/api/ipfs/{id}", admin, minter, 1000],
    deployer
  );
  const marketplace = await deployOne(
    "AgentMarketplace",
    [identity, admin, treasury, 250, 1000],
    deployer
  );
  const auction = await deployOne("AgentAuction", [identity, admin, treasury, 250, 1000], deployer);
  const license = await deployOne("AgentLicenseRegistry", [admin, identity], deployer);
  const delegation = await deployOne("AgentDelegationRegistry", [admin, identity], deployer);
  const fees = await deployOne("PlatformFeeManager", [admin, treasury, 250, 1000, 172800], deployer);

  // Sanity: identity has code
  const code = await client.getCode({ address: identity });
  if (!code || code === "0x") throw new Error("Identity contract missing after deployment");

  return {
    chainId: chainId(),
    name: chainName(),
    rpcUrl: rpcUrl()!,
    explorerUrl: explorerUrl(),
    deployedAt: new Date().toISOString(),
    deployer: deployer.address,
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
