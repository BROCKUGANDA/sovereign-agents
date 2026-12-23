import { NextResponse } from "next/server";
import { disconnectWallet } from "@/lib/db";
import { clearSessionCookie } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  disconnectWallet();
  const res = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  res.headers.append("Set-Cookie", clearSessionCookie(req));
  return res;
}
