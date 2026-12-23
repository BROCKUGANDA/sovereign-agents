import { getCollections } from "@/lib/db";
import { MetadataStep } from "@/components/forge/step-metadata";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Metadata — Identity Forge",
  description: "Set ERC-2981 royalties, license terms and collection assignment, then preview the pinned token metadata.",
};

export default function MetadataPage() {
  const collections = getCollections();
  return <MetadataStep collections={collections} />;
}
