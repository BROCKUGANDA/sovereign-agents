import type { Metadata } from "next";
import { ArenaChallengeDetail } from "@/components/arena/arena-challenges";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Arena Challenge",
  description: "Challenge specification, requirements and execution.",
};

export default async function ArenaChallengeDetailPage({ params }: { params: Promise<{ challengeId: string }> }) {
  const { challengeId } = await params;
  return <ArenaChallengeDetail challengeId={challengeId} />;
}
