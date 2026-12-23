import { NextResponse } from "next/server";
import { db, persist } from "@/lib/db";
import { getSession, jsonProblem, ok, requireAdmin } from "@/lib/api-utils";
import { z } from "zod";

export const dynamic = "force-dynamic";

const profileSchema = z.object({
  displayName: z.string().max(60).optional(),
  bio: z.string().max(500).optional(),
  email: z.string().max(120).optional(),
});

/**
 * GET /api/profile — the connected wallet's own profile (unique per wallet).
 * Each wallet address gets its own profile record; nothing is shared.
 * `?all=1` (admin only) lists every stored profile for the admin console.
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  if (searchParams.get("all") === "1") {
    const gate = requireAdmin(req, "viewer");
    if (!gate.ok) return gate.response;
    return ok({ profiles: Object.values(db.profiles ?? {}) });
  }
  const session = getSession(req);
  if (!session) return jsonProblem(401, "Wallet required", "Connect a wallet to view your profile");
  const existing = db.profiles?.[session.address.toLowerCase()] ?? null;
  return ok({
    address: session.address,
    profile: existing ?? {
      address: session.address,
      displayName: "",
      bio: "",
      createdAt: null,
      updatedAt: null,
    },
  });
}

/**
 * PUT /api/profile — create or update the connected wallet's profile.
 */
export async function PUT(req: Request) {
  const session = getSession(req);
  if (!session) return jsonProblem(401, "Wallet required", "Connect a wallet to update your profile");
  const json = await req.json().catch(() => null);
  const parsed = profileSchema.safeParse(json);
  if (!parsed.success) return jsonProblem(400, "Invalid profile", parsed.error.issues.map((i) => i.message).join("; "));
  db.profiles ??= {};
  const key = session.address.toLowerCase();
  const now = new Date().toISOString();
  const prev = db.profiles[key];
  const next = {
    address: session.address,
    displayName: (parsed.data.displayName ?? prev?.displayName ?? "").slice(0, 60),
    bio: (parsed.data.bio ?? prev?.bio ?? "").slice(0, 500),
    email: (parsed.data.email ?? prev?.email ?? "").slice(0, 120),
    createdAt: prev?.createdAt ?? now,
    updatedAt: now,
  };
  db.profiles[key] = next;
  persist();
  return NextResponse.json({ profile: next }, { status: 200, headers: { "Cache-Control": "no-store" } });
}
