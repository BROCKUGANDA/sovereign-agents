import { addAudit, getAgentById, getPermissions, setPermissions } from "@/lib/db";
import { cleanString, getSession, jsonProblem, ok, parseBody } from "@/lib/api-utils";
import { isAddress } from "@/lib/security";
import type { AgentExecutionPolicy, AgentOperator } from "@/lib/types";
import { abiOf, contractAddress, decodeFirstEvent, isDeployed, verifyReceipt } from "@/lib/chain/server";

export const dynamic = "force-dynamic";

const SCOPES = ["Run", "Speak", "Transact", "Deploy"];
const TTL_CHOICES = ["1h", "12h", "24h", "7d"];

async function requireOwner(req: Request, agentId: string) {
  const agent = getAgentById(agentId);
  if (!agent) return { ok: false as const, response: jsonProblem(404, "Agent not found") };
  const session = getSession(req);
  if (!session) return { ok: false as const, response: jsonProblem(401, "Wallet required", "Connect a wallet to manage permissions") };
  if (agent.owner.toLowerCase() !== session.address.toLowerCase()) {
    return { ok: false as const, response: jsonProblem(403, "Not the owner", "Only the current owner may manage operator permissions") };
  }
  return { ok: true as const, agent, session };
}

/** Operator delegation + execution policy for one agent. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const agent = getAgentById(id);
  if (!agent) return jsonProblem(404, "Agent not found");
  return ok({ permissions: getPermissions(agent.id) });
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const gate = await requireOwner(req, id);
  if (!gate.ok) return gate.response;
  const parsed = await parseBody(req);
  if (!parsed.ok) return parsed.response;
  const { address, role, scopes, budgetCallsPerDay } = parsed.body;
  if (!isAddress(address)) return jsonProblem(400, "Invalid operator address", "Expected a 0x address");
  if (!Array.isArray(scopes) || scopes.length === 0 || !scopes.every((s) => typeof s === "string" && SCOPES.includes(s))) {
    return jsonProblem(400, "Invalid scopes", `Scopes must be a subset of: ${SCOPES.join(", ")}`);
  }
  if (typeof budgetCallsPerDay !== "number" || !Number.isInteger(budgetCallsPerDay) || budgetCallsPerDay < 1 || budgetCallsPerDay > 100_000) {
    return jsonProblem(400, "Invalid budget", "budgetCallsPerDay must be a whole number between 1 and 100000");
  }
  const perms = getPermissions(gate.agent.id);
  if (perms.operators.some((o) => o.address.toLowerCase() === address.toLowerCase())) {
    return jsonProblem(409, "Operator already granted", "Revoke the existing grant before re-issuing");
  }
  const txHash = typeof parsed.body.txHash === "string" ? parsed.body.txHash.trim() : "";
  if (gate.agent.tokenId && isDeployed()) {
    if (!/^0x[a-fA-F0-9]{64}$/.test(txHash)) {
      return jsonProblem(400, "On-chain delegation required", "Broadcast AgentDelegationRegistry.delegate for this operator, then send its txHash");
    }
    try {
      const receipt = await verifyReceipt(txHash, { from: gate.session.address, to: contractAddress("delegation") });
      const ev = decodeFirstEvent<{ tokenId: bigint; operator: string }>(receipt.logs, contractAddress("delegation"), abiOf("AgentDelegationRegistry"), "Delegated");
      if (!ev || String(ev.args.tokenId) !== String(gate.agent.tokenId) || ev.args.operator.toLowerCase() !== address.toLowerCase()) {
        return jsonProblem(400, "Delegation event mismatch", "The transaction did not delegate this operator for this agent");
      }
    } catch (e) {
      return jsonProblem(400, "Delegation not verified", e instanceof Error ? e.message : "Receipt verification failed");
    }
  }
  const operator: AgentOperator = {
    address,
    role: cleanString(role, 120) || "Operator — custom grant",
    scopes: [...new Set(scopes as string[])],
    budgetCallsPerDay,
    status: "active",
    grantedAt: new Date().toISOString(),
  };
  const next = setPermissions(gate.agent.id, { ...perms, operators: [...perms.operators, operator] });
  addAudit({
    actor: gate.session.address,
    action: "Operator granted",
    target: `${gate.agent.name} → ${address.slice(0, 10)}… (${operator.scopes.join(", ")})`,
    category: "security",
    severity: "warn",
  });
  return ok({ permissions: next }, 201);
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const gate = await requireOwner(req, id);
  if (!gate.ok) return gate.response;
  const parsed = await parseBody(req);
  if (!parsed.ok) return parsed.response;
  const body = parsed.body;
  const perms = getPermissions(gate.agent.id);

  if (body.policy !== undefined) {
    const p = body.policy;
    if (!p || typeof p !== "object" || Array.isArray(p)) return jsonProblem(400, "Invalid policy");
    const raw = p as Record<string, unknown>;
    if (typeof raw.confirmTransfers !== "boolean" || typeof raw.allowExternalApis !== "boolean") {
      return jsonProblem(400, "Invalid policy", "confirmTransfers and allowExternalApis must be booleans");
    }
    if (typeof raw.rateLimit !== "number" || !Number.isFinite(raw.rateLimit) || raw.rateLimit < 5 || raw.rateLimit > 600) {
      return jsonProblem(400, "Invalid rate limit", "rateLimit must be between 5 and 600");
    }
    if (typeof raw.sessionTtl !== "string" || !TTL_CHOICES.includes(raw.sessionTtl)) {
      return jsonProblem(400, "Invalid session TTL", `sessionTtl must be one of: ${TTL_CHOICES.join(", ")}`);
    }
    const policy: AgentExecutionPolicy = {
      confirmTransfers: raw.confirmTransfers,
      allowExternalApis: raw.allowExternalApis,
      rateLimit: Math.round(raw.rateLimit),
      sessionTtl: raw.sessionTtl,
    };
    const next = setPermissions(gate.agent.id, { ...perms, policy });
    addAudit({ actor: gate.session.address, action: "Execution policy updated", target: gate.agent.name, category: "security", severity: "info" });
    return ok({ permissions: next });
  }

  if (body.action === "revoke") {
    const operatorAddress = body.address;
    if (!isAddress(operatorAddress)) return jsonProblem(400, "Invalid operator address");
    const lower = operatorAddress.toLowerCase();
    if (!perms.operators.some((o) => o.address.toLowerCase() === lower)) {
      return jsonProblem(404, "Operator not found");
    }
    const next = setPermissions(gate.agent.id, {
      ...perms,
      operators: perms.operators.filter((o) => o.address.toLowerCase() !== lower),
    });
    addAudit({
      actor: gate.session.address,
      action: "Operator revoked",
      target: `${gate.agent.name} → ${operatorAddress.slice(0, 10)}…`,
      category: "security",
      severity: "warn",
    });
    return ok({ permissions: next });
  }

  return jsonProblem(400, "Unknown action", "Send { policy } or { action: 'revoke', address }");
}
