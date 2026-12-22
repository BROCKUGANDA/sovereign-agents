import type { Metadata } from "next";
import { ActivityFeed } from "@/components/dashboard/activity-feed";

export const metadata: Metadata = {
  title: "Activity — Dashboard",
  description: "Full network activity feed — mints, sales, listings, offers, transfers, deployments and licenses.",
};

export default function DashboardActivityPage() {
  return <ActivityFeed />;
}
