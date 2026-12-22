"use client";

import { ClipboardCopy, Sparkles } from "lucide-react";
import { Badge, MicroLabel } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-share";
import { EmptyState } from "@/components/ui/empty-state";
import { Panel } from "@/components/ui/panel";
import { useToast } from "@/components/ui/toast";
import { formatNumber } from "@/lib/format";
import type { PromptTemplate } from "@/lib/types";

/* ── prompt library ───────────────────────────────────────
   Server-seeded templates (passed down from the workshop).
   "Use" stages the body in the test playground or copies it. */

export function PromptLibrary({
  templates,
  onUse,
}: {
  templates: PromptTemplate[];
  onUse?: (template: PromptTemplate) => void;
}) {
  const { toast } = useToast();

  const copyBody = async (t: PromptTemplate) => {
    try {
      await navigator.clipboard.writeText(t.body);
      toast({ kind: "success", title: "Template copied", body: `“${t.name}” is on your clipboard.` });
    } catch {
      toast({ kind: "info", title: "Template ready", body: `Select and copy the preview of “${t.name}” below.` });
    }
  };

  const use = (t: PromptTemplate) => {
    if (onUse) {
      onUse(t);
      return;
    }
    void copyBody(t);
  };

  if (templates.length === 0) {
    return (
      <Panel className="p-6">
        <EmptyState
          icon={<Sparkles className="size-7" />}
          title="No prompt templates yet"
          body="Field-tested prompt scaffolds will appear here once the library is seeded."
        />
      </Panel>
    );
  }

  return (
    <Panel className="space-y-5 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <MicroLabel className="text-accent">prompt library · {templates.length} templates</MicroLabel>
        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-faint">sorted by field usage</span>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {templates.map((t) => (
          <article
            key={t.id}
            className="flex flex-col rounded-xl border border-line bg-obsidian/50 p-4 transition-colors hover:border-line/80"
            aria-label={`Prompt template ${t.name}`}
          >
            <div className="flex items-start justify-between gap-3">
              <h4 className="min-w-0 text-[13px] font-semibold leading-snug text-ink">{t.name}</h4>
              <Badge tone="violet">{t.category}</Badge>
            </div>
            <p className="mt-2.5 line-clamp-4 flex-1 font-mono text-[11px] leading-relaxed text-muted">{t.body}</p>
            <div className="mt-4 flex items-center justify-between gap-2 border-t border-line pt-3">
              <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-faint">
                {formatNumber(t.uses)} uses
              </span>
              <div className="flex items-center gap-2">
                <CopyButton value={t.body} label="copy" compact />
                <Button variant="primary" size="sm" icon={<Sparkles className="size-3.5" />} onClick={() => use(t)}>
                  Use{onUse ? "" : " (copy)"}
                </Button>
              </div>
            </div>
          </article>
        ))}
      </div>

      <p className="border-t border-line pt-4 text-[11px] leading-relaxed text-faint">
        <ClipboardCopy className="mr-1 inline size-3 align-[-2px]" />
        “Use” {onUse ? "stages the template in the Playground console" : "copies the body to your clipboard"} — placeholders
        like <span className="font-mono text-muted">{"{region}"}</span> are meant to be filled in before running.
      </p>
    </Panel>
  );
}
