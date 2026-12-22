import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getAgent } from "@/lib/db";
import { AssetsWorkshop } from "@/components/studio/assets-workshop";

export async function generateMetadata({ params }: { params: Promise<{ agentId: string }> }) {
  const { agentId } = await params;
  const agent = getAgent(agentId);
  return { title: agent ? `${agent.name} — Asset Workshop` : "Studio — Sovereign Agents" };
}

export default function StudioAssetsPage({ params }: { params: Promise<{ agentId: string }> }) {
  return (
    <Suspense fallback={null}>
      <StudioAssetsPageContent params={params} />
    </Suspense>
  );
}

async function StudioAssetsPageContent({ params }: { params: Promise<{ agentId: string }> }) {
  const { agentId } = await params;
  const agent = getAgent(agentId);
  if (!agent) notFound();
  return <AssetsWorkshop agent={agent} />;
}
