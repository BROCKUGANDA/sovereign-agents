import { NextResponse } from "next/server";
import { addQuestion, answerQuestion, getQuestions } from "@/lib/db";
import { isId, jsonProblem, readJsonBody, sanitizeText } from "@/lib/security";

export const dynamic = "force-dynamic";

/** Agent Q&A — GET ?agentId=&answered=, POST ask, PATCH answer. */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const agentId = searchParams.get("agentId") ?? undefined;
  const answered = searchParams.get("answered");
  const questions = getQuestions(
    agentId,
    answered === null || answered === undefined ? undefined : answered === "true"
  );
  return NextResponse.json({ questions });
}

export async function POST(req: Request) {
  const parsed = await readJsonBody(req);
  if (!parsed.ok) return parsed.response;
  const { agentId, author, body } = parsed.body;
  if (!isId(agentId)) return jsonProblem(400, "Invalid agent id");
  const cleanBody = sanitizeText(body, 500);
  if (cleanBody.length < 10) return jsonProblem(400, "Question too short", "Write at least 10 characters");
  const question = addQuestion({
    agentId,
    author: sanitizeText(author, 40) || "anonymous",
    body: cleanBody,
  });
  return NextResponse.json({ question }, { status: 201 });
}

export async function PATCH(req: Request) {
  const parsed = await readJsonBody(req);
  if (!parsed.ok) return parsed.response;
  const { id, answer } = parsed.body;
  if (!isId(id)) return jsonProblem(400, "Invalid question id");
  const cleanAnswer = sanitizeText(answer, 2000);
  if (cleanAnswer.length < 5) return jsonProblem(400, "Answer too short");
  const question = answerQuestion(id, cleanAnswer);
  if (!question) return jsonProblem(404, "Question not found");
  return NextResponse.json({ question });
}
