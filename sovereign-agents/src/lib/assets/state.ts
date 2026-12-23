/**
 * Latest processed 3D asset per agent (optimized / thumbnail / manifest CIDs).
 * Persisted in the application database (`db.agentAssets`) so the CID pointers
 * survive restarts and are available to the deployment adapters.
 */
import { db, persist } from "@/lib/db";

export interface AgentAssetState {
  optimizedCid?: string;
  thumbnailCid?: string;
  manifestCid?: string;
}

export function getAgentAssetState(agentId: string): AgentAssetState {
  return db.agentAssets?.[agentId] ?? {};
}

export function setAgentAssetState(agentId: string, state: AgentAssetState): AgentAssetState {
  const merged: AgentAssetState = { ...(db.agentAssets?.[agentId] ?? {}), ...state };
  db.agentAssets = { ...(db.agentAssets ?? {}), [agentId]: merged };
  persist();
  return merged;
}
