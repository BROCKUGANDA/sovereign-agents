import { Box, Glasses, Globe2, Map, Orbit, type LucideIcon } from "lucide-react";
import type { Platform } from "@/lib/types";
import { cn } from "@/lib/utils";

/* deterministic per-platform icon + hue-tinted tile */

const ICONS: Record<string, LucideIcon> = {
  "pf-hyperverse": Globe2,
  "pf-decentraland": Map,
  "pf-somnium": Glasses,
  "pf-voxels": Box,
  "pf-spatial": Orbit,
};

export const ADAPTER_VERSIONS: Record<string, string> = {
  "pf-hyperverse": "v2.4.1",
  "pf-decentraland": "v1.9.0",
  "pf-somnium": "v1.3.2",
  "pf-voxels": "v1.1.7",
  "pf-spatial": "v0.9.0-rc3",
};

export function adapterVersion(id: string): string {
  return ADAPTER_VERSIONS[id] ?? "v1.0.0";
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
