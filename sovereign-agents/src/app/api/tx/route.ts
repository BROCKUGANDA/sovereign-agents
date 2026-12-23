import { NextResponse } from "next/server";
import { getTxs } from "@/lib/db";
import { cleanString, getSession, jsonProblem, ok, parseWithSchema } from "@/lib/api-utils";
import { txVerifySchema } from "@/lib/schemas";
import { sanitizeText } from "@/lib/security";
import { TX_KINDS, verifyAndApplyTx, type TxKind } from "@/lib/chain/tx-service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** GET /api/tx — recent transactions (newest first). */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const rawLimit = Number(searchParams.get("limit") ?? 50);
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(Math.floor(rawLimit), 200) : 50;
  const session = getSession(req);
  let txs = getTxs();
  if (searchParams.get("mine") === "1" && session) {
    txs = txs.filter((t) => t.from.toLowerCase() === session.address.toLowerCase());
  }
  return ok({ txs: txs.slice(0, limit) });
}

function sanitizeSummary(v: unknown): { label: string; value: string }[] | undefined {
  if (v === undefined) return [];
  if (!Array.isArray(v)) return undefined;
  const out: { label: string; value: string }[] = [];
  for (const item of v.slice(0, 12)) {
    if (!item || typeof item !== "object") return undefined;
    const s = item as Record<string, unknown>;
    if (typeof s.label !== "string" || typeof s.value !== "string") return undefined;
    out.push({ label: sanitizeText(s.label, 60), value: sanitizeText(s.value, 200) });
  }
  return out;
}

/**
 * Transaction ingestion: the wallet has already broadcast the transaction on-chain.
 * The server fetches the receipt from the configured RPC, verifies status, sender,
 * target contract and emitted events, then applies the domain mutation.
 *
 * There is no simulated/fabricated transaction path.
 */
export async function POST(req: Request) {
  const parsed = await parseWithSchema(req, txVerifySchema, 128 * 1024);
  if (!parsed.ok) return parsed.response;
  const body = parsed.body as Record<string, unknown>;

  const kind = body.kind;
  if (typeof kind !== "string" || !(TX_KINDS as readonly string[]).includes(kind)) {
    return jsonProblem(400, "Invalid transaction kind", `kind must be one of: ${TX_KINDS.join(", ")}`);
  }

  const session = getSession(req);
  if (!session) return jsonProblem(401, "Wallet required", "Connect a wallet before signing a transaction");
  const actor = session.address;

  const hash = typeof body.hash === "string" ? body.hash.trim() : "";
  if (!/^0x[a-fA-F0-9]{64}$/.test(hash)) {
    return jsonProblem(400, "Invalid transaction hash", "hash must be a 32-byte 0x-prefixed hex string");
  }

  const title = cleanString(body.title, 140) || `Transaction · ${kind}`;
  const summary = sanitizeSummary(body.summary);
  if (summary === undefined) return jsonProblem(400, "Invalid summary", "summary must be an array of { label, value }");

  const payload = body.payload && typeof body.payload === "object" && !Array.isArray(body.payload) ? (body.payload as Record<string, unknown>) : {};

  const result = await verifyAndApplyTx(
    { kind: kind as TxKind, hash, title, summary, payload },
    actor
  );
  if (!result.ok) {
    return jsonProblem(result.status, result.title, result.detail);
  }
  return NextResponse.json({ tx: result.tx }, { headers: { "Cache-Control": "no-store" } });
}
