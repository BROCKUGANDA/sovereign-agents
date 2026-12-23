/**
 * ERC-721 metadata document for an agent identity token.
 * Public, non-sensitive fields only — never credentials or runtime secrets.
 */
import type { Agent } from "@/lib/types";
import { capById } from "@/lib/catalog";

export function catalogFor(agent: Agent) {
  return {
    name: agent.name,
    description: agent.description,
    image: `${process.env.NEXT_PUBLIC_SITE_URL || "https://agents.aiazimara.com"}/agents/${agent.id}/opengraph-image`,
    external_url: `${process.env.NEXT_PUBLIC_SITE_URL || "https://agents.aiazimara.com"}/agents/${agent.id}`,
    attributes: [
      { trait_type: "Category", value: agent.category },
      { trait_type: "Form", value: agent.form.type },
      { trait_type: "Rarity", value: agent.rarity },
      { trait_type: "Version", value: agent.version },
      { trait_type: "Royalty (bps)", value: agent.royaltyBps },
      ...agent.capabilities.map((c) => ({ trait_type: "Capability", value: capById(c)?.label ?? c })),
      ...agent.traits.map((t) => ({ trait_type: t.label, value: t.value })),
    ],
    sovereign: {
      agentId: agent.id,
      tokenId: agent.tokenId ?? null,
      creatorId: agent.creatorId,
      owner: agent.owner,
      chainId: agent.chainId ?? null,
      contract: agent.contract ?? null,
      capabilityDeclarations: agent.capabilities,
      licenseTerms: agent.licenseTerms,
    },
  };
}
