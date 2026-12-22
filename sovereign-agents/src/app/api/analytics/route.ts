import { NextResponse } from "next/server";
import { db, ownerPortfolio, platformStats } from "@/lib/db";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const address = searchParams.get("address");
  if (address) {
    return NextResponse.json({ portfolio: ownerPortfolio(address), platform: platformStats() });
  }
  const sales = db.activity.filter((a) => a.type === "sale" && a.amountEth).slice(0, 14).map((a) => a.amountEth!);
  return NextResponse.json({
    platform: platformStats(),
    volumeSeries: sales.length ? sales : [1.2, 2.4, 1.8, 3.1, 2.6, 4.2],
  });
}
