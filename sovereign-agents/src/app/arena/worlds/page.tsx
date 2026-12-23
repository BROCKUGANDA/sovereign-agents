import type { Metadata } from "next";
import { ArenaWorlds } from "@/components/arena/arena-worlds";

export const metadata: Metadata = {
  title: "Arena Worlds",
  description: "Six competition environments: Combat, Intelligence Lab, Economy, Exploration, Cooperative Missions and Adversarial Lab.",
};

export default function ArenaWorldsPage() {
  return <ArenaWorlds />;
}
