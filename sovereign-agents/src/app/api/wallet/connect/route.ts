import { NextResponse } from "next/server";
import { connectWallet, db, disconnectWallet } from "@/lib/db";

export async function POST(req: Request) {
  const { address, chainId, provider } = await req.json();
  if (!address) return NextResponse.json({ error: "address required" }, { status: 400 });
  connectWallet(address, chainId ?? 1, provider ?? "demo");
  return NextResponse.json({ ok: true, wallet: db.wallet, balanceEth: db.demoBalanceEth });
}

export async function DELETE() {
  disconnectWallet();
  return NextResponse.json({ ok: true });
}
