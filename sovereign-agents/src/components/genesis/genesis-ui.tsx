"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { GENESIS_TIERS, type GenesisTier } from "@/lib/genesis";
import { detectWebGL, getVfxProfile, resolvePresentation, type IntroEvent } from "@/lib/genesis/vfx-registry";
import { cn } from "@/lib/utils";

const GenesisVfxCanvas = dynamic(() => import("./genesis-vfx-canvas"), { ssr: false, loading: () => null });

/* ── tier emblem ─────────────────────────────────────────── */

export function TierEmblem({ tier, size = 44, className }: { tier: GenesisTier; size?: number; className?: string }) {
  return (
    <span
      className={cn("relative inline-flex shrink-0 items-center justify-center rounded-xl border font-display font-bold", className)}
      style={{
        width: size,
        height: size,
        borderColor: `${tier.color}66`,
        background: `radial-gradient(circle at 30% 25%, ${tier.color}33, transparent 70%), ${tier.color}0f`,
        color: tier.color,
        fontSize: size * 0.42,
        boxShadow: `0 0 24px -10px ${tier.accent}`,
      }}
      aria-hidden="true"
    >
      {tier.numeral}
    </span>
  );
}

export function TierBadge({ tier, className }: { tier: GenesisTier; className?: string }) {
  return (
    <span
      className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em]", className)}
      style={{ borderColor: `${tier.color}66`, color: tier.color, backgroundColor: `${tier.color}14` }}
    >
      <span aria-hidden="true">✦</span>
      {tier.name}
      <span className="opacity-70">· {tier.rarityLabel}</span>
    </span>
  );
}

export function TierChip({ tierId, className }: { tierId: string; className?: string }) {
  const tier = GENESIS_TIERS.find((t) => t.id === tierId) ?? GENESIS_TIERS[0];
  return <TierBadge tier={tier} className={className} />;
}

/**
 * Rich genesis reveal: tier-tinted stage, orbited identity glyph and the agent
 * portrait. `stage` advances the visible effects; `reduced` disables motion.
 */
export function GenesisStage({
  tier,
  glyphSvg,
  portrait,
  agentName,
  stage,
  reduced,
  className,
  seed = "agent",
  event = "genesis",
}: {
  tier: GenesisTier;
  glyphSvg: string;
  portrait: ReactNode;
  agentName: string;
  stage: number;
  reduced?: boolean;
  className?: string;
  seed?: string;
  event?: IntroEvent;
}) {
  const style = {
    "--tier-color": tier.color,
    "--tier-accent": tier.accent,
  } as CSSProperties;
  const profile = getVfxProfile(tier.id, event);

  const [presentation, setPresentation] = useState<{ mode: "webgl" | "2d" | "static"; quality: "high" | "medium" | "low" }>({ mode: "2d", quality: "low" });

  /* Presentation mode is derived from device capabilities. Values are resolved
     after mount in a deferred task (client-only APIs: matchMedia,
     navigator.connection, WebGL context detection) so SSR renders the safe
     2D/low fallback without a cascading synchronous render. */
  useEffect(() => {
    const timer = setTimeout(() => {
      const isMobile = window.matchMedia("(max-width: 767px)").matches;
      let saveData = false;
      try {
        const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
        saveData = !!nav.connection?.saveData;
      } catch {
        saveData = false;
      }
      const res = resolvePresentation({ tierId: tier.id, event, reducedMotion: reduced, webglSupported: detectWebGL(), isMobile, saveData });
      setPresentation({ mode: res.mode, quality: res.quality });
    }, 0);
    return () => clearTimeout(timer);
  }, [tier.id, event, reduced]);

  return (
    <div
      style={style}
      data-vfx-profile={profile.id}
      data-vfx-mode={presentation.mode}
      data-vfx-quality={presentation.quality}
      className={cn(
        "relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-3xl border",
        "border-[color:var(--tier-color)]/30 bg-obsidian",
        className
      )}
      aria-label={`${profile.label} stage for ${agentName}`}
    >
      {/* WebGL tier effects — lazy-loaded, paused off-screen, disabled for reduced motion */}
      {presentation.mode === "webgl" && (
        <GenesisVfxCanvas
          tierId={tier.id}
          color={tier.color}
          accent={tier.accent}
          rank={tier.rank}
          stage={stage}
          quality={presentation.quality}
          camera={profile.camera}
          seed={seed}
          className="pointer-events-none absolute inset-0 z-[1]"
        />
      )}
      <span className="sr-only">{reduced ? profile.reducedMotion.summary : `${profile.label}: ${profile.effects.join(", ")}`}</span>
      {/* radial aura */}
      <div
        className={cn("pointer-events-none absolute inset-0", !reduced && "animate-pulse-glow")}
        style={{
          background: `radial-gradient(circle at 50% 45%, ${tier.color}33, transparent 62%)`,
          opacity: stage >= 2 ? 1 : 0.4,
          transition: "opacity 900ms ease",
        }}
        aria-hidden="true"
      />
      {/* orbital rings */}
      {stage >= 1 &&
        Array.from({ length: tier.rank + 1 }, (_, i) => {
          const size = 58 + i * 14;
          return (
            <span
              key={i}
              aria-hidden="true"
              className={cn("pointer-events-none absolute rounded-full border", !reduced && "animate-spin-slower")}
              style={{
                width: `${size}%`,
                height: `${size}%`,
                borderColor: `${i % 2 ? tier.accent : tier.color}${i === 0 ? "66" : "33"}`,
                borderStyle: i === tier.rank ? "dashed" : "solid",
                animationDuration: `${30 + i * 14}s`,
                animationDirection: i % 2 ? "reverse" : "normal",
              }}
            />
          );
        })}
      {/* portrait appears at stage >= 3 */}
      <div
        className="relative z-10 flex size-[72%] items-center justify-center transition-all duration-1000"
        style={{
          opacity: stage >= 3 ? 1 : stage >= 2 ? 0.45 : 0,
          transform: stage >= 3 ? "scale(1)" : "scale(0.82)",
          filter: stage >= 3 ? "none" : "blur(6px)",
        }}
      >
        <div className="size-full overflow-hidden rounded-2xl">{portrait}</div>
      </div>
      {/* identity glyph overlay */}
      <div
        className="pointer-events-none absolute left-4 top-4 z-20 transition-all duration-1000"
        style={{ opacity: stage >= 1 ? 1 : 0, transform: stage >= 1 ? "scale(1)" : "scale(0.5)" }}
        dangerouslySetInnerHTML={{ __html: glyphSvg }}
        aria-hidden="true"
      />
      {/* scan line */}
      {!reduced && stage >= 2 && stage < 6 && (
        <div className="pointer-events-none absolute inset-x-0 top-0 h-24 animate-scanline" style={{ background: `linear-gradient(to bottom, transparent, ${tier.accent}33, transparent)` }} aria-hidden="true" />
      )}
      {/* tier numeral watermark */}
      {stage >= 4 && (
        <span
          className="pointer-events-none absolute right-4 top-4 font-display text-3xl font-bold opacity-70"
          style={{ color: tier.color }}
          aria-hidden="true"
        >
          {tier.numeral}
        </span>
      )}
    </div>
  );
}

/* ── reveal phase state machine ─────────────────────────────
   Phases align with the mint post-check and play only AFTER the mint is
   verified with the on-chain record. */

export const REVEAL_PHASES = [
  { id: "verified", label: "On-chain mint verified" },
  { id: "genesis", label: "Genesis initialisation" },
  { id: "manifestation", label: "Manifestation" },
  { id: "identity", label: "Identity reveal" },
  { id: "capabilities", label: "Capability reveal" },
  { id: "passport", label: "Passport generated" },
  { id: "complete", label: "Complete" },
] as const;

export function RevealProgress({ stage }: { stage: number }) {
  return (
    <ol className="flex flex-wrap gap-2" aria-label="Genesis reveal progress">
      {REVEAL_PHASES.map((p, i) => (
        <li
          key={p.id}
          className={cn(
            "rounded-full border px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] transition-colors",
            i < stage ? "border-accent/40 bg-accent/10 text-accent" : i === stage ? "border-ink/40 bg-raised text-ink" : "border-line text-faint"
          )}
          aria-current={i === stage ? "step" : undefined}
        >
          {i < stage ? "✓ " : i === stage ? "● " : "○ "}
          {p.label}
        </li>
      ))}
    </ol>
  );
}

export function AttributionNote() {
  return (
    <p className="text-[11px] leading-relaxed text-faint">
      Genesis tier describes creation and collection scarcity. Competitive rank comes only from verified Arena results and is never combined with rarity.
    </p>
  );
}

export function GenesisLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="text-accent hover:underline">
      {children}
    </Link>
  );
}
