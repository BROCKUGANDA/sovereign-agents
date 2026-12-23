/**
 * In-memory record of the latest processed 3D asset per agent
 * (optimized / thumbnail / manifest CIDs).
 */
export interface AgentAssetState {
  optimizedCid?: string;
  thumbnailCid?: string;
  manifestCid?: string;
}

const g = globalThis as unknown as { __SA_AGENT_ASSETS__?: Map<string, AgentAssetState> };
const states: Map<string, AgentAssetState> = (g.__SA_AGENT_ASSETS__ ??= new Map());

export function getAgentAssetState(agentId: string): AgentAssetState {
  return states.get(agentId) ?? {};
}

export function setAgentAssetState(agentId: string, state: AgentAssetState): AgentAssetState {
  const merged: AgentAssetState = { ...(states.get(agentId) ?? {}), ...state };
  states.set(agentId, merged);
  return merged;
}
