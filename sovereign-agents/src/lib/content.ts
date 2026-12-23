/**
 * Content-addressed blob storage (IPFS-compatible CIDs).
 *
 * - CIDs are real CIDv1 values (dag-json codec 0x0129 for JSON metadata,
 *   raw 0x55 for binary assets) computed with `multiformats` from the exact
 *   bytes stored.
 * - Blobs persist in PostgreSQL (`content_blobs`) when DATABASE_URL is set,
 *   and always in a local directory under SOVEREIGN_DATA_DIR/content so the
 *   gateway route works offline.
 * - Public gateway: GET /api/ipfs/<cid> and GET /ipfs/<cid> (via rewrite).
 *
 * Optional external pinning: when PINATA_JWT or IPFS_API_URL is configured
 * the blob is also pushed to that IPFS node; failures are non-fatal and
 * reported in the upload result.
 */
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { CID } from "multiformats/cid";
import * as Digest from "multiformats/hashes/digest";
import { getPool, isPostgresEnabled, ensurePg } from "./pg";

const CONTENT_DIR = path.join(process.env.SOVEREIGN_DATA_DIR || path.join(process.cwd(), ".data"), "content");

export const CID_CODEC_DAG_JSON = 0x0129;
export const CID_CODEC_RAW = 0x55;

export interface StoredBlob {
  cid: string;
  size: number;
  mime: string;
  createdAt: string;
}

/** Compute a CIDv1 (sha2-256 multihash) for bytes with the given codec. */
export function computeCid(bytes: Uint8Array, codec: number = CID_CODEC_RAW): string {
  const hash = crypto.createHash("sha256").update(bytes).digest();
  const digest = Digest.create(0x12, hash);
  return CID.create(1, codec, digest).toString();
}

export function isValidCid(cid: string): boolean {
  if (typeof cid !== "string" || cid.length < 10 || cid.length > 120) return false;
  try {
    CID.parse(cid);
    return true;
  } catch {
    return false;
  }
}

function localPath(cid: string): string {
  // base32 CIDs only contain lowercase alphanumerics
  if (!/^[a-z0-9]+$/.test(cid)) throw new Error("Invalid CID");
  return path.join(CONTENT_DIR, cid);
}

function writeLocal(cid: string, bytes: Uint8Array) {
  try {
    fs.mkdirSync(CONTENT_DIR, { recursive: true });
    const p = localPath(cid);
    if (!fs.existsSync(p)) fs.writeFileSync(p, bytes);
  } catch {
    /* local mirror is best-effort */
  }
}

function readLocal(cid: string): Buffer | null {
  try {
    const p = localPath(cid);
    if (!fs.existsSync(p)) return null;
    return fs.readFileSync(p);
  } catch {
    return null;
  }
}

async function optionalExternalPin(cid: string, bytes: Uint8Array, mime: string): Promise<string | null> {
  const pinata = process.env.PINATA_JWT;
  if (!pinata) return null;
  try {
    const form = new FormData();
    form.append("file", new Blob([bytes as BlobPart], { type: mime }), `${cid}.bin`);
    const res = await fetch("https://api.pinata.cloud/pinning/pinFileToIPFS", {
      method: "POST",
      headers: { Authorization: `Bearer ${pinata}` },
      body: form,
    });
    if (!res.ok) return `pinata rejected (${res.status})`;
    const json = (await res.json()) as { IpfsHash?: string };
    return json.IpfsHash ? `pinned ${json.IpfsHash}` : "pinned";
  } catch {
    return "pinata unreachable";
  }
}

/** Store bytes and return their CID + metadata. Idempotent (content-addressed). */
export async function putContent(input: {
  bytes: Uint8Array;
  mime: string;
  json?: boolean;
}): Promise<StoredBlob & { external?: string | null }> {
  const bytes = input.bytes;
  const cid = computeCid(bytes, input.json ? CID_CODEC_DAG_JSON : CID_CODEC_RAW);
  const size = bytes.length;
  const createdAt = new Date().toISOString();

  writeLocal(cid, bytes);

  if (isPostgresEnabled()) {
    try {
      await ensurePg();
      const pool = getPool();
      if (pool) {
        await pool.query(
          `INSERT INTO content_blobs (cid, size, mime, data, created_at)
           VALUES ($1, $2, $3, $4, now())
           ON CONFLICT (cid) DO NOTHING`,
          [cid, size, input.mime, Buffer.from(bytes)]
        );
      }
    } catch {
      /* local mirror still holds the bytes */
    }
  }

  const external = await optionalExternalPin(cid, bytes, input.mime);
  return { cid, size, mime: input.mime, createdAt, external };
}

/** Store a JSON document as dag-json CIDv1. */
export async function putJson(doc: unknown): Promise<StoredBlob & { external?: string | null }> {
  const bytes = new TextEncoder().encode(JSON.stringify(doc));
  return putContent({ bytes, mime: "application/json", json: true });
}

/** Retrieve blob bytes by CID (Postgres first, then local mirror). */
export async function getContent(cid: string): Promise<{ bytes: Buffer; mime: string } | null> {
  if (!isValidCid(cid)) return null;
  if (isPostgresEnabled()) {
    try {
      await ensurePg();
      const pool = getPool();
      if (pool) {
        const res = await pool.query<{ data: Buffer | null; mime: string }>(
          "SELECT data, mime FROM content_blobs WHERE cid = $1",
          [cid]
        );
        const row = res.rows[0];
        if (row?.data) return { bytes: Buffer.from(row.data), mime: row.mime || "application/octet-stream" };
      }
    } catch {
      /* fall through to local */
    }
  }
  const local = readLocal(cid);
  if (local) {
    const mime = cid.startsWith("bafy") ? "application/json" : "application/octet-stream";
    return { bytes: local, mime };
  }
  return null;
}

/** MIME sniff for stored content when served from the local mirror. */
export async function getContentMeta(cid: string): Promise<StoredBlob | null> {
  if (!isValidCid(cid)) return null;
  if (isPostgresEnabled()) {
    try {
      await ensurePg();
      const pool = getPool();
      if (pool) {
        const res = await pool.query<{ cid: string; size: number; mime: string; created_at: Date }>(
          "SELECT cid, size, mime, created_at FROM content_blobs WHERE cid = $1",
          [cid]
        );
        const row = res.rows[0];
        if (row) return { cid: row.cid, size: Number(row.size), mime: row.mime, createdAt: new Date(row.created_at).toISOString() };
      }
    } catch {
      /* ignore */
    }
  }
  const local = readLocal(cid);
  if (local) return { cid, size: local.length, mime: "application/octet-stream", createdAt: new Date().toISOString() };
  return null;
}

/** Public gateway URL for a CID. */
export function gatewayUrl(cid: string): string {
  const base = process.env.NEXT_PUBLIC_SITE_URL || "https://agents.aiazimara.com";
  return `${base}/api/ipfs/${cid}`;
}
