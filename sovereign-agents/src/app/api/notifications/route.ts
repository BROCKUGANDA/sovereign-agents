import { NextResponse } from "next/server";
import { getNotifications, markNotificationsRead } from "@/lib/db";
import { getSession, jsonProblem } from "@/lib/api-utils";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ notifications: getNotifications() }, { headers: { "Cache-Control": "no-store" } });
}

/** Mark all notifications read — requires a connected wallet session. */
export async function POST(req: Request) {
  const session = getSession(req);
  if (!session) return jsonProblem(401, "Wallet required", "Connect a wallet before managing notifications");
  markNotificationsRead();
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
