import type { MetadataRoute } from "next";
import { getAgents, getCollections, getCreators } from "@/lib/db";

const SITE = process.env.NEXT_PUBLIC_SITE_URL || "https://agents.aiazimara.com";

export const dynamic = "force-dynamic";

export default function sitemap(): MetadataRoute.Sitemap {
  const staticRoutes = [
    { path: "", priority: 1 },
    { path: "/explore", priority: 0.9 },
    { path: "/marketplace", priority: 0.9 },
    { path: "/metaverse", priority: 0.8 },
    { path: "/metaverse/destinations", priority: 0.7 },
    { path: "/metaverse/deployments", priority: 0.7 },
    { path: "/studio", priority: 0.8 },
    { path: "/create", priority: 0.8 },
    { path: "/dashboard", priority: 0.5 },
    { path: "/compare", priority: 0.6 },
    { path: "/collections", priority: 0.7 },
    { path: "/scan", priority: 0.6 },
    { path: "/docs", priority: 0.6 },
  ].map((r) => ({
    url: `${SITE}${r.path}`,
    lastModified: new Date(),
    changeFrequency: "daily" as const,
    priority: r.priority,
  }));

  const agents = getAgents()
    .filter((a) => a.status !== "draft")
    .map((a) => ({ url: `${SITE}/agents/${a.id}`, lastModified: new Date(a.createdAt), changeFrequency: "weekly" as const, priority: 0.6 }));

  const collections = getCollections().map((c) => ({
    url: `${SITE}/collections/${c.id}`,
    lastModified: new Date(),
    changeFrequency: "weekly" as const,
    priority: 0.5,
  }));

  const creators = getCreators().map((c) => ({
    url: `${SITE}/creators/${c.id}`,
    lastModified: new Date(),
    changeFrequency: "monthly" as const,
    priority: 0.5,
  }));

  return [...staticRoutes, ...agents, ...collections, ...creators];
}
