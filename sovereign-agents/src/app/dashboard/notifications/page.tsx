import type { Metadata } from "next";
import { NotificationsCenter } from "@/components/dashboard/notifications-center";

export const metadata: Metadata = {
  title: "Notifications — Dashboard",
  description: "Sales, offers, deployments, licenses, mints and system messages for your portfolio in one stream.",
};

export default function DashboardNotificationsPage() {
  return <NotificationsCenter />;
}
