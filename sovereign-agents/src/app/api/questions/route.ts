import { NextResponse } from "next/server";
import { addQuestion, answerQuestion, getAgentById, getQuestions } from "@/lib/db";
import { isId, jsonProblem, readJsonBody, sanitizeText } from "@/lib/security";
import { ok, getSession, isOwner } from "@/lib/api-utils";

export const dynamic = "force-dynamic";

const MAX_QUESTIONS_PER_AGENT = 200;

/** Agent Q&A — GET ?agentId=&answered=, POST ask, PATCH answer (agent owner only). */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const agentId = searchParams.get("agentId") ?? undefined;
  if (agentId !== undefined && !isId(agentId)) return jsonProblem(400, "Invalid agent id");
  const answered = searchParams.get("answered");
  const questions = getQuestions(
    agentId,
    answered === null || answered === undefined ? undefined : answered === "true"
  );
  return ok({ questions });
}

export async function POST(req: Request) {
  const parsed = await readJsonBody(req);
  if (!parsed.ok) return parsed.response;
  const { agentId, author, body } = parsed.body;
  if (!isId(agentId)) return jsonProblem(400, "Invalid agent id");
  const agent = getAgentById(agentId);
  if (!agent) return jsonProblem(404, "Agent not found");
  const cleanBody = sanitizeText(body, 500);
  if (cleanBody.length < 10) return jsonProblem(400, "Question too short", "Write at least 10 characters");
  if (getQuestions(agentId).length >= MAX_QUESTIONS_PER_AGENT) {
    return jsonProblem(429, "Question limit reached", "This agent has reached the maximum number of questions");
  }
  const session = getSession(req);
  const question = addQuestion({
    agentId,
    author: session?.address ?? (sanitizeText(author, 40) || "anonymous"),
    body: cleanBody,
  });
  return NextResponse.json({ question }, { status: 201, headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(req: Request) {
  const session = getSession(req);
  if (!session) return jsonProblem(401, "Wallet required", "Only the agent owner may answer questions");
  const parsed = await readJsonBody(req);
  if (!parsed.ok) return parsed.response;
  const { id, answer } = parsed.body;
  if (!isId(id)) return jsonProblem(400, "Invalid question id");
  const existing = getQuestions().find((q) => q.id === id);
  if (!existing) return jsonProblem(404, "Question not found");
  const agent = getAgentById(existing.agentId);
  if (!agent) return jsonProblem(404, "Agent not found");
  if (!isOwner(agent, session.address)) {
    return jsonProblem(403, "Not the owner", "Only the owner of the agent may answer questions about it");
  }
  const cleanAnswer = sanitizeText(answer, 2000);
  if (cleanAnswer.length < 5) return jsonProblem(400, "Answer too short");
  const question = answerQuestion(id, cleanAnswer, session.address);
  if (!question) return jsonProblem(404, "Question not found");
  return ok({ question });
}
