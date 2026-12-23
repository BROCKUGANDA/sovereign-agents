import { NextResponse } from "next/server";
import { getAgentById } from "@/lib/db";
import { catalogFor } from "@/lib/agent-metadata";
import { jsonProblem } from "@/lib/security";

export const dynamic = "force-dynamic";

/**
 * ERC-721 token metadata (ERC-721 Metadata JSON Schema) served at the
 * `tokenURI` recorded on-chain for an agent.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const agent = getAgentById(id);
  if (!agent) return jsonProblem(404, "Agent not found");
  const metadata = catalogFor(agent);
  return NextResponse.json(metadata, {
    headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=60" },
  });
}
