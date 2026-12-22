import { NextResponse } from "next/server";
import { disconnectWallet } from "@/lib/db";

export async function POST() {
  disconnectWallet();
  return NextResponse.json({ ok: true });
}
