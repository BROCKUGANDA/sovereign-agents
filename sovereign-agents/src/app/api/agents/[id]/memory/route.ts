import { addAudit, getAgentMemory, getAgentById, setAgentMemory } from "@/lib/db";
import { cleanString, getSession, jsonProblem, ok, parseBody } from "@/lib/api-utils";
import { sanitizeText } from "@/lib/security";

export const dynamic = "force-dynamic";

const MAX_ENTRIES = 100;
const MAX_CONTENT = 2000;
const MAX_LABEL = 60;

function sanitizeEntries(input: unknown) {
  if (!Array.isArray(input)) return undefined;
  if (input.length > MAX_ENTRIES) return undefined;
  const out: { id: string; label: string; content: string; pinned: boolean }[] = [];
  for (const item of input) {
    if (!item || typeof item !== "object") return undefined;
    const e = item as Record<string, unknown>;
    if (typeof e.id !== "string" || typeof e.label !== "string" || typeof e.content !== "string" || typeof e.pinned !== "boolean") {
      return undefined;
    }
    const id = cleanString(e.id, 64);
    const label = cleanString(e.label, MAX_LABEL);
    const content = sanitizeText(e.content, MAX_CONTENT);
    if (!id || !label) return undefined;
    out.push({ id, label, content, pinned: e.pinned });
  }
  return out;
}

/** Persistent agent memory core — GET / PUT (owner only for writes). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const agent = getAgentById(id);
  if (!agent) return jsonProblem(404, "Agent not found");
  return ok({ entries: getAgentMemory(agent.id), persisted: true });
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const agent = getAgentById(id);
  if (!agent) return jsonProblem(404, "Agent not found");
  const session = getSession(req);
  if (!session) return jsonProblem(401, "Wallet required", "Connect a wallet to edit agent memory");
  if (agent.owner.toLowerCase() !== session.address.toLowerCase()) {
    return jsonProblem(403, "Not the owner", "Only the current owner may edit this agent's memory");
  }
  const parsed = await parseBody(req, 256 * 1024);
  if (!parsed.ok) return parsed.response;
  const entries = sanitizeEntries(parsed.body.entries);
  if (entries === undefined) return jsonProblem(400, "Invalid memory entries", `Up to ${MAX_ENTRIES} entries of { id, label, content, pinned }`);
  setAgentMemory(agent.id, entries);
  addAudit({ actor: session.address, action: "Agent memory updated", target: `${agent.name} (${entries.length} entries)`, category: "contracts", severity: "info" });
  return ok({ entries, persisted: true });
}
