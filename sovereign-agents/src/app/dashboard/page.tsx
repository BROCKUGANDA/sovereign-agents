import type { Metadata } from "next";
import { CommandDeck } from "@/components/dashboard/overview";

export const metadata: Metadata = {
  title: "Command Deck — Dashboard",
  description:
    "Portfolio value, holdings, royalties, live deployments, exchange signals and recent network activity in one command deck.",
};

export default function DashboardOverviewPage() {
  return <CommandDeck />;
}
