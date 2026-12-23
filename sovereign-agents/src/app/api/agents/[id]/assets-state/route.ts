import { addActivity, getAgentById } from "@/lib/db";
import { getSession, isOwner, jsonProblem, ok, parseWithSchema } from "@/lib/api-utils";
import { assetsStateSchema } from "@/lib/schemas";
import { isValidCid } from "@/lib/content";
import { getAgentAssetState, setAgentAssetState } from "@/lib/assets/state";

export const dynamic = "force-dynamic";

/** GET the latest processed asset state for an agent (CIDs). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const agent = getAgentById(id);
  if (!agent) return jsonProblem(404, "Agent not found");
  return ok({ asset: getAgentAssetState(id) });
}

/** Record the CIDs of the processed asset for an agent (owner only). */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const agent = getAgentById(id);
  if (!agent) return jsonProblem(404, "Agent not found");
  const session = getSession(req);
  if (!session) return jsonProblem(401, "Wallet required");
  if (!isOwner(agent, session.address)) return jsonProblem(403, "Not the owner");
  const parsed = await parseWithSchema(req, assetsStateSchema);
  if (!parsed.ok) return parsed.response;
  const { optimizedCid, thumbnailCid, manifestCid } = parsed.body;
  for (const cid of [optimizedCid, thumbnailCid, manifestCid]) {
    if (cid !== undefined && (typeof cid !== "string" || !isValidCid(cid))) {
      return jsonProblem(400, "Invalid CID");
    }
  }
  const next = setAgentAssetState(id, {
    optimizedCid: typeof optimizedCid === "string" ? optimizedCid : undefined,
    thumbnailCid: typeof thumbnailCid === "string" ? thumbnailCid : undefined,
    manifestCid: typeof manifestCid === "string" ? manifestCid : undefined,
  });
  addActivity({ type: "update", actor: session.address, agentId: id, detail: `3D asset state updated · ${String(next.optimizedCid).slice(0, 16)}…` });
  return ok({ asset: next });
}
