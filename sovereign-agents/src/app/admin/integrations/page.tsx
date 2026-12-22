import type { Metadata } from "next";
import { AdminIntegrations } from "@/components/admin/integrations-view";

export const metadata: Metadata = {
  title: "Integrations — Admin Console",
  description: "Metaverse platform adapters, webhook health and API key management.",
};

export default function AdminIntegrationsPage() {
  return <AdminIntegrations />;
}
