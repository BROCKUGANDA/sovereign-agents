import type { Metadata } from "next";
import { MyAgents } from "@/components/dashboard/my-agents";

export const metadata: Metadata = {
  title: "My Agents — Dashboard",
  description: "Manage every agent you own — view, open in Studio, transfer on-chain, or list on the Sovereign Exchange.",
};

export default function DashboardAgentsPage() {
  return <MyAgents />;
}
