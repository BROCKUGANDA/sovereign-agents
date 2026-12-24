import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import * as db from "../../src/lib/db";
import { putContent } from "../../src/lib/content";
import {
  adapterInfo,
  getAdapter,
  hyperfyAdapter,
  somniumAdapter,
  voxelsAdapter,
} from "../../src/lib/metaverse/adapters";
import { getAdapterStatus, getAdapterStatuses, platformStatus } from "../../src/lib/metaverse/status";
import { adapterLabel } from "../../src/components/metaverse/platform-icon";

const ENV_KEYS = [
  "HYPERFY_API_URL",
  "HYPERFY_WORLD_URL",
  "HYPERFY_API_KEY",
  "SOMNIUM_API_KEY",
  "SOMNIUM_API_URL",
  "VOXELS_API_TOKEN",
  "VOXELS_API_URL",
  "HYPERVERSE_API_URL",
  "SPATIAL_API_URL",
];
const savedEnv: Record<string, string | undefined> = {};
let originalFetch: typeof fetch;

beforeEach(() => {
  for (const k of ENV_KEYS) {
    savedEnv[k] = process.env[k];
    delete process.env[k];
  }
  originalFetch = globalThis.fetch;
  db.resetDb();
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  for (const k of ENV_KEYS) {
    if (savedEnv[k] === undefined) delete process.env[k];
    else process.env[k] = savedEnv[k];
  }
});

function mockFetch(handler: (url: string, init?: RequestInit) => Response | Promise<Response>) {
  const calls: { url: string; init?: RequestInit }[] = [];
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    calls.push({ url, init });
    return handler(url, init);
  }) as typeof fetch;
  return calls;
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("Hyperfy adapter (real HTTP API)", () => {
  test("authenticate probes /health and /api/world on the configured world", async () => {
    process.env.HYPERFY_API_URL = "https://world.example.com/";
    const calls = mockFetch((url) =>
      url.endsWith("/health")
        ? json({ status: "ok", uptime: 42 })
        : url.endsWith("/api/world")
          ? json({ title: "Test World", desc: "desc", image: null })
          : json({ error: "not found" }, 404)
    );
    const auth = await hyperfyAdapter.authenticate();
    expect(auth.authenticated).toBe(true);
    expect(auth.detail).toContain("Hyperfy https://world.example.com");
    expect(auth.detail).toContain("42s uptime");
    expect(auth.detail).toContain("world Test World");
    expect(calls.map((c) => c.url)).toEqual([
      "https://world.example.com/health",
      "https://world.example.com/api/world",
    ]);
  });

  test("authenticate defaults to the public Hyperfy world for read-only probes", async () => {
    const calls = mockFetch((url) =>
      url.endsWith("/health") ? json({ status: "ok", uptime: 7 }) : json({ title: null }, 404)
    );
    const auth = await hyperfyAdapter.authenticate();
    expect(auth.authenticated).toBe(true);
    expect(auth.detail).toContain("https://play.hyperfy.xyz");
    expect(calls[0].url).toBe("https://play.hyperfy.xyz/health");
  });

  test("reports unhealthy status honestly", async () => {
    mockFetch(() => json({ status: "error" }));
    const auth = await hyperfyAdapter.authenticate();
    expect(auth.authenticated).toBe(false);
    expect(auth.detail).toContain("status: error");
  });

  test("deploy without HYPERFY_API_URL refuses instead of uploading to a third-party world", async () => {
    const calls = mockFetch(() => json({}));
    const res = await hyperfyAdapter.deployAgent({ agentName: "A", agentId: "ag-1", region: "Genesis Plaza" });
    expect(res.ok).toBe(false);
    expect(res.error).toContain("HYPERFY_API_URL");
    expect(calls.length).toBe(0);
  });

  test("deploy uploads the optimized asset via multipart POST /api/upload using its sha256 name", async () => {
    process.env.HYPERFY_API_URL = "https://world.example.com";
    const bytes = new TextEncoder().encode("glTF-fake-binary-asset");
    const stored = await putContent({ bytes, mime: "model/gltf-binary" });
    const expectedName = createHash("sha256").update(bytes).digest("hex") + ".glb";
    const calls = mockFetch((url, init) => {
      if (url === "https://world.example.com/api/upload" && init?.method === "POST") return new Response("", { status: 200 });
      return json({ error: "unexpected" }, 500);
    });
    const res = await hyperfyAdapter.deployAgent({
      agentName: "A",
      agentId: "ag-hyperfy",
      optimizedCid: stored.cid,
      region: "Genesis Plaza",
    });
    expect(res.ok).toBe(true);
    expect(res.destinationUrl).toBe(`https://world.example.com/assets/${expectedName}`);
    expect(res.deploymentId).toMatch(/^hyperfy:[0-9a-f]{24}$/);
    expect(calls.length).toBe(1);
    expect(calls[0].url).toBe("https://world.example.com/api/upload");
    const body = calls[0].init?.body as FormData;
    expect(body).toBeInstanceOf(FormData);
    const file = body.get("file") as File;
    expect(file.name).toBe(expectedName);
    expect(file.size).toBe(bytes.length);
  });

  test("deploy surfaces upload failures as an honest error", async () => {
    process.env.HYPERFY_API_URL = "https://world.example.com";
    const stored = await putContent({ bytes: new TextEncoder().encode("glTF"), mime: "model/gltf-binary" });
    mockFetch(() => new Response("denied", { status: 403 }));
    const res = await hyperfyAdapter.deployAgent({ agentName: "A", agentId: "ag-2", optimizedCid: stored.cid, region: "r" });
    expect(res.ok).toBe(false);
    expect(res.error).toContain("HTTP 403");
  });

  test("getDeploymentStatus reads /health and removeDeployment is honest", async () => {
    process.env.HYPERFY_API_URL = "https://world.example.com";
    mockFetch(() => json({ status: "ok", uptime: 1 }));
    const st = await hyperfyAdapter.getDeploymentStatus("hyperfy:abc");
    expect(st.status).toBe("live");
    expect(st.destinationUrl).toBe("https://world.example.com");
    const rm = await hyperfyAdapter.removeDeployment("hyperfy:abc");
    expect(rm.ok).toBe(false);
    expect(rm.error).toContain("content-addressed");
  });

  test("validates GLB/VRM assets and the 30 MB upload cap", async () => {
    expect((await hyperfyAdapter.validateAsset({ platform: "pf-hyperfy", format: "GLB", cid: "bafkreiabc" })).ok).toBe(true);
    expect((await hyperfyAdapter.validateAsset({ platform: "pf-hyperfy", format: "VRM", cid: "bafkreiabc" })).ok).toBe(true);
    expect((await hyperfyAdapter.validateAsset({ platform: "pf-hyperfy", format: "USDZ", cid: "bafkreiabc" })).ok).toBe(false);
    expect((await hyperfyAdapter.validateAsset({ platform: "pf-hyperfy", format: "GLB", cid: "bafkreiabc", sizeBytes: 31 * 1024 * 1024 })).ok).toBe(false);
  });
});

describe("Somnium Space adapter (official OpenAPI)", () => {
  test("without SOMNIUM_API_KEY reports the required header honestly", async () => {
    const auth = await somniumAdapter.authenticate();
    expect(auth.authenticated).toBe(false);
    expect(auth.detail).toContain("SOMNIUM_API_KEY");
    const dep = await somniumAdapter.deployAgent({ agentName: "A", agentId: "ag-1", region: "r" });
    expect(dep.ok).toBe(false);
    expect(dep.error).toContain("SOMNIUM_API_KEY");
  });

  test("with SOMNIUM_API_KEY calls the documented /Identity/online endpoint with the OPEN-API-KEY header", async () => {
    process.env.SOMNIUM_API_KEY = "test-key";
    const calls = mockFetch(() => json({ online: 0 }));
    const auth = await somniumAdapter.authenticate();
    expect(auth.authenticated).toBe(true);
    expect(calls[0].url).toBe("https://somniumspace.org/v3/openAPI/api/Identity/online");
    expect((calls[0].init?.headers as Record<string, string>)["OPEN-API-KEY"]).toBe("test-key");
  });

  test("deploy refuses honestly because the public API has no publish endpoint", async () => {
    process.env.SOMNIUM_API_KEY = "test-key";
    const calls = mockFetch(() => json({}));
    const dep = await somniumAdapter.deployAgent({ agentName: "A", agentId: "ag-1", region: "r" });
    expect(dep.ok).toBe(false);
    expect(dep.error).toContain("no avatar/world publish endpoint");
    expect(calls.length).toBe(0);
  });
});

describe("Voxels adapter (public read API + JWT writes)", () => {
  test("authenticate reads the public parcels API without a token", async () => {
    const calls = mockFetch(() => json({ success: true, parcels: [] }));
    const auth = await voxelsAdapter.authenticate();
    expect(auth.authenticated).toBe(true);
    expect(auth.detail).toContain("https://www.voxels.com");
    expect(auth.detail).toContain("read-only (no VOXELS_API_TOKEN)");
    expect(calls[0].url).toBe("https://www.voxels.com/api/parcels.json?limit=1");
  });

  test("deploy without VOXELS_API_TOKEN explains the session requirement", async () => {
    const calls = mockFetch(() => json({ success: true }));
    const res = await voxelsAdapter.deployAgent({ agentName: "A", agentId: "ag-1", region: "r" });
    expect(res.ok).toBe(false);
    expect(res.error).toContain("VOXELS_API_TOKEN");
    expect(calls.length).toBe(0);
  });

  test("deploy with VOXELS_API_TOKEN creates a collection via POST /api/collections", async () => {
    process.env.VOXELS_API_TOKEN = "jwt-token";
    const calls = mockFetch((url, init) => {
      if (url === "https://www.voxels.com/api/collections" && init?.method === "POST") {
        return json({ success: true, collection_id: 42 });
      }
      return json({ success: false }, 404);
    });
    const res = await voxelsAdapter.deployAgent({ agentName: "Agent One", agentId: "ag-1", region: "r" });
    expect(res.ok).toBe(true);
    expect(res.deploymentId).toBe("voxels-collection-42");
    expect(res.destinationUrl).toBe("https://www.voxels.com/collections/42");
    expect((calls[0].init?.headers as Record<string, string>).Authorization).toBe("Bearer jwt-token");
    expect(JSON.parse(String(calls[0].init?.body)).name).toBe("Agent One");
  });
});

describe("Hyperverse (no public API)", () => {
  test("generic adapter reports the missing HYPERVERSE_API_URL and never fabricates a deployment", async () => {
    const hv = getAdapter("pf-hyperverse", "Hyperverse");
    expect(hv.id).toBe("pf-hyperverse");
    const auth = await hv.authenticate();
    expect(auth.authenticated).toBe(false);
    expect(auth.detail).toContain("HYPERVERSE_API_URL");
    const res = await hv.deployAgent({ agentName: "A", agentId: "ag-1", region: "Genesis Plaza" });
    expect(res.ok).toBe(false);
    expect(res.error).toContain("HYPERVERSE_API_URL");
  });
});

describe("adapter info + destination catalog", () => {
  test("adapterInfo reports real upstream endpoints and config vars", () => {
    const hyperfy = adapterInfo("pf-hyperfy");
    expect(hyperfy.endpoint).toBe("https://play.hyperfy.xyz");
    expect(hyperfy.configEnv).toBe("HYPERFY_API_URL");
    expect(hyperfy.configured).toBe(false);
    expect(hyperfy.deployImplemented).toBe(true);
    expect(hyperfy.note).toContain("github.com/hyperfy-xyz/hyperfy");

    const dcl = adapterInfo("pf-decentraland");
    expect(dcl.endpoint).toBe("https://peer-testing.decentraland.org/about");
    expect(dcl.configEnv).toBe("DECENTRALAND_DEPLOY_API_URL");
    expect(dcl.configured).toBe(false);

    const somnium = adapterInfo("pf-somnium");
    expect(somnium.endpoint).toBe("https://somniumspace.org/v3/openAPI/api");
    expect(somnium.configEnv).toBe("SOMNIUM_API_KEY");
    expect(somnium.deployImplemented).toBe(false);

    const voxels = adapterInfo("pf-voxels");
    expect(voxels.endpoint).toBe("https://www.voxels.com");
    expect(voxels.configEnv).toBe("VOXELS_API_TOKEN");

    const spatial = adapterInfo("pf-spatial");
    expect(spatial.endpoint).toBe("not configured");
    expect(spatial.configEnv).toBe("SPATIAL_API_URL");

    for (const id of ["pf-hyperfy", "pf-decentraland", "pf-somnium", "pf-voxels", "pf-spatial", "pf-hyperverse"]) {
      expect(adapterInfo(id).endpoint).not.toContain("sovereign.xyz");
    }
  });

  test("adapterLabel maps each destination to its real adapter implementation", () => {
    expect(adapterLabel("pf-hyperfy")).toBe("Hyperfy HTTP");
    expect(adapterLabel("pf-decentraland")).toBe("Catalyst");
    expect(adapterLabel("pf-somnium")).toBe("Somnium OpenAPI");
    expect(adapterLabel("pf-voxels")).toBe("Voxels API");
    expect(adapterLabel("pf-spatial")).toBe("Generic HTTP");
  });

  test("getPlatforms returns the real catalog with deployment counts derived from records", () => {
    const platforms = db.getPlatforms();
    const ids = platforms.map((p) => p.id);
    expect(ids).toEqual(["pf-hyperfy", "pf-decentraland", "pf-somnium", "pf-voxels", "pf-spatial"]);
    expect(ids).not.toContain("pf-hyperverse");
    const byId = Object.fromEntries(platforms.map((p) => [p.id, p]));
    expect(byId["pf-hyperfy"].deployments).toBe(3);
    expect(byId["pf-decentraland"].deployments).toBe(2);
    expect(byId["pf-somnium"].deployments).toBe(1);
    expect(byId["pf-voxels"].deployments).toBe(0);
    expect(byId["pf-spatial"].deployments).toBe(0);
    expect(byId["pf-hyperfy"].endpoint).toBe("https://play.hyperfy.xyz");
    expect(byId["pf-decentraland"].endpoint).toBe("https://peer-testing.decentraland.org/about");
    expect(byId["pf-hyperfy"].deploySupported).toBe(true);
    expect(byId["pf-somnium"].deploySupported).toBe(false);
  });

  test("reconcilePlatforms drops the retired Hyperverse row and preserves unknown custom destinations", () => {
    const loaded = [
      { id: "pf-hyperverse", name: "Hyperverse", status: "connected", description: "stale", formats: [], chains: [], latencyMs: 1, deployments: 999, hue: 1 },
      { id: "pf-custom", name: "Custom World", status: "available", description: "x", formats: ["GLB"], chains: [1], latencyMs: 5, deployments: 0, hue: 10 },
    ];
    const out = db.reconcilePlatforms(loaded);
    expect(out.map((p) => p.id)).not.toContain("pf-hyperverse");
    expect(out.map((p) => p.id)).toContain("pf-custom");
    expect(out.find((p) => p.id === "pf-hyperfy")?.name).toBe("Hyperfy");
    expect(out.find((p) => p.id === "pf-hyperfy")?.deployments).toBe(0);
  });

  test("seed deployments no longer reference Hyperverse and legacy stored rows are remapped", () => {
    expect(db.db.deployments.every((d) => d.platformId !== "pf-hyperverse")).toBe(true);
    expect(db.db.platforms.every((p) => p.id !== "pf-hyperverse")).toBe(true);
    expect(db.db.deployments.find((d) => d.id === "dp-1")?.platformId).toBe("pf-hyperfy");
    expect(db.db.agents.find((a) => a.id === "ag-atlas")?.provenance.some((p) => p.title.includes("Hyperverse"))).toBe(false);
  });

  test("platformStatus derives catalog status from the live probe", () => {
    const base = db.getPlatforms().find((p) => p.id === "pf-somnium")!;
    expect(platformStatus(base)).toBe("available");
    expect(platformStatus({ ...base, live: { authenticated: true, detail: "ok", latencyMs: 10, checkedAt: new Date().toISOString() } })).toBe("connected");
    const spatial = db.getPlatforms().find((p) => p.id === "pf-spatial")!;
    expect(platformStatus({ ...spatial, live: { authenticated: false, detail: "no", latencyMs: 0, checkedAt: new Date().toISOString() } })).toBe("coming");
  });
});

describe("live adapter status", () => {
  test("getAdapterStatus performs a real probe and caches the result for 20 seconds", async () => {
    process.env.HYPERFY_API_URL = "https://world.example.com";
    const calls = mockFetch((url) =>
      url.endsWith("/health") ? json({ status: "ok", uptime: 9 }) : json({ title: "World" })
    );
    const one = await getAdapterStatus("pf-hyperfy", { force: true });
    expect(one?.authenticated).toBe(true);
    expect(one?.latencyMs).toBeGreaterThanOrEqual(0);
    const callsAfterFirst = calls.length;
    const two = await getAdapterStatus("pf-hyperfy");
    expect(two).toEqual(one);
    expect(calls.length).toBe(callsAfterFirst);
  });

  test("getAdapterStatuses probes every catalog destination in parallel and reports missing keys honestly", async () => {
    mockFetch((url) => {
      if (url.includes("decentraland")) return json({ healthy: true, configurations: { realmName: "test" } });
      if (url.includes("hyperfy")) return json({ status: "ok", uptime: 1 });
      if (url.includes("voxels")) return json({ success: true });
      return json({});
    });
    const statuses = await getAdapterStatuses(true);
    expect(Object.keys(statuses).sort()).toEqual(["pf-decentraland", "pf-hyperfy", "pf-somnium", "pf-spatial", "pf-voxels"]);
    expect(statuses["pf-decentraland"].authenticated).toBe(true);
    expect(statuses["pf-hyperfy"].authenticated).toBe(true);
    expect(statuses["pf-voxels"].authenticated).toBe(true);
    expect(statuses["pf-somnium"].authenticated).toBe(false);
    expect(statuses["pf-somnium"].detail).toContain("SOMNIUM_API_KEY");
    expect(statuses["pf-spatial"].authenticated).toBe(false);
    expect(statuses["pf-spatial"].detail).toContain("SPATIAL_API_URL");
  });
});
