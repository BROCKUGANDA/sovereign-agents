import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getAgent } from "@/lib/db";
import { PermissionsConsole } from "@/components/studio/permissions-console";

export async function generateMetadata({ params }: { params: Promise<{ agentId: string }> }) {
  const { agentId } = await params;
  const agent = getAgent(agentId);
  return { title: agent ? `${agent.name} — Permissions Console` : "Studio — Sovereign Agents" };
}

export default function StudioPermissionsPage({ params }: { params: Promise<{ agentId: string }> }) {
  return (
    <Suspense fallback={null}>
      <StudioPermissionsPageContent params={params} />
    </Suspense>
  );
}

async function StudioPermissionsPageContent({ params }: { params: Promise<{ agentId: string }> }) {
  const { agentId } = await params;
  const agent = getAgent(agentId);
  if (!agent) notFound();
  return <PermissionsConsole agent={agent} />;
}
