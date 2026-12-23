/**
 * Real 3D asset pipeline (server-side): GLB / glTF / VRM validation,
 * optimization, material/texture/animation inspection and thumbnail
 * generation.
 *
 * Uses @gltf-transform/core (+ functions) to parse and optimize models and
 * `sharp` to render the generated SVG thumbnail to PNG.
 */
import { Document, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, prune, resample, weld, textureCompress } from "@gltf-transform/functions";
import sharp from "sharp";
import { putContent, putJson } from "@/lib/content";

export const MAX_ASSET_BYTES = 50 * 1024 * 1024; // 50 MB
export const ALLOWED_EXTENSIONS = [".glb", ".gltf", ".vrm", ".usdz"] as const;

export interface AssetMaterial {
  name: string;
  baseColor: string;
  metallic: number;
  roughness: number;
  emissive: string;
  alphaMode: string;
  hasTexture: boolean;
}

export interface AssetAnimation {
  name: string;
  channels: number;
  durationSec: number;
}

export interface AssetMeshStats {
  meshes: number;
  nodes: number;
  materials: number;
  textures: number;
  triangles: number;
  vertices: number;
  animations: AssetAnimation[];
  bounds: { min: [number, number, number]; max: [number, number, number]; size: [number, number, number] };
}

export interface AssetPipelineResult {
  ok: boolean;
  fileType: string;
  originalBytes: number;
  optimizedBytes: number;
  originalTriangles: number;
  optimizedTriangles: number;
  stats: AssetMeshStats;
  materials: AssetMaterial[];
  warnings: string[];
  errors: string[];
  originalCid: string;
  optimizedCid: string;
  manifestCid: string;
  thumbnailCid: string;
  thumbnailSvg: string;
  manifest: Record<string, unknown>;
}

function detectType(filename: string, bytes: Uint8Array): string {
  const ext = filename.toLowerCase().slice(filename.lastIndexOf("."));
  if (ext === ".glb" || ext === ".vrm") {
    // GLB magic "glTF"
    if (bytes.length >= 4 && bytes[0] === 0x67 && bytes[1] === 0x6c && bytes[2] === 0x54 && bytes[3] === 0x46) {
      return ext === ".vrm" ? "vrm" : "glb";
    }
    return "invalid";
  }
  if (ext === ".gltf") {
    try {
      const text = new TextDecoder().decode(bytes.subarray(0, Math.min(bytes.length, 4096)));
      if (text.trim().startsWith("{")) return "gltf";
    } catch {
      /* ignore */
    }
    return "invalid";
  }
  if (ext === ".usdz") {
    // USDZ is an uncompressed zip archive starting with PK\x03\x04
    if (bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) {
      return "usdz";
    }
    return "invalid";
  }
  return "invalid";
}

function colorToHex(c: { getHexString?: () => string } | null | undefined): string {
  if (!c || typeof c.getHexString !== "function") return "#8b93a7";
  return `#${c.getHexString()}`;
}

function countTriangles(doc: Document): { triangles: number; vertices: number } {
  let triangles = 0;
  let vertices = 0;
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const indices = prim.getIndices();
      const positions = prim.getAttribute("POSITION");
      const count = indices ? indices.getCount() : positions ? positions.getCount() : 0;
      triangles += Math.floor(count / 3);
      if (positions) vertices += positions.getCount();
    }
  }
  return { triangles, vertices };
}

function inspectMaterials(doc: Document): AssetMaterial[] {
  return doc
    .getRoot()
    .listMaterials()
    .map((m) => ({
      name: m.getName() || "material",
      baseColor: colorToHex(m.getBaseColorFactor() as unknown as { getHexString?: () => string }),
      metallic: Math.round(m.getMetallicFactor() * 1000) / 1000,
      roughness: Math.round(m.getRoughnessFactor() * 1000) / 1000,
      emissive: colorToHex(m.getEmissiveFactor() as unknown as { getHexString?: () => string }),
      alphaMode: m.getAlphaMode(),
      hasTexture: !!m.getBaseColorTexture(),
    }));
}

function inspectAnimations(doc: Document): AssetAnimation[] {
  return doc
    .getRoot()
    .listAnimations()
    .map((anim) => {
      let duration = 0;
      let channels = 0;
      for (const channel of anim.listChannels()) {
        channels++;
        const sampler = channel.getSampler();
        const input = sampler?.getInput();
        if (input) {
          const max = input.getMax([]);
          if (max && max.length && max[0] > duration) duration = max[0];
        }
      }
      return {
        name: anim.getName() || "animation",
        channels,
        durationSec: Math.round(duration * 1000) / 1000,
      };
    });
}

function computeBounds(doc: Document): AssetMeshStats["bounds"] {
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  let found = false;
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const positions = prim.getAttribute("POSITION");
      if (!positions) continue;
      const mn = positions.getMin([]);
      const mx = positions.getMax([]);
      if (mn && mx && mn.length >= 3 && mx.length >= 3) {
        found = true;
        for (let i = 0; i < 3; i++) {
          if (mn[i] < min[i]) min[i] = mn[i];
          if (mx[i] > max[i]) max[i] = mx[i];
        }
      }
    }
  }
  if (!found) return { min: [0, 0, 0], max: [0, 0, 0], size: [0, 0, 0] };
  const r = (n: number) => Math.round(n * 1000) / 1000;
  return {
    min: [r(min[0]), r(min[1]), r(min[2])],
    max: [r(max[0]), r(max[1]), r(max[2])],
    size: [r(max[0] - min[0]), r(max[1] - min[1]), r(max[2] - min[2])],
  };
}

/** Render a thumbnail SVG from the material palette and convert it to PNG. */
function buildThumbnailSvg(materials: AssetMaterial[], form: { primary: string; secondary: string }, name: string): string {
  const first = materials[0]?.baseColor;
  const primary = first && first !== "#8b93a7" ? first : form.primary;
  const secondary = materials[1]?.baseColor ?? form.secondary;
  const safeName = name.replace(/[<>&"]/g, "").slice(0, 28);
  const rings = [70, 52, 34]
    .map(
      (r, i) =>
        `<circle cx="128" cy="128" r="${r}" fill="none" stroke="${i % 2 ? secondary : primary}" stroke-opacity="${0.9 - i * 0.2}" stroke-width="${2 + (2 - i)}" />`
    )
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
  <defs>
    <radialGradient id="g" cx="50%" cy="45%" r="60%">
      <stop offset="0%" stop-color="${primary}" stop-opacity="0.85"/>
      <stop offset="45%" stop-color="${secondary}" stop-opacity="0.35"/>
      <stop offset="100%" stop-color="#030409" stop-opacity="1"/>
    </radialGradient>
  </defs>
  <rect width="256" height="256" rx="28" fill="#030409"/>
  <rect width="256" height="256" rx="28" fill="url(#g)"/>
  ${rings}
  <circle cx="128" cy="128" r="14" fill="${primary}"/>
  <text x="128" y="238" text-anchor="middle" font-family="monospace" font-size="11" fill="${secondary}" opacity="0.9">${safeName}</text>
</svg>`;
}

/**
 * Validate, optimize and thumbnail an uploaded 3D asset.
 * Returns a structured result; `ok === false` with `errors` for invalid input.
 */
export async function processAsset(input: {
  filename: string;
  bytes: Uint8Array;
  form: { primary: string; secondary: string };
  name: string;
}): Promise<AssetPipelineResult> {
  const { filename, bytes, form, name } = input;
  const errors: string[] = [];
  const warnings: string[] = [];
  const fileType = detectType(filename, bytes);

  const emptyStats: AssetMeshStats = {
    meshes: 0, nodes: 0, materials: 0, textures: 0, triangles: 0, vertices: 0, animations: [],
    bounds: { min: [0, 0, 0], max: [0, 0, 0], size: [0, 0, 0] },
  };

  if (bytes.length === 0) errors.push("The uploaded file is empty.");
  if (bytes.length > MAX_ASSET_BYTES) errors.push(`File is ${(bytes.length / 1048576).toFixed(1)} MB — the limit is ${MAX_ASSET_BYTES / 1048576} MB.`);
  if (fileType === "invalid") {
    errors.push("Unsupported or malformed model file. Upload a valid .glb, .gltf, .vrm or .usdz file.");
  }

  if (errors.length > 0) {
    return {
      ok: false, fileType, originalBytes: bytes.length, optimizedBytes: 0,
      originalTriangles: 0, optimizedTriangles: 0, stats: emptyStats, materials: [],
      warnings, errors,
      originalCid: "", optimizedCid: "", manifestCid: "", thumbnailCid: "", thumbnailSvg: "", manifest: {},
    };
  }

  // USDZ is a zip container; validate + store the original and emit a manifest.
  if (fileType === "usdz") {
    const stored = await putContent({ bytes, mime: "model/vnd.usdz+zip" });
    const stats: AssetMeshStats = { ...emptyStats };
    const svg = buildThumbnailSvg([], form, name);
    const png = await sharp(Buffer.from(svg)).png().toBuffer();
    const thumb = await putContent({ bytes: new Uint8Array(png), mime: "image/png" });
    const manifest = {
      name,
      format: "usdz",
      originalCid: stored.cid,
      optimizedCid: stored.cid,
      thumbnailCid: thumb.cid,
      stats,
      materials: [],
      createdAt: new Date().toISOString(),
    };
    const manifestStored = await putJson(manifest);
    return {
      ok: true, fileType, originalBytes: bytes.length, optimizedBytes: bytes.length,
      originalTriangles: 0, optimizedTriangles: 0, stats, materials: [], warnings,
      errors: [],
      originalCid: stored.cid, optimizedCid: stored.cid, thumbnailCid: thumb.cid, thumbnailSvg: svg,
      manifestCid: manifestStored.cid, manifest,
    };
  }

  // glTF / GLB / VRM via @gltf-transform
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  let doc: Document;
  if (fileType === "gltf") {
    try {
      const parsedJson = JSON.parse(new TextDecoder().decode(bytes)) as {
        buffers?: { uri?: string }[];
        images?: { uri?: string }[];
      };
      // Reject external references: every buffer/image must be embedded as a data URI.
      const externalRefs = [...(parsedJson.buffers ?? []), ...(parsedJson.images ?? [])]
        .map((x) => x.uri)
        .filter((u): u is string => typeof u === "string" && u.length > 0 && !u.startsWith("data:"));
      if (externalRefs.length > 0) {
        errors.push(`External resource references are not allowed (${externalRefs.slice(0, 3).join(", ")}). Embed them as data URIs.`);
        return {
          ok: false, fileType, originalBytes: bytes.length, optimizedBytes: 0,
          originalTriangles: 0, optimizedTriangles: 0, stats: emptyStats, materials: [],
          warnings, errors,
          originalCid: "", optimizedCid: "", manifestCid: "", thumbnailCid: "", thumbnailSvg: "", manifest: {},
        };
      }
      doc = await io.readJSON({ json: parsedJson as never, resources: {} }) as Document;
    } catch (e) {
      errors.push(`The glTF JSON could not be parsed: ${e instanceof Error ? e.message : "invalid glTF"}`);
      return {
        ok: false, fileType, originalBytes: bytes.length, optimizedBytes: 0,
        originalTriangles: 0, optimizedTriangles: 0, stats: emptyStats, materials: [],
        warnings, errors,
        originalCid: "", optimizedCid: "", manifestCid: "", thumbnailCid: "", thumbnailSvg: "", manifest: {},
      };
    }
  } else {
    try {
      // Binary GLB (VRM is GLB with VRM extensions)
      doc = await io.readBinary(bytes) as Document;
    } catch (e) {
      errors.push(`The model could not be parsed: ${e instanceof Error ? e.message : "invalid glTF"}`);
      return {
        ok: false, fileType, originalBytes: bytes.length, optimizedBytes: 0,
        originalTriangles: 0, optimizedTriangles: 0, stats: emptyStats, materials: [],
        warnings, errors,
        originalCid: "", optimizedCid: "", manifestCid: "", thumbnailCid: "", thumbnailSvg: "", manifest: {},
      };
    }
  }

  const before = countTriangles(doc);
  const materials = inspectMaterials(doc);
  const animations = inspectAnimations(doc);
  const bounds = computeBounds(doc);

  // Warnings
  const root = doc.getRoot();
  for (const mat of root.listMaterials()) {
    if (mat.getBaseColorTexture() && mat.getBaseColorTexture()!.getImage() === null) {
      warnings.push(`Material "${mat.getName() || "material"}" references an external/empty texture — embed textures in the file.`);
    }
  }
  if (materials.length > 32) warnings.push(`${materials.length} materials found — consider merging for mobile performance.`);
  if (before.triangles > 250_000) warnings.push(`${before.triangles.toLocaleString()} triangles — optimization will simplify where possible.`);

  // Optimize: resample animation keyframes, weld, dedup, prune, compress textures
  try {
    await doc.transform(
      resample(),
      weld(),
      dedup(),
      prune(),
      textureCompress({ encoder: sharp, targetFormat: "webp", resize: [1024, 1024] })
    );
  } catch (e) {
    warnings.push(`Optimization step skipped: ${e instanceof Error ? e.message : "transform error"}`);
  }

  const after = countTriangles(doc);
  const optimizedBytes = await io.writeBinary(doc);
  const storedOptimized = await putContent({ bytes: optimizedBytes, mime: "model/gltf-binary" });
  const storedOriginal = await putContent({ bytes, mime: fileType === "gltf" ? "model/gltf+json" : "model/gltf-binary" });

  const stats: AssetMeshStats = {
    meshes: root.listMeshes().length,
    nodes: root.listNodes().length,
    materials: materials.length,
    textures: root.listTextures().length,
    triangles: after.triangles,
    vertices: after.vertices,
    animations,
    bounds,
  };

  const svg = buildThumbnailSvg(materials, form, name);
  const png = await sharp(Buffer.from(svg)).png().toBuffer();
  const thumb = await putContent({ bytes: new Uint8Array(png), mime: "image/png" });

  const manifest = {
    name,
    format: fileType,
    originalCid: storedOriginal.cid,
    optimizedCid: storedOptimized.cid,
    thumbnailCid: thumb.cid,
    stats,
    materials,
    createdAt: new Date().toISOString(),
  };
  const manifestStored = await putJson(manifest);

  return {
    ok: true,
    fileType,
    originalBytes: bytes.length,
    optimizedBytes: optimizedBytes.length,
    originalTriangles: before.triangles,
    optimizedTriangles: after.triangles,
    stats,
    materials,
    warnings,
    errors: [],
    originalCid: storedOriginal.cid,
    optimizedCid: storedOptimized.cid,
    manifestCid: manifestStored.cid,
    thumbnailCid: thumb.cid,
    thumbnailSvg: svg,
    manifest,
  };
}
