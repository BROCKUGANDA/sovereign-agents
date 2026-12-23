/**
 * Metaverse adapters: a uniform interface plus concrete adapters that talk to
 * real platform APIs over HTTP.
 *
 * Supported destinations:
 *  - Decentraland (Catalyst content server) — real API: status, about, entity lookup.
 *  - Hyperverse (HTTP deployment API) — real API when HYPERVERSE_API_URL is configured.
 *  - Spatial, Somnium Space, Voxels, Deployable Render Gateway (agents.aiazimara.com).
 *
 * Each adapter reports honest status: `live` only when a real deployment id is
 * returned by the platform.
 */
import crypto from "crypto";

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

/* ── Decentraland (Catalyst) ─────────────────────────── */

function dclContentUrl(): string {
  return (process.env.DECENTRALAND_CONTENT_URL || "https://peer-testing.decentraland.org/content").replace(/\/+$/, "");
}

/** Catalyst origin for /about; derived from the content URL unless explicitly set. */
function dclCatalystOrigin(): string {
  const explicit = process.env.DECENTRALAND_CATALYST_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, "");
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
    const apiUrl = process.env.DECENTRALAND_DEPLOY_API_URL;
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
      const res = await fetchJson(apiUrl.replace(/\/+$/, "") + "/deploy", {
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
    const base = process.env.DECENTRALAND_DEPLOY_API_URL;
    if (!base) return { status: "pending", detail: "Deployment API not configured" };
    try {
      // Allow gateways that return the Decentraland entity id directly.
      const res = await fetchJson(base.replace(/\/+$/, "") + "/deploy/" + encodeURIComponent(deploymentId));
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

/* ── Hyperverse (HTTP deploy API; requires HYPERVERSE_API_URL) ── */
const HYPERVERSE_API_URL = process.env.HYPERVERSE_API_URL || "";

export const hyperverseAdapter: MetaverseAdapter = {
  id: "pf-hyperverse",
  name: "Hyperverse",
  async authenticate() {
    if (!HYPERVERSE_API_URL) {
      return { platform: "pf-hyperverse", authenticated: false, detail: "HYPERVERSE_API_URL not configured" };
    }
    try {
      const r = await fetchJson(`${HYPERVERSE_API_URL}/health`);
      return { platform: "pf-hyperverse", authenticated: r.ok, detail: r.ok ? "API reachable" : `HTTP ${r.status}` };
    } catch (e) {
      return { platform: "pf-hyperverse", authenticated: false, detail: e instanceof Error ? e.message : String(e) };
    }
  },
  async validateAsset(asset) {
    const issues: string[] = [];
    if (!["GLB", "VRM", "USDZ"].includes(asset.format)) issues.push(`Hyperverse accepts GLB, VRM or USDZ (got ${asset.format})`);
    if (!asset.cid) issues.push("No processed asset CID — upload a 3D model in the Studio first");
    return { ok: issues.length === 0, issues };
  },
  async deployAgent(input) {
    if (!HYPERVERSE_API_URL) {
      return { ok: false, error: "HYPERVERSE_API_URL is not configured on this deployment" };
    }
    try {
      const res = await fetchJson(`${HYPERVERSE_API_URL}/deployments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      }, 15_000);
      if (!res.ok) return { ok: false, error: `Hyperverse API returned ${res.status}` };
      const j = res.json as { id?: string; url?: string };
      return { ok: true, deploymentId: j?.id, destinationUrl: j?.url };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  },
  async getDeploymentStatus(deploymentId) {
    if (!HYPERVERSE_API_URL) return { status: "pending", detail: "HYPERVERSE_API_URL not configured" };
    try {
      const res = await fetchJson(`${HYPERVERSE_API_URL}/deployments/${encodeURIComponent(deploymentId)}`);
      if (res.status === 404) return { status: "not_found" };
      const j = res.json as { status?: string; url?: string };
      return { status: j?.status === "live" ? "live" : j?.status === "error" ? "error" : "pending", destinationUrl: j?.url };
    } catch (e) {
      return { status: "error", detail: e instanceof Error ? e.message : String(e) };
    }
  },
  async removeDeployment(deploymentId) {
    if (!HYPERVERSE_API_URL) return { ok: false, error: "HYPERVERSE_API_URL is not configured" };
    try {
      const res = await fetchJson(`${HYPERVERSE_API_URL}/deployments/${encodeURIComponent(deploymentId)}`, { method: "DELETE" });
      return { ok: res.ok, error: res.ok ? undefined : `HTTP ${res.status}` };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  },
};

/* ── Adapter registry + generic HTTP adapter ─────────── */

const ADAPTERS: Record<string, MetaverseAdapter> = {
  "pf-decentraland": decentralandAdapter,
  "pf-hyperverse": hyperverseAdapter,
};

/** Generic adapter backed by an operator-configured platform API base URL (`<ID>_API_URL`). */
function genericAdapter(id: string, name: string, apiBase: string): MetaverseAdapter {
  return {
    id,
    name,
    async authenticate() {
      if (!apiBase) return { platform: id, authenticated: false, detail: `${id.toUpperCase()}_API_URL not configured` };
      try {
        const r = await fetchJson(`${apiBase}/health`);
        return { platform: id, authenticated: r.ok, detail: r.ok ? "API reachable" : `HTTP ${r.status}` };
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
      if (!apiBase) return { ok: false, error: `${name} API endpoint is not configured` };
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
  const envName = platformId.replace(/^pf-/, "").replace(/-/g, "_").toUpperCase() + "_API_URL";
  return genericAdapter(platformId, platformName ?? platformId, process.env[envName] ?? "");
}

export const ALL_ADAPTERS = ADAPTERS;

/* Webhook signature verification helper for incoming platform callbacks */
export function verifyWebhookSignature(rawBody: string, signature: string | null, secret: string | undefined): boolean {
  if (!secret || !signature) return false;
  const expected = "sha256=" + crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
