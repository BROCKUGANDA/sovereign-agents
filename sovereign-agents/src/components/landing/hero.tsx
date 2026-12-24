"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { Component, useEffect, useState, type ReactNode } from "react";
import { ArrowRight, Sparkles, Orbit, Globe2 } from "lucide-react";

/**
 * The 3D constellation is a progressive enhancement: it is never part of the
 * initial JS bundle on mobile or for reduced-motion users. Desktop loads the
 * WebGL chunk after the page is interactive and idle.
 */
const HeroScene = dynamic(() => import("@/components/three/hero-scene").then((m) => m.HeroScene), {
  ssr: false,
  loading: () => null,
});

/** Probe WebGL before downloading/initialising Three.js. Headless or blocked-GPU
 * environments must keep the CSS hero instead of throwing into the route error
 * boundary (which would replace the page and cause a large layout shift). */
function supportsWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
    if (!gl) return false;
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}

/** Scene failures are non-fatal: keep the static hero backdrop. */
class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    /* progressive enhancement only — no user-facing error */
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function Hero({ stats }: { stats: { agents: number; volumeEth: number; deployments: number; creators: number; floors: number } }) {
  const [showScene, setShowScene] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia("(max-width: 767px)").matches) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!supportsWebGL()) return;

    const start = () => setShowScene(true);
    const w = window as typeof window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    let idleId: number | undefined;
    let timeoutId: number | undefined;
    if (w.requestIdleCallback) idleId = w.requestIdleCallback(start, { timeout: 1600 });
    else timeoutId = window.setTimeout(start, 800);
    return () => {
      if (idleId !== undefined) w.cancelIdleCallback?.(idleId);
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
    };
  }, []);

  return (
    <section className="relative flex min-h-[100svh] items-center overflow-hidden pt-28 pb-16">
      <div className="absolute inset-0" aria-hidden="true">
        <div className="hero-fallback size-full" />
        {showScene && (
          <SceneBoundary>
            <HeroScene className="absolute inset-0 size-full" />
          </SceneBoundary>
        )}
      </div>
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-void via-void/55 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-void to-transparent" />

      <div className="relative mx-auto w-full max-w-7xl px-6">
        <div className="max-w-3xl">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-2 rounded-full border border-accent/30 bg-accent/10 px-3.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-accent">
              <Orbit className="size-3" />
              Agent NFT infrastructure
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border border-gold/30 bg-gold/10 px-3.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-gold">
              <span className="size-1.5 animate-pulse-glow rounded-full bg-gold" />
              Live devnet preview
            </span>
          </div>

          <h1 className="mt-8 font-display text-[13.5vw] font-bold leading-[0.98] tracking-[-0.03em] text-ink sm:text-7xl lg:text-[86px]">
            Every agent
            <br />
            has an <span className="text-spectrum text-glow">identity.</span>
          </h1>

          <p className="mt-7 max-w-xl text-lg leading-relaxed text-muted">
            Sovereign Agents is the open infrastructure for creating, minting, trading, licensing and deploying
            intelligent digital entities — with verifiable provenance, across every corner of the metaverse.
          </p>

          <div className="mt-10 flex flex-wrap items-center gap-4">
            <Link
              href="/create"
              prefetch={false}
              className="group inline-flex h-13 items-center gap-2.5 rounded-xl bg-spectrum px-7 py-4 text-[15px] font-semibold text-void shadow-[0_0_44px_-10px_rgba(46,230,168,0.8)] transition-all hover:brightness-110 active:scale-[0.98]"
            >
              <Sparkles className="size-4" />
              Forge your first agent
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
            </Link>
            <Link
              href="/marketplace"
              prefetch={false}
              className="inline-flex items-center gap-2.5 rounded-xl border border-line bg-raised/50 px-7 py-4 text-[15px] font-medium text-ink backdrop-blur transition-all hover:border-accent/40 hover:shadow-[0_0_30px_-10px_rgba(46,230,168,0.5)]"
            >
              <Globe2 className="size-4 text-accent" />
              Explore the Exchange
            </Link>
          </div>

          <div className="mt-14 grid max-w-2xl grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line/60 backdrop-blur sm:grid-cols-4">
            {[
              { label: "Agents minted", value: `${stats.agents}` },
              { label: "Exchange volume", value: `${stats.volumeEth} ETH` },
              { label: "Metaverse deployments", value: `${stats.deployments}` },
              { label: "Creators", value: `${stats.creators}` },
            ].map((s) => (
              <div key={s.label} className="bg-obsidian/80 px-5 py-4">
                <div className="font-display text-xl font-semibold text-ink">{s.value}</div>
                <div className="micro mt-1 !text-[8px]">{s.label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Scroll hint: only shown on tall viewports where it has clear space
          below the hero content (never overlaps the stats bar). */}
      <div
        className="scroll-hint pointer-events-none absolute bottom-5 left-1/2 hidden -translate-x-1/2 flex-col items-center gap-2 [@media(min-height:960px)]:flex"
        aria-hidden="true"
      >
        <span className="micro !text-[8px]">scroll to enter the constellation</span>
        <div className="h-9 w-px bg-gradient-to-b from-accent/70 to-transparent" />
      </div>
    </section>
  );
}
