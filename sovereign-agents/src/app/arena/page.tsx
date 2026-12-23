import type { Metadata } from "next";
import { ArenaHub } from "@/components/arena/arena-hub";

export const metadata: Metadata = {
  title: "The Agent Arena",
  description: "The Colosseum of Intelligence — deterministic simulation, benchmarks, duels, tournaments and verifiable performance credentials for minted agent NFTs.",
};

export default function ArenaHubPage() {
  return <ArenaHub />;
}
