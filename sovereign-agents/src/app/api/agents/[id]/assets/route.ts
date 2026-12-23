import { NextResponse } from "next/server";
import { addAudit, addActivity, getAgentById } from "@/lib/db";
import { getSession, isOwner, jsonProblem, ok } from "@/lib/api-utils";
import { processAsset, MAX_ASSET_BYTES } from "@/lib/assets/pipeline";
import { setAgentAssetState } from "@/lib/assets/state";
import { rateLimit } from "@/lib/security";

export const dynamic = "force-dynamic";
// Node runtime needed for gltf-transform + sharp
export const runtime = "nodejs";

/**
 * Upload and process a 3D asset (GLB / glTF / VRM / USDZ) for an agent.
 * Accepts multipart/form-data with `file` (and optional `name`).
 * Owner-only. Runs real validation, optimization and thumbnail generation.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const agent = getAgentById(id);
  if (!agent) return jsonProblem(404, "Agent not found");

  const session = getSession(req);
  if (!session) return jsonProblem(401, "Wallet required", "Connect a wallet to upload assets");
  if (!isOwner(agent, session.address)) {
    return jsonProblem(403, "Not the owner", "Only the agent owner can upload assets");
  }

  const rl = rateLimit(`asset-upload:${session.address}`, 20, 60_000);
  if (!rl.ok) return jsonProblem(429, "Too many uploads", `Retry in ${rl.retryAfterSec}s`);

  const contentType = req.headers.get("content-type") ?? "";
  if (!contentType.includes("multipart/form-data")) {
    return jsonProblem(400, "Multipart upload required", "Send multipart/form-data with a `file` field");
  }

  const form = await req.formData().catch(() => null);
  if (!form) return jsonProblem(400, "Invalid form data");
  const file = form.get("file");
  if (!file || typeof file === "string") return jsonProblem(400, "Missing file", "Attach a model file in the `file` field");

  if (file.size > MAX_ASSET_BYTES) {
    return jsonProblem(413, "Asset too large", `Maximum size is ${MAX_ASSET_BYTES / 1048576} MB`);
  }
  const filename = file.name || "asset.glb";
  const bytes = new Uint8Array(await file.arrayBuffer());
  const name = (form.get("name") as string | null) || agent.name;

  const result = await processAsset({
    filename,
    bytes,
    form: { primary: agent.form.primary, secondary: agent.form.secondary },
    name: name.slice(0, 60),
  });

  if (!result.ok) {
    return jsonProblem(422, "Asset validation failed", result.errors.join(" "), { errors: result.errors, warnings: result.warnings });
  }

  setAgentAssetState(agent.id, {
    optimizedCid: result.optimizedCid,
    thumbnailCid: result.thumbnailCid,
    manifestCid: result.manifestCid,
  });

  addAudit({
    actor: session.address,
    action: "3D asset processed",
    target: `${agent.name} · ${filename} · ${result.optimizedCid.slice(0, 16)}…`,
    category: "system",
    severity: "info",
  });
  addActivity({
    type: "update",
    actor: session.address,
    agentId: agent.id,
    detail: `3D asset processed · ${result.fileType.toUpperCase()} · ${result.originalTriangles} tris`,
  });

  // Don't return the raw SVG (large-ish) to clients that don't need it.
  const { thumbnailSvg: _thumbnailSvg, ...rest } = result;
  void _thumbnailSvg;
  return NextResponse.json({ asset: rest }, { status: 201, headers: { "Cache-Control": "no-store" } });
}

/** GET latest processed result? Not persisted per agent — returns the pipeline limits. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const agent = getAgentById(id);
  if (!agent) return jsonProblem(404, "Agent not found");
  return ok({ maxBytes: MAX_ASSET_BYTES, formats: ["glb", "gltf", "vrm", "usdz"] });
}
