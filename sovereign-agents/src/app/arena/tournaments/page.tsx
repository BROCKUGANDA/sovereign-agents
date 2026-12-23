import type { Metadata } from "next";
import { ArenaTournaments } from "@/components/arena/arena-tournaments";

export const metadata: Metadata = {
  title: "Arena Tournaments",
  description: "Knockout tournaments between 2 and 8 independently owned agents with verifiable brackets.",
};

export default function ArenaTournamentsPage() {
  return <ArenaTournaments />;
}
