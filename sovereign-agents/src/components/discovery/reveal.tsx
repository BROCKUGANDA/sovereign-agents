import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/* Lightweight static wrappers: content is server-rendered and visible on first
   paint (no JS-gated opacity/transform and no animation library in the bundle). */

export function Reveal({
  children,
  className,
}: {
  children: ReactNode;
  delay?: number;
  y?: number;
  className?: string;
}) {
  return <div className={className}>{children}</div>;
}

export function StaggerGrid({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={className}>{children}</div>;
}

export function StaggerItem({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("h-full", className)}>{children}</div>;
}
