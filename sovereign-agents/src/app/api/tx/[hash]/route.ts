import { NextResponse } from "next/server";
import { getTx } from "@/lib/db";

export async function GET(_req: Request, { params }: { params: Promise<{ hash: string }> }) {
  const { hash } = await params;
  const tx = getTx(hash);
  if (!tx) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({ tx });
}
