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

/** Read-only Starknet (Cairo VM) JSON-RPC methods allowed through the proxy. */
const STARKNET_ALLOWED_METHODS = new Set([
  "starknet_chainId",
  "starknet_specVersion",
  "starknet_blockNumber",
  "starknet_blockHashAndNumber",
  "starknet_syncing",
  "starknet_getBlockWithTxHashes",
  "starknet_getBlockWithTxs",
  "starknet_getBlockWithReceipts",
  "starknet_getBlockTransactionCount",
  "starknet_getStateUpdate",
  "starknet_getStorageAt",
  "starknet_getTransactionByHash",
  "starknet_getTransactionByBlockIdAndIndex",
  "starknet_getTransactionReceipt",
  "starknet_getTransactionStatus",
  "starknet_getClass",
  "starknet_getClassHashAt",
  "starknet_getClassAt",
  "starknet_getEvents",
  "starknet_getNonce",
  "starknet_call",
  "starknet_estimateFee",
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
  const isCairo = net.vm === "cairo";
  const allowed = isCairo ? STARKNET_ALLOWED_METHODS : ALLOWED_METHODS;
  const local = isCairo ? {} : LOCAL_METHODS;
  for (const c of calls) {
    const method = (c as { method?: unknown })?.method;
    if (typeof method !== "string" || (!allowed.has(method) && !(method in local))) {
      return jsonProblem(403, "RPC method not allowed", `Method ${String(method)} is not exposed by this node`);
    }
  }
  const forwardCalls = calls.filter((c) => !((c as { method: string }).method in local));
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
    {
      network: net.key,
      vm: net.vm ?? "evm",
      chainId: net.chainId,
      chainLabel: net.chainLabel ?? null,
      name: net.name,
      rpc: rpcUrlForNetwork(net.key) ? "configured" : "unconfigured",
      methods: net.vm === "cairo" ? STARKNET_ALLOWED_METHODS.size : ALLOWED_METHODS.size,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
