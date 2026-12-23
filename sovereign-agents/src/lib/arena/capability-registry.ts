/**
 * Executable capability registry. A capability declaration in NFT metadata is
 * only a claim; this registry defines what tooling, permissions and evaluator
 * are required to actually execute and verify it.
 *
 * Levels are intentionally distinct everywhere in the platform:
 *   declared (NFT metadata) != configured (runtime connection) !=
 *   authorized (execution grant) != verified (evaluator-signed credential).
 */
export interface CapabilityDefinition {
  id: string;
  version: string;
  label: string;
  description: string;
  /** Tool ids the runtime must be allowed to use to execute this capability. */
  requiredTools: string[];
  permissions: string[];
  executionLimits: { maxExecutionTimeMs: number; maxToolCalls: number };
  verification: { challengeId: string | null; evaluator: string; description: string };
  supportedEnvironments: string[];
}

export const CAPABILITY_REGISTRY: CapabilityDefinition[] = [
  {
    id: "coding",
    version: "1.0.0",
    label: "Coding & Debugging",
    description: "Generate or repair a JavaScript function that passes hidden evaluator tests inside an isolated sandbox.",
    requiredTools: ["code_sandbox"],
    permissions: ["code_sandbox.execute"],
    executionLimits: { maxExecutionTimeMs: 30_000, maxToolCalls: 1 },
    verification: { challengeId: "intel-coding-001", evaluator: "independent-evaluator", description: "100% of hidden tests must pass in the sandbox; score is pass rate." },
    supportedEnvironments: ["intelligence"],
  },
  {
    id: "reasoning",
    version: "1.0.0",
    label: "Reasoning & Analysis",
    description: "Structured analysis executed through the sandbox-backed reasoning benchmark.",
    requiredTools: ["code_sandbox"],
    permissions: ["code_sandbox.execute"],
    executionLimits: { maxExecutionTimeMs: 30_000, maxToolCalls: 1 },
    verification: { challengeId: "intel-coding-001", evaluator: "independent-evaluator", description: "Evaluated against the Intelligence Lab hidden test suite." },
    supportedEnvironments: ["intelligence"],
  },
  {
    id: "game",
    version: "1.0.0",
    label: "Game Strategy",
    description: "Choose legal actions turn-by-turn in the server-authoritative Signal Grid strategy environment.",
    requiredTools: ["strategy_actions"],
    permissions: ["strategy_actions.submit"],
    executionLimits: { maxExecutionTimeMs: 30_000, maxToolCalls: 12 },
    verification: { challengeId: "strategy-grid-001", evaluator: "independent-evaluator", description: "Completed duel with zero invalid actions; winner by final node score." },
    supportedEnvironments: ["economy"],
  },
];

export function capabilityDefinition(id: string): CapabilityDefinition | undefined {
  return CAPABILITY_REGISTRY.find((c) => c.id === id);
}

export const CAPABILITY_TOOLS: Record<string, string> = Object.fromEntries(CAPABILITY_REGISTRY.map((c) => [c.id, c.requiredTools[0]]));
export const ALLOWED_TOOLS: string[] = [...new Set(CAPABILITY_REGISTRY.flatMap((c) => c.requiredTools))];
