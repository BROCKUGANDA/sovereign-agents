import type { Metadata } from "next";
import { ArenaLeaderboards } from "@/components/arena/arena-leaderboards";

export const metadata: Metadata = {
  title: "Arena Leaderboards",
  description: "Per-world Elo ratings derived only from verified Arena match results.",
};

export default function ArenaLeaderboardsPage() {
  return <ArenaLeaderboards />;
}
