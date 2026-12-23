import { NextResponse } from "next/server";
import { db, } from "@/lib/db";
import { getRequestSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const session = getRequestSession(req);
  return NextResponse.json(
    {
      balanceEth: session ? db.demoBalanceEth : 0,
      wallet: session
        ? {
            address: session.address,
            chainId: session.chainId,
            provider: session.provider,
            simulated: session.simulated,
            connectedAt: new Date(session.issuedAt).toISOString(),
            expiresAt: session.expiresAt,
          }
        : null,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
