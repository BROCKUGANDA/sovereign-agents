import { NextResponse } from "next/server";
import { db, deployAgent, getDeployments, pauseDeployment, retireDeployment, syncDeployment } from "@/lib/db";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const owner = searchParams.get("owner");
  let deployments = getDeployments();
  if (owner) deployments = deployments.filter((d) => d.owner === owner);
  return NextResponse.json({ deployments });
}

export async function POST(req: Request) {
  const body = await req.json();
  if (body.action === "sync") {
    const d = syncDeployment(body.id);
    return NextResponse.json({ deployment: d });
  }
  if (body.action === "pause") {
    const d = pauseDeployment(body.id);
    return NextResponse.json({ deployment: d });
  }
  if (body.action === "retire") {
    const d = retireDeployment(body.id);
    return NextResponse.json({ deployment: d });
  }
  const { agentId, platformId, region, land } = body;
  if (!agentId || !platformId) return NextResponse.json({ error: "agentId and platformId required" }, { status: 400 });
  const agent = db.agents.find((a) => a.id === agentId);
  if (!agent) return NextResponse.json({ error: "agent not found" }, { status: 404 });
  if (agent.status === "draft") return NextResponse.json({ error: "mint the agent before deploying" }, { status: 400 });
  const deployment = deployAgent({ agentId, platformId, region, land });
  return NextResponse.json({ deployment });
}
