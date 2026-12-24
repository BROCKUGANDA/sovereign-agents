import { NextResponse } from "next/server";
import { db, deployAgent, getAgentById, getDeployment, getDeployments, pauseDeployment, retireDeployment, syncDeployment } from "@/lib/db";
import { cleanString, jsonProblem, ok, parseBody, getSession } from "@/lib/api-utils";
import { METAVERSE_REGIONS } from "@/lib/catalog";
import { getAdapter } from "@/lib/metaverse/adapters";
import { getAgentAssetState } from "@/lib/assets/state";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const owner = searchParams.get("owner");
  let deployments = getDeployments();
  if (owner) deployments = deployments.filter((d) => d.owner.toLowerCase() === owner.toLowerCase());
  return ok({ deployments });
}

/**
 * Deployment actions (sync | pause | retire) and new deployments.
 * Every mutation requires a connected wallet session; control actions are
 * limited to the wallet that owns the deployment.
 */
export async function POST(req: Request) {
  const parsed = await parseBody(req);
  if (!parsed.ok) return parsed.response;
  const body = parsed.body;

  const session = getSession(req);
  if (!session) return jsonProblem(401, "Wallet required", "Connect a wallet before managing deployments");

  if (body.action === "sync" || body.action === "pause" || body.action === "retire") {
    const id = typeof body.id === "string" ? body.id : "";
    const deployment = getDeployment(id);
    if (!deployment) return jsonProblem(404, "Deployment not found");
    if (deployment.owner.toLowerCase() !== session.address.toLowerCase()) {
      return jsonProblem(403, "Not the owner", "Only the deployment owner can control it");
    }
    if (deployment.status === "retired") return jsonProblem(409, "Deployment is retired");
    if (body.action === "sync") {
      const d = syncDeployment(id);
      if (!d) return jsonProblem(409, "Deployment could not be synced");
      return ok({ deployment: d });
    }
    if (body.action === "pause") {
      const d = pauseDeployment(id);
      if (!d) return jsonProblem(409, "Deployment cannot be paused in its current state");
      return ok({ deployment: d });
    }
    const d = retireDeployment(id);
    if (!d) return jsonProblem(409, "Deployment already retired");
    return ok({ deployment: d });
  }

  const { agentId, platformId } = body;
  if (typeof agentId !== "string" || !agentId || typeof platformId !== "string" || !platformId) {
    return jsonProblem(400, "agentId and platformId required");
  }
  const agent = getAgentById(agentId);
  if (!agent) return jsonProblem(404, "Agent not found");
  if (agent.owner.toLowerCase() !== session.address.toLowerCase()) {
    return jsonProblem(403, "Not the owner", "Only the owner can deploy this agent");
  }
  if (agent.status === "draft") return jsonProblem(409, "Mint first", "Mint the agent before deploying");
  const platform = db.platforms.find((p) => p.id === platformId);
  if (!platform) return jsonProblem(404, "Platform not found");
  if (platform.status === "coming") return jsonProblem(409, "Platform not available", `${platform.name} adapter is not yet certified`);

  const region = cleanString(body.region, 60) || METAVERSE_REGIONS[0];
  const land = cleanString(body.land, 60) || undefined;

  // Ask the platform adapter to validate + deploy. The adapter makes real HTTP
  // calls to the platform; when the platform API is not reachable/configured it
  // returns an honest error instead of a fake deployment id.
  const adapter = getAdapter(platform.id, platform.name);
  const assetState = getAgentAssetState(agent.id);
  const validation = await adapter.validateAsset({
    platform: platform.id,
    format: "GLB",
    cid: assetState.optimizedCid,
  });
  if (!validation.ok) {
    return jsonProblem(
      422,
      "Asset not ready for this destination",
      validation.issues.join(" ")
    );
  }
  const result = await adapter.deployAgent({
    agentName: agent.name,
    agentId: agent.id,
    tokenId: agent.tokenId,
    manifestCid: assetState.manifestCid,
    optimizedCid: assetState.optimizedCid,
    region,
    land,
  });
  if (!result.ok) {
    return jsonProblem(502, "Destination rejected the deployment", result.error ?? `${platform.name} adapter failed`);
  }
  const deployment = deployAgent({
    agentId,
    platformId,
    region,
    land,
    txHash: result.deploymentId,
    destinationUrl: result.destinationUrl,
  });
  if (!deployment) return jsonProblem(409, "Deployment failed");
  return NextResponse.json({ deployment, adapter: { platform: platform.id, deploymentId: result.deploymentId, destinationUrl: result.destinationUrl } }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
