import { NextResponse } from "next/server";
import { addAudit, db } from "@/lib/db";
import { jsonProblem, parseBody, requireAdmin } from "@/lib/api-utils";
import { abiOf, contractAddress, decodeFirstEvent, isDeployed, verifyReceipt } from "@/lib/chain/server";

export const dynamic = "force-dynamic";

/**
 * Confirm an on-chain `AgentIdentityNFT.setMintingPaused(paused)` transaction.
 * Admin-only; the receipt is read from the chain and the `MintingPausedSet`
 * event is decoded before updating the platform record.
 */
export async function POST(req: Request) {
  const gate = requireAdmin(req, "admin");
  if (!gate.ok) return gate.response;
  const parsed = await parseBody(req);
  if (!parsed.ok) return parsed.response;
  const { paused, hash } = parsed.body;
  if (typeof paused !== "boolean") return jsonProblem(400, "Invalid paused", "paused must be a boolean");
  if (!isDeployed()) return jsonProblem(503, "Chain not deployed");
  if (typeof hash !== "string" || !/^0x[a-fA-F0-9]{64}$/.test(hash)) {
    return jsonProblem(400, "Invalid transaction hash");
  }
  let receipt;
  try {
    receipt = await verifyReceipt(hash, { from: gate.address, to: contractAddress("identity") });
  } catch (e) {
    return jsonProblem(400, "Pause transaction not verified", e instanceof Error ? e.message : "Receipt verification failed");
  }
  const ev = decodeFirstEvent<{ paused: boolean }>(
    receipt.logs,
    contractAddress("identity"),
    abiOf("AgentIdentityNFT"),
    "MintingPausedSet"
  );
  if (!ev || Boolean(ev.args.paused) !== paused) {
    return jsonProblem(400, "Event mismatch", "The transaction did not set the requested minting pause state");
  }
  db.mintingPaused = paused;
  addAudit({
    actor: gate.address,
    action: paused ? "Minting paused on-chain" : "Minting resumed on-chain",
    target: `AgentIdentityNFT · tx ${hash.slice(0, 12)}…`,
    category: "contracts",
    severity: "warn",
  });
  return NextResponse.json(
    { mintingPaused: db.mintingPaused, txHash: hash },
    { headers: { "Cache-Control": "no-store" } }
  );
}
