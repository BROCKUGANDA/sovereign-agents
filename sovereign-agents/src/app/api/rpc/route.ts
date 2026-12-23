import { NextResponse } from "next/server";
import { jsonProblem } from "@/lib/security";
import { activeChain } from "@/lib/chain/registry";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Same-origin JSON-RPC proxy for the configured chain so browser wallets can
 * read state and broadcast *signed* transactions to a privately hosted node.
 *
 * Security: only read methods and raw-transaction broadcast are forwarded.
 * Signing / account-management / node-control methods are blocked, so the
 * node's unlocked accounts can never be used through this endpoint.
 */
const ALLOWED_METHODS = new Set([
  "eth_chainId",
  "eth_blockNumber",
  "eth_getBlockByNumber",
  "eth_getBlockByHash",
  "eth_getTransactionByHash",
  "eth_getTransactionReceipt",
  "eth_getTransactionCount",
  "eth_getLogs",
  "eth_call",
  "eth_estimateGas",
  "eth_gasPrice",
  "eth_feeHistory",
  "eth_maxPriorityFeePerGas",
  "eth_getBalance",
  "eth_getCode",
  "eth_getStorageAt",
  "eth_getProof",
  "eth_sendRawTransaction",
  "eth_fillTransaction",
  "eth_syncing",
  "net_version",
  "web3_clientVersion",
]);

/**
 * Methods answered by the proxy itself instead of the node:
 *  - eth_accounts / eth_requestAccounts: never expose the node's unlocked accounts
 *  - eth_syncing: the devnet node is not a syncing consensus client
 *  - net_listening: same
 */
const LOCAL_METHODS: Record<string, unknown> = {
  eth_accounts: [],
  eth_requestAccounts: [],
  eth_syncing: false,
  net_listening: true,
};

function answerLocal(call: { id?: unknown; method: string }) {
  return { jsonrpc: "2.0", id: call.id ?? null, result: LOCAL_METHODS[call.method] };
}

function upstreamUrl(): string {
  return process.env.RPC_URL || process.env.NEXT_PUBLIC_RPC_URL || "http://127.0.0.1:8545";
}

export async function POST(req: Request) {
  const body = await req.text().catch(() => "");
  if (!body || body.length > 512 * 1024) return jsonProblem(413, "RPC payload too large");

  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return jsonProblem(400, "Invalid JSON");
  }

  const calls = Array.isArray(parsed) ? parsed : [parsed];
  if (calls.length > 20) return jsonProblem(400, "Batch too large");
  for (const c of calls) {
    const method = (c as { method?: unknown })?.method;
    if (typeof method !== "string" || (!ALLOWED_METHODS.has(method) && !(method in LOCAL_METHODS))) {
      return jsonProblem(403, "RPC method not allowed", `Method ${String(method)} is not exposed by this node`);
    }
  }

  // Answer privacy-sensitive / non-forwardable methods locally.
  const forwardCalls = calls.filter((c) => !((c as { method: string }).method in LOCAL_METHODS));
  if (forwardCalls.length === 0) {
    const answers = calls.map((c) => answerLocal(c as { id?: unknown; method: string }));
    return NextResponse.json(Array.isArray(parsed) ? answers : answers[0], {
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  }

  try {
    const res = await fetch(upstreamUrl(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(Array.isArray(parsed) ? forwardCalls : forwardCalls[0]),
      signal: AbortSignal.timeout(15_000),
    });
    const text = await res.text();
    return new NextResponse(text, {
      status: res.status,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json(
      { jsonrpc: "2.0", id: null, error: { code: -32000, message: `Chain node unreachable (chain ${activeChain().id})` } },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}

export async function GET() {
  const chain = activeChain();
  return NextResponse.json(
    {
      chainId: chain.id,
      name: chain.name,
      deployed: !!db.chain,
      methods: [...ALLOWED_METHODS].length,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
