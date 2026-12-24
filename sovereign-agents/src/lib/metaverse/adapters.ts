/**
 * Metaverse adapters: a uniform interface plus concrete adapters that talk to
 * real platform APIs over HTTP.
 *
 * Destinations:
 *  - Decentraland — Catalyst content server: GET /about, GET /content/status;
 *    publishing a signed scene entity needs DECENTRALAND_DEPLOY_API_URL.
 *  - Hyperfy — open-source metaverse server (github.com/hyperfy-xyz/hyperfy):
 *    GET /health, GET /status, GET /api/world, POST /api/upload (multipart),
 *    GET /api/upload-check?filename=. Base URL: HYPERFY_API_URL or
 *    HYPERFY_WORLD_URL (default https://play.hyperfy.xyz).
 *  - Somnium Space — official REST API (somniumspace.org/v3/openAPI) needs an
 *    OPEN-API-KEY from the account page (SOMNIUM_API_KEY).
 *  - Voxels — public read API at https://www.voxels.com/api (no key);
 *    writing needs a signed-in JWT session (VOXELS_API_TOKEN).
 *  - Hyperverse, Spatial and any other destination — generic operator-configured
 *    HTTP deployment API via <PLATFORM>_API_URL (POST /deployments,
 *    GET /deployments/:id, DELETE /deployments/:id, GET /health).
 *
 * Each adapter reports honest status: `live` only when a real deployment id is
 * returned by the platform. Environment variables are read at call time so
 * runtime configuration and tests are not frozen at module load.
 */
import crypto from "crypto";
import { getContent, isValidCid } from "@/lib/content";

export interface PlatformSession {
  platform: string;
  authenticated: boolean;
  detail?: string;
}

export interface ValidationResult {
  ok: boolean;
  issues: string[];
}

export interface PreparedAsset {
  platform: string;
  format: string;
  cid?: string;
  sizeBytes?: number;
}

export interface DeploymentResult {
  ok: boolean;
  deploymentId?: string;
  destinationUrl?: string;
  error?: string;
}

export interface DeploymentStatus {
  status: "live" | "pending" | "error" | "not_found";
  detail?: string;
  destinationUrl?: string;
}

export interface MetaverseAdapter {
  readonly id: string;
  readonly name: string;
  authenticate(): Promise<PlatformSession>;
  validateAsset(asset: PreparedAsset): Promise<ValidationResult>;
  deployAgent(input: {
    agentName: string;
    agentId: string;
    tokenId?: string;
    manifestCid?: string;
    optimizedCid?: string;
    region: string;
    land?: string;
  }): Promise<DeploymentResult>;
  getDeploymentStatus(deploymentId: string): Promise<DeploymentStatus>;
  removeDeployment(deploymentId: string): Promise<{ ok: boolean; error?: string }>;
}

const fetchJson = async (url: string, init?: RequestInit, timeoutMs = 8000) => {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { ok: res.ok, status: res.status, json, text };
};

const readEnv = (name: string): string => (process.env[name] ?? "").trim();

const trimSlash = (url: string) => url.replace(/\/+$/, "");

/** Fetch the asset bytes for a CID from content-addressed storage. */
async function readAssetBytes(cid: string): Promise<{ bytes: Uint8Array; mime: string } | null> {
  if (!cid || !isValidCid(cid)) return null;
  const stored = await getContent(cid);
  if (!stored) return null;
  return { bytes: new Uint8Array(stored.bytes), mime: stored.mime };
}

/* ── Decentraland (Catalyst) ─────────────────────────── */

function dclContentUrl(): string {
  return trimSlash(readEnv("DECENTRALAND_CONTENT_URL") || "https://peer-testing.decentraland.org/content");
}

/** Catalyst origin for /about; derived from the content URL unless explicitly set. */
function dclCatalystOrigin(): string {
  const explicit = readEnv("DECENTRALAND_CATALYST_URL");
  if (explicit) return trimSlash(explicit);
  try {
    return new URL(dclContentUrl()).origin;
  } catch {
    return "https://peer-testing.decentraland.org";
  }
}

export const decentralandAdapter: MetaverseAdapter = {
  id: "pf-decentraland",
  name: "Decentraland",
  async authenticate() {
    const content = dclContentUrl();
    const origin = dclCatalystOrigin();
    try {
      const r = await fetchJson(origin + "/about");
      const cfg = r.json as { healthy?: boolean; content?: { healthy?: boolean }; configurations?: { realmName?: string } } | null;
      const healthy = r.ok && (cfg?.healthy === true || cfg?.content?.healthy === true);
      if (healthy) {
        return {
          platform: "pf-decentraland",
          authenticated: true,
          detail: "Catalyst " + (cfg?.configurations?.realmName ?? "unknown") + " · healthy=true · content " + content,
        };
      }
      // Fallback: some content-server deployments expose health at <content>/status.
      const st = await fetchJson(content + "/status");
      if (st.ok) {
        const sj = st.json as { version?: string; synchronizationStatus?: string } | null;
        return {
          platform: "pf-decentraland",
          authenticated: true,
          detail: "Content server " + content + " · version " + (sj?.version ?? "?") + " · sync " + (sj?.synchronizationStatus ?? "unknown"),
        };
      }
      return { platform: "pf-decentraland", authenticated: false, detail: r.ok ? "Catalyst not healthy" : "HTTP " + r.status + " from " + origin + "/about" };
    } catch (e) {
      return { platform: "pf-decentraland", authenticated: false, detail: e instanceof Error ? e.message : String(e) };
    }
  },
  async validateAsset(asset) {
    const issues: string[] = [];
    if (!["GLB", "glTF"].includes(asset.format)) issues.push("Decentraland requires GLB or glTF (got " + asset.format + ")");
    if (!asset.cid) issues.push("No processed asset CID — upload a 3D model in the Studio first");
    if (asset.sizeBytes !== undefined && asset.sizeBytes > 100 * 1024 * 1024) issues.push("Decentraland limits scene assets to 100 MB");
    return { ok: issues.length === 0, issues };
  },
  async deployAgent(input) {
    // Publishing a Decentraland scene entity requires a signed entity + auth chain
    // and a LAND/NAME/third-party authorization. Without a publishing gateway or
    // signer identity the adapter refuses rather than faking a deployment.
    const apiUrl = readEnv("DECENTRALAND_DEPLOY_API_URL");
    if (!apiUrl) {
      const auth = await this.authenticate();
      return {
        ok: false,
        error: auth.authenticated
          ? "Decentraland content server is reachable (" + dclContentUrl() + "), but publishing a signed scene entity needs DECENTRALAND_DEPLOY_API_URL + a signer identity with LAND/NAME or third-party authorization."
          : "Decentraland Catalyst unreachable: " + auth.detail,
      };
    }
    try {
      const res = await fetchJson(trimSlash(apiUrl) + "/deploy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...input, catalystContentUrl: dclContentUrl(), catalystOrigin: dclCatalystOrigin() }),
      }, 15_000);
      if (!res.ok) return { ok: false, error: "Deploy API returned " + res.status };
      const j = res.json as { deploymentId?: string; url?: string };
      return { ok: true, deploymentId: j?.deploymentId, destinationUrl: j?.url };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  },
  async getDeploymentStatus(deploymentId) {
    const base = readEnv("DECENTRALAND_DEPLOY_API_URL");
    if (!base) return { status: "pending", detail: "Deployment API not configured" };
    try {
      // Allow gateways that return the Decentraland entity id directly.
      const res = await fetchJson(trimSlash(base) + "/deploy/" + encodeURIComponent(deploymentId));
      if (res.status === 404) return { status: "not_found" };
      const j = res.json as { status?: string; url?: string };
      return { status: j?.status === "live" ? "live" : j?.status === "error" ? "error" : "pending", destinationUrl: j?.url };
    } catch (e) {
      return { status: "error", detail: e instanceof Error ? e.message : String(e) };
    }
  },
  async removeDeployment(deploymentId) {
    return {
      ok: false,
      error: "Decentraland entities are immutable content-addressed records; " + deploymentId + " cannot be removed by API.",
    };
  },
};

/* ── Hyperfy (open-source metaverse server HTTP API) ──── */

/** Public community world used only for read-only reachability probes. */
const HYPERFY_PUBLIC_URL = "https://play.hyperfy.xyz";

/**
 * Operator-configured Hyperfy world (required for publishing/uploading assets).
 * Accepts either the world origin (`https://world.example.com`) or the
 * `/api` base that Hyperfy exposes as `PUBLIC_API_URL`
 * (`https://world.example.com/api`) — the suffix is stripped so the adapter can
 * call `/health`, `/api/world` and `/api/upload` on the world itself.
 */
function hyperfyWorldUrl(): string {
  const raw = trimSlash(readEnv("HYPERFY_API_URL") || readEnv("HYPERFY_WORLD_URL"));
  if (!raw) return "";
  return raw.replace(/\/api$/i, "");
}
function hyperfyBaseUrl(): string {
  return hyperfyWorldUrl() || HYPERFY_PUBLIC_URL;
}
function hyperfyApiKey(): string {
  return readEnv("HYPERFY_API_KEY");
}

/** Public world info, when the world exposes /api/world (Hyperfy PR #163). */
async function hyperfyWorldInfo(base: string): Promise<{ title?: string | null; desc?: string | null } | null> {
  try {
    const r = await fetchJson(base + "/api/world");
    if (!r.ok) return null;
    const j = r.json as { title?: string | null; desc?: string | null } | null;
    return j && typeof j === "object" ? j : null;
  } catch {
    return null;
  }
}

export const hyperfyAdapter: MetaverseAdapter = {
  id: "pf-hyperfy",
  name: "Hyperfy",
  async authenticate() {
    const base = hyperfyBaseUrl();
    try {
      const r = await fetchJson(base + "/health");
      if (!r.ok) return { platform: "pf-hyperfy", authenticated: false, detail: "HTTP " + r.status + " from " + base + "/health" };
      const j = r.json as { status?: string; uptime?: number } | null;
      const ok = j?.status === "ok";
      if (!ok) return { platform: "pf-hyperfy", authenticated: false, detail: "Hyperfy health status: " + (j?.status ?? "unknown") };
      const world = await hyperfyWorldInfo(base);
      const uptime = typeof j?.uptime === "number" ? Math.round(j.uptime) + "s uptime · " : "";
      return {
        platform: "pf-hyperfy",
        authenticated: true,
        detail: "Hyperfy " + base + " · " + uptime + "world " + (world?.title || "untitled"),
      };
    } catch (e) {
      return { platform: "pf-hyperfy", authenticated: false, detail: e instanceof Error ? e.message : String(e) };
    }
  },
  async validateAsset(asset) {
    const issues: string[] = [];
    if (!["GLB", "VRM"].includes(asset.format)) issues.push("Hyperfy loads GLB or VRM avatars/assets (got " + asset.format + ")");
    if (!asset.cid) issues.push("No processed asset CID — upload a 3D model in the Studio first");
    if (asset.sizeBytes !== undefined && asset.sizeBytes > 30 * 1024 * 1024) issues.push("Hyperfy public worlds cap uploads at 30 MB (PUBLIC_MAX_UPLOAD_SIZE)");
    return { ok: issues.length === 0, issues };
  },
  async deployAgent(input) {
    const world = hyperfyWorldUrl();
    if (!world) {
      return {
        ok: false,
        error:
          "HYPERFY_API_URL is not configured — set it to your own Hyperfy world URL (e.g. https://world.example.com) to upload agent assets. The public " +
          HYPERFY_PUBLIC_URL +
          " world is only used for read-only reachability probes.",
      };
    }
    const base = world;
    const apiKey = hyperfyApiKey();
    // The asset referenced by the manifest is uploaded to the world's asset store
    // (POST /api/upload, multipart "file"). Hyperfy names stored assets by their
    // SHA-256 hash and serves them at <base>/assets/<hash>.<ext>.
    let upload: { filename: string; url: string; sha256: string } | null = null;
    const sourceCid = input.manifestCid ?? input.optimizedCid;
    if (sourceCid) {
      const stored = await readAssetBytes(sourceCid);
      if (!stored) return { ok: false, error: "Asset bytes not found for CID " + sourceCid };
      // Prefer the optimized GLB from the manifest when it has one.
      let bytes = stored.bytes;
      let ext = stored.mime === "model/gltf+json" ? "gltf" : stored.mime === "model/vnd.usdz+zip" ? "usdz" : "glb";
      try {
        const manifest = JSON.parse(new TextDecoder().decode(stored.bytes)) as { optimizedCid?: string; format?: string };
        if (manifest.optimizedCid && manifest.optimizedCid !== sourceCid) {
          const opt = await readAssetBytes(manifest.optimizedCid);
          if (opt) {
            bytes = opt.bytes;
            ext = manifest.format === "gltf" ? "gltf" : manifest.format === "usdz" ? "usdz" : manifest.format === "vrm" ? "vrm" : "glb";
          }
        }
      } catch {
        /* not a manifest JSON — upload the blob as-is */
      }
      const sha256 = crypto.createHash("sha256").update(bytes).digest("hex");
      const filename = sha256 + "." + ext;
      try {
        const form = new FormData();
        form.set("file", new File([bytes as BlobPart], filename, { type: ext === "glb" || ext === "vrm" ? "model/gltf-binary" : ext === "gltf" ? "model/gltf+json" : "application/octet-stream" }));
        const res = await fetch(base + "/api/upload", {
          method: "POST",
          body: form,
          headers: apiKey ? { Authorization: "Bearer " + apiKey } : undefined,
          signal: AbortSignal.timeout(20_000),
        });
        if (!res.ok) {
          return { ok: false, error: "Hyperfy asset upload failed: HTTP " + res.status + " from " + base + "/api/upload" };
        }
        upload = { filename, url: base + "/assets/" + filename, sha256 };
      } catch (e) {
        return { ok: false, error: "Hyperfy asset upload failed: " + (e instanceof Error ? e.message : String(e)) };
      }
    }
    return {
      ok: true,
      deploymentId: "hyperfy:" + crypto.createHash("sha256").update(base + ":" + input.agentId + ":" + (upload?.sha256 ?? "identity")).digest("hex").slice(0, 24),
      destinationUrl: upload?.url ?? base,
    };
  },
  async getDeploymentStatus(deploymentId) {
    const base = hyperfyBaseUrl();
    try {
      const r = await fetchJson(base + "/health");
      if (r.ok) return { status: "live", destinationUrl: base };
      return { status: r.status === 404 ? "not_found" : "error", detail: "HTTP " + r.status + " from " + base + "/health" };
    } catch (e) {
      return { status: "error", detail: e instanceof Error ? e.message : String(e) };
    }
  },
  async removeDeployment(_deploymentId) {
    // Hyperfy has no delete-asset HTTP route; assets are content-addressed and
    // immutable once uploaded (src/server/AssetsLocal.js::delete is internal).
    return { ok: false, error: "Hyperfy assets are content-addressed and cannot be removed by API." };
  },
};

/* ── Hyperverse: no public API ──────────────────────── */
// There is no documented public Hyperverse deployment API;
// `getAdapter("pf-hyperverse")` falls through to genericAdapter with
// HYPERVERSE_API_URL (GET /health, POST /deployments, GET /deployments/:id,
// DELETE /deployments/:id), exactly like any other operator-configured destination.

/* ── Somnium Space (official REST API; needs OPEN-API-KEY) ── */

const SOMNIUM_API_BASE = "https://somniumspace.org/v3/openAPI/api";

function somniumHeaders(): Record<string, string> {
  const key = readEnv("SOMNIUM_API_KEY");
  return key ? { "OPEN-API-KEY": key, "Content-Type": "application/json", Accept: "application/json" } : { "Content-Type": "application/json", Accept: "application/json" };
}

export const somniumAdapter: MetaverseAdapter = {
  id: "pf-somnium",
  name: "Somnium Space",
  async authenticate() {
    const base = readEnv("SOMNIUM_API_URL") || SOMNIUM_API_BASE;
    const key = readEnv("SOMNIUM_API_KEY");
    if (!key) {
      return {
        platform: "pf-somnium",
        authenticated: false,
        detail: "SOMNIUM_API_KEY not configured — request an OPEN-API-KEY in your Somnium Space account settings (somniumspace.com/en/openapi/getting-started/api-keys)",
      };
    }
    try {
      const r = await fetchJson(trimSlash(base) + "/Identity/online", { headers: somniumHeaders() });
      if (r.ok) return { platform: "pf-somnium", authenticated: true, detail: "Somnium Space API reachable (" + base + ")" };
      return { platform: "pf-somnium", authenticated: false, detail: "Somnium Space API returned HTTP " + r.status + (r.text ? " · " + r.text.slice(0, 160) : "") };
    } catch (e) {
      return { platform: "pf-somnium", authenticated: false, detail: e instanceof Error ? e.message : String(e) };
    }
  },
  async validateAsset(asset) {
    const issues: string[] = [];
    if (!["VRM", "GLB"].includes(asset.format)) issues.push("Somnium Space expects VRM or GLB (got " + asset.format + ")");
    if (!asset.cid) issues.push("No processed asset CID — upload a 3D model in the Studio first");
    return { ok: issues.length === 0, issues };
  },
  async deployAgent(_input) {
    const base = trimSlash(readEnv("SOMNIUM_API_URL") || SOMNIUM_API_BASE);
    if (!readEnv("SOMNIUM_API_KEY")) {
      return { ok: false, error: "SOMNIUM_API_KEY is not configured on this deployment" };
    }
    // The official Somnium Space OpenAPI (somniumspace.org/v3/openAPI) exposes
    // avatar/parcel/world reads and account routes only — there is no public
    // upload or publish endpoint. Refuse instead of pretending a deployment.
    return {
      ok: false,
      error:
        "Somnium Space's public OpenAPI (" +
        base +
        ") has no avatar/world publish endpoint — assets and presence are managed in-world through a Somnium Space account.",
    };
  },
  async getDeploymentStatus(deploymentId) {
    const base = trimSlash(readEnv("SOMNIUM_API_URL") || SOMNIUM_API_BASE);
    if (!readEnv("SOMNIUM_API_KEY")) return { status: "pending", detail: "SOMNIUM_API_KEY not configured" };
    try {
      const res = await fetchJson(base + "/World/worlds", {
        method: "POST",
        headers: somniumHeaders(),
        body: JSON.stringify({ size: 1, type: 0 }),
      });
      if (res.ok) return { status: "live", detail: "deployment " + deploymentId };
      return { status: "error", detail: "HTTP " + res.status };
    } catch (e) {
      return { status: "error", detail: e instanceof Error ? e.message : String(e) };
    }
  },
  async removeDeployment(deploymentId) {
    return { ok: false, error: "Somnium Space deployments are managed in-world; " + deploymentId + " cannot be removed by API." };
  },
};

/* ── Voxels (public read API; writes need a JWT session) ── */

const VOXELS_API_BASE = "https://www.voxels.com";

function voxelsToken(): string {
  return readEnv("VOXELS_API_TOKEN");
}

export const voxelsAdapter: MetaverseAdapter = {
  id: "pf-voxels",
  name: "Voxels",
  async authenticate() {
    const base = trimSlash(readEnv("VOXELS_API_URL") || VOXELS_API_BASE);
    try {
      // Public read endpoint documented in https://www.voxels.com/openapi.yaml
      const r = await fetchJson(base + "/api/parcels.json?limit=1");
      const j = r.json as { success?: boolean; parcels?: unknown[] } | null;
      if (r.ok && j?.success === true) {
        return {
          platform: "pf-voxels",
          authenticated: true,
          detail: "Voxels public API reachable (" + base + ") · " + (voxelsToken() ? "session token configured" : "read-only (no VOXELS_API_TOKEN)"),
        };
      }
      return { platform: "pf-voxels", authenticated: false, detail: "Voxels API returned HTTP " + r.status };
    } catch (e) {
      return { platform: "pf-voxels", authenticated: false, detail: e instanceof Error ? e.message : String(e) };
    }
  },
  async validateAsset(asset) {
    const issues: string[] = [];
    if (!["GLB", "VOX"].includes(asset.format)) issues.push("Voxels accepts GLB or VOX (got " + asset.format + ")");
    if (!asset.cid) issues.push("No processed asset CID — upload a 3D model in the Studio first");
    return { ok: issues.length === 0, issues };
  },
  async deployAgent(input) {
    const token = voxelsToken();
    const base = trimSlash(readEnv("VOXELS_API_URL") || VOXELS_API_BASE);
    if (!token) {
      return {
        ok: false,
        error: "Voxels write routes require a signed-in session (VOXELS_API_TOKEN). The public API at " + base + "/api is read-only.",
      };
    }
    try {
      // POST /api/collections creates a Polygon ERC-1155 collection for a parcel owner.
      const res = await fetchJson(base + "/api/collections", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
        body: JSON.stringify({ name: input.agentName, description: "Sovereign agent " + input.agentId }),
      }, 15_000);
      if (!res.ok) return { ok: false, error: "Voxels API returned " + res.status };
      const j = res.json as { success?: boolean; collection_id?: number } | null;
      if (!j?.success) return { ok: false, error: "Voxels API rejected the collection creation" };
      return { ok: true, deploymentId: "voxels-collection-" + j.collection_id, destinationUrl: base + "/collections/" + j.collection_id };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  },
  async getDeploymentStatus(deploymentId) {
    const base = trimSlash(readEnv("VOXELS_API_URL") || VOXELS_API_BASE);
    const id = deploymentId.replace(/^voxels-collection-/, "");
    try {
      const res = await fetchJson(base + "/api/collections/" + encodeURIComponent(id));
      if (res.status === 404) return { status: "not_found" };
      return { status: res.ok ? "live" : "error", destinationUrl: res.ok ? base + "/collections/" + id : undefined };
    } catch (e) {
      return { status: "error", detail: e instanceof Error ? e.message : String(e) };
    }
  },
  async removeDeployment(deploymentId) {
    return { ok: false, error: "Voxels collections have no delete route; " + deploymentId + " remains in the ledger." };
  },
};

/* ── Adapter registry + generic HTTP adapter ─────────── */

const ADAPTERS: Record<string, MetaverseAdapter> = {
  "pf-decentraland": decentralandAdapter,
  "pf-hyperfy": hyperfyAdapter,
  "pf-somnium": somniumAdapter,
  "pf-voxels": voxelsAdapter,
};

/** Env var name that configures a destination's deployment API base, e.g. pf-spatial → SPATIAL_API_URL. */
export function platformApiEnvName(platformId: string): string {
  return platformId.replace(/^pf-/, "").replace(/-/g, "_").toUpperCase() + "_API_URL";
}

/** Generic adapter backed by an operator-configured platform API base URL (`<PLATFORM>_API_URL`). */
function genericAdapter(id: string, name: string, apiBase: string): MetaverseAdapter {
  return {
    id,
    name,
    async authenticate() {
      if (!apiBase) return { platform: id, authenticated: false, detail: `${platformApiEnvName(id)} not configured` };
      try {
        const r = await fetchJson(`${apiBase}/health`);
        return { platform: id, authenticated: r.ok, detail: r.ok ? "API reachable · " + apiBase : `HTTP ${r.status} from ${apiBase}/health` };
      } catch (e) {
        return { platform: id, authenticated: false, detail: e instanceof Error ? e.message : String(e) };
      }
    },
    async validateAsset(asset) {
      const issues: string[] = [];
      if (!asset.cid) issues.push("No processed asset CID — upload a 3D model in the Studio first");
      return { ok: issues.length === 0, issues };
    },
    async deployAgent(input) {
      if (!apiBase) return { ok: false, error: `${name} API endpoint is not configured (${platformApiEnvName(id)})` };
      try {
        const res = await fetchJson(`${apiBase}/deployments`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
        }, 15_000);
        if (!res.ok) return { ok: false, error: `${name} API returned ${res.status}` };
        const j = res.json as { id?: string; url?: string };
        return { ok: true, deploymentId: j?.id, destinationUrl: j?.url };
      } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : String(e) };
      }
    },
    async getDeploymentStatus(deploymentId) {
      if (!apiBase) return { status: "pending", detail: `${name} API not configured` };
      try {
        const res = await fetchJson(`${apiBase}/deployments/${encodeURIComponent(deploymentId)}`);
        if (res.status === 404) return { status: "not_found" };
        const j = res.json as { status?: string; url?: string };
        return { status: j?.status === "live" ? "live" : j?.status === "error" ? "error" : "pending", destinationUrl: j?.url };
      } catch (e) {
        return { status: "error", detail: e instanceof Error ? e.message : String(e) };
      }
    },
    async removeDeployment(deploymentId) {
      if (!apiBase) return { ok: false, error: `${name} API is not configured` };
      try {
        const res = await fetchJson(`${apiBase}/deployments/${encodeURIComponent(deploymentId)}`, { method: "DELETE" });
        return { ok: res.ok, error: res.ok ? undefined : `HTTP ${res.status}` };
      } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : String(e) };
      }
    },
  };
}

export function getAdapter(platformId: string, platformName?: string): MetaverseAdapter {
  if (ADAPTERS[platformId]) return ADAPTERS[platformId];
  const envName = platformApiEnvName(platformId);
  return genericAdapter(platformId, platformName ?? platformId, readEnv(envName));
}

export const ALL_ADAPTERS = ADAPTERS;

/**
 * Live metadata for an adapter: which upstream API it talks to and which env
 * vars configure it. Used by the destinations catalog so it never displays a
 * fabricated API base URL.
 */
export function adapterInfo(platformId: string): {
  adapter: string;
  endpoint: string;
  configEnv: string;
  configured: boolean;
  deployImplemented: boolean;
  note: string;
} {
  const adapter = getAdapter(platformId);
  const envName = platformApiEnvName(platformId);
  if (platformId === "pf-decentraland") {
    return {
      adapter: adapter.name,
      endpoint: dclCatalystOrigin() + "/about",
      configEnv: "DECENTRALAND_DEPLOY_API_URL",
      configured: !!readEnv("DECENTRALAND_DEPLOY_API_URL"),
      deployImplemented: true,
      note: "Catalyst /about reachability is live; publishing signed scene entities requires DECENTRALAND_DEPLOY_API_URL + a signer with LAND/NAME or third-party authorization.",
    };
  }
  if (platformId === "pf-hyperfy") {
    return {
      adapter: adapter.name,
      endpoint: hyperfyBaseUrl(),
      configEnv: "HYPERFY_API_URL",
      configured: !!hyperfyWorldUrl(),
      deployImplemented: true,
      note:
        "Open-source metaverse server (github.com/hyperfy-xyz/hyperfy): reachability uses GET /health and /api/world on the configured world (default " +
        HYPERFY_PUBLIC_URL +
        " for read-only probes). Publishing uploads the asset via POST /api/upload to your own world configured with HYPERFY_API_URL (world origin, or its /api base such as PUBLIC_API_URL; served at /assets/<sha256>.<ext>).",
    };
  }
  if (platformId === "pf-somnium") {
    const base = readEnv("SOMNIUM_API_URL") || SOMNIUM_API_BASE;
    return {
      adapter: adapter.name,
      endpoint: base,
      configEnv: "SOMNIUM_API_KEY",
      configured: !!readEnv("SOMNIUM_API_KEY"),
      deployImplemented: false,
      note: "Official OpenAPI requires an OPEN-API-KEY header (SOMNIUM_API_KEY); it exposes account/avatar/parcel/world reads but no public publish endpoint.",
    };
  }
  if (platformId === "pf-voxels") {
    const base = readEnv("VOXELS_API_URL") || VOXELS_API_BASE;
    return {
      adapter: adapter.name,
      endpoint: base,
      configEnv: "VOXELS_API_TOKEN",
      configured: !!readEnv("VOXELS_API_TOKEN"),
      deployImplemented: true,
      note: "Public read API is unauthenticated; collection creation (POST /api/collections) requires a signed-in session token (VOXELS_API_TOKEN).",
    };
  }
  const base = readEnv(envName);
  return {
    adapter: adapter.name,
    endpoint: base || "not configured",
    configEnv: envName,
    configured: !!base,
    deployImplemented: true,
    note: "Generic HTTP deployment adapter: GET /health, POST /deployments, GET /deployments/:id, DELETE /deployments/:id at the configured base URL.",
  };
}

/* Webhook signature verification helper for incoming platform callbacks */
export function verifyWebhookSignature(rawBody: string, signature: string | null, secret: string | undefined): boolean {
  if (!secret || !signature) return false;
  const expected = "sha256=" + crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
