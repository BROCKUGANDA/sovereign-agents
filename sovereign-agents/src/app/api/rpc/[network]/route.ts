import { NextResponse } from "next/server";
import { jsonProblem } from "@/lib/security";
import { NETWORKS, networkByKey } from "@/lib/networks";
import { rpcUrlForNetwork } from "@/lib/markets";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Same-origin JSON-RPC proxy for a specific registry network
 * (`/api/rpc/sepolia`, `/api/rpc/base-sepolia`, ...).
 *
 * Only read methods and raw signed-transaction broadcast are forwarded —
 * signing / account / node-control methods are rejected (403), exactly like
 * the primary `/api/rpc` proxy. Upstream is the Alchemy endpoint for the
 * network (key stays server-side).
 */
const ALLOWED_METHODS = new Set([
  "eth_chainId",
  "eth_blockNumber",
  "eth_getBlockByNumber",
  "eth_getBlockByHash",
  "eth_getBlockTransactionCountByNumber",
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
  "eth_syncing",
  "net_version",
  "web3_clientVersion",
]);

const LOCAL_METHODS: Record<string, unknown> = {
  eth_accounts: [],
  eth_requestAccounts: [],
  eth_syncing: false,
  net_listening: true,
};

function answerLocal(call: { id?: unknown; method: string }) {
  return { jsonrpc: "2.0", id: call.id ?? null, result: LOCAL_METHODS[call.method] };
}

export async function POST(req: Request, { params }: { params: Promise<{ network: string }> }) {
  const { network } = await params;
  const net = networkByKey(network);
  if (!net) {
    return jsonProblem(404, "Unknown network", `network must be one of: ${NETWORKS.map((n) => n.key).join(", ")}`);
  }
  const upstream = rpcUrlForNetwork(net.key);
  if (!upstream) {
    return jsonProblem(503, "Network not configured", `No RPC endpoint configured for ${net.name}`);
  }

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
  const forwardCalls = calls.filter((c) => !((c as { method: string }).method in LOCAL_METHODS));
  if (forwardCalls.length === 0) {
    const answers = calls.map((c) => answerLocal(c as { id?: unknown; method: string }));
    return NextResponse.json(Array.isArray(parsed) ? answers : answers[0], {
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  }
  try {
    const res = await fetch(upstream, {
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
      { jsonrpc: "2.0", id: null, error: { code: -32000, message: `Chain node unreachable (${net.name})` } },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}

export async function GET(_req: Request, { params }: { params: Promise<{ network: string }> }) {
  const { network } = await params;
  const net = networkByKey(network);
  if (!net) return jsonProblem(404, "Unknown network");
  return NextResponse.json(
    { network: net.key, chainId: net.chainId, name: net.name, rpc: rpcUrlForNetwork(net.key) ? "configured" : "unconfigured", methods: ALLOWED_METHODS.size },
    { headers: { "Cache-Control": "no-store" } }
  );
}
