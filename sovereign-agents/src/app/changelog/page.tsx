import type { Metadata } from "next";
import Link from "next/link";
import { Megaphone, Sparkles, ArrowRight } from "lucide-react";
import { getAnnouncements } from "@/lib/db";
import { Badge } from "@/components/ui/badge";
import { Panel } from "@/components/ui/panel";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Changelog & News",
  description: "Product updates, releases and announcements for Sovereign Agents.",
};

const tone = (kind: string) => (kind === "success" ? "accent" : kind === "warning" ? "gold" : "cyan");

export default function ChangelogPage() {
  const announcements = getAnnouncements(true);
  return (
    <div className="mx-auto max-w-5xl px-6 pb-24 pt-28 md:pt-32">
      <div className="micro text-accent">Platform updates</div>
      <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight text-ink md:text-5xl">
        Changelog <span className="text-spectrum">&amp; News</span>
      </h1>
      <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted">
        Every product announcement published on Sovereign Agents. Active broadcasts also appear on the homepage banner.
      </p>

      <div className="mt-10 space-y-4">
        {announcements.length === 0 ? (
          <Panel className="p-8 text-center text-sm text-muted">No announcements have been published yet.</Panel>
        ) : (
          announcements.map((a) => (
            <Panel key={a.id} className="p-6">
              <div className="flex flex-wrap items-center gap-3">
                <span className="flex size-9 items-center justify-center rounded-xl border border-line bg-raised/40 text-accent">
                  <Megaphone className="size-4" aria-hidden="true" />
                </span>
                <Badge tone={tone(a.kind)}>{a.kind}</Badge>
                <h2 className="font-display text-xl font-semibold tracking-tight text-ink">{a.title}</h2>
                <time className="ml-auto font-mono text-[10px] uppercase tracking-wider text-faint" dateTime={a.at}>
                  {new Date(a.at).toUTCString().slice(0, 16)}
                </time>
              </div>
              <p className="mt-4 text-sm leading-relaxed text-muted">{a.body}</p>
              {a.cta && (
                <Link href={a.cta.href} className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:underline">
                  {a.cta.label}
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              )}
            </Panel>
          ))
        )}
      </div>

      <Panel className="mt-10 flex flex-wrap items-center gap-4 p-6">
        <Sparkles className="size-5 text-violet" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-ink">Check the live network directory</div>
          <p className="mt-0.5 text-xs text-faint">RPC status, deployed contract suites and native-token prices across every network.</p>
        </div>
        <Link href="/networks" className="inline-flex items-center gap-1.5 text-sm font-medium text-cyanx hover:underline">
          View networks <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      </Panel>
    </div>
  );
}
