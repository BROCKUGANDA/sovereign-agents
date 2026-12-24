import { NextResponse } from "next/server";
import { getPrices } from "@/lib/markets";

export const dynamic = "force-dynamic";

/**
 * Live native-token USD prices (CoinGecko primary, Alchemy Prices API
 * fallback), cached 60s. Never hard-codes a rate: when providers are
 * unreachable the value is null.
 */
export async function GET(req: Request) {
  const force = new URL(req.url).searchParams.get("force") === "1";
  const prices = await getPrices(force);
  return NextResponse.json(
    {
      ETH: prices.ethereum.usd,
      POL: prices["polygon-ecosystem-token"].usd,
      STRK: prices.starknet?.usd ?? null,
      change24h: {
        ETH: prices.ethereum.change24h ?? null,
        POL: prices["polygon-ecosystem-token"].change24h ?? null,
        STRK: prices.starknet?.change24h ?? null,
      },
      source: prices.source,
      fetchedAt: prices.fetchedAt,
      ...(prices.error ? { error: prices.error } : {}),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
