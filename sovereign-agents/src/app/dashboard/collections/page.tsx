import type { Metadata } from "next";
import { CollectionsView } from "@/components/dashboard/collections-view";

export const metadata: Metadata = {
  title: "Collections — Dashboard",
  description: "Collections in your portfolio and across the network — floors, volumes and verified creator cohorts.",
};

export default function DashboardCollectionsPage() {
  return <CollectionsView />;
}
