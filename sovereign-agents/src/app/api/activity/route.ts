import { NextResponse } from "next/server";
import { getActivity } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const rawLimit = Number(searchParams.get("limit") ?? 50);
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(Math.floor(rawLimit), 400) : 50;
  const agentId = searchParams.get("agentId") ?? undefined;
  return NextResponse.json({ activity: getActivity(limit, agentId) }, { headers: { "Cache-Control": "no-store" } });
}
