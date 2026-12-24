import type { Metadata } from "next";
import { NetworkDirectory } from "@/components/networks/network-directory";

export const metadata: Metadata = {
  title: "Networks — Multichain Directory",
  description:
    "Live status, contract deployments and native-token prices across Ethereum, Base, Arbitrum, Polygon (mainnet and testnets), the Sovereign Devnet and Starknet (Cairo VM, read-only).",
};

export default function NetworksPage() {
  return <NetworkDirectory />;
}
