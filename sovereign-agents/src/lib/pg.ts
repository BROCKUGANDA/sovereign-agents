/**
 * PostgreSQL persistence for the Sovereign Agents application state.
 *
 * The application keeps its in-memory `DbShape` document (fast synchronous
 * reads inside render) and persists it to a single row in the
 * `app_state` table on every mutation (debounced). When `DATABASE_URL` is
 * not configured the store falls back to the local JSON file so development
 * and tests work without a database.
 *
 * Schema is created on first use (idempotent DDL).
 */
import { Pool, type PoolClient } from "pg";

export interface AppStateRow {
  id: string;
  version: number;
  state: unknown;
  updated_at: Date;
}

const g = globalThis as unknown as {
  __SOVEREIGN_POOL__?: Pool;
  __SOVEREIGN_PG_READY__?: Promise<void>;
};

export const APP_STATE_ID = "sovereign-agents";

export function databaseUrl(): string | null {
  const url = process.env.DATABASE_URL;
  return url && url.trim() ? url.trim() : null;
}

export function isPostgresEnabled(): boolean {
  return databaseUrl() !== null;
}

function createPool(): Pool {
  const url = databaseUrl()!;
  const pool = new Pool({
    connectionString: url,
    // Render's internal URL has no TLS; external URLs need TLS.
    ssl: process.env.DATABASE_SSL === "1" || /sslmode=require/.test(url) ? { rejectUnauthorized: false } : undefined,
    max: Number(process.env.PG_POOL_MAX ?? 10),
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });
  pool.on("error", () => {
    /* individual client errors are surfaced to callers */
  });
  return pool;
}

export function getPool(): Pool | null {
  if (!isPostgresEnabled()) return null;
  return (g.__SOVEREIGN_POOL__ ??= createPool());
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS app_state (
  id TEXT PRIMARY KEY,
  version INTEGER NOT NULL DEFAULT 0,
  state JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS audit_log (
  id TEXT PRIMARY KEY,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  target TEXT NOT NULL,
  category TEXT NOT NULL,
  severity TEXT NOT NULL,
  at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS onchain_events (
  id BIGSERIAL PRIMARY KEY,
  block_number BIGINT NOT NULL,
  log_index INTEGER NOT NULL,
  contract TEXT NOT NULL,
  event_name TEXT NOT NULL,
  tx_hash TEXT NOT NULL,
  payload JSONB NOT NULL,
  seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tx_hash, log_index)
);
CREATE TABLE IF NOT EXISTS indexer_state (
  id TEXT PRIMARY KEY,
  last_block BIGINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS chain_transactions (
  hash TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  actor TEXT NOT NULL,
  title TEXT NOT NULL,
  status TEXT NOT NULL,
  block_number BIGINT,
  chain_id INTEGER NOT NULL,
  data JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS content_blobs (
  cid TEXT PRIMARY KEY,
  size INTEGER NOT NULL,
  mime TEXT NOT NULL,
  data BYTEA,
  attachment JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS chain_state_snapshot (
  id TEXT PRIMARY KEY,
  anvil_state TEXT NOT NULL,
  block_number BIGINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS admin_roles (
  address TEXT PRIMARY KEY,
  role TEXT NOT NULL,
  granted_by TEXT,
  granted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
`;

async function ensureSchema(pool: Pool): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query(SCHEMA_SQL);
  } finally {
    client.release();
  }
}

export function ensurePg(): Promise<void> {
  const pool = getPool();
  if (!pool) return Promise.resolve();
  return (g.__SOVEREIGN_PG_READY__ ??= ensureSchema(pool).catch((err) => {
    g.__SOVEREIGN_PG_READY__ = undefined;
    throw err;
  }));
}

/** Load the persisted state document. Returns null when no row exists yet. */
export async function pgLoadState(): Promise<{ version: number; state: unknown } | null> {
  const pool = getPool();
  if (!pool) return null;
  await ensurePg();
  const res = await pool.query<{ version: number; state: unknown }>(
    "SELECT version, state FROM app_state WHERE id = $1",
    [APP_STATE_ID]
  );
  return res.rows[0] ?? null;
}

/** Persist the state document (upsert). */
export async function pgSaveState(version: number, state: unknown): Promise<void> {
  const pool = getPool();
  if (!pool) return;
  await ensurePg();
  await pool.query(
    `INSERT INTO app_state (id, version, state, updated_at)
     VALUES ($1, $2, $3, now())
     ON CONFLICT (id) DO UPDATE SET version = EXCLUDED.version, state = EXCLUDED.state, updated_at = now()`,
    [APP_STATE_ID, version, JSON.stringify(state)]
  );
}

/** Reset the stored state (used by tests). */
export async function pgDeleteState(): Promise<void> {
  const pool = getPool();
  if (!pool) return;
  await ensurePg();
  await pool.query("DELETE FROM app_state WHERE id = $1", [APP_STATE_ID]);
}

/** Health probe used by /api/health and /api/metrics. */
export async function pgHealth(): Promise<{ enabled: boolean; ok: boolean; latencyMs?: number; error?: string }> {
  const pool = getPool();
  if (!pool) return { enabled: false, ok: false };
  const start = Date.now();
  try {
    await ensurePg();
    await pool.query("SELECT 1");
    return { enabled: true, ok: true, latencyMs: Date.now() - start };
  } catch (e) {
    return { enabled: true, ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/** Simple query helper for tables outside the state document. */
export async function query<T extends Record<string, unknown> = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
  const pool = getPool();
  if (!pool) return [];
  await ensurePg();
  const res = await pool.query<T>(sql, params);
  return res.rows;
}

export async function withClient<T>(fn: (client: PoolClient) => Promise<T>): Promise<T | null> {
  const pool = getPool();
  if (!pool) return null;
  await ensurePg();
  const client = await pool.connect();
  try {
    return await fn(client);
  } finally {
    client.release();
  }
}

/** Close the pool (tests / graceful shutdown). */
export async function closePool(): Promise<void> {
  const pool = g.__SOVEREIGN_POOL__;
  g.__SOVEREIGN_POOL__ = undefined;
  g.__SOVEREIGN_PG_READY__ = undefined;
  if (pool) await pool.end();
}
