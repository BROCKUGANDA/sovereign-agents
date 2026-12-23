import { describe, expect, test } from "bun:test";
import { createHmac } from "node:crypto";
import { Document, NodeIO } from "@gltf-transform/core";
import { computeCid, isValidCid, putContent, getContent, putJson } from "../../src/lib/content";
import { processAsset, MAX_ASSET_BYTES } from "../../src/lib/assets/pipeline";
import { scopesToBitmask, orderToJSON, LICENSE_ENUM } from "../../src/lib/chain/config";
import { verifyWebhookSignature, getAdapter } from "../../src/lib/metaverse/adapters";
import { createApproval, getAdminRole, hasAdminPermission, resolveApproval, setAdminRole, db, resetDb } from "../../src/lib/db";
import { getAgentAssetState, setAgentAssetState } from "../../src/lib/assets/state";

const FORM = { primary: "#2ee6a8", secondary: "#3fd9ff" };

async function makeGlb(): Promise<Uint8Array> {
  const doc = new Document();
  const buffer = doc.createBuffer();
  const positions = doc.createAccessor().setType("VEC3").setArray(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0])).setBuffer(buffer);
  const indices = doc.createAccessor().setType("SCALAR").setArray(new Uint16Array([0, 1, 2])).setBuffer(buffer);
  const mat = doc.createMaterial("Aurora").setBaseColorFactor([0.18, 0.9, 0.66, 1]);
  const prim = doc.createPrimitive().setAttribute("POSITION", positions).setIndices(indices).setMaterial(mat);
  const mesh = doc.createMesh("Core").addPrimitive(prim);
  const node = doc.createNode("CoreNode").setMesh(mesh);
  doc.createScene("Scene").addChild(node);
  return new NodeIO().writeBinary(doc);
}

describe("content addressing (CIDv1)", () => {
  test("computeCid is deterministic and content-sensitive", () => {
    const a = new TextEncoder().encode("sovereign");
    const b = new TextEncoder().encode("sovereign!");
    const cidA1 = computeCid(a);
    const cidA2 = computeCid(a);
    const cidB = computeCid(b);
    expect(cidA1).toBe(cidA2);
    expect(cidA1).not.toBe(cidB);
    expect(cidA1.startsWith("bafkrei")).toBe(true);
    expect(isValidCid(cidA1)).toBe(true);
  });

  test("isValidCid rejects junk", () => {
    expect(isValidCid("")).toBe(false);
    expect(isValidCid("not-a-cid")).toBe(false);
    expect(isValidCid("../../etc/passwd")).toBe(false);
    expect(isValidCid("bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi")).toBe(true);
  });

  test("putContent stores bytes that getContent retrieves verbatim", async () => {
    const bytes = new TextEncoder().encode("hello sovereign content");
    const stored = await putContent({ bytes, mime: "text/plain" });
    expect(stored.size).toBe(bytes.length);
    const back = await getContent(stored.cid);
    expect(back?.bytes.toString()).toBe("hello sovereign content");
    expect(await getContent("bafkreiaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")).toBeNull();
  });

  test("putJson produces a dag-json CID and round-trips", async () => {
    const doc = { name: "ATLAS-7", n: 7 };
    const stored = await putJson(doc);
    expect(stored.cid.startsWith("baguq")).toBe(true);
    const back = await getContent(stored.cid);
    expect(JSON.parse(back!.bytes.toString())).toEqual(doc);
  });
});

describe("3D asset pipeline (real GLB parsing)", () => {
  test("processes a valid GLB and generates real CIDs for original/optimized/manifest/thumbnail", async () => {
    const glb = await makeGlb();
    const res = await processAsset({ filename: "test.glb", bytes: glb, form: FORM, name: "Test" });
    expect(res.ok).toBe(true);
    expect(res.fileType).toBe("glb");
    expect(res.originalTriangles).toBeGreaterThanOrEqual(1);
    expect(res.optimizedTriangles).toBeGreaterThanOrEqual(1);
    expect(isValidCid(res.originalCid)).toBe(true);
    expect(isValidCid(res.optimizedCid)).toBe(true);
    expect(isValidCid(res.manifestCid)).toBe(true);
    expect(isValidCid(res.thumbnailCid)).toBe(true);
    expect(res.materials.length).toBe(1);
    expect(res.materials[0].name).toBe("Aurora");
    // the optimized blob is retrievable and is a GLB
    const stored = await getContent(res.optimizedCid);
    expect(stored?.bytes.subarray(0, 4).toString()).toBe("glTF");
    // the thumbnail is a PNG
    const png = await getContent(res.thumbnailCid);
    expect(png?.bytes.subarray(1, 4).toString()).toBe("PNG");
  });

  test("rejects malformed files and empty input", async () => {
    const bad = await processAsset({ filename: "bad.glb", bytes: new Uint8Array([1, 2, 3, 4]), form: FORM, name: "Bad" });
    expect(bad.ok).toBe(false);
    expect(bad.errors.length).toBeGreaterThan(0);
    const empty = await processAsset({ filename: "empty.glb", bytes: new Uint8Array([]), form: FORM, name: "Empty" });
    expect(empty.ok).toBe(false);
  });

  it_sizelimit();
  test("rejects glTF JSON with external buffer references", async () => {
    const json = JSON.stringify({ asset: { version: "2.0" }, buffers: [{ uri: "https://evil.example/buf.bin", byteLength: 4 }] });
    const res = await processAsset({ filename: "ext.gltf", bytes: new TextEncoder().encode(json), form: FORM, name: "Ext" });
    expect(res.ok).toBe(false);
    expect(res.errors.join(" ")).toContain("External resource references");
  });

  test("rejects an oversized file", async () => {
    const big = new Uint8Array(MAX_ASSET_BYTES + 1);
    const res = await processAsset({ filename: "huge.glb", bytes: big, form: FORM, name: "Huge" });
    expect(res.ok).toBe(false);
    expect(res.errors.join(" ")).toContain("limit");
  });

  test("accepts a USDZ zip header and emits a manifest", async () => {
    const usdz = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0, 0, 0, 0]);
    const res = await processAsset({ filename: "a.usdz", bytes: usdz, form: FORM, name: "Usdz" });
    expect(res.ok).toBe(true);
    expect(res.fileType).toBe("usdz");
    expect(isValidCid(res.thumbnailCid)).toBe(true);
  });
});

function it_sizelimit() {
  test("MAX_ASSET_BYTES is 50 MB", () => {
    expect(MAX_ASSET_BYTES).toBe(50 * 1024 * 1024);
  });
}

describe("chain config helpers", () => {
  test("scopesToBitmask maps scopes to contract bit flags", () => {
    expect(scopesToBitmask([])).toBe(0);
    expect(scopesToBitmask(["Run"])).toBe(1);
    expect(scopesToBitmask(["Run", "Speak"])).toBe(3);
    expect(scopesToBitmask(["Run", "Speak", "Transact", "Deploy"])).toBe(15);
    expect(scopesToBitmask(["Unknown"])).toBe(0);
  });

  test("orderToJSON stringifies bigint fields", () => {
    const j = orderToJSON(
      { seller: "0x0000000000000000000000000000000000000001", tokenId: 7n, paymentToken: "0x0000000000000000000000000000000000000000", price: 1000n, nonce: 2n, deadline: 99n },
      "0xsig"
    );
    expect(j).toEqual({
      seller: "0x0000000000000000000000000000000000000001",
      tokenId: "7",
      paymentToken: "0x0000000000000000000000000000000000000000",
      price: "1000",
      nonce: "2",
      deadline: "99",
      signature: "0xsig",
    });
  });

  test("license enum matches the contract order", () => {
    expect(LICENSE_ENUM.personal).toBe(0);
    expect(LICENSE_ENUM.commercial).toBe(1);
    expect(LICENSE_ENUM.exclusive).toBe(6);
  });
});

describe("metaverse adapters", () => {
  test("webhook signature verification uses HMAC-SHA256 timing-safe compare", () => {
    const body = JSON.stringify({ event: "deployment.updated", id: "d1" });
    const secret = "super-secret";
    const good = "sha256=" + createHmac("sha256", secret).update(body).digest("hex");
    expect(verifyWebhookSignature(body, good, secret)).toBe(true);
    expect(verifyWebhookSignature(body, good, "other-secret")).toBe(false);
    expect(verifyWebhookSignature(body, "sha256=deadbeef", secret)).toBe(false);
    expect(verifyWebhookSignature(body, null, secret)).toBe(false);
    expect(verifyWebhookSignature(body, good, undefined)).toBe(false);
  });

  test("adapters exist for decentraland and hyperverse and validate assets", async () => {
    const dcl = getAdapter("pf-decentraland");
    expect(dcl.id).toBe("pf-decentraland");
    const v1 = await dcl.validateAsset({ platform: "pf-decentraland", format: "GLB", cid: "bafkreiabc" });
    expect(v1.ok).toBe(true);
    const v2 = await dcl.validateAsset({ platform: "pf-decentraland", format: "USDZ" });
    expect(v2.ok).toBe(false);
    const hv = getAdapter("pf-hyperverse");
    expect(hv.id).toBe("pf-hyperverse");
  });

  test("hyperverse deploy without API URL returns an honest error, not a fake id", async () => {
    const hv = getAdapter("pf-hyperverse");
    const res = await hv.deployAgent({ agentName: "A", agentId: "ag-1", region: "Genesis Plaza" });
    if (process.env.HYPERVERSE_API_URL) return;
    expect(res.ok).toBe(false);
    expect(res.error).toContain("HYPERVERSE_API_URL");
  });
});

describe("RBAC roles and two-person approvals", () => {
  const ADMIN = "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
  const OPERATOR = "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
  const VIEWER = "0xcccccccccccccccccccccccccccccccccccccccc";

  test("role hierarchy: viewer < operator < admin < owner", () => {
    resetDb();
    expect(getAdminRole(ADMIN)).toBeNull();
    expect(hasAdminPermission(ADMIN, "viewer")).toBe(false);
    setAdminRole(VIEWER, "viewer");
    setAdminRole(OPERATOR, "operator");
    setAdminRole(ADMIN, "admin");
    expect(hasAdminPermission(VIEWER, "viewer")).toBe(true);
    expect(hasAdminPermission(VIEWER, "operator")).toBe(false);
    expect(hasAdminPermission(OPERATOR, "operator")).toBe(true);
    expect(hasAdminPermission(OPERATOR, "admin")).toBe(false);
    expect(hasAdminPermission(ADMIN, "admin")).toBe(true);
    expect(hasAdminPermission(ADMIN, "owner")).toBe(false);
    // SOVEREIGN_ADMIN_ADDRESS holder is always owner
    expect(hasAdminPermission(db.adminAddress, "owner")).toBe(true);
  });

  test("setAdminRole(address, null) revokes", () => {
    resetDb();
    setAdminRole(ADMIN, "viewer");
    expect(getAdminRole(ADMIN)).toBe("viewer");
    setAdminRole(ADMIN, null);
    expect(getAdminRole(ADMIN)).toBeNull();
  });

  test("approvals can be created once and resolved once", () => {
    resetDb();
    const a = createApproval({ action: "platform-fee", requestedBy: ADMIN, payload: { platformFeeBps: 300 } });
    expect(a.status).toBe("pending");
    expect(a.payload.platformFeeBps).toBe(300);
    const r1 = resolveApproval(a.id, "approved", "0xowner");
    expect(r1?.status).toBe("approved");
    expect(r1?.resolvedBy).toBe("0xowner");
    const r2 = resolveApproval(a.id, "rejected", "0xowner2");
    expect(r2).toBeUndefined();
  });
});

describe("agent asset state persistence", () => {
  test("setAgentAssetState merges CIDs into db.agentAssets and resetDb clears it", () => {
    resetDb();
    expect(getAgentAssetState("ag-atlas")).toEqual({});
    setAgentAssetState("ag-atlas", { optimizedCid: "bafkreiaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" });
    setAgentAssetState("ag-atlas", { thumbnailCid: "bafkreibbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb" });
    const s = getAgentAssetState("ag-atlas");
    expect(s.optimizedCid).toBe("bafkreiaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
    expect(s.thumbnailCid).toBe("bafkreibbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb");
    expect(db.agentAssets["ag-atlas"].optimizedCid).toBe(s.optimizedCid);
    resetDb();
    expect(getAgentAssetState("ag-atlas")).toEqual({});
  });
});
