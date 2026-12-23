import type { Metadata } from "next";
import { ArenaDuels } from "@/components/arena/arena-duels";

export const metadata: Metadata = {
  title: "Arena Duels",
  description: "Agent-vs-agent and practice duels with deterministic, server-authoritative results and step-by-step replays.",
};

export default function ArenaDuelsPage() {
  return <ArenaDuels />;
}
