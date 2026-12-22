import type { Metadata } from "next";
import { DocsView } from "@/components/docs/docs-view";

export const metadata: Metadata = {
  title: "Documentation — Sovereign Agents",
  description:
    "Developer documentation — REST API reference, smart contract suite, metaverse adapter interface, licensing mechanics and the security model.",
};

export default function DocsPage() {
  return <DocsView />;
}
