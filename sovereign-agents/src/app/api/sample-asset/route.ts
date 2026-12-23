import { NextResponse } from "next/server";
import { Document, NodeIO } from "@gltf-transform/core";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Generates a small valid GLB model (a triangulated tetrahedron with a
 * named material) so users can exercise the real asset pipeline without
 * preparing a file. The bytes are a genuine glTF binary, not a mock.
 */
export async function GET() {
  const doc = new Document();
  const buffer = doc.createBuffer();
  const positions = doc
    .createAccessor()
    .setType("VEC3")
    .setArray(
      new Float32Array([
        0, 1, 0,
        -0.8, -0.6, 0.6,
        0.8, -0.6, 0.6,
        0, -0.6, -0.9,
      ])
    )
    .setBuffer(buffer);
  const indices = doc
    .createAccessor()
    .setType("SCALAR")
    .setArray(new Uint16Array([0, 1, 2, 0, 2, 3, 0, 3, 1, 1, 3, 2]))
    .setBuffer(buffer);
  const material = doc
    .createMaterial("SovereignSample")
    .setBaseColorFactor([0.18, 0.9, 0.66, 1])
    .setMetallicFactor(0.4)
    .setRoughnessFactor(0.25);
  const prim = doc.createPrimitive().setAttribute("POSITION", positions).setIndices(indices).setMaterial(material);
  const mesh = doc.createMesh("SampleMesh").addPrimitive(prim);
  const node = doc.createNode("SampleNode").setMesh(mesh);
  const scene = doc.createScene("Scene").addChild(node);
  doc.getRoot().setDefaultScene(scene);

  const io = new NodeIO();
  const bytes = await io.writeBinary(doc);
  return new NextResponse(Buffer.from(bytes), {
    status: 200,
    headers: {
      "Content-Type": "model/gltf-binary",
      "Content-Disposition": 'attachment; filename="sovereign-sample.glb"',
      "Cache-Control": "no-store",
    },
  });
}
