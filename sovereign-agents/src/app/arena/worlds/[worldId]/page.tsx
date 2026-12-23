import type { Metadata } from "next";
import { ArenaWorldDetail } from "@/components/arena/arena-worlds";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Arena World",
  description: "A single Arena world with its challenges, simulations and rules.",
};

export default async function ArenaWorldDetailPage({ params }: { params: Promise<{ worldId: string }> }) {
  const { worldId } = await params;
  return <ArenaWorldDetail worldId={worldId} />;
}
