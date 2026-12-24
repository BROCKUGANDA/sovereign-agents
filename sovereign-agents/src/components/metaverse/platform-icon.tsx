import { Box, Boxes, Glasses, Globe2, Map, Orbit, type LucideIcon } from "lucide-react";
import type { Platform } from "@/lib/types";
import { cn } from "@/lib/utils";

/* deterministic per-platform icon + hue-tinted tile */

const ICONS: Record<string, LucideIcon> = {
  "pf-hyperfy": Globe2,
  "pf-decentraland": Map,
  "pf-somnium": Glasses,
  "pf-voxels": Box,
  "pf-spatial": Orbit,
  "pf-hyperverse": Boxes,
};

/** Human label for the adapter implementation behind a destination. */
export function adapterLabel(id: string): string {
  switch (id) {
    case "pf-hyperfy":
      return "Hyperfy HTTP";
    case "pf-decentraland":
      return "Catalyst";
    case "pf-somnium":
      return "Somnium OpenAPI";
    case "pf-voxels":
      return "Voxels API";
    default:
      return "Generic HTTP";
  }
}

export function PlatformIcon({
  platform,
  size = 44,
  className,
}: {
  platform: Platform;
  size?: number;
  className?: string;
}) {
  const Icon = ICONS[platform.id] ?? Orbit;
  const hue = platform.hue;
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center rounded-xl border",
        className
      )}
      style={{
        width: size,
        height: size,
        background: `hsl(${hue} 75% 55% / 0.12)`,
        borderColor: `hsl(${hue} 70% 60% / 0.35)`,
        boxShadow: `0 0 24px -6px hsl(${hue} 80% 60% / 0.45)`,
      }}
      aria-hidden="true"
    >
      <Icon className="size-1/2" style={{ color: `hsl(${hue} 80% 68%)` }} />
    </span>
  );
}
