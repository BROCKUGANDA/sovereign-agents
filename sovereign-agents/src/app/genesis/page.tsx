import type { Metadata } from "next";
import { GenesisHub } from "@/components/genesis/genesis-hub";

export const metadata: Metadata = {
  title: "Genesis Protocol",
  description: "Agent Genesis Protocol — tiers, rarity, identity glyphs and cinematic reveal sequences.",
};

export default function GenesisHubPage() {
  return <GenesisHub />;
}
