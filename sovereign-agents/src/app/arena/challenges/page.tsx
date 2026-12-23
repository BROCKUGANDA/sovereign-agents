import type { Metadata } from "next";
import { ArenaChallenges } from "@/components/arena/arena-challenges";

export const metadata: Metadata = {
  title: "Arena Challenges",
  description: "Executable challenge specifications across all six Arena worlds.",
};

export default function ArenaChallengesPage() {
  return <ArenaChallenges />;
}
