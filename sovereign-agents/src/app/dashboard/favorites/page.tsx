import type { Metadata } from "next";
import { FavoritesView } from "@/components/dashboard/favorites-view";

export const metadata: Metadata = {
  title: "Favorites — Dashboard",
  description: "Agents you starred across the platform — your local shortlist of identities to watch.",
};

export default function DashboardFavoritesPage() {
  return <FavoritesView />;
}
