import { notFound } from "next/navigation";
import { getAgent, getPromptTemplates } from "@/lib/db";
import { StudioNav } from "@/components/studio/studio-nav";
import { AgentWorkshop } from "@/components/studio/workshop";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ agentId: string }> }) {
  const { agentId } = await params;
  const agent = getAgent(agentId);
  return { title: agent ? `${agent.name} — Living Agent Studio` : "Studio" };
}

export default async function StudioAgentPage({ params }: { params: Promise<{ agentId: string }> }) {
  const { agentId } = await params;
  const agent = getAgent(agentId);
  if (!agent) notFound();
  return (
    <>
      <StudioNav agent={agent} />
      <AgentWorkshop initialAgent={agent} templates={getPromptTemplates()} />
    </>
  );
}
