import type { Metadata } from "next";
import { SettingsView } from "@/components/dashboard/settings-view";

export const metadata: Metadata = {
  title: "Settings — Dashboard",
  description: "Profile, notifications, linked wallets, sessions, preferences and account controls.",
};

export default function DashboardSettingsPage() {
  return <SettingsView />;
}
