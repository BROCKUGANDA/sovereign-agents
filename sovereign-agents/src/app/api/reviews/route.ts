import { NextResponse } from "next/server";
import { addReview, getReviews, markReviewHelpful } from "@/lib/db";
import { isId, isRating, jsonProblem, readJsonBody, sanitizeText } from "@/lib/security";

export const dynamic = "force-dynamic";

/** Agent reviews with ratings — GET ?agentId=, POST create, PATCH helpful vote. */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const agentId = searchParams.get("agentId") ?? undefined;
  const reviews = getReviews(agentId);
  const avg = reviews.length ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length : 0;
  return NextResponse.json({
    reviews,
    summary: { count: reviews.length, avgRating: Math.round(avg * 10) / 10 },
  });
}

export async function POST(req: Request) {
  const parsed = await readJsonBody(req);
  if (!parsed.ok) return parsed.response;
  const { agentId, author, rating, title, body } = parsed.body;
  if (!isId(agentId)) return jsonProblem(400, "Invalid agent id");
  if (!isRating(rating)) return jsonProblem(400, "Rating must be an integer 1-5");
  const cleanTitle = sanitizeText(title, 120);
  const cleanBody = sanitizeText(body, 2000);
  if (cleanBody.length < 10) return jsonProblem(400, "Review body too short", "Write at least 10 characters");
  const review = addReview({
    agentId,
    author: sanitizeText(author, 40) || "anonymous",
    rating,
    title: cleanTitle || "Review",
    body: cleanBody,
  });
  return NextResponse.json({ review }, { status: 201 });
}

export async function PATCH(req: Request) {
  const parsed = await readJsonBody(req);
  if (!parsed.ok) return parsed.response;
  const { id } = parsed.body;
  if (!isId(id)) return jsonProblem(400, "Invalid review id");
  const review = markReviewHelpful(id);
  if (!review) return jsonProblem(404, "Review not found");
  return NextResponse.json({ review });
}
