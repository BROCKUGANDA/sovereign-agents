import { NextResponse } from "next/server";
import { getActivity } from "@/lib/db";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const limit = Number(searchParams.get("limit") ?? 50);
  const agentId = searchParams.get("agentId") ?? undefined;
  return NextResponse.json({ activity: getActivity(limit, agentId) });
}
