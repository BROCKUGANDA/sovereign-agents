import { NextResponse } from "next/server";
import { markNotificationsRead } from "@/lib/db";
import { getSession, jsonProblem } from "@/lib/api-utils";

export const dynamic = "force-dynamic";

/** Mark all notifications read — requires a connected wallet session. */
export async function POST(req: Request) {
  const session = getSession(req);
  if (!session) return jsonProblem(401, "Wallet required", "Connect a wallet before managing notifications");
  markNotificationsRead();
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
