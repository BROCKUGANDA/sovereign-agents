import type { Metadata } from "next";
import { WatchlistView } from "@/components/dashboard/watchlist-view";

export const metadata: Metadata = {
  title: "Watchlist — Dashboard",
  description: "Exchange listings you are tracking — prices, auction countdowns and live status.",
};

export default function DashboardWatchlistPage() {
  return <WatchlistView />;
}
