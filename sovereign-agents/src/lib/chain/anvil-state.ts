/**
 * Anvil chain-state persistence.
 *
 * Render's filesystem is ephemeral, so the devnet chain snapshot is stored in
 * PostgreSQL (`chain_state_snapshot`) and restored into a freshly started
 * Anvil node via `anvil_loadState` before the app serves requests. A periodic
 * loop dumps the state again whenever a new block has been produced.
 *
 * Both RPC endpoints are Anvil-specific and only called against the configured
 * devnet RPC (RPC_URL). Errors are non-fatal: the app falls back to a fresh
 * deployment when no snapshot can be restored.
 */
import { isPostgresEnabled, query } from "@/lib/pg";
import { rpcUrl } from "./server";

const SNAPSHOT_ID = "sovereign-agents";
const g = globalThis as unknown as {
  __SA_SNAPSHOT_TIMER__?: ReturnType<typeof setInterval>;
  __SA_SNAPSHOT_BLOCK__?: number;
  __SA_SNAPSHOT_BUSY__?: boolean;
  __SA_SNAPSHOT_RESTORED__?: boolean;
};

async function anvilRpc<T = unknown>(method: string, params: unknown[] = []): Promise<T> {
  const url = rpcUrl();
  if (!url) throw new Error("RPC_URL not configured");
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(30_000),
  });
  const json = (await res.json()) as { result?: T; error?: { message?: string } };
  if (json.error) throw new Error(json.error.message ?? "RPC error");
  return json.result as T;
}

function isExternalChainMode(): boolean {
  const mode = (process.env.CHAIN_MODE || "devnet").trim().toLowerCase();
  return mode === "external";
}

/** Restore the last snapshot (if any) into the running Anvil node. */
export async function restoreAnvilSnapshot(): Promise<{ restored: boolean; blockNumber?: number; error?: string }> {
  if (isExternalChainMode()) return { restored: false };
  if (!isPostgresEnabled() || !rpcUrl()) return { restored: false };
  if (g.__SA_SNAPSHOT_RESTORED__) return { restored: true };
  try {
    const rows = await query<{ anvil_state: string; block_number: string }>(
      "SELECT anvil_state, block_number FROM chain_state_snapshot WHERE id = $1",
      [SNAPSHOT_ID]
    );
    if (rows.length === 0 || !rows[0].anvil_state) {
      g.__SA_SNAPSHOT_RESTORED__ = true;
      return { restored: false };
    }
    const state = rows[0].anvil_state;
    const ok = await anvilRpc<boolean>("anvil_loadState", [state]);
    g.__SA_SNAPSHOT_RESTORED__ = true;
    g.__SA_SNAPSHOT_BLOCK__ = Number(rows[0].block_number || 0);
    return { restored: Boolean(ok), blockNumber: g.__SA_SNAPSHOT_BLOCK__ };
  } catch (e) {
    return { restored: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/** Dump the current chain state and upsert it into Postgres. */
export async function saveAnvilSnapshot(): Promise<boolean> {
  if (isExternalChainMode()) return false;
  if (!isPostgresEnabled() || !rpcUrl()) return false;
  if (g.__SA_SNAPSHOT_BUSY__) return false;
  g.__SA_SNAPSHOT_BUSY__ = true;
  try {
    const state = await anvilRpc<string>("anvil_dumpState", []);
    if (typeof state !== "string" || !state.startsWith("0x")) return false;
    const blockHex = await anvilRpc<string>("eth_blockNumber", []);
    const blockNumber = Number.parseInt(blockHex, 16);
    await query(
      `INSERT INTO chain_state_snapshot (id, anvil_state, block_number, updated_at)
       VALUES ($1, $2, $3, now())
       ON CONFLICT (id) DO UPDATE SET anvil_state = EXCLUDED.anvil_state, block_number = EXCLUDED.block_number, updated_at = now()`,
      [SNAPSHOT_ID, state, blockNumber]
    );
    g.__SA_SNAPSHOT_BLOCK__ = blockNumber;
    return true;
  } catch {
    return false;
  } finally {
    g.__SA_SNAPSHOT_BUSY__ = false;
  }
}

/** Start the periodic snapshot loop (no-op if already started). */
export function startSnapshotLoop(): void {
  if (g.__SA_SNAPSHOT_TIMER__) return;
  if (isExternalChainMode()) return;
  if (!isPostgresEnabled() || !rpcUrl()) return;
  const intervalMs = Number(process.env.ANVIL_SNAPSHOT_INTERVAL_MS ?? 45_000);
  g.__SA_SNAPSHOT_TIMER__ = setInterval(() => {
    void (async () => {
      try {
        const blockHex = await anvilRpc<string>("eth_blockNumber", []);
        const block = Number.parseInt(blockHex, 16);
        if (g.__SA_SNAPSHOT_BLOCK__ === block) return;
        await saveAnvilSnapshot();
      } catch {
        /* non-fatal */
      }
    })();
  }, Number.isFinite(intervalMs) && intervalMs >= 5000 ? intervalMs : 45_000);
  const timer = g.__SA_SNAPSHOT_TIMER__ as unknown as { unref?: () => void };
  timer.unref?.();
}

export function stopSnapshotLoop(): void {
  if (g.__SA_SNAPSHOT_TIMER__) {
    clearInterval(g.__SA_SNAPSHOT_TIMER__);
    g.__SA_SNAPSHOT_TIMER__ = undefined;
  }
}
