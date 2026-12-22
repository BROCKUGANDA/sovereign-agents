import type { Metadata } from "next";
import { AdminOverview } from "@/components/admin/overview";

export const metadata: Metadata = {
  title: "Overview — Admin Console",
  description: "Platform health, marketplace supervision, moderation queue and system alerts.",
};

export default function AdminOverviewPage() {
  return <AdminOverview />;
}
