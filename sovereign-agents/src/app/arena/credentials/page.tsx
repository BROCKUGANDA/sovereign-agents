import type { Metadata } from "next";
import { ArenaCredentials } from "@/components/arena/arena-leaderboards";

export const metadata: Metadata = {
  title: "Performance Credentials",
  description: "Evaluator-signed performance records with integrity hashes issued from verified simulations.",
};

export default function ArenaCredentialsPage() {
  return <ArenaCredentials />;
}
