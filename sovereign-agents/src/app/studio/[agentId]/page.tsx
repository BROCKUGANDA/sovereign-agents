import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getAgent } from "@/lib/db";
import { StudioNav } from "@/components/studio/studio-nav";
import { AgentWorkshop } from "@/components/studio/workshop";

export async function generateMetadata({ params }: { params: Promise<{ agentId: string }> }) {
  const { agentId } = await params;
  const agent = getAgent(agentId);
  return { title: agent ? `${agent.name} — Living Agent Studio` : "Studio — Sovereign Agents" };
}

export default function StudioAgentPage({ params }: { params: Promise<{ agentId: string }> }) {
  return (
    <Suspense fallback={null}>
      <StudioAgentPageContent params={params} />
    </Suspense>
  );
}

async function StudioAgentPageContent({ params }: { params: Promise<{ agentId: string }> }) {
  const { agentId } = await params;
  const agent = getAgent(agentId);
  if (!agent) notFound();
  return (
    <>
      <StudioNav agent={agent} />
      <AgentWorkshop initialAgent={agent} />
    </>
  );
}
