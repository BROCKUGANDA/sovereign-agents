"use client";

import type { ActivityEvent, ProvenanceEvent, Question, Review, VersionEntry } from "@/lib/types";
import { formatDate, timeAgo, timeUntil } from "@/lib/format";
import { Tabs } from "@/components/ui/tabs";
import { Panel, EmptyState } from "@/components/ui/panel";
import { Timeline, ActivityRow } from "@/components/ui/agent-card";
import { Badge, StatusPill } from "@/components/ui/badge";
import { AddressChip, EthPrice } from "@/components/ui/address";
import { ReviewsPanel } from "@/components/discovery/reviews-panel";
import { QAPanel } from "@/components/discovery/qa-panel";
import { VersionsPanel } from "@/components/discovery/versions-panel";
import { cn } from "@/lib/utils";

export interface TabDeployment {
  id: string;
  platformName: string;
  region: string;
  land?: string;
  status: string;
  syncStatus: string;
  deployedAt?: string;
  lastSyncAt: string;
  checks: { name: string; state: string }[];
}

export interface TabLicense {
  id: string;
  licensee: string;
  type: string;
  scope: string;
  issuedAt: string;
  expiresAt?: string;
  status: string;
  revenueEth?: number;
}

export interface TabLicenseTerms {
  personal: boolean;
  commercial: boolean;
  derivative: boolean;
  exclusive: boolean;
}

/* ── flagship detail tabs: provenance / activity / deployments / licensing / reviews / Q&A / versions ── */

export function AgentTabs({
  provenance,
  activity,
  deployments,
  licenses,
  licenseTerms,
  agentId,
  agentName,
  agentOwner,
  royaltyLabel,
  reviews,
  questions,
  versions,
}: {
  provenance: ProvenanceEvent[];
  activity: ActivityEvent[];
  deployments: TabDeployment[];
  licenses: TabLicense[];
  licenseTerms: TabLicenseTerms;
  agentId: string;
  agentName: string;
  agentOwner?: string;
  royaltyLabel: string;
  reviews: Review[];
  questions: Question[];
  versions: VersionEntry[];
}) {
  const activeLicenses = licenses.filter((l) => l.status === "active");

  return (
    <Tabs
      tabs={[
        { id: "provenance", label: "Provenance", count: provenance.length },
        { id: "activity", label: "Activity", count: activity.length },
        { id: "deployments", label: "Deployments", count: deployments.length },
        { id: "licensing", label: "Licensing", count: activeLicenses.length },
        { id: "reviews", label: "Reviews", count: reviews.length },
        { id: "questions", label: "Q&A", count: questions.length },
        { id: "versions", label: "Versions", count: versions.length },
      ]}
    >
      {(active) => {
        if (active === "provenance") {
          if (!provenance.length) {
            return (
              <EmptyState
                title="No provenance recorded"
                description={`${agentName} has a clean chain — nothing has touched this identity yet.`}
              />
            );
          }
          return (
            <Panel className="p-6">
              <div className="micro mb-6 text-faint">
                full on-chain record · {provenance.length} events · newest first
              </div>
              <Timeline events={[...provenance].reverse()} />
            </Panel>
          );
        }

        if (active === "activity") {
          if (!activity.length) {
            return (
              <EmptyState
                title="No platform activity yet"
                description={`Marketplace events for ${agentName} will appear here the moment they happen.`}
              />
            );
          }
          return (
            <Panel className="p-5">
              <div className="micro mb-4 text-faint">
                platform event stream · last {activity.length}
              </div>
              <div className="space-y-1">
                {activity.map((ev) => (
                  <ActivityRow key={ev.id} event={ev} />
                ))}
              </div>
            </Panel>
          );
        }

        if (active === "deployments") {
          if (!deployments.length) {
            return (
              <EmptyState
                title="Not yet deployed"
                description={`${agentName} has no metaverse presence yet — its light is waiting for a world.`}
              />
            );
          }
          return (
            <div className="space-y-3">
              {deployments.map((d) => (
                <Panel key={d.id} hover className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex items-center gap-3">
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-line bg-void/60 font-display text-sm font-bold text-cyanx">
                          {d.platformName.slice(0, 1)}
                        </span>
                        <div className="min-w-0">
                          <div className="font-display text-[15px] font-semibold tracking-tight text-ink">
                            {d.platformName}
                          </div>
                          <div className="mt-0.5 text-xs text-muted">
                            {d.region}
                            {d.land ? <span className="text-faint"> · parcel {d.land}</span> : null}
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusPill status={d.status} />
                      <StatusPill status={d.syncStatus} />
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                      {d.checks.map((c) => (
                        <span key={c.name} className="flex items-center gap-1.5 text-[11px] text-faint">
                          <span
                            className={cn(
                              "size-1.5 rounded-full",
                              c.state === "pass" ? "bg-accent" : c.state === "warn" ? "bg-gold" : "bg-danger"
                            )}
                            aria-hidden
                          />
                          {c.name}
                        </span>
                      ))}
                    </div>
                    <div className="micro !text-[9px] text-faint">
                      {d.deployedAt ? `live since ${formatDate(d.deployedAt)}` : "not yet live"} · synced{" "}
                      {timeAgo(d.lastSyncAt)}
                    </div>
                  </div>
                </Panel>
              ))}
            </div>
          );
        }

        if (active === "reviews") {
          return <ReviewsPanel agentId={agentId} agentName={agentName} initialReviews={reviews} />;
        }

        if (active === "questions") {
          return <QAPanel agentId={agentId} agentName={agentName} agentOwner={agentOwner} initialQuestions={questions} />;
        }

        if (active === "versions") {
          return <VersionsPanel versions={versions} agentName={agentName} />;
        }

        /* licensing */
        const terms: { id: keyof TabLicenseTerms; label: string; blurb: string }[] = [
          { id: "personal", label: "Personal use", blurb: "Private, non-commercial deployment" },
          { id: "commercial", label: "Commercial use", blurb: "Revenue-generating operation" },
          { id: "derivative", label: "Derivative works", blurb: "Building on the identity" },
          { id: "exclusive", label: "Exclusivity", blurb: "Sole rights in scope" },
        ];
        return (
          <div className="space-y-4">
            <Panel className="p-6">
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <div>
                  <div className="micro text-accent">license terms</div>
                  <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-muted">
                    {royaltyLabel}
                  </p>
                </div>
              </div>
              <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
                {terms.map((t) => {
                  const on = licenseTerms[t.id];
                  return (
                    <div
                      key={t.id}
                      className={cn(
                        "rounded-xl border p-4 transition-colors",
                        on ? "border-accent/40 bg-accent/5" : "border-line bg-obsidian/50"
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={cn("text-sm font-medium", on ? "text-ink" : "text-muted")}>{t.label}</span>
                        <Badge tone={on ? "accent" : "neutral"}>{on ? "enabled" : "restricted"}</Badge>
                      </div>
                      <p className="mt-1.5 text-[11px] leading-tight text-faint">{t.blurb}</p>
                    </div>
                  );
                })}
              </div>
            </Panel>

            {licenses.length ? (
              <Panel className="p-5">
                <div className="micro mb-4 text-faint">issued licenses · {licenses.length} total</div>
                <div className="space-y-2">
                  {licenses.map((l) => (
                    <div
                      key={l.id}
                      className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border border-transparent px-3 py-3 transition-colors hover:border-line hover:bg-raised/30"
                    >
                      <AddressChip address={l.licensee} size={28} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone={l.type === "exclusive" ? "magenta" : l.type === "commercial" ? "accent" : "cyan"}>
                            {l.type}
                          </Badge>
                          <StatusPill status={l.status} />
                        </div>
                        <p className="mt-1 truncate text-xs text-muted">{l.scope}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-4">
                        {l.revenueEth !== undefined && <EthPrice eth={l.revenueEth} size="sm" usd />}
                        <span className="micro !text-[9px] text-faint">
                          {l.expiresAt && new Date(l.expiresAt) > new Date()
                            ? `expires in ${timeUntil(l.expiresAt)}`
                            : "expired"}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </Panel>
            ) : (
              <EmptyState
                title="No licenses issued"
                description={`No one has licensed ${agentName} yet. The terms above govern any future agreements.`}
              />
            )}
          </div>
        );
      }}
    </Tabs>
  );
}
