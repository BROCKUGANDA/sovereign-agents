import type { Metadata } from "next";
import { GenesisHistory } from "@/components/genesis/genesis-pages";

export const metadata: Metadata = {
  title: "Genesis History",
  description: "Chronological record of every agent genesis event.",
};

export default function GenesisHistoryPage() {
  return <GenesisHistory />;
}
