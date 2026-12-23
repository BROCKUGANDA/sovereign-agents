import type { Metadata } from "next";
import { ArenaDuelDetail } from "@/components/arena/arena-duels";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Arena Duel",
  description: "Match result, metrics and step-by-step replay.",
};

export default async function ArenaDuelDetailPage({ params }: { params: Promise<{ matchId: string }> }) {
  const { matchId } = await params;
  return <ArenaDuelDetail matchId={matchId} />;
}
