import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET() {
  return NextResponse.json({ balanceEth: db.demoBalanceEth, wallet: db.wallet });
}
