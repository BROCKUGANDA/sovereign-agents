import type { Metadata } from "next";
import { LicensesDesk } from "@/components/dashboard/licenses-desk";

export const metadata: Metadata = {
  title: "Licenses — Dashboard",
  description: "Issue, track and monetize agent licenses — commercial, metaverse, game, media, developer and exclusive scopes.",
};

export default function DashboardLicensesPage() {
  return <LicensesDesk />;
}
