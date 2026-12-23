import { cn } from "@/lib/utils";

/**
 * Custom Arena world glyphs — geometric constellation marks drawn for the
 * Sovereign Agents theme. No emoji, no platform-dependent icon fonts: every
 * glyph inherits `currentColor`, so it tints with the world palette in both
 * dark and light mode.
 */
export function WorldGlyph({ world, size = 18, className }: { world: string; size?: number; className?: string }) {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.45,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
    "data-world-glyph": world,
    className: cn("shrink-0", className),
  };

  switch (world) {
    case "combat":
      return (
        <svg {...common}>
          <path d="M5.2 18.8 18.8 5.2" />
          <path d="M18.8 18.8 5.2 5.2" />
          <path d="M15.5 5.2h3.3v3.3" />
          <path d="M8.5 5.2H5.2v3.3" />
          <path d="m4.4 19.6 2.4-2.4M19.6 19.6l-2.4-2.4" opacity=".55" />
          <path d="m12 9.4 2.6 2.6-2.6 2.6L9.4 12 12 9.4Z" fill="currentColor" fillOpacity=".22" />
          <circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" />
        </svg>
      );
    case "intelligence":
      return (
        <svg {...common}>
          <path d="M5.5 6.5 12 12l6.5-5.5M5.5 17.5 12 12l6.5 5.5" opacity=".65" />
          <path d="M5.5 6.5v11M18.5 6.5v11" opacity=".35" strokeDasharray="1.5 2.4" />
          <circle cx="12" cy="12" r="2.2" fill="currentColor" fillOpacity=".2" />
          <circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" />
          <circle cx="5.5" cy="6.5" r="1.5" fill="currentColor" stroke="none" />
          <circle cx="18.5" cy="6.5" r="1.5" fill="currentColor" stroke="none" />
          <circle cx="5.5" cy="17.5" r="1.5" fill="currentColor" stroke="none" />
          <circle cx="18.5" cy="17.5" r="1.5" fill="currentColor" stroke="none" />
          <circle cx="12" cy="3.6" r="1.1" fill="currentColor" stroke="none" />
          <circle cx="12" cy="20.4" r="1.1" fill="currentColor" stroke="none" />
        </svg>
      );
    case "economy":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="8.3" strokeDasharray="2 3" opacity=".55" />
          <path d="M7.8 16.2v-3.4M12 16.2V8.6M16.2 16.2V5.4" />
          <path d="m5.8 8.4 2-2 2 2M10 5.4l2-2 2 2M14.2 2.8l2-1.8 2 1.8" opacity=".75" />
          <circle cx="7.8" cy="5.4" r="1.1" fill="currentColor" stroke="none" />
          <circle cx="12" cy="2.8" r="1.1" fill="currentColor" stroke="none" />
          <circle cx="16.2" cy="1.8" r="1.1" fill="currentColor" stroke="none" />
          <path d="M4.5 19.8h15" opacity=".55" />
        </svg>
      );
    case "exploration":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="8" opacity=".5" />
          <circle cx="12" cy="12" r="5.2" strokeDasharray="1.4 2.4" opacity=".55" />
          <path d="m15.6 8.4-2 5.2-5.2 2 2-5.2 5.2-2Z" fill="currentColor" fillOpacity=".18" />
          <circle cx="12" cy="12" r="1.1" fill="currentColor" stroke="none" />
          <circle cx="19.8" cy="5.8" r="1.4" fill="currentColor" stroke="none" />
          <circle cx="4.2" cy="18.2" r="1" fill="currentColor" stroke="none" />
          <path d="M12 1.8v2.2M12 20v2.2M1.8 12H4M20 12h2.2" opacity=".55" />
        </svg>
      );
    case "cooperative":
      return (
        <svg {...common}>
          <circle cx="9" cy="12" r="5.2" />
          <circle cx="15" cy="12" r="5.2" opacity=".85" />
          <circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" />
          <circle cx="3.8" cy="7.4" r="1.1" fill="currentColor" stroke="none" />
          <circle cx="20.2" cy="16.6" r="1.1" fill="currentColor" stroke="none" />
          <path d="M5.4 4.2 7 5.8M18.6 19.8 17 18.2" opacity=".5" />
        </svg>
      );
    case "adversarial":
      return (
        <svg {...common}>
          <path d="M12 2.8 19 6.2v5.7c0 4-3 6.6-7 8.8-4-2.2-7-4.8-7-8.8V6.2L12 2.8Z" />
          <path d="M12 6.6v5.1l3.1 3.1" />
          <path d="m9 14.8-2.2 2.2M18.2 7.8l1.8-1.8" opacity=".55" />
          <circle cx="12" cy="11.7" r="1.15" fill="currentColor" stroke="none" />
          <circle cx="4.4" cy="4.4" r="1.1" fill="currentColor" stroke="none" />
          <circle cx="19.6" cy="19.6" r="1.1" fill="currentColor" stroke="none" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="7.5" opacity=".55" />
          <circle cx="12" cy="12" r="2" fill="currentColor" fillOpacity=".2" />
          <circle cx="19" cy="6" r="1.4" fill="currentColor" stroke="none" />
        </svg>
      );
  }
}
