"use client";

import Link from "next/link";
import { Compass, Repeat, Sparkles, FileText, Home } from "lucide-react";

const SUGGESTIONS = [
  { href: "/explore", label: "Explore Agents", icon: Compass },
  { href: "/marketplace", label: "Sovereign Exchange", icon: Repeat },
  { href: "/create", label: "Forge an Agent", icon: Sparkles },
  { href: "/docs", label: "Documentation", icon: FileText },
];

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[80vh] max-w-2xl flex-col items-center justify-center px-6 pt-24 text-center">
      <p className="micro text-accent">error 404 · identity not resolved</p>
      <h1 className="mt-4 font-display text-5xl font-bold tracking-tight text-ink sm:text-6xl">
        Lost in the <span className="text-spectrum">void</span>
      </h1>
      <p className="mt-5 max-w-md text-[15px] leading-relaxed text-muted">
        The coordinates you followed do not resolve to any agent, listing, or page in this
        constellation. The signal may have drifted — or the identity was never minted.
      </p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/"
          className="inline-flex h-11 items-center gap-2 rounded-xl border border-accent/40 bg-accent/10 px-5 text-sm font-semibold text-accent transition-colors hover:bg-accent/20"
        >
          <Home className="size-4" aria-hidden="true" />
          Return home
        </Link>
        <button
          onClick={() => (window.location.href = "/explore")}
          className="inline-flex h-11 items-center gap-2 rounded-xl border border-line bg-raised/50 px-5 text-sm font-medium text-muted transition-colors hover:text-ink"
        >
          <Compass className="size-4" aria-hidden="true" />
          Explore agents
        </button>
      </div>
      <div className="mt-12 w-full max-w-md">
        <p className="micro mb-4">popular destinations</p>
        <div className="grid grid-cols-2 gap-2">
          {SUGGESTIONS.map((s) => (
            <Link
              key={s.href}
              href={s.href}
              className="panel panel-hover flex items-center gap-2.5 px-4 py-3 text-left text-[13px] font-medium text-muted"
            >
              <s.icon className="size-4 text-accent" aria-hidden="true" />
              {s.label}
            </Link>
          ))}
        </div>
      </div>
      <p className="mt-10 font-mono text-[10px] tracking-wider text-faint">
        TIP — PRESS ⌘K ANYWHERE TO SEARCH THE ENTIRE PLATFORM
      </p>
    </div>
  );
}
