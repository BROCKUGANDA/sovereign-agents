import { NextResponse } from "next/server";
import { addAnnouncement, getAnnouncements, setAnnouncementActive } from "@/lib/db";
import { isId, jsonProblem, readJsonBody, sanitizeText } from "@/lib/security";

export const dynamic = "force-dynamic";

/** Platform announcements — GET ?all=1, POST create, PATCH toggle active. */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const all = searchParams.get("all") === "1";
  return NextResponse.json({ announcements: getAnnouncements(!all) });
}

export async function POST(req: Request) {
  const parsed = await readJsonBody(req);
  if (!parsed.ok) return parsed.response;
  const { title, body, kind, ctaLabel, ctaHref } = parsed.body;
  const cleanTitle = sanitizeText(title, 120);
  const cleanBody = sanitizeText(body, 600);
  if (cleanTitle.length < 4) return jsonProblem(400, "Title too short");
  if (cleanBody.length < 10) return jsonProblem(400, "Body too short");
  const validKind = kind === "info" || kind === "success" || kind === "warning" ? kind : "info";
  const cta =
    typeof ctaLabel === "string" && typeof ctaHref === "string" && ctaLabel.length > 0 && ctaHref.startsWith("/")
      ? { label: sanitizeText(ctaLabel, 40), href: ctaHref.slice(0, 200) }
      : undefined;
  const announcement = addAnnouncement({ title: cleanTitle, body: cleanBody, kind: validKind, cta });
  return NextResponse.json({ announcement }, { status: 201 });
}

export async function PATCH(req: Request) {
  const parsed = await readJsonBody(req);
  if (!parsed.ok) return parsed.response;
  const { id, active } = parsed.body;
  if (!isId(id)) return jsonProblem(400, "Invalid announcement id");
  if (typeof active !== "boolean") return jsonProblem(400, "active must be a boolean");
  const announcement = setAnnouncementActive(id, active);
  if (!announcement) return jsonProblem(404, "Announcement not found");
  return NextResponse.json({ announcement });
}
