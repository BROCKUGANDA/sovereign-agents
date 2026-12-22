import { NextResponse } from "next/server";
import { setWalletChain } from "@/lib/db";

export async function POST(req: Request) {
  const { chainId } = await req.json();
  setWalletChain(chainId);
  return NextResponse.json({ ok: true });
}
