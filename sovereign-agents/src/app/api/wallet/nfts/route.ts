import { NextResponse } from "next/server";
import { getRequestSession } from "@/lib/session";
import { isAddress } from "@/lib/security";
import { NETWORKS, networkByKey } from "@/lib/networks";
import { alchemyKey } from "@/lib/markets";

export const dynamic = "force-dynamic";

/**
 * Wallet NFT inventory across the registry networks via the Alchemy NFT API
 * (`getNFTsForOwner`). Reads on-chain holdings — spam is excluded by
 * default. When ALCHEMY_API_KEY is not configured each network reports
 * `configured: false` instead of fabricating data.
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const session = getRequestSession(req);
  const address = searchParams.get("address") || session?.address || "";
  if (!isAddress(address)) {
    return NextResponse.json({ error: "Invalid address" }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const networkParam = searchParams.get("network");
  const requested = networkParam ? networkByKey(networkParam) : undefined;
  if (networkParam && requested?.vm === "cairo") {
    return NextResponse.json(
      { error: "Unsupported network", detail: "Starknet uses Cairo account/NFT APIs; the EVM Alchemy NFT inventory endpoint does not apply." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
  if (networkParam && requested && !requested.alchemyHost) {
    return NextResponse.json(
      { error: "Unsupported network", detail: `${requested.name} has no Alchemy NFT API endpoint; on-chain reads use the JSON-RPC proxy at /api/rpc/${requested.key}.` },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
  const targets = networkParam
    ? [requested].filter((n): n is (typeof NETWORKS)[number] => !!n)
    : NETWORKS.filter((n) => n.alchemyHost && n.vm !== "cairo");
  if (targets.length === 0) {
    return NextResponse.json({ error: "Unknown network" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  const key = alchemyKey();
  if (!key) {
    return NextResponse.json(
      {
        address,
        configured: false,
        error: "ALCHEMY_API_KEY is not configured",
        networks: targets.map((n) => ({ key: n.key, chainId: n.chainId, name: n.name, totalCount: 0, nfts: [], configured: false })),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }
  const results = await Promise.all(
    targets.map(async (net) => {
      try {
        const url = `https://${net.alchemyHost}.g.alchemy.com/nft/v3/${key}/getNFTsForOwner?owner=${address}&withMetadata=false&excludeFilters[]=SPAM&pageSize=24`;
        const res = await fetch(url, { signal: AbortSignal.timeout(9000), headers: { Accept: "application/json" }, cache: "no-store" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const j = (await res.json()) as { ownedNfts?: { contractAddress: string; tokenId: string; balance?: string; name?: string; image?: { cachedUrl?: string; thumbnailUrl?: string } }[]; totalCount?: number };
        return {
          key: net.key,
          chainId: net.chainId,
          name: net.name,
          configured: true,
          totalCount: j.totalCount ?? (j.ownedNfts?.length ?? 0),
          nfts: (j.ownedNfts ?? []).slice(0, 12).map((n) => ({
            contractAddress: n.contractAddress,
            tokenId: n.tokenId,
            name: n.name ?? null,
            image: n.image?.thumbnailUrl ?? n.image?.cachedUrl ?? null,
          })),
        };
      } catch (e) {
        return {
          key: net.key,
          chainId: net.chainId,
          name: net.name,
          configured: true,
          error: e instanceof Error ? e.message : String(e),
          totalCount: 0,
          nfts: [],
        };
      }
    })
  );
  return NextResponse.json({ address, configured: true, networks: results }, { headers: { "Cache-Control": "no-store" } });
}
