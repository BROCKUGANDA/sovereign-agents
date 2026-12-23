import { db, ownerPortfolio, platformStats } from "@/lib/db";
import { jsonProblem, ok } from "@/lib/api-utils";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const address = searchParams.get("address");
  if (address) {
    if (!/^0x[a-fA-F0-9]{40}$/.test(address)) return jsonProblem(400, "Invalid address");
    return ok({ portfolio: ownerPortfolio(address), platform: platformStats() });
  }
  const sales = db.activity
    .filter((a) => a.type === "sale" && a.amountEth)
    .slice(0, 14)
    .map((a) => a.amountEth as number);
  return ok({
    platform: platformStats(),
    // Sales volume series; empty array when no sales have been indexed yet
    // (never fabricated numbers).
    volumeSeries: sales,
  });
}
