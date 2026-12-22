"use client";

import { Check, Copy, Share2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/ui/toast";

/** Copy-to-clipboard with visible success feedback (aria-live). */
export function CopyButton({
  value,
  label = "Copy",
  className,
  compact,
}: {
  value: string;
  label?: string;
  className?: string;
  compact?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = value;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setCopied(true);
    timer.current = setTimeout(() => setCopied(false), 1800);
  };

  return (
    <button
      type="button"
      onClick={copy}
      aria-label={copied ? "Copied" : label}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-lg border border-line bg-raised/50 px-2.5 py-1.5 font-mono text-[11px] text-muted transition-all hover:border-accent/40 hover:text-ink",
        compact && "px-2 py-1",
        className
      )}
    >
      {copied ? <Check className="size-3.5 text-accent" /> : <Copy className="size-3.5" />}
      <span aria-live="polite">{copied ? "copied" : label}</span>
    </button>
  );
}

/** Web Share API with clipboard fallback. */
export function ShareButton({
  title,
  text,
  className,
}: {
  title: string;
  text?: string;
  className?: string;
}) {
  const { toast } = useToast();
  const share = async () => {
    const url = typeof window !== "undefined" ? window.location.href : "";
    if (navigator.share) {
      try {
        await navigator.share({ title, text, url });
        return;
      } catch {
        /* user dismissed — not an error */
      }
    } else {
      try {
        await navigator.clipboard.writeText(url);
        toast({ kind: "success", title: "Link copied", body: url.slice(0, 60) + "…" });
      } catch {
        toast({ kind: "info", title: "Share", body: url });
      }
    }
  };
  return (
    <button
      type="button"
      onClick={share}
      aria-label={`Share ${title}`}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-lg border border-line bg-raised/50 px-2.5 py-1.5 text-[11px] font-medium text-muted transition-all hover:border-violet/40 hover:text-ink",
        className
      )}
    >
      <Share2 className="size-3.5" />
      Share
    </button>
  );
}
