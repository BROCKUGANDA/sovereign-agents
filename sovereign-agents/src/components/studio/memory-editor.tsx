"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Brain, Pin, PinOff, Plus, Search, Trash2 } from "lucide-react";
import { Badge, MicroLabel } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/empty-state";
import { Panel } from "@/components/ui/panel";
import { useToast } from "@/components/ui/toast";
import { cn, uid } from "@/lib/utils";

/* ── agent memory core ────────────────────────────────────
   Server-persisted per agent through /api/agents/[id]/memory
   (GET on mount, PUT on every change). A localStorage mirror
   keeps the UI usable while the request is in flight. */

export interface MemoryEntry {
  id: string;
  label: string;
  content: string;
  pinned: boolean;
}

const MAX_CONTENT = 2000;
const MAX_LABEL = 60;

const EMPTY: MemoryEntry[] = [];

function isMemoryEntry(v: unknown): v is MemoryEntry {
  if (!v || typeof v !== "object") return false;
  const e = v as Partial<MemoryEntry>;
  return typeof e.id === "string" && typeof e.label === "string" && typeof e.content === "string" && typeof e.pinned === "boolean";
}

function parseEntries(raw: string | null): MemoryEntry[] {
  if (!raw) return EMPTY;
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isMemoryEntry) : EMPTY;
  } catch {
    return EMPTY;
  }
}

function readCache(key: string): MemoryEntry[] {
  try {
    return parseEntries(window.localStorage.getItem(key));
  } catch {
    return EMPTY;
  }
}

function writeCache(key: string, entries: MemoryEntry[]) {
  try {
    window.localStorage.setItem(key, JSON.stringify(entries));
  } catch {
    /* storage blocked — server remains the source of truth */
  }
}

export function MemoryEditor({ agentId, agentName }: { agentId: string; agentName?: string }) {
  const { toast } = useToast();
  const storageKey = `agent-memory-${agentId}`;
  const who = agentName ?? "this agent";

  const [entries, setEntries] = useState<MemoryEntry[]>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [persisted, setPersisted] = useState(true);

  const [label, setLabel] = useState("");
  const [content, setContent] = useState("");
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);

  /* Load from the server on mount; fall back to the local mirror offline. */
  useEffect(() => {
    let cancelled = false;
    const fallback = readCache(storageKey);
    fetch(`/api/agents/${encodeURIComponent(agentId)}/memory`)
      .then(async (res) => {
        if (!res.ok) throw new Error(`Request failed (${res.status})`);
        return (await res.json()) as { entries: MemoryEntry[] };
      })
      .then((data) => {
        if (cancelled) return;
        setEntries(Array.isArray(data.entries) ? data.entries : []);
        setPersisted(true);
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setEntries(fallback);
        setPersisted(false);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [agentId, storageKey]);

  const commit = useCallback(
    async (next: MemoryEntry[], successTitle: string, successBody: string) => {
      setEntries(next);
      writeCache(storageKey, next);
      setSaving(true);
      try {
        const res = await fetch(`/api/agents/${encodeURIComponent(agentId)}/memory`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ entries: next }),
        });
        if (!res.ok) {
          const p = (await res.json().catch(() => ({}))) as { title?: string; detail?: string };
          throw new Error(p.detail ?? p.title ?? "The memory core rejected the write");
        }
        setPersisted(true);
        toast({ kind: "success", title: successTitle, body: successBody });
      } catch (e) {
        setPersisted(false);
        toast({
          kind: "error",
          title: "Saved locally only",
          body: e instanceof Error ? e.message : "The memory core is unreachable — the change is cached on this device.",
        });
      } finally {
        setSaving(false);
      }
    },
    [agentId, storageKey, toast]
  );

  const pinnedCount = useMemo(() => entries.filter((e) => e.pinned).length, [entries]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? entries.filter((e) => e.label.toLowerCase().includes(q) || e.content.toLowerCase().includes(q))
      : entries;
    return [...filtered].sort((a, b) => Number(b.pinned) - Number(a.pinned));
  }, [entries, query]);

  const add = () => {
    const cleanLabel = label.trim();
    const cleanContent = content.trim();
    if (!cleanLabel) {
      setError("Give this memory a label so the agent can index it.");
      return;
    }
    if (!cleanContent) {
      setError("Memory content cannot be empty.");
      return;
    }
    if (cleanLabel.length > MAX_LABEL) {
      setError(`Label is limited to ${MAX_LABEL} characters.`);
      return;
    }
    if (cleanContent.length > MAX_CONTENT) {
      setError(`Content is limited to ${MAX_CONTENT} characters.`);
      return;
    }
    setError(null);
    const entry: MemoryEntry = { id: uid("mem-"), label: cleanLabel, content: cleanContent, pinned: false };
    void commit([entry, ...entries], "Memory written", `“${cleanLabel}” was committed to ${who}’s memory core.`);
    setLabel("");
    setContent("");
  };

  const togglePin = (id: string) => {
    const entry = entries.find((e) => e.id === id);
    if (!entry) return;
    const next = entries.map((e) => (e.id === id ? { ...e, pinned: !e.pinned } : e));
    void commit(
      next,
      entry.pinned ? "Memory unpinned" : "Memory pinned",
      entry.pinned
        ? `“${entry.label}” drops back into the rotating context window.`
        : `“${entry.label}” stays loaded in every session for ${who}.`
    );
  };

  const remove = (id: string) => {
    const entry = entries.find((e) => e.id === id);
    const next = entries.filter((e) => e.id !== id);
    void commit(next, "Memory purged", entry ? `“${entry.label}” was removed from the memory core.` : "Entry removed.");
  };

  return (
    <Panel className="space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <MicroLabel className="text-accent">memory core · knowledge base</MicroLabel>
        <span className="font-mono text-xs text-faint">
          {loading ? "loading…" : `${entries.length} entries · ${pinnedCount} pinned`}
        </span>
      </div>
      <p className="text-xs leading-relaxed text-muted">
        Pinned entries stay loaded in every session; the rest rotate in and out of {who}’s context window.
        The core is stored on the server for this agent — it is not part of the on-chain identity.
      </p>

      {!persisted && !loading && (
        <p role="alert" className="rounded-xl border border-gold/30 bg-gold/5 px-4 py-3 text-xs text-gold">
          Server persistence is unreachable — memory edits are cached on this device until the API recovers.
        </p>
      )}

      {/* add form */}
      <div className="space-y-4 rounded-xl border border-line bg-obsidian/50 p-4">
        <div className="grid gap-4 sm:grid-cols-[1fr_2fr]">
          <Field label="Label" hint={`max ${MAX_LABEL}`} error={label.length > MAX_LABEL ? "Label is too long." : undefined}>
            <Input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              maxLength={MAX_LABEL}
              placeholder="e.g. Operator preferences"
              aria-label="Memory label"
            />
          </Field>
          <Field
            label="Content"
            hint={`${content.length}/${MAX_CONTENT}`}
            error={content.length > MAX_CONTENT ? `Content is limited to ${MAX_CONTENT} characters.` : undefined}
          >
            <Textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              maxLength={MAX_CONTENT}
              placeholder="Facts, rules and preferences the agent should always remember…"
              className="min-h-20"
              aria-label="Memory content"
            />
          </Field>
        </div>
        {error && (
          <p role="alert" className="text-xs text-danger">
            {error}
          </p>
        )}
        <div className="flex items-center justify-end gap-3">
          {saving && <span className="font-mono text-[10px] text-faint">saving…</span>}
          <Button variant="primary" size="sm" icon={<Plus className="size-3.5" />} onClick={add} disabled={!label.trim() && !content.trim()}>
            Write memory
          </Button>
        </div>
      </div>

      {/* search */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-faint" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search memories…"
          aria-label="Search memory entries"
          className="h-10 w-full rounded-xl border border-line bg-obsidian/70 pl-10 pr-4 text-sm text-ink placeholder:text-faint transition-colors focus:border-accent/50 focus:outline-none focus:ring-2 focus:ring-accent/20"
        />
      </div>

      {/* entries */}
      {loading ? (
        <p className="py-8 text-center text-xs text-faint">Loading memory core…</p>
      ) : visible.length === 0 ? (
        <EmptyState
          icon={<Brain className="size-7" />}
          title={query ? "No matching memories" : "Memory core is empty"}
          body={
            query
              ? "Nothing in the core matches that search — try a different term."
              : "Write the first entry above — ground truths, operator preferences, hard rules the agent must respect."
          }
        />
      ) : (
        <ul role="list" aria-label="Memory entries" className="space-y-2.5">
          {visible.map((entry) => (
            <li
              key={entry.id}
              className={cn(
                "rounded-xl border px-4 py-3.5 transition-colors",
                entry.pinned ? "border-accent/40 bg-accent/[0.05]" : "border-line bg-obsidian/40"
              )}
            >
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[13px] font-medium text-ink">{entry.label}</span>
                    {entry.pinned && (
                      <Badge tone="accent" dot>
                        pinned
                      </Badge>
                    )}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-muted">{entry.content}</p>
                  <p className="mt-1.5 font-mono text-[10px] text-faint">{entry.content.length}/{MAX_CONTENT} chars</p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => togglePin(entry.id)}
                    aria-label={entry.pinned ? `Unpin memory “${entry.label}”` : `Pin memory “${entry.label}”`}
                    aria-pressed={entry.pinned}
                    className={cn(
                      "touch-target flex size-9 items-center justify-center rounded-lg border transition-colors",
                      entry.pinned
                        ? "border-accent/40 bg-accent/10 text-accent"
                        : "border-line bg-raised/50 text-faint hover:text-ink"
                    )}
                  >
                    {entry.pinned ? <PinOff className="size-3.5" /> : <Pin className="size-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => remove(entry.id)}
                    aria-label={`Delete memory “${entry.label}”`}
                    className="touch-target flex size-9 items-center justify-center rounded-lg border border-line bg-raised/50 text-faint transition-colors hover:border-danger/40 hover:text-danger"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
