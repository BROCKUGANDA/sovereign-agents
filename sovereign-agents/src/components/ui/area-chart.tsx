"use client";

import { useMemo, useState } from "react";
import { formatEth } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface ChartPoint {
  t: number;
  v: number;
}

const PAD = { l: 8, r: 8, t: 14, b: 22 };

/**
 * Themeable SVG area chart with hover crosshair + tooltip.
 * Fully client-side, no dependencies; keyboard users can arrow through points.
 */
export function AreaChart({
  data,
  className,
  height = 180,
  color = "#2ee6a8",
  formatValue = (v: number) => formatEth(v) + " ETH",
  ariaLabel,
}: {
  data: ChartPoint[];
  className?: string;
  height?: number;
  color?: string;
  formatValue?: (v: number) => string;
  ariaLabel?: string;
}) {
  const [focusIdx, setFocusIdx] = useState<number | null>(null);
  const W = 640;
  const H = height;

  const geom = useMemo(() => {
    if (data.length < 2) return null;
    const vs = data.map((d) => d.v);
    const min = Math.min(...vs);
    const max = Math.max(...vs);
    const span = max - min || 1;
    const x = (i: number) => PAD.l + (i / (data.length - 1)) * (W - PAD.l - PAD.r);
    const y = (v: number) => PAD.t + (1 - (v - min) / span) * (H - PAD.t - PAD.b);
    const pts = data.map((d, i) => `${x(i).toFixed(1)},${y(d.v).toFixed(1)}`).join(" ");
    return { min, max, x, y, pts, span };
  }, [data, H]);

  if (!geom) {
    return <div className={cn("flex h-32 items-center justify-center text-xs text-faint", className)}>Not enough data</div>;
  }

  const first = data[0].v;
  const last = data[data.length - 1].v;
  const delta = ((last - first) / first) * 100;
  const up = delta >= 0;
  const stroke = up ? color : "var(--color-danger)";
  const focused = focusIdx !== null ? data[focusIdx] : null;

  return (
    <figure className={className}>
      <figcaption className="sr-only">{ariaLabel ?? `Chart from ${formatValue(first)} to ${formatValue(last)}, change of ${delta.toFixed(1)} percent`}</figcaption>
      <div className="mb-2 flex items-baseline justify-between">
        <span className="font-display text-lg font-semibold text-ink">{formatValue(last)}</span>
        <span className={cn("font-mono text-xs", up ? "text-accent" : "text-danger")}>
          {up ? "▲" : "▼"} {Math.abs(delta).toFixed(1)}%
        </span>
      </div>
      <div className="relative">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full"
          role="img"
          tabIndex={0}
          aria-hidden="true"
          onMouseLeave={() => setFocusIdx(null)}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") { e.preventDefault(); setFocusIdx((i) => Math.min(data.length - 1, (i ?? 0) + 1)); }
            if (e.key === "ArrowLeft") { e.preventDefault(); setFocusIdx((i) => Math.max(0, (i ?? data.length - 1) - 1)); }
          }}
        >
          <defs>
            <linearGradient id="area-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={stroke} stopOpacity="0.32" />
              <stop offset="100%" stopColor={stroke} stopOpacity="0.02" />
            </linearGradient>
          </defs>
          {[0.25, 0.5, 0.75].map((f) => (
            <line key={f} x1={PAD.l} x2={W - PAD.r} y1={PAD.t + f * (H - PAD.t - PAD.b)} y2={PAD.t + f * (H - PAD.t - PAD.b)} stroke="var(--color-line)" strokeWidth="1" />
          ))}
          <polygon points={`${PAD.l},${H - PAD.b} ${geom.pts} ${W - PAD.r},${H - PAD.b}`} fill="url(#area-fill)" />
          <polyline points={geom.pts} fill="none" stroke={stroke} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
          {focusIdx !== null && (
            <g>
              <line x1={geom.x(focusIdx)} x2={geom.x(focusIdx)} y1={PAD.t} y2={H - PAD.b} stroke={stroke} strokeWidth="1" strokeDasharray="3 3" />
              <circle cx={geom.x(focusIdx)} cy={geom.y(data[focusIdx].v)} r="4" fill={stroke} stroke="var(--color-void)" strokeWidth="2" />
            </g>
          )}
        </svg>
        {/* pointer events mapped over the SVG for hover/focus tracking */}
        <div
          className="absolute inset-0"
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = (e.clientX - rect.left) / rect.width;
            setFocusIdx(Math.max(0, Math.min(data.length - 1, Math.round(ratio * (data.length - 1)))));
          }}
          aria-hidden="true"
        />
        {focused && (
          <div
            className="glass pointer-events-none absolute top-1 z-10 rounded-lg px-2.5 py-1.5 text-[11px]"
            style={{ left: `${(focusIdx! / (data.length - 1)) * 100}%`, transform: "translateX(-50%)" }}
          >
            <span className="font-mono text-ink">{formatValue(focused.v)}</span>
            <span className="ml-2 text-faint">{new Date(focused.t).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}</span>
          </div>
        )}
      </div>
    </figure>
  );
}
