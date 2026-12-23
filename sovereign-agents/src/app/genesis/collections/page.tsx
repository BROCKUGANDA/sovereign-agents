import type { Metadata } from "next";
import { GenesisCollections } from "@/components/genesis/genesis-pages";

export const metadata: Metadata = {
  title: "Genesis Collections",
  description: "Agents grouped by collection with genesis tier distribution.",
};

export default function GenesisCollectionsPage() {
  return <GenesisCollections />;
}
