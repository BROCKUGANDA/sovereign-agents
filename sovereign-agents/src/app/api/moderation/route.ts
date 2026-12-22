import { NextResponse } from "next/server";
import { getModeration, resolveModeration } from "@/lib/db";
import { isId, jsonProblem, readJsonBody } from "@/lib/security";

export const dynamic = "force-dynamic";

/** Moderation queue — GET ?status=, PATCH approve/reject. */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status") as "pending" | "approved" | "rejected" | null;
  return NextResponse.json({ items: getModeration(status ?? undefined) });
}

export async function PATCH(req: Request) {
  const parsed = await readJsonBody(req);
  if (!parsed.ok) return parsed.response;
  const { id, action } = parsed.body;
  if (!isId(id)) return jsonProblem(400, "Invalid item id");
  if (action !== "approved" && action !== "rejected") {
    return jsonProblem(400, "Invalid action", "Use approved or rejected");
  }
  const item = resolveModeration(id, action);
  if (!item) return jsonProblem(404, "Item not found");
  return NextResponse.json({ item });
}
