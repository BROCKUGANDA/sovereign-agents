"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Megaphone, Plus, RotateCcw } from "lucide-react";
import type { Announcement, FeatureFlag } from "@/lib/types";
import { useToast } from "@/components/ui/toast";
import { useApi } from "@/components/dashboard/data";
import { PageHeader, Panel, SectionHeading } from "@/components/ui/panel";
import { DataTable } from "@/components/ui/table";
import { Badge, StatusPill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Slider, Textarea, Toggle } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { EmptyState } from "@/components/ui/empty-state";
import { SkeletonRows } from "@/components/ui/skeleton";
import { TimeAgo } from "@/components/ui/time";
import { Sparkline } from "@/components/ui/agent-card";

const RPC_PROVIDERS = [
  { name: "LlamaNodes", health: 71, latency: "212ms", note: "degraded — partial traffic shifted" },
  { name: "Alchemy", health: 96, latency: "88ms", note: "primary · absorbing overflow" },
  { name: "Public fallback", health: 99, latency: "310ms", note: "cold standby" },
];

interface Job {
  id: string;
  name: string;
  status: "active" | "queued" | "failed";
  lastRun: string; // precomputed relative label — no current-time reads during render
  duration: string;
  retries: number;
}

const INITIAL_JOBS: Job[] = [
  { id: "jb-1", name: "Event indexer run", status: "active", lastRun: "2m ago", duration: "4.2s", retries: 0 },
  { id: "jb-2", name: "Database backup", status: "active", lastRun: "6h ago", duration: "38.1s", retries: 0 },
  { id: "jb-3", name: "Asset re-pin sweep", status: "queued", lastRun: "11h ago", duration: "2m 14s", retries: 0 },
  { id: "jb-4", name: "Royalty settlement batch", status: "active", lastRun: "47m ago", duration: "1.8s", retries: 0 },
  { id: "jb-5", name: "Notification dispatch", status: "active", lastRun: "4m ago", duration: "0.9s", retries: 0 },
  { id: "jb-6", name: "Webhook retry queue", status: "failed", lastRun: "23m ago", duration: "timeout 30s", retries: 3 },
];

const ERRORS = [
  { id: "er-1", message: "Webhook delivery timeout — Somnium Space endpoint (3 attempts)", at: "23m ago", count: 3 },
  { id: "er-2", message: "RPC batch rejected by LlamaNodes — 429 rate limit", at: "58m ago", count: 12 },
  { id: "er-3", message: "Asset validation warn — GLB above size advisory (18.4MB)", at: "3h ago", count: 1 },
];

const ERROR_SERIES = [0, 0, 1, 0, 0, 2, 0, 1, 0, 3, 1, 0, 0, 2, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0];
const ERROR_TOTAL = ERROR_SERIES.reduce((s, v) => s + v, 0);

const ANNOUNCEMENT_KIND_TONE: Record<Announcement["kind"], "cyan" | "accent" | "gold"> = {
  info: "cyan",
  success: "accent",
  warning: "gold",
};

export function AdminOperations() {
  const { toast } = useToast();
  const [jobs, setJobs] = useState(INITIAL_JOBS);
  const [retrying, setRetrying] = useState<string | null>(null);

  const retryJob = (job: Job) => {
    setRetrying(job.id);
    setTimeout(() => {
      setJobs((prev) => prev.map((j) => (j.id === job.id ? { ...j, status: "active", retries: j.retries + 1, duration: "6.4s", lastRun: "just now" } : j)));
      setRetrying(null);
      toast({ kind: "success", title: "Job recovered", body: `${job.name} re-run completed successfully — queue drained, backoff reset.` });
    }, 1600);
  };

  return (
    <div className="space-y-10">
      <PageHeader
        eyebrow="Ops center"
        title="Operations"
        description="Live infrastructure metrics, background jobs, feature flags, platform announcements and error monitoring."
        actions={<StatusPill status="active" />}
      />

      {/* services grid */}
      <section className="space-y-4">
        <SectionHeading eyebrow="Infrastructure" title="Services" className="max-w-lg" />
        <div className="grid gap-4 md:grid-cols-3">
          <Panel className="p-5">
            <div className="micro">Indexer lag</div>
            <div className="mt-2 font-display text-2xl font-semibold text-ink">3 blocks</div>
            <div className="mt-1.5 text-xs text-faint">≈ 36s behind chain head</div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-raised">
              <div className="h-full w-[92%] rounded-full bg-accent" />
            </div>
          </Panel>
          <Panel className="p-5">
            <div className="micro">Queue depth</div>
            <div className="mt-2 font-display text-2xl font-semibold text-gold">14 jobs</div>
            <div className="mt-1.5 text-xs text-faint">autoscaling +2 workers</div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-raised">
              <div className="h-full w-[64%] rounded-full bg-gold" />
            </div>
          </Panel>
          <Panel className="p-5">
            <div className="micro">Error rate (24h)</div>
            <div className="mt-2 font-display text-2xl font-semibold text-ink">0.4%</div>
            <div className="mt-1.5 text-xs text-faint">1 in 250 requests</div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-raised">
              <div className="h-full w-[12%] rounded-full bg-accent" />
            </div>
          </Panel>
        </div>

        <Panel className="p-5">
          <div className="micro mb-4">RPC providers</div>
          <div className="space-y-4">
            {RPC_PROVIDERS.map((p) => (
              <div key={p.name} className="flex flex-wrap items-center gap-4">
                <span className="w-36 shrink-0 text-sm font-medium text-ink">{p.name}</span>
                <div className="min-w-[160px] flex-1">
                  <div className="h-1.5 overflow-hidden rounded-full bg-raised">
                    <div
                      className={`h-full rounded-full ${p.health >= 90 ? "bg-accent" : p.health >= 75 ? "bg-gold" : "bg-danger"}`}
                      style={{ width: `${p.health}%` }}
                    />
                  </div>
                  <div className="mt-1 font-mono text-[10px] text-faint">{p.note}</div>
                </div>
                <span className={`font-mono text-xs ${p.health >= 90 ? "text-accent" : p.health >= 75 ? "text-gold" : "text-danger"}`}>{p.health}%</span>
                <span className="font-mono text-xs text-muted">{p.latency}</span>
              </div>
            ))}
          </div>
        </Panel>
      </section>

      {/* background jobs */}
      <section className="space-y-4">
        <SectionHeading eyebrow="Schedulers" title="Background jobs" className="max-w-lg" />
        <div className="scroll-region" tabIndex={0} role="region" aria-label="Background jobs table — scroll horizontally to see all columns">
          <DataTable
            empty="No jobs scheduled"
            rows={jobs}
            columns={[
              { key: "job", label: "Job", render: (j: Job) => <span className="text-sm font-medium text-ink">{j.name}</span> },
              { key: "status", label: "Status", render: (j: Job) => <StatusPill status={j.status} /> },
              { key: "last", label: "Last run", render: (j: Job) => <span className="font-mono text-[11px] text-muted">{j.lastRun}</span> },
              { key: "duration", label: "Duration", render: (j: Job) => <span className="font-mono text-xs text-muted">{j.duration}</span> },
              { key: "retries", label: "Retries", render: (j: Job) => <span className={`font-mono text-xs ${j.retries > 0 ? "text-gold" : "text-faint"}`}>{j.retries}</span> },
              {
                key: "actions",
                label: "Actions",
                className: "text-right",
                render: (j: Job) => (
                  <div className="flex justify-end">
                    {j.status === "failed" && (
                      <Button size="sm" variant="outline" icon={<RotateCcw className="size-3.5" />} disabled={retrying === j.id} onClick={() => retryJob(j)}>
                        {retrying === j.id ? (
                          <>
                            <Loader2 className="size-3.5 animate-spin" />
                            Retrying
                          </>
                        ) : (
                          "Retry"
                        )}
                      </Button>
                    )}
                  </div>
                ),
              },
            ]}
          />
        </div>
      </section>

      <FeatureFlagsSection />

      <AnnouncementsSection />

      {/* error monitoring */}
      <section className="space-y-4">
        <SectionHeading eyebrow="Observability" title="Error monitoring" className="max-w-lg" />
        <Panel className="p-5">
          <div className="flex items-center justify-between">
            <div className="micro">Errors · 24h</div>
            <span className="font-mono text-xs text-danger">{ERROR_TOTAL} total</span>
          </div>
          <Sparkline data={ERROR_SERIES} className="mt-4" height={56} color="#ff6b81" />
          <div className="mt-2 flex justify-between font-mono text-[10px] text-faint">
            <span>-24H</span>
            <span>NOW</span>
          </div>
          <div className="mt-5 space-y-3 border-t border-line/60 pt-4">
            {ERRORS.map((e) => (
              <div key={e.id} className="flex items-start gap-3">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-danger" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs leading-relaxed text-muted">{e.message}</p>
                  <span className="mt-1 block font-mono text-[10px] text-faint">
                    {e.at} · {e.count} occurrence{e.count > 1 ? "s" : ""}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </Panel>
      </section>
    </div>
  );
}

/* ── feature flags — live via /api/feature-flags, PATCH toggle + debounced rollout ── */

function FeatureFlagsSection() {
  const { toast } = useToast();
  const flags = useApi<{ flags: FeatureFlag[] }>("/api/feature-flags");
  /* optimistic client-side overrides layered over the fetched state */
  const [overrides, setOverrides] = useState<Record<string, { enabled?: boolean; rollout?: number }>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  useEffect(() => () => {
    for (const t of Object.values(timers.current)) clearTimeout(t);
  }, []);

  const merged = useMemo(
    () =>
      (flags.data?.flags ?? []).map((f) => ({
        ...f,
        ...(overrides[f.key] ?? {}),
      })),
    [flags.data, overrides]
  );

  const patchFlag = async (key: string, patch: { enabled?: boolean; rollout?: number }) => {
    const res = await fetch("/api/feature-flags", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key, ...patch }),
    });
    if (!res.ok) {
      const p = (await res.json().catch(() => ({}))) as { title?: string };
      toast({ kind: "error", title: p.title ?? "Flag update failed", body: `Could not update ${key} — restoring previous state.` });
      setOverrides((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      return;
    }
    flags.refetch();
  };

  const toggleFlag = (f: FeatureFlag & { enabled?: boolean }) => {
    const next = !(f.enabled ?? false);
    setOverrides((prev) => ({ ...prev, [f.key]: { ...prev[f.key], enabled: next } }));
    setBusy(f.key);
    toast({
      kind: next ? "success" : "info",
      title: `${f.label} ${next ? "enabled" : "disabled"}`,
      body: `Feature flag broadcast to all regions — propagation under 30s.`,
    });
    void patchFlag(f.key, { enabled: next }).finally(() => setBusy(null));
  };

  const changeRollout = (f: FeatureFlag & { rollout?: number }, value: number) => {
    /* instant local feedback, debounced server write */
    setOverrides((prev) => ({ ...prev, [f.key]: { ...prev[f.key], rollout: value } }));
    clearTimeout(timers.current[f.key]);
    timers.current[f.key] = setTimeout(() => {
      void patchFlag(f.key, { rollout: value });
    }, 600);
  };

  return (
    <section className="space-y-4" aria-label="Feature flags">
      <SectionHeading
        eyebrow="Toggles"
        title="Feature flags"
        description="Kill switches and progressive rollouts served from the flag service — enable, disable and stage traffic percentage per flag."
        className="max-w-lg"
      />
      {flags.loading && !flags.data ? (
        <SkeletonRows count={4} />
      ) : merged.length === 0 ? (
        <EmptyState title="No feature flags" body="The flag service returned no flags — try refreshing." />
      ) : (
        <div className="space-y-3">
          {merged.map((f) => (
            <Panel key={f.key} className="p-5">
              <Toggle
                label={f.label}
                description={f.description}
                checked={f.enabled ?? false}
                disabled={busy === f.key}
                onChange={() => toggleFlag(f)}
              />
              <div className="mt-4 border-t border-line/60 pt-4">
                <Slider
                  label={`Rollout — ${f.key}`}
                  value={f.rollout ?? 0}
                  onChange={(v) => changeRollout(f, v)}
                  min={0}
                  max={100}
                  step={1}
                  format={(v) => `${v}% of traffic`}
                />
                <p className="mt-2 font-mono text-[10px] text-faint">
                  {f.enabled ? "live" : "off"} · {f.rollout ?? 0}% cohort · changes persist after ~600ms debounce
                </p>
              </div>
            </Panel>
          ))}
        </div>
      )}
    </section>
  );
}

/* ── announcements — live via /api/announcements, PATCH active + POST create ── */

interface AnnouncementDraft {
  title: string;
  body: string;
  kind: Announcement["kind"];
  ctaLabel: string;
  ctaHref: string;
}

const EMPTY_DRAFT: AnnouncementDraft = { title: "", body: "", kind: "info", ctaLabel: "", ctaHref: "" };

function AnnouncementsSection() {
  const { toast } = useToast();
  const feed = useApi<{ announcements: Announcement[] }>("/api/announcements?all=1");
  const [activeOverrides, setActiveOverrides] = useState<Record<string, boolean>>({});
  const [composerOpen, setComposerOpen] = useState(false);
  const [draft, setDraft] = useState<AnnouncementDraft>(EMPTY_DRAFT);
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const merged = useMemo(
    () => (feed.data?.announcements ?? []).map((a) => ({ ...a, active: activeOverrides[a.id] ?? a.active })),
    [feed.data, activeOverrides]
  );

  const toggleActive = (a: Announcement & { active: boolean }) => {
    const next = !a.active;
    setActiveOverrides((prev) => ({ ...prev, [a.id]: next }));
    toast({
      kind: next ? "success" : "info",
      title: next ? "Announcement live" : "Announcement hidden",
      body: `"${a.title}" is now ${next ? "visible" : "hidden"} across the platform banner.`,
    });
    fetch("/api/announcements", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: a.id, active: next }),
    })
      .then(async (res) => {
        if (!res.ok) {
          const p = (await res.json().catch(() => ({}))) as { title?: string };
          toast({ kind: "error", title: p.title ?? "Update failed", body: "Could not change announcement state — restoring." });
          setActiveOverrides((prev) => ({ ...prev, [a.id]: !next }));
        }
      })
      .catch(() => {
        toast({ kind: "error", title: "Network error", body: "Could not reach the announcements service — restoring." });
        setActiveOverrides((prev) => ({ ...prev, [a.id]: !next }));
      });
  };

  const submit = async () => {
    if (pending) return;
    const title = draft.title.trim();
    const body = draft.body.trim();
    if (title.length < 4) {
      setFormError("Title must be at least 4 characters.");
      return;
    }
    if (body.length < 10) {
      setFormError("Body must be at least 10 characters.");
      return;
    }
    const hasCta = draft.ctaLabel.trim().length > 0 || draft.ctaHref.trim().length > 0;
    if (hasCta && (draft.ctaLabel.trim().length === 0 || !draft.ctaHref.trim().startsWith("/"))) {
      setFormError("A CTA needs both a label and an internal href starting with /.");
      return;
    }
    setFormError(null);
    setPending(true);
    try {
      const res = await fetch("/api/announcements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          body,
          kind: draft.kind,
          ctaLabel: hasCta ? draft.ctaLabel.trim() : undefined,
          ctaHref: hasCta ? draft.ctaHref.trim() : undefined,
        }),
      });
      if (!res.ok) {
        const p = (await res.json().catch(() => ({}))) as { title?: string };
        setFormError(p.title ?? "The announcement was rejected by the server.");
        setPending(false);
        return;
      }
      toast({
        kind: "success",
        title: "Announcement published",
        body: `"${title}" is live on the platform banner and pushed to notification streams.`,
      });
      setDraft(EMPTY_DRAFT);
      setComposerOpen(false);
      feed.refetch();
    } catch {
      setFormError("Network error — could not publish the announcement.");
    }
    setPending(false);
  };

  return (
    <section className="space-y-4" aria-label="Announcements">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <SectionHeading
          eyebrow="Broadcast"
          title="Announcements"
          description="Platform-wide banner messages — publish, pause and restore, with optional call-to-action links."
          className="max-w-lg"
        />
        <Button variant="primary" size="sm" icon={<Plus className="size-3.5" />} onClick={() => setComposerOpen(true)}>
          New announcement
        </Button>
      </div>

      {feed.loading && !feed.data ? (
        <SkeletonRows count={3} />
      ) : merged.length === 0 ? (
        <EmptyState
          icon={<Megaphone className="size-6" />}
          title="No announcements"
          body="Nothing has been broadcast yet — publish the first platform announcement."
          action={
            <Button variant="secondary" size="sm" icon={<Plus className="size-3.5" />} onClick={() => setComposerOpen(true)}>
              New announcement
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {merged.map((a) => (
            <Panel key={a.id} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={ANNOUNCEMENT_KIND_TONE[a.kind]}>{a.kind}</Badge>
                    <span className="text-sm font-semibold text-ink">{a.title}</span>
                    {!a.active && <Badge tone="neutral">hidden</Badge>}
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-muted">{a.body}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2 font-mono text-[10px] text-faint">
                    <span>{a.id}</span>
                    <span aria-hidden="true">·</span>
                    <TimeAgo at={a.at} />
                    {a.cta && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-cyanx">
                          cta → {a.cta.label} ({a.cta.href})
                        </span>
                      </>
                    )}
                  </div>
                </div>
                <div className="w-full max-w-[220px] shrink-0">
                  <Toggle
                    label={a.active ? "Live" : "Hidden"}
                    description={a.active ? "Visible in the platform banner." : "Hidden from users — restore anytime."}
                    checked={a.active}
                    onChange={() => toggleActive(a)}
                  />
                </div>
              </div>
            </Panel>
          ))}
        </div>
      )}

      <Modal
        open={composerOpen}
        onClose={() => {
          setComposerOpen(false);
          setFormError(null);
        }}
        eyebrow="Broadcast"
        title="New announcement"
      >
        <div className="space-y-5">
          <Field label="Title" required hint="max 120 chars">
            <Input
              value={draft.title}
              onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
              placeholder="Metaverse Gateways v2 are live"
              maxLength={120}
            />
          </Field>
          <Field label="Body" required hint="max 600 chars">
            <Textarea
              value={draft.body}
              onChange={(e) => setDraft((d) => ({ ...d, body: e.target.value }))}
              placeholder="What should every sovereign know right now?"
              maxLength={600}
            />
          </Field>
          <Field label="Kind">
            <Select value={draft.kind} onChange={(e) => setDraft((d) => ({ ...d, kind: e.target.value as Announcement["kind"] }))}>
              <option value="info">info — neutral notice</option>
              <option value="success">success — positive milestone</option>
              <option value="warning">warning — caution / maintenance</option>
            </Select>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="CTA label" hint="optional">
              <Input
                value={draft.ctaLabel}
                onChange={(e) => setDraft((d) => ({ ...d, ctaLabel: e.target.value }))}
                placeholder="View destinations"
                maxLength={40}
              />
            </Field>
            <Field label="CTA href" hint="must start with /">
              <Input
                value={draft.ctaHref}
                onChange={(e) => setDraft((d) => ({ ...d, ctaHref: e.target.value }))}
                placeholder="/metaverse/destinations"
              />
            </Field>
          </div>
          {formError && (
            <p role="alert" className="text-xs text-danger">
              {formError}
            </p>
          )}
          <div className="flex gap-3">
            <Button variant="ghost" full onClick={() => setComposerOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" full disabled={pending} onClick={() => void submit()} icon={pending ? <Loader2 className="size-4 animate-spin" /> : <Megaphone className="size-4" />}>
              {pending ? "Publishing…" : "Publish announcement"}
            </Button>
          </div>
          <p className="font-mono text-[9px] uppercase leading-relaxed tracking-[0.18em] text-faint">
            New announcements go live immediately and trigger a notification to active wallets.
          </p>
        </div>
      </Modal>
    </section>
  );
}
