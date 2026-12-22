"use client";

import { Star } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

/** Star rating — display mode and interactive mode (radiogroup pattern). */
export function RatingStars({
  value,
  onChange,
  size = "sm",
  className,
  label,
}: {
  value: number;
  onChange?: (v: number) => void;
  size?: "sm" | "md" | "lg";
  className?: string;
  label?: string;
}) {
  const [hover, setHover] = useState(0);
  const interactive = !!onChange;
  const shown = hover || value;
  const px = size === "lg" ? "size-5" : size === "md" ? "size-4" : "size-3.5";

  if (!interactive) {
    return (
      <span className={cn("inline-flex items-center gap-0.5", className)} role="img" aria-label={`${value} out of 5 stars`}>
        {[1, 2, 3, 4, 5].map((i) => (
          <Star key={i} className={cn(px, i <= Math.round(value) ? "fill-gold text-gold" : "text-faint")} aria-hidden="true" />
        ))}
      </span>
    );
  }

  return (
    <div
      role="radiogroup"
      aria-label={label ?? "Rating"}
      className={cn("inline-flex items-center gap-1", className)}
      onMouseLeave={() => setHover(0)}
    >
      {[1, 2, 3, 4, 5].map((i) => (
        <button
          key={i}
          type="button"
          role="radio"
          aria-checked={value === i}
          aria-label={`${i} star${i > 1 ? "s" : ""}`}
          onMouseEnter={() => setHover(i)}
          onClick={() => onChange?.(i)}
          className="touch-target flex items-center justify-center rounded transition-transform hover:scale-110"
        >
          <Star className={cn(px, i <= shown ? "fill-gold text-gold" : "text-faint")} aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}

/** Compact "4.8 ★ (12)" summary chip. */
export function RatingSummary({ rating, count, className }: { rating: number; count: number; className?: string }) {
  if (!count) return <span className={cn("text-xs text-faint", className)}>No reviews yet</span>;
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs text-muted", className)}>
      <Star className="size-3.5 fill-gold text-gold" aria-hidden="true" />
      <span className="font-semibold text-ink">{rating.toFixed(1)}</span>
      <span className="text-faint">({count})</span>
    </span>
  );
}
