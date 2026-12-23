import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Sovereign Agents — Agent NFT Infrastructure",
    short_name: "Sovereign Agents",
    description:
      "Create, mint, customize, trade, license and deploy AI agent NFTs across interoperable open metaverse environments.",
    start_url: "/",
    display: "standalone",
    background_color: "#030409",
    theme_color: "#030409",
    orientation: "any",
    categories: ["productivity", "business", "utilities"],
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Explore Agents", url: "/explore" },
      { name: "Sovereign Exchange", url: "/marketplace" },
      { name: "Forge an Agent", url: "/create" },
      { name: "Dashboard", url: "/dashboard" },
    ],
  };
}
