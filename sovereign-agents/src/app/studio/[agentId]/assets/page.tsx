import { notFound } from "next/navigation";
import { getAgent } from "@/lib/db";
import { AssetsWorkshop } from "@/components/studio/assets-workshop";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ agentId: string }> }) {
  const { agentId } = await params;
  const agent = getAgent(agentId);
  return { title: agent ? `${agent.name} — Asset Workshop` : "Studio" };
}

export default async function StudioAssetsPage({ params }: { params: Promise<{ agentId: string }> }) {
  const { agentId } = await params;
  const agent = getAgent(agentId);
  if (!agent) notFound();
  return <AssetsWorkshop agent={agent} />;
}
