/**
 * Genesis VFX registry — client-safe, declarative presentation profiles.
 *
 * Every introduction is derived from a profile keyed by (tier, event), never
 * ad-hoc animations per agent. The same registry drives the WebGL stage, the
 * 2D CSS fallback, reduced-motion end states, audio profiles and playback
 * duration.
 */
import { GENESIS_TIERS, TIER_BY_ID, type GenesisTierId } from "@/lib/genesis";

export type IntroEvent = "genesis" | "preview" | "arena_entrance" | "victory" | "evolution" | "metaverse_arrival";

export type VfxEffect =
  | "particle_assembly"
  | "holographic_scan"
  | "light_activation"
  | "metallic_formation"
  | "orbital_rings"
  | "energy_pulse"
  | "gold_particle_streams"
  | "volumetric_light"
  | "dramatic_reveal"
  | "spatial_portal"
  | "multi_orbitals"
  | "cinematic_lighting"
  | "complex_manifestation"
  | "bespoke_environment"
  | "custom_camera_sequence"
  | "advanced_shader"
  | "victory_manifestation"
  | "evolution_transformation"
  | "world_manifestation";

export type PresentationMode = "webgl" | "2d" | "static";

export interface VfxProfile {
  id: string;
  tier: GenesisTierId;
  event: IntroEvent;
  label: string;
  durationMs: number;
  effects: VfxEffect[];
  camera: "hold" | "slow_orbit" | "orbit" | "push_in" | "sweep";
  quality: { desktop: "high" | "medium"; mobile: "low" | "medium" };
  audioProfile: { toneHz: number; harmonyHz: number; durationMs: number } | null;
  reducedMotion: { mode: "static"; summary: string; accentEffects: VfxEffect[] };
}

const TIER_RANK: Record<GenesisTierId, number> = { initiate: 1, ascendant: 2, elite: 3, sovereign: 4, transcendent: 5 };

const GENESIS_EFFECTS: Record<GenesisTierId, VfxEffect[]> = {
  initiate: ["particle_assembly", "holographic_scan", "light_activation"],
  ascendant: ["metallic_formation", "orbital_rings", "energy_pulse", "cinematic_lighting"],
  elite: ["gold_particle_streams", "metallic_formation", "volumetric_light", "dramatic_reveal"],
  sovereign: ["spatial_portal", "multi_orbitals", "cinematic_lighting", "complex_manifestation", "advanced_shader"],
  transcendent: ["bespoke_environment", "custom_camera_sequence", "advanced_shader", "complex_manifestation", "multi_orbitals", "dramatic_reveal"],
};

const CAMERA_BY_RANK: VfxProfile["camera"][] = ["hold", "slow_orbit", "orbit", "push_in", "sweep"];

export function tierRank(tier: GenesisTierId): number {
  return TIER_RANK[tier];
}

function genesisProfile(tier: GenesisTierId, event: IntroEvent): VfxProfile {
  const t = TIER_BY_ID[tier] ?? GENESIS_TIERS[0];
  const rank = TIER_RANK[t.id];
  const isGenesis = event === "genesis" || event === "preview";
  const duration = isGenesis ? t.revealMs : Math.round(t.revealMs * 0.6);
  return {
    id: `vfx.${t.id}.${event}`,
    tier: t.id,
    event,
    label: isGenesis ? `${t.name} Genesis` : event === "victory" ? `${t.name} Victory` : event === "evolution" ? `${t.name} Evolution` : event === "metaverse_arrival" ? `${t.name} World Arrival` : `${t.name} Arena Entrance`,
    durationMs: duration,
    effects: isGenesis ? GENESIS_EFFECTS[t.id] : event === "victory" ? ["victory_manifestation", "gold_particle_streams", "cinematic_lighting"] : event === "evolution" ? ["evolution_transformation", "energy_pulse", "advanced_shader"] : event === "metaverse_arrival" ? ["world_manifestation", "spatial_portal", "orbital_rings"] : ["light_activation", "energy_pulse", "particle_assembly"],
    camera: CAMERA_BY_RANK[rank - 1],
    quality: { desktop: rank >= 4 ? "high" : rank >= 2 ? "medium" : "high", mobile: rank >= 4 ? "low" : rank >= 2 ? "low" : "medium" },
    audioProfile: !isGenesis && event !== "victory" ? null : { toneHz: 196 + rank * 42, harmonyHz: 294 + rank * 64, durationMs: Math.min(2200, duration) },
    reducedMotion: {
      mode: "static",
      summary: `${t.name} ${event} — static tier emblem with ${GENESIS_EFFECTS[t.id].slice(0, 2).join(" and ")} rendered without motion.`,
      accentEffects: GENESIS_EFFECTS[t.id].slice(0, 2),
    },
  };
}

const PROFILE_CACHE = new Map<string, VfxProfile>();

export function getVfxProfile(tierId: string | undefined, event: IntroEvent = "genesis"): VfxProfile {
  const tier = (tierId && tierId in TIER_BY_ID ? tierId : "initiate") as GenesisTierId;
  const key = `${tier}:${event}`;
  const cached = PROFILE_CACHE.get(key);
  if (cached) return cached;
  const profile = genesisProfile(tier, event);
  PROFILE_CACHE.set(key, profile);
  return profile;
}

export function listVfxProfiles(): VfxProfile[] {
  const events: IntroEvent[] = ["genesis", "preview", "arena_entrance", "victory", "evolution", "metaverse_arrival"];
  const out: VfxProfile[] = [];
  for (const t of GENESIS_TIERS) for (const ev of events) out.push(getVfxProfile(t.id, ev));
  return out;
}

/**
 * Choose the highest-quality presentation the device and user settings allow.
 * - reduced motion → static end state (no animated WebGL)
 * - no WebGL support → 2D CSS stage
 * - mobile → lighter quality tier (and 2D for the heaviest tiers)
 */
export function resolvePresentation(input: {
  tierId: string | undefined;
  event?: IntroEvent;
  reducedMotion?: boolean;
  webglSupported?: boolean;
  isMobile?: boolean;
  saveData?: boolean;
}): { profile: VfxProfile; mode: PresentationMode; quality: "high" | "medium" | "low"; effects: VfxEffect[]; durationMs: number } {
  const profile = getVfxProfile(input.tierId, input.event ?? "genesis");
  if (input.reducedMotion) {
    return { profile, mode: "static", quality: "low", effects: profile.reducedMotion.accentEffects, durationMs: 0 };
  }
  if (!input.webglSupported) {
    return { profile, mode: "2d", quality: input.isMobile ? "low" : "medium", effects: profile.effects, durationMs: profile.durationMs };
  }
  if (input.isMobile && input.saveData) {
    return { profile, mode: "2d", quality: "low", effects: profile.effects, durationMs: profile.durationMs };
  }
  const quality = input.isMobile ? profile.quality.mobile : profile.quality.desktop;
  // Heaviest WebGL tiers fall back to the 2D stage on low-power mobile devices.
  if (input.isMobile && profile.tier === "transcendent") {
    return { profile, mode: "2d", quality: "low", effects: profile.effects, durationMs: profile.durationMs };
  }
  return { profile, mode: "webgl", quality, effects: profile.effects, durationMs: profile.durationMs };
}

/** Browser WebGL capability probe (safe on the server). */
export function detectWebGL(): boolean {
  if (typeof document === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    return !!(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

/** Event-driven introductions only accept server-verified trigger names. */
export const VERIFIED_INTRO_EVENTS: IntroEvent[] = ["genesis", "arena_entrance", "victory", "evolution", "metaverse_arrival"];
