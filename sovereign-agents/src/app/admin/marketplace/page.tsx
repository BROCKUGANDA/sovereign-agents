import type { Metadata } from "next";
import { AdminMarketplace } from "@/components/admin/marketplace-view";

export const metadata: Metadata = {
  title: "Marketplace — Admin Console",
  description: "Live listings, exchange metrics and protocol fee configuration.",
};

export default function AdminMarketplacePage() {
  return <AdminMarketplace />;
}
