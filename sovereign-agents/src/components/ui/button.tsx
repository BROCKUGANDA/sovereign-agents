"use client";

import Link from "next/link";
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/utils";

type Variant = "primary" | "secondary" | "ghost" | "outline" | "danger" | "gold";
type Size = "sm" | "md" | "lg";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  href?: string;
  icon?: ReactNode;
  trailing?: ReactNode;
  full?: boolean;
}

const variants: Record<Variant, string> = {
  primary:
    "bg-spectrum text-void font-semibold shadow-[0_0_28px_-6px_rgba(46,230,168,0.55)] hover:shadow-[0_0_44px_-6px_rgba(63,217,255,0.7)] hover:brightness-110 border border-accent/40",
  secondary:
    "bg-raised/80 text-ink border border-line hover:border-accent/45 hover:bg-edge/80 backdrop-blur",
  ghost: "text-muted hover:text-ink hover:bg-raised/60 border border-transparent",
  outline:
    "border border-accent/40 text-accent hover:bg-accent/10 hover:border-accent/70",
  danger:
    "bg-danger/15 text-danger border border-danger/40 hover:bg-danger/25",
  gold: "bg-gold/15 text-gold border border-gold/40 hover:bg-gold/25",
};

const sizes: Record<Size, string> = {
  sm: "h-8 px-3.5 text-xs gap-1.5 rounded-lg",
  md: "h-10 px-5 text-sm gap-2 rounded-xl",
  lg: "h-12 px-7 text-[15px] gap-2.5 rounded-xl",
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "secondary", size = "md", href, icon, trailing, full, className, children, ...rest },
  ref
) {
  const cls = cn(
    "inline-flex select-none items-center justify-center whitespace-nowrap font-medium tracking-tight transition-all duration-200 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-45",
    variants[variant],
    sizes[size],
    full && "w-full",
    className
  );
  const inner = (
    <>
      {icon}
      {children}
      {trailing}
    </>
  );
  if (href) {
    return (
      <Link href={href} className={cls}>
        {inner}
      </Link>
    );
  }
  return (
    <button ref={ref} className={cls} {...rest}>
      {inner}
    </button>
  );
});
