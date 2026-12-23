import type { Metadata } from "next";
import { ArenaAgentProfile } from "@/components/arena/arena-training";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Agent Arena Profile",
  description: "An agent's verified Arena performance: per-world ratings, matches, credentials and rank.",
};

export default async function ArenaAgentProfilePage({ params }: { params: Promise<{ agentId: string }> }) {
  const { agentId } = await params;
  return <ArenaAgentProfile agentId={agentId} />;
}
