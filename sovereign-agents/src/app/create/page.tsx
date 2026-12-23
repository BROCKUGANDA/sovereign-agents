import { getAgents } from "@/lib/db";
import { CreateEntry } from "@/components/forge/create-entry";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Identity Forge — Create a Sovereign Agent",
  description:
    "Walk the five stages of the Identity Forge — identity, vessel, capabilities, metadata and mint — to forge a sovereign agent NFT.",
};

export default function CreatePage() {
  const minted = getAgents().filter((a) => a.status !== "draft").slice(0, 4);
  return <CreateEntry recentAgents={minted} />;
}
