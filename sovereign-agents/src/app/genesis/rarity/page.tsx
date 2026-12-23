import type { Metadata } from "next";
import { GenesisRarity } from "@/components/genesis/genesis-pages";

export const metadata: Metadata = {
  title: "Genesis Rarity",
  description: "Genesis tier definitions, supply caps and the rarity methodology.",
};

export default function GenesisRarityPage() {
  return <GenesisRarity />;
}
