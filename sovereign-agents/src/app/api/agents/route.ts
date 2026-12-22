import { NextResponse } from "next/server";
import { createAgentDraft, getAgents } from "@/lib/db";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const owner = searchParams.get("owner");
  const status = searchParams.get("status");
  const q = searchParams.get("q")?.toLowerCase();
  let agents = getAgents();
  if (owner) agents = agents.filter((a) => a.owner === owner);
  if (status) agents = agents.filter((a) => a.status === status);
  if (q) agents = agents.filter((a) => a.name.toLowerCase().includes(q) || a.tagline.toLowerCase().includes(q));
  return NextResponse.json({ agents });
}

export async function POST(req: Request) {
  const body = await req.json();
  if (!body.name) return NextResponse.json({ error: "name required" }, { status: 400 });
  const agent = createAgentDraft(body);
  return NextResponse.json({ agent });
}
