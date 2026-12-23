/**
 * On-chain event indexer: polls the configured chain for logs emitted by the
 * six Sovereign Agents contracts, stores them in PostgreSQL (`onchain_events`)
 * and advances the cursor in `indexer_state`.
 *
 * The indexer runs in the server process (started from instrumentation) every
 * INDEXER_INTERVAL_MS (default 5s). It is idempotent thanks to the
 * unique(tx_hash, log_index) constraint.
 */
import { parseAbiItem, type Log } from "viem";
import { getPublicClient } from "./server";
import { isPostgresEnabled, query, withClient } from "@/lib/pg";
import { db, persist } from "@/lib/db";

const INDEXER_ID = "sovereign-agents";

const EVENTS = [
  parseAbiItem("event IdentityMinted(uint256 indexed tokenId, address indexed to, string metadataURI, address royaltyReceiver, uint96 royaltyBps)"),
  parseAbiItem("event Transfer(address indexed from, address indexed to, uint256 indexed tokenId)"),
  parseAbiItem("event OrderFilled(bytes32 indexed orderHash, address indexed seller, address indexed buyer, uint256 tokenId, uint256 price, uint256 royaltyAmount, address royaltyReceiver, uint256 feeAmount)"),
  parseAbiItem("event OrderCancelled(address indexed seller, uint256 tokenId, uint256 nonce)"),
  parseAbiItem("event LicenseIssued(uint256 indexed licenseId, uint256 indexed tokenId, address indexed licensee, uint8 licenseType, uint64 expiresAt, string scope)"),
  parseAbiItem("event LicenseRevoked(uint256 indexed licenseId, uint256 indexed tokenId)"),
  parseAbiItem("event Delegated(uint256 indexed tokenId, address indexed operator, uint8 scopes, uint256 budgetCallsPerDay, uint256 expiresAt)"),
  parseAbiItem("event Revoked(uint256 indexed tokenId, address indexed operator)"),
  parseAbiItem("event AuctionCreated(uint256 indexed auctionId, address indexed seller, uint256 indexed tokenId, uint256 reservePrice, uint64 endsAt)"),
  parseAbiItem("event BidPlaced(uint256 indexed auctionId, address indexed bidder, uint256 amount)"),
  parseAbiItem("event AuctionSettled(uint256 indexed auctionId, address indexed winner, uint256 amount, uint256 royaltyAmount, uint256 feeAmount)"),
  parseAbiItem("event MintingPausedSet(bool paused)"),
  parseAbiItem("event MetadataUpdated(uint256 indexed tokenId, string metadataURI)"),
] as const;

const g = globalThis as unknown as { __SA_INDEXER__?: ReturnType<typeof setInterval>; __SA_INDEXER_BUSY__?: boolean; __SA_INDEXER_STARTS__?: number };

export function startIndexer(): void {
  if (g.__SA_INDEXER__) return;
  const intervalMs = Number(process.env.INDEXER_INTERVAL_MS ?? 5000);
  g.__SA_INDEXER__ = setInterval(() => {
    void indexOnce();
  }, Number.isFinite(intervalMs) && intervalMs >= 1000 ? intervalMs : 5000);
  (g.__SA_INDEXER__ as unknown as { unref?: () => void }).unref?.();
  void indexOnce();
}

export function stopIndexer(): void {
  if (g.__SA_INDEXER__) {
    clearInterval(g.__SA_INDEXER__);
    g.__SA_INDEXER__ = undefined;
  }
}

export interface IndexerResult {
  ok: boolean;
  fromBlock?: number;
  toBlock?: number;
  inserted?: number;
  error?: string;
}

async function getCursor(): Promise<number | null> {
  if (!isPostgresEnabled()) return null;
  const rows = await query<{ last_block: string }>("SELECT last_block FROM indexer_state WHERE id = $1", [INDEXER_ID]);
  return rows.length ? Number(rows[0].last_block) : null;
}

async function setCursor(block: number): Promise<void> {
  if (!isPostgresEnabled()) return;
  await query(
    `INSERT INTO indexer_state (id, last_block, updated_at) VALUES ($1, $2, now())
     ON CONFLICT (id) DO UPDATE SET last_block = EXCLUDED.last_block, updated_at = now()`,
    [INDEXER_ID, block]
  );
}

/** Scan new blocks once. Safe to call concurrently (guarded). */
export async function indexOnce(): Promise<IndexerResult> {
  if (g.__SA_INDEXER_BUSY__) return { ok: true };
  const client = getPublicClient();
  const chain = db.chain;
  if (!client || !chain) return { ok: false, error: "Chain not configured" };
  g.__SA_INDEXER_BUSY__ = true;
  try {
    const latest = Number(await client.getBlockNumber());
    let fromBlock: number;
    if (isPostgresEnabled()) {
      const cursor = await getCursor();
      if (cursor === null) {
        // Start at the deployment block so history is captured from the start.
        const deployBlock = chain.bootstrapped ? 0 : latest;
        fromBlock = Math.max(0, deployBlock);
        await setCursor(fromBlock);
      } else {
        fromBlock = cursor + 1;
      }
    } else {
      fromBlock = (db.chain?.lastIndexedBlock ?? 0) + 1;
    }
    if (fromBlock > latest) return { ok: true, fromBlock, toBlock: latest, inserted: 0 };

    const contracts = Object.values(chain.contracts).filter((c): c is string => /^0x[0-9a-fA-F]{40}$/.test(c));
    const logs = (await client.getLogs({
      address: contracts as `0x${string}`[],
      events: EVENTS as never,
      fromBlock: BigInt(fromBlock),
      toBlock: BigInt(latest),
    })) as unknown as Log[];

    let inserted = 0;
    if (isPostgresEnabled()) {
      await withClient(async (pg) => {
        for (const log of logs) {
          const ev = log as unknown as { eventName?: string; args?: unknown };
          const payload = JSON.stringify(ev.args ?? {}, (_k, v) => (typeof v === "bigint" ? v.toString() : v));
          const res = await pg.query(
            `INSERT INTO onchain_events (block_number, log_index, contract, event_name, tx_hash, payload)
             VALUES ($1, $2, $3, $4, $5, $6)
             ON CONFLICT (tx_hash, log_index) DO NOTHING`,
            [Number(log.blockNumber ?? 0), Number(log.logIndex ?? 0), log.address, ev.eventName ?? "Unknown", log.transactionHash ?? "", payload]
          );
          if (res.rowCount && res.rowCount > 0) inserted++;
        }
        await pg.query(
          `INSERT INTO indexer_state (id, last_block, updated_at) VALUES ($1, $2, now())
           ON CONFLICT (id) DO UPDATE SET last_block = EXCLUDED.last_block, updated_at = now()`,
          [INDEXER_ID, latest]
        );
      });
    } else {
      inserted = logs.length;
      if (db.chain) db.chain.lastIndexedBlock = latest;
      persist();
    }
    return { ok: true, fromBlock, toBlock: latest, inserted };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  } finally {
    g.__SA_INDEXER_BUSY__ = false;
  }
}

/** Recent indexed events (for the scan/admin views). */
export async function recentIndexedEvents(limit = 50): Promise<
  { blockNumber: number; logIndex: number; contract: string; eventName: string; txHash: string; payload: unknown; seenAt: string }[]
> {
  if (!isPostgresEnabled()) return [];
  const rows = await query<{ block_number: string; log_index: number; contract: string; event_name: string; tx_hash: string; payload: unknown; seen_at: Date }>(
    "SELECT block_number, log_index, contract, event_name, tx_hash, payload, seen_at FROM onchain_events ORDER BY block_number DESC, log_index DESC LIMIT $1",
    [Math.min(Math.max(1, limit), 200)]
  );
  return rows.map((r) => ({
    blockNumber: Number(r.block_number),
    logIndex: Number(r.log_index),
    contract: r.contract,
    eventName: r.event_name,
    txHash: r.tx_hash,
    payload: r.payload,
    seenAt: new Date(r.seen_at).toISOString(),
  }));
}

export async function indexerStatus(): Promise<{ enabled: boolean; lastBlock: number | null; eventCount: number }> {
  if (!isPostgresEnabled()) return { enabled: false, lastBlock: db.chain?.lastIndexedBlock ?? null, eventCount: 0 };
  const rows = await query<{ last_block: string }>("SELECT last_block FROM indexer_state WHERE id = $1", [INDEXER_ID]);
  const count = await query<{ count: string }>("SELECT count(*)::text AS count FROM onchain_events");
  return {
    enabled: true,
    lastBlock: rows.length ? Number(rows[0].last_block) : null,
    eventCount: Number(count[0]?.count ?? 0),
  };
}
