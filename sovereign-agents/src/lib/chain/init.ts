/**
 * Server startup: load state from PostgreSQL, restore the Anvil snapshot,
 * ensure the contract suite is deployed, bootstrap fixture identities/orders,
 * start the event indexer and the chain snapshot loop.
 *
 * Called from src/instrumentation.ts (register) and lazily from the chain
 * status route.
 */
import { initDb, db } from "@/lib/db";
import { ensureChainReady, setDeployment, type ChainStatus } from "./server";
import { bootstrapChain } from "./bootstrap";
import { startIndexer } from "./indexer";
import { restoreAnvilSnapshot, startSnapshotLoop } from "./anvil-state";

const g = globalThis as unknown as { __SA_BOOT__?: Promise<BootResult> };

export interface BootResult {
  dbSource: string;
  chain: ChainStatus | null;
  restored?: { restored: boolean; blockNumber?: number; error?: string };
  bootstrap?: { ok: boolean; minted: number; orders: number; skipped: number; error?: string };
}

export async function bootSovereign(): Promise<BootResult> {
  if (g.__SA_BOOT__) return g.__SA_BOOT__;
  g.__SA_BOOT__ = (async () => {
    const dbRes = await initDb();
    // Sync runtime deployment from persisted state
    if (db.chain) setDeployment(db.chain);

    // Restore the devnet chain snapshot (if any) before checking contract code.
    const restored = await restoreAnvilSnapshot();

    let chain: ChainStatus | null = null;
    let bootstrap: BootResult["bootstrap"];
    try {
      chain = await ensureChainReady();
      if (chain.deployed && db.chain) {
        setDeployment(db.chain);
        if (!db.chain.bootstrapped) {
          bootstrap = await bootstrapChain(db.chain);
        }
        startIndexer();
        startSnapshotLoop();
      }
    } catch (e) {
      chain = {
        configured: true,
        rpcUrl: null,
        chainId: 0,
        rpcOk: false,
        deployed: false,
        error: e instanceof Error ? e.message : String(e),
      };
    }
    return { dbSource: dbRes.source, chain, restored, bootstrap };
  })();
  return g.__SA_BOOT__;
}
