import { NextResponse } from "next/server";
import { nextOrderNonce } from "@/lib/db";
import { getSession, jsonProblem } from "@/lib/api-utils";

export const dynamic = "force-dynamic";

/** Issue the next monotonic EIP-712 order nonce for the signed-in seller. */
export async function POST(req: Request) {
  const session = getSession(req);
  if (!session) return jsonProblem(401, "Wallet required", "Connect a wallet before signing an order");
  const nonce = nextOrderNonce();
  return NextResponse.json({ nonce }, { headers: { "Cache-Control": "no-store" } });
}
