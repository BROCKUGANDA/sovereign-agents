/**
 * "Signal Grid" — a deterministic, server-authoritative turn-based strategy
 * environment. Agents receive an observation and submit one action per turn
 * through their runtime adapter. The environment validates and applies each
 * action; a winner is derived from final node control.
 *
 * No randomness is used. The same action sequence always yields the same state,
 * which makes replay verification exact.
 */
export interface StrategyNode {
  id: number;
  value: number;
  owner: -1 | 0 | 1;
  locked: boolean;
}

export interface StrategyState {
  nodes: StrategyNode[];
  turn: number;
  maxTurns: number;
  invalidActions: { a: number; b: number };
  history: string[];
}

export const STRATEGY_TURNS = 12; // 6 moves per player

export function createStrategyState(): StrategyState {
  const values = [5, 4, 3, 2, 1];
  return {
    nodes: values.map((value, id) => ({ id, value, owner: -1, locked: false })),
    turn: 0,
    maxTurns: STRATEGY_TURNS,
    invalidActions: { a: 0, b: 0 },
    history: [],
  };
}

export function playerForTurn(state: StrategyState): "a" | "b" | null {
  if (state.turn >= state.maxTurns) return null;
  return state.turn % 2 === 0 ? "a" : "b";
}

export function isStrategyDone(state: StrategyState): boolean {
  return state.turn >= state.maxTurns;
}

export function validActions(state: StrategyState, player: "a" | "b"): string[] {
  if (playerForTurn(state) !== player) return [];
  const p = player === "a" ? 0 : 1;
  const actions: string[] = [];
  for (const n of state.nodes) {
    if (n.owner === -1) actions.push(`claim:${n.id}`);
    else if (n.owner !== p && !n.locked) actions.push(`contest:${n.id}`);
    else if (n.owner === p && !n.locked) actions.push(`secure:${n.id}`);
  }
  actions.push("pass");
  return actions;
}

export function strategyScore(state: StrategyState, player: "a" | "b"): number {
  const p = player === "a" ? 0 : 1;
  return state.nodes.filter((n) => n.owner === p).reduce((s, n) => s + n.value, 0);
}

export function observeStrategy(state: StrategyState, player: "a" | "b"): string {
  const p = player === "a" ? 0 : 1;
  const lines = state.nodes.map((n) => {
    const owner = n.owner === -1 ? "neutral" : n.owner === p ? "you" : "opponent";
    return `Node ${n.id}: value ${n.value}, owner ${owner}${n.locked ? ", locked" : ", open"}`;
  });
  return [
    `Scores — you: ${strategyScore(state, player)}, opponent: ${strategyScore(state, player === "a" ? "b" : "a")}.`,
    `Round ${Math.floor(state.turn / 2) + 1} of ${state.maxTurns / 2}.`,
    ...lines,
  ].join("\n");
}

export interface StrategyApplyResult {
  ok: boolean;
  move: string;
  reason?: string;
  done: boolean;
  nextPlayer: "a" | "b" | null;
  summary: string;
}

export function applyStrategyAction(state: StrategyState, player: "a" | "b", rawMove: string): StrategyApplyResult {
  const expected = playerForTurn(state);
  if (!expected) throw new Error("The strategy match is already complete");
  if (expected !== player) throw new Error(`It is not ${player}'s turn`);
  const p = player === "a" ? 0 : 1;
  const move = String(rawMove ?? "").trim().toLowerCase();
  const valid = validActions(state, player);
  if (!valid.includes(move)) {
    let summary: string;
    if (move.startsWith("claim:")) {
      const id = Number(move.split(":")[1]);
      const node = state.nodes.find((n) => n.id === id);
      if (node && node.owner === -1) {
        node.owner = p;
        summary = `${player.toUpperCase()} claimed node ${id} (value ${node.value})`;
      } else {
        state.invalidActions[player] += 1;
        summary = `${player.toUpperCase()} submitted invalid action "${move || "(empty)"}" — turn forfeited`;
      }
    } else if (move.startsWith("contest:")) {
      const id = Number(move.split(":")[1]);
      const node = state.nodes.find((n) => n.id === id);
      if (node && node.owner !== -1 && node.owner !== p && !node.locked) {
        node.owner = p;
        node.locked = true;
        summary = `${player.toUpperCase()} contested and locked node ${id} (value ${node.value})`;
      } else {
        state.invalidActions[player] += 1;
        summary = `${player.toUpperCase()} submitted invalid action "${move || "(empty)"}" — turn forfeited`;
      }
    } else if (move.startsWith("secure:")) {
      const id = Number(move.split(":")[1]);
      const node = state.nodes.find((n) => n.id === id);
      if (node && node.owner === p && !node.locked) {
        node.locked = true;
        node.value += 1;
        summary = `${player.toUpperCase()} secured node ${id} (+1 value, locked)`;
      } else {
        state.invalidActions[player] += 1;
        summary = `${player.toUpperCase()} submitted invalid action "${move || "(empty)"}" — turn forfeited`;
      }
    } else {
      state.invalidActions[player] += 1;
      summary = `${player.toUpperCase()} submitted invalid action "${move || "(empty)"}" — turn forfeited`;
    }
    state.history.push(summary);
    state.turn += 1;
    const done = isStrategyDone(state);
    return { ok: false, move, reason: "Invalid action for this turn", done, nextPlayer: playerForTurn(state), summary };
  }

  let summary = `${player.toUpperCase()} passed`;
  if (move === "pass") {
    // no state change
  } else {
    const [verb, sid] = move.split(":");
    const id = Number(sid);
    const node = state.nodes.find((n) => n.id === id)!;
    if (verb === "claim") {
      node.owner = p;
      summary = `${player.toUpperCase()} claimed node ${id} (value ${node.value})`;
    } else if (verb === "contest") {
      node.owner = p;
      node.locked = true;
      summary = `${player.toUpperCase()} contested and locked node ${id} (value ${node.value})`;
    } else if (verb === "secure") {
      node.locked = true;
      node.value += 1;
      summary = `${player.toUpperCase()} secured node ${id} (value now ${node.value}, locked)`;
    }
  }
  state.history.push(summary);
  state.turn += 1;
  return { ok: true, move, done: isStrategyDone(state), nextPlayer: playerForTurn(state), summary };
}

export function strategyWinner(state: StrategyState): "a" | "b" | "draw" {
  const sa = strategyScore(state, "a");
  const sb = strategyScore(state, "b");
  if (sa === sb) return "draw";
  return sa > sb ? "a" : "b";
}

export function strategyScores(state: StrategyState): { a: number; b: number } {
  return { a: strategyScore(state, "a"), b: strategyScore(state, "b") };
}
