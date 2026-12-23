import { NextResponse } from "next/server";
import { getContent, getContentMeta, isValidCid } from "@/lib/content";
import { jsonProblem } from "@/lib/security";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Content-addressed gateway: GET /api/ipfs/<cid>
 * Serves the blob stored under that CID with an immutable cache header.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ cid: string }> }) {
  const { cid } = await params;
  if (!isValidCid(cid)) return jsonProblem(400, "Invalid CID");
  const blob = await getContent(cid);
  if (!blob) return jsonProblem(404, "Content not found", `No blob is stored for CID ${cid}`);
  const meta = await getContentMeta(cid);
  const mime = meta?.mime && meta.mime !== "application/octet-stream" ? meta.mime : blob.mime;
  return new NextResponse(new Uint8Array(blob.bytes), {
    status: 200,
    headers: {
      "Content-Type": mime,
      "Content-Length": String(blob.bytes.length),
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function HEAD(_req: Request, { params }: { params: Promise<{ cid: string }> }) {
  const { cid } = await params;
  if (!isValidCid(cid)) return new NextResponse(null, { status: 400 });
  const meta = await getContentMeta(cid);
  if (!meta) return new NextResponse(null, { status: 404 });
  return new NextResponse(null, {
    status: 200,
    headers: {
      "Content-Type": meta.mime,
      "Content-Length": String(meta.size),
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
