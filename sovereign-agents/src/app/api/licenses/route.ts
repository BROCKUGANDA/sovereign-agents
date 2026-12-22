import { NextResponse } from "next/server";
import { db, getLicenses, issueLicense } from "@/lib/db";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const owner = searchParams.get("owner");
  let licenses = getLicenses();
  if (owner) {
    const ids = new Set(db.agents.filter((a) => a.owner === owner).map((a) => a.id));
    licenses = licenses.filter((l) => ids.has(l.agentId) || l.licensee === owner);
  }
  return NextResponse.json({ licenses });
}

export async function POST(req: Request) {
  const body = await req.json();
  const { agentId, licensee, type, scope, revenueEth } = body;
  if (!agentId || !licensee || !type) return NextResponse.json({ error: "agentId, licensee, type required" }, { status: 400 });
  const license = issueLicense({ agentId, licensee, type, scope: scope ?? "", revenueEth: Number(revenueEth) || undefined });
  return NextResponse.json({ license });
}
