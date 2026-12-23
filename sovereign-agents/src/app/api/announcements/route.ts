import { NextResponse } from "next/server";
import { addAnnouncement, addAudit, getAnnouncements, setAnnouncementActive } from "@/lib/db";
import { cleanString, jsonProblem, ok, parseBody, requireAdmin } from "@/lib/api-utils";
import { isId } from "@/lib/security";

export const dynamic = "force-dynamic";

/** Platform announcements — GET ?all=1, POST create (admin), PATCH toggle active (admin). */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const all = searchParams.get("all") === "1";
  return ok({ announcements: getAnnouncements(!all) });
}

export async function POST(req: Request) {
  const gate = requireAdmin(req);
  if (!gate.ok) return gate.response;
  const parsed = await parseBody(req);
  if (!parsed.ok) return parsed.response;
  const { title, body, kind, ctaLabel, ctaHref } = parsed.body;
  const cleanTitle = cleanString(title, 120);
  const cleanBody = cleanString(body, 600);
  if (cleanTitle.length < 4) return jsonProblem(400, "Title too short", "Title must be at least 4 characters");
  if (cleanBody.length < 10) return jsonProblem(400, "Body too short", "Body must be at least 10 characters");
  const validKind = kind === "info" || kind === "success" || kind === "warning" ? kind : "info";
  // CTA hrefs must be same-origin absolute paths; protocol-relative URLs are rejected.
  const href = typeof ctaHref === "string" ? ctaHref.trim() : "";
  const ctaLabelClean = typeof ctaLabel === "string" ? cleanString(ctaLabel, 40) : "";
  const cta =
    ctaLabelClean.length > 0 && /^\/(?!\/)[A-Za-z0-9\-._~/?=&%#]*$/.test(href)
      ? { label: ctaLabelClean, href: href.slice(0, 200) }
      : undefined;
  if ((ctaLabelClean.length > 0 || href.length > 0) && !cta) {
    return jsonProblem(400, "Invalid CTA", "ctaHref must be an internal path starting with a single /");
  }
  const announcement = addAnnouncement({ title: cleanTitle, body: cleanBody, kind: validKind, cta });
  addAudit({ actor: gate.address, action: "Announcement published", target: cleanTitle, category: "system", severity: "info" });
  return NextResponse.json({ announcement }, { status: 201, headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(req: Request) {
  const gate = requireAdmin(req);
  if (!gate.ok) return gate.response;
  const parsed = await parseBody(req);
  if (!parsed.ok) return parsed.response;
  const { id, active } = parsed.body;
  if (!isId(id)) return jsonProblem(400, "Invalid announcement id");
  if (typeof active !== "boolean") return jsonProblem(400, "active must be a boolean");
  const announcement = setAnnouncementActive(id, active);
  if (!announcement) return jsonProblem(404, "Announcement not found");
  addAudit({ actor: gate.address, action: active ? "Announcement activated" : "Announcement deactivated", target: announcement.title, category: "system", severity: "info" });
  return ok({ announcement });
}
