import { NextResponse } from "next/server";
import { db, getLicenses, getAgentById, issueLicense } from "@/lib/db";
import { cleanString, jsonProblem, ok, parseBody, requireAddress, getSession } from "@/lib/api-utils";
import { LICENSE_TYPE_IDS } from "@/lib/catalog";
import type { LicenseType } from "@/lib/types";
import { getAddress } from "viem";
import { abiOf, contractAddress, decodeFirstEvent, isDeployed, verifyReceipt } from "@/lib/chain/server";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const owner = searchParams.get("owner");
  let licenses = getLicenses();
  if (owner) {
    const lower = owner.toLowerCase();
    const ids = new Set(db.agents.filter((a) => a.owner.toLowerCase() === lower).map((a) => a.id));
    licenses = licenses.filter((l) => ids.has(l.agentId) || l.licensee.toLowerCase() === lower);
  }
  return ok({ licenses });
}

export async function POST(req: Request) {
  const parsed = await parseBody(req);
  if (!parsed.ok) return parsed.response;
  const body = parsed.body;
  const { agentId, licensee, type, scope, revenueEth } = body;

  const session = getSession(req);
  if (!session) return jsonProblem(401, "Wallet required", "Connect the wallet that owns the agent");
  if (typeof agentId !== "string" || !agentId) return jsonProblem(400, "agentId required");
  const addr = requireAddress(licensee);
  if (!addr.ok) return addr.response;
  if (typeof type !== "string" || !(LICENSE_TYPE_IDS as string[]).includes(type)) {
    return jsonProblem(400, "Invalid license type", `type must be one of: ${LICENSE_TYPE_IDS.join(", ")}`);
  }
  let revenue: number | undefined;
  if (revenueEth !== undefined && revenueEth !== null && revenueEth !== "") {
    const n = typeof revenueEth === "number" ? revenueEth : Number(revenueEth);
    if (!Number.isFinite(n) || n < 0 || n > 100_000) return jsonProblem(400, "Invalid revenue", "revenueEth must be between 0 and 100000");
    revenue = n;
  }

  const agent = getAgentById(agentId);
  if (!agent) return jsonProblem(404, "Agent not found");
  if (agent.owner.toLowerCase() !== session.address.toLowerCase()) {
    return jsonProblem(403, "Not the owner", "Only the owner can issue licenses for this agent");
  }
  const cleanScope = cleanString(scope, 300);
  if (cleanScope.length > 300) return jsonProblem(400, "Scope too long");

  const txHash = typeof body.txHash === "string" ? body.txHash.trim() : "";
  if (agent.tokenId && isDeployed()) {
    // Minted agents settle licenses through AgentLicenseRegistry on-chain.
    if (!/^0x[a-fA-F0-9]{64}$/.test(txHash)) {
      return jsonProblem(400, "On-chain license required", "Broadcast AgentLicenseRegistry.issueLicense for this agent, then send its txHash");
    }
    try {
      const receipt = await verifyReceipt(txHash, { from: session.address, to: contractAddress("license") });
      const ev = decodeFirstEvent<{ tokenId: bigint; licensee: string; licenseType: number }>(
        receipt.logs,
        contractAddress("license"),
        abiOf("AgentLicenseRegistry"),
        "LicenseIssued"
      );
      const typeOrder = ["personal", "commercial", "game", "metaverse", "media", "developer", "exclusive"];
      if (
        !ev ||
        String(ev.args.tokenId) !== String(agent.tokenId) ||
        getAddress(ev.args.licensee as string).toLowerCase() !== addr.address.toLowerCase() ||
        typeOrder[Number(ev.args.licenseType)] !== type
      ) {
        return jsonProblem(400, "License event mismatch", "The transaction did not issue this license for this agent and licensee");
      }
    } catch (e) {
      return jsonProblem(400, "License transaction not verified", e instanceof Error ? e.message : "Receipt verification failed");
    }
  }

  const license = issueLicense({ agentId, licensee: addr.address, type: type as LicenseType, scope: cleanScope, revenueEth: revenue });
  if (!license) return jsonProblem(400, "License issuance failed");
  return NextResponse.json({ license }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
