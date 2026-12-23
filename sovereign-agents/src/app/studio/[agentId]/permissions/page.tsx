import { notFound } from "next/navigation";
import { getAgent } from "@/lib/db";
import { PermissionsConsole } from "@/components/studio/permissions-console";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ agentId: string }> }) {
  const { agentId } = await params;
  const agent = getAgent(agentId);
  return { title: agent ? `${agent.name} — Permissions Console` : "Studio" };
}

export default async function StudioPermissionsPage({ params }: { params: Promise<{ agentId: string }> }) {
  const { agentId } = await params;
  const agent = getAgent(agentId);
  if (!agent) notFound();
  return <PermissionsConsole agent={agent} />;
}
