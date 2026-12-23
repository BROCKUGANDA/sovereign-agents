import { describe, expect, test } from "bun:test";
import { GENESIS_TIERS, identityGlyph, tierForRarity, tierForAgent } from "../../src/lib/genesis";
import { getVfxProfile, listVfxProfiles, resolvePresentation, tierRank, VERIFIED_INTRO_EVENTS } from "../../src/lib/genesis/vfx-registry";

describe("Genesis VFX registry", () => {
  test("every tier and intro event resolves to a cached, distinct profile", () => {
    const profiles = listVfxProfiles();
    expect(profiles.length).toBe(GENESIS_TIERS.length * 6);
    expect(new Set(profiles.map((p) => p.id)).size).toBe(profiles.length);
    for (const t of GENESIS_TIERS) {
      const p = getVfxProfile(t.id, "genesis");
      expect(p.id).toBe(`vfx.${t.id}.genesis`);
      expect(p.effects.length).toBeGreaterThan(0);
      expect(p.durationMs).toBeGreaterThan(0);
      expect(getVfxProfile(t.id, "genesis")).toBe(p); // cached
      expect(p.reducedMotion.mode).toBe("static");
      expect(p.reducedMotion.summary.length).toBeGreaterThan(10);
    }
  });

  test("tier effects escalate: initiate particles -> ascendant orbitals -> elite gold -> sovereign portal -> transcendent bespoke", () => {
    expect(getVfxProfile("initiate").effects).toContain("particle_assembly");
    expect(getVfxProfile("initiate").effects).not.toContain("spatial_portal");
    expect(getVfxProfile("ascendant").effects).toContain("orbital_rings");
    expect(getVfxProfile("elite").effects).toContain("gold_particle_streams");
    expect(getVfxProfile("sovereign").effects).toContain("spatial_portal");
    expect(getVfxProfile("transcendent").effects).toContain("bespoke_environment");
    expect(getVfxProfile("transcendent").effects).toContain("custom_camera_sequence");
    expect([1, 2, 3, 4, 5]).toEqual(GENESIS_TIERS.map((t) => tierRank(t.id)));
    expect(getVfxProfile("sovereign").quality.desktop).toBe("high");
    expect(getVfxProfile("transcendent").quality.mobile).toBe("low");
  });

  test("reduced motion returns the static end state with zero duration and no WebGL", () => {
    const res = resolvePresentation({ tierId: "transcendent", reducedMotion: true, webglSupported: true, isMobile: false });
    expect(res.mode).toBe("static");
    expect(res.durationMs).toBe(0);
    expect(res.effects.length).toBeGreaterThan(0);
    expect(res.quality).toBe("low");
  });

  test("devices without WebGL get the 2D CSS fallback", () => {
    const res = resolvePresentation({ tierId: "elite", webglSupported: false, isMobile: false });
    expect(res.mode).toBe("2d");
    expect(res.profile.id).toBe("vfx.elite.genesis");
    const mobile = resolvePresentation({ tierId: "elite", webglSupported: true, isMobile: true });
    expect(mobile.quality).toBe("low");
    expect(mobile.mode).toBe("webgl");
    const saveData = resolvePresentation({ tierId: "elite", webglSupported: true, isMobile: true, saveData: true });
    expect(saveData.mode).toBe("2d");
    const heavyMobile = resolvePresentation({ tierId: "transcendent", webglSupported: true, isMobile: true });
    expect(heavyMobile.mode).toBe("2d");
  });

  test("event-driven introductions use verified events and tier-appropriate effects", () => {
    expect(VERIFIED_INTRO_EVENTS).toEqual(["genesis", "arena_entrance", "victory", "evolution", "metaverse_arrival"]);
    expect(getVfxProfile("elite", "victory").effects).toContain("victory_manifestation");
    expect(getVfxProfile("elite", "evolution").effects).toContain("evolution_transformation");
    expect(getVfxProfile("elite", "metaverse_arrival").effects).toContain("world_manifestation");
    expect(getVfxProfile("elite", "victory").durationMs).toBeLessThan(getVfxProfile("elite", "genesis").durationMs);
    expect(getVfxProfile("elite", "arena_entrance").audioProfile).toBeNull();
  });

  test("identity glyphs are deterministic per agent and reflect tier", () => {
    const a1 = identityGlyph("ag-atlas", GENESIS_TIERS[0], 64);
    const a2 = identityGlyph("ag-atlas", GENESIS_TIERS[0], 64);
    const b = identityGlyph("ag-nyx", GENESIS_TIERS[0], 64);
    expect(a1).toBe(a2);
    expect(a1).not.toBe(b);
    const high = identityGlyph("ag-atlas", GENESIS_TIERS[4], 64);
    expect(high).toContain(GENESIS_TIERS[4].accent);
    // Tier resolution no longer hash-promotes legacy mythic agents.
    const a = { rarity: "mythic" as const, id: "x" };
    expect(tierForAgent(a).id).toBe("sovereign");
    expect(tierForAgent({ ...a, genesisTier: "elite" }).id).toBe("elite");
    expect(tierForRarity("epic").id).toBe("elite");
  });
});
