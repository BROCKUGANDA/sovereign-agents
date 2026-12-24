/**
 * Multichain contract deployment and status.
 *
 * The primary chain (devnet by default, or whichever chain RPC_URL points at)
 * holds the live application state and is bootstrapped with the seeded agents.
 * The additional testnet networks in the registry (Sepolia, Base Sepolia,
 * Polygon Amoy, Arbitrum Sepolia) can carry their own deployment of the same
 * seven-contract suite, deployed from a funded deployer key configured per
 * network:
 *
 *   DEPLOYER_PRIVATE_KEY_SEPOLIA
 *   DEPLOYER_PRIVATE_KEY_BASE_SEPOLIA
 *   DEPLOYER_PRIVATE_KEY_BASE_VIBENET
 *   DEPLOYER_PRIVATE_KEY_POLYGON_AMOY
 *   DEPLOYER_PRIVATE_KEY_ARBITRUM_SEPOLIA
 *
 * Deployments are stored in `db.chainDeployments[networkKey]`. The code of an
 * existing deployment is checked on-chain before reuse; nothing is fabricated.
 */
import { createPublicClient, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { db, persistNow, setChainDeploymentForNetwork } from "@/lib/db";
import type { ChainDeployment } from "@/lib/db";
import { DEPLOY_TARGETS, networkByKey, type NetworkDef } from "@/lib/networks";
import { rpcUrlForNetwork } from "@/lib/markets";
import { deploySuite, getChainDefinition, type ChainCtx } from "./server";

export function networkCtx(net: NetworkDef): ChainCtx | null {
  const rpcUrl = rpcUrlForNetwork(net.key);
  if (!rpcUrl) return null;
  return {
    chainId: net.chainId as number,
    name: net.name,
    rpcUrl,
    explorerUrl: net.explorerUrl,
    symbol: net.symbol,
  };
}

export function envVarForNetwork(prefix: string, net: NetworkDef): string {
  return `${prefix}_${net.key.toUpperCase().replace(/-/g, "_")}`;
}

export function deployerKeyForNetwork(net: NetworkDef): `0x${string}` | null {
  const specific = process.env[envVarForNetwork("DEPLOYER_PRIVATE_KEY", net)]?.trim();
  const key = specific || (net.chainId === 31337 ? process.env.DEPLOYER_PRIVATE_KEY?.trim() : "");
  if (!key || !/^0x[0-9a-fA-F]{64}$/.test(key)) return null;
  return key as `0x${string}`;
}

export function getStoredDeployment(net: NetworkDef): ChainDeployment | null {
  if (net.chainId === db.chain?.chainId) return db.chain;
  return db.chainDeployments?.[net.key] ?? null;
}

async function codeExists(rpcUrl: string, ctx: ChainCtx, address: string): Promise<boolean> {
  try {
    const client = createPublicClient({
      chain: getChainDefinition(ctx),
      transport: http(rpcUrl, { timeout: 10_000, retryCount: 1 }),
    });
    const code = await client.getCode({ address: address as `0x${string}` });
    return !!code && code !== "0x";
  } catch {
    return false;
  }
}

export interface MultichainDeployResult {
  key: string;
  status: "existing" | "deployed" | "skipped" | "failed";
  detail?: string;
  contracts?: ChainDeployment["contracts"];
}

const g = globalThis as unknown as {
  __SA_MULTICHAIN_BOOT__?: Promise<MultichainDeployResult[]>;
};

/**
 * Make sure every deploy-target network that has a configured deployer key
 * carries the contract suite. Existing deployments are verified on-chain
 * (code present) and reused. Runs sequentially to keep RPC pressure low.
 */
export async function ensureMultichainDeployments(): Promise<MultichainDeployResult[]> {
  if (g.__SA_MULTICHAIN_BOOT__) return g.__SA_MULTICHAIN_BOOT__;
  g.__SA_MULTICHAIN_BOOT__ = runMultichainDeployments().finally(() => {
    g.__SA_MULTICHAIN_BOOT__ = undefined;
  });
  return g.__SA_MULTICHAIN_BOOT__;
}

async function runMultichainDeployments(): Promise<MultichainDeployResult[]> {
  const results: MultichainDeployResult[] = [];
  for (const net of DEPLOY_TARGETS) {
    // The devnet is only deployed when it is the primary chain; in external
    // mode RPC_URL points at another chain and must not be misread as Anvil.
    if (net.chainId === 31337 && db.chain?.chainId !== 31337) {
      results.push({ key: net.key, status: "skipped", detail: "devnet is not the primary chain" });
      continue;
    }
    // The primary chain is handled by ensureChainReady/bootSovereign.
    if (db.chain && db.chain.chainId === net.chainId) {
      results.push({ key: net.key, status: "existing", detail: "primary chain" });
      continue;
    }
    const ctx = networkCtx(net);
    if (!ctx) {
      results.push({ key: net.key, status: "skipped", detail: "RPC endpoint not configured" });
      continue;
    }
    const stored = db.chainDeployments?.[net.key];
    if (stored) {
      const ok = (await codeExists(ctx.rpcUrl, ctx, stored.contracts.identity)) && (await codeExists(ctx.rpcUrl, ctx, stored.contracts.marketplace));
      if (ok) {
        results.push({ key: net.key, status: "existing", contracts: stored.contracts });
        continue;
      }
    }
    const key = deployerKeyForNetwork(net);
    if (!key) {
      results.push({ key: net.key, status: "skipped", detail: `No ${envVarForNetwork("DEPLOYER_PRIVATE_KEY", net)} configured` });
      continue;
    }
    try {
      const account = privateKeyToAccount(key);
      const client = createPublicClient({
        chain: getChainDefinition(ctx),
        transport: http(ctx.rpcUrl, { timeout: 15_000, retryCount: 1 }),
      });
      const balance = await client.getBalance({ address: account.address });
      if (balance === 0n) {
        results.push({ key: net.key, status: "skipped", detail: `Deployer ${account.address} has no funds on ${net.name}` });
        continue;
      }
      const deployment = await deploySuite(account, ctx);
      setChainDeploymentForNetwork(net.key, deployment);
      await persistNow();
      results.push({ key: net.key, status: "deployed", contracts: deployment.contracts });
    } catch (e) {
      results.push({ key: net.key, status: "failed", detail: e instanceof Error ? e.message : String(e) });
    }
  }
  return results;
}

/** Public summary of the deployment on each deploy-target network. */
export function deploymentSummary() {
  return DEPLOY_TARGETS.map((net) => {
    const d = getStoredDeployment(net);
    return {
      key: net.key,
      chainId: net.chainId,
      name: net.name,
      deployed: !!d,
      deployedAt: d?.deployedAt ?? null,
      deployer: d?.deployer ?? null,
      contracts: d?.contracts ?? null,
    };
  });
}

export { networkByKey };
