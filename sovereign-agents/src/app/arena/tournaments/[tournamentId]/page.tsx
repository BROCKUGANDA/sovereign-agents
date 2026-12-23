import type { Metadata } from "next";
import { ArenaTournamentDetail } from "@/components/arena/arena-tournaments";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Arena Tournament",
  description: "Tournament bracket and match results.",
};

export default async function ArenaTournamentDetailPage({ params }: { params: Promise<{ tournamentId: string }> }) {
  const { tournamentId } = await params;
  return <ArenaTournamentDetail tournamentId={tournamentId} />;
}
