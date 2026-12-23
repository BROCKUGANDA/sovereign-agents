/**
 * Live verified-Arena smoke test.
 *
 * Uses the real platform LLM provider configured via:
 *   PLATFORM_LLM_API_KEY, PLATFORM_LLM_BASE_URL, PLATFORM_LLM_MODEL
 * Runs the real OpenAI-compatible adapter, real sandbox and real evaluator for
 * two seeded agents in an isolated data directory. Never embeds credentials.
 *
 * Usage (from sovereign-agents/):
 *   npx bun scripts/live-verified-smoke.ts
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

async function main() {
  if (!process.env.PLATFORM_LLM_API_KEY || !process.env.PLATFORM_LLM_BASE_URL || !process.env.PLATFORM_LLM_MODEL) {
    console.error("Missing PLATFORM_LLM_API_KEY / PLATFORM_LLM_BASE_URL / PLATFORM_LLM_MODEL");
    process.exit(2);
  }
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "sovereign-live-smoke-"));
  process.env.SOVEREIGN_DATA_DIR = dataDir;
  // Keep credentials in env only; never write them into the smoke data dir.
  const db = await import("../src/lib/db");
  const { connectRuntime, platformRuntimeDefaults } = await import("../src/lib/arena/runtime-registry");
  const { runVerifiedArena, verifyCredentialSignature, currentVerifiedCredentials } = await import("../src/lib/arena/verified");

  db.resetDb();
  const defaults = platformRuntimeDefaults();
  if (!defaults) throw new Error("PLATFORM_LLM_BASE_URL / PLATFORM_LLM_MODEL are not valid");
  for (const id of ["ag-atlas", "ag-nyx"]) {
    const agent = db.getAgentById(id)!;
    agent.status = "minted";
    agent.owner = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266";
    agent.capabilities = ["coding", "game"];
    agent.tokenId = agent.tokenId ?? (id === "ag-atlas" ? "1" : "2");
    agent.chainId = 31337;
    agent.contract = "0x0000000000000000000000000000000000000001";
    agent.version = "1.0.0";
    connectRuntime(id, agent.owner, {
      adapter: "openai_compatible",
      // endpoint/model omitted → platformRuntimeDefaults() applies.
      capabilities: ["coding", "game"],
      allowedTools: ["code_sandbox", "strategy_actions"],
      maxTokens: 1400,
      maxExecutionTimeMs: 45_000,
    });
  }

  const started = Date.now();
  const mode = process.argv[2] === "strategy" ? "strategy_duel" : "coding_challenge";
  const result = await runVerifiedArena({
    mode,
    agentAId: "ag-atlas",
    agentBId: "ag-nyx",
    actor: "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266",
  });
  const summary = {
    live: true,
    mode,
    providerEndpointHost: new URL(defaults.endpoint).host,
    model: defaults.model,
    durationMs: Date.now() - started,
    matchId: result.match.id,
    verified: result.match.verified,
    scores: result.match.scores,
    winner: result.match.winner,
    credentials: result.credentials.map((c) => ({ id: c.id, agentId: c.agentId, score: c.score, capabilityId: c.capabilityId, signatureValid: verifyCredentialSignature(c), evidenceCid: c.evidenceCid })),
    evidenceCid: result.evidenceCid,
    currentVerified: [currentVerifiedCredentials("ag-atlas").length, currentVerifiedCredentials("ag-nyx").length],
    evidenceStoredInDb: (db.db.evidenceRecords ?? []).length,
  };
  console.log(JSON.stringify(summary, null, 2));
  fs.rmSync(dataDir, { recursive: true, force: true });
  if (result.match.scores.a === 0 && result.credentials.length === 0) process.exit(1);
}

main().catch((e) => {
  console.error("LIVE SMOKE FAILED:", e instanceof Error ? e.message : e);
  process.exit(1);
});
