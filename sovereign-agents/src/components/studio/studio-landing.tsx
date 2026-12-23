"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowUpRight, Boxes, Cpu, ShieldCheck, Sparkles, Wrench } from "lucide-react";
import { Badge, MicroLabel, StatusPill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader, Panel } from "@/components/ui/panel";
import { AgentPortrait } from "@/components/ui/portrait";
import { useWallet } from "@/stores/wallet";
import type { Agent } from "@/lib/types";
import { TimeAgo } from "@/components/ui/time";
import { cn } from "@/lib/utils";

export interface StudioUpdate {
  id: string;
  at: string;
  detail?: string;
  actor: string;
  agentId?: string;
  agentName?: string;
}

const STUDIO_CAPS = [
  {
    icon: Wrench,
    title: "3D workshop",
    body: "Recalibrate the living vessel — geometry, palette, glow and motion — and publish updates as new versions.",
  },
  {
    icon: Cpu,
    title: "Runtime configuration",
    body: "Bind providers and models, test endpoints, and set execution limits that operators cannot exceed.",
  },
  {
    icon: ShieldCheck,
    title: "Operator permissions",
    body: "Grant scoped, revocable execution rights. Ownership stays sovereign; authority is delegated.",
  },
];

export function StudioLanding({ agents, updates }: { agents: Agent[]; updates: StudioUpdate[] }) {
  const address = useWallet((s) => s.address);

  return (
    <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 md:pt-32">
      <PageHeader
        eyebrow="living agent studio"
        title="Where minted agents keep evolving"
        description="Every minted identity lands here after the forge. The Studio is the operating console — vessel, runtime, equipment and authority — for the agents you own or operate."
        actions={
          <>
            <Button variant="secondary" href="/create" icon={<Sparkles className="size-4" />}>
              Forge a new agent
            </Button>
            <Button variant="primary" href={agents[0] ? `/studio/${agents[0].id}` : "/create"} trailing={<ArrowUpRight className="size-4" />}>
              Open latest
            </Button>
          </>
        }
      />

      <div className="mt-12 grid gap-8 lg:grid-cols-[1fr_320px]">
        {/* ── agent grid ── */}
        <div>
          <div className="flex items-center justify-between">
            <MicroLabel className="text-accent">your fleet · minted identities</MicroLabel>
            <span className="font-mono text-xs text-faint">{agents.length} agents</span>
          </div>
          {agents.length === 0 ? (
            <div className="mt-6">
              <EmptyState
                title="No minted agents yet"
                description="The Studio opens its doors to minted identities only. Walk the Identity Forge, mint your first agent, and it will appear here."
                icon={<Boxes className="size-8" />}
                action={<Button variant="outline" href="/create/identity">Open the Identity Forge</Button>}
              />
            </div>
          ) : (
            <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {agents.map((agent, i) => {
                const yours = !!address && agent.owner === address;
                return (
                  <motion.div
                    key={agent.id}
                    initial={{ opacity: 0, y: 14 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, margin: "-40px" }}
                    transition={{ duration: 0.45, delay: (i % 6) * 0.05 }}
                  >
                    <Link
                      href={`/studio/${agent.id}`}
                      className={cn(
                        "panel panel-hover group relative block overflow-hidden",
                        yours && "border-accent/45 shadow-[0_0_36px_-16px_rgba(46,230,168,0.5)]"
                      )}
                    >
                      <div className="relative aspect-[5/3] overflow-hidden border-b border-line bg-void/60">
                        <AgentPortrait
                          form={agent.form}
                          seed={agent.id}
                          className="absolute inset-0 transition-transform duration-700 group-hover:scale-[1.05]"
                        />
                        <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-obsidian/90 to-transparent" />
                        <div className="absolute left-3 top-3 flex flex-wrap items-center gap-1.5">
                          <StatusPill status={agent.runtime.status === "online" ? "online" : agent.runtime.status} />
                          {yours && (
                            <Badge tone="accent" dot>yours</Badge>
                          )}
                        </div>
                        <div className="absolute bottom-3 right-3 rounded-md border border-line bg-void/70 px-2 py-0.5 font-mono text-[10px] text-faint backdrop-blur">
                          v{agent.version}
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-3 p-4">
                        <div className="min-w-0">
                          <div className="truncate font-display text-[16px] font-semibold tracking-tight text-ink">
                            {agent.name}
                          </div>
                          <div className="mt-0.5 truncate text-xs text-muted">{agent.tagline}</div>
                        </div>
                        <ArrowUpRight className="size-4 shrink-0 text-faint transition-colors group-hover:text-accent" />
                      </div>
                    </Link>
                  </motion.div>
                );
              })}
            </div>
          )}
        </div>

        {/* ── right rail ── */}
        <div className="space-y-6">
          <Panel className="p-6">
            <MicroLabel className="text-accent">studio capabilities</MicroLabel>
            <div className="mt-5 space-y-5">
              {STUDIO_CAPS.map((c) => (
                <div key={c.title} className="flex gap-3.5">
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-line bg-obsidian/60 text-accent">
                    <c.icon className="size-4" />
                  </div>
                  <div>
                    <div className="text-sm font-medium text-ink">{c.title}</div>
                    <p className="mt-1 text-xs leading-relaxed text-muted">{c.body}</p>
                  </div>
                </div>
              ))}
            </div>
          </Panel>

          <Panel className="p-6">
            <div className="flex items-center justify-between">
              <MicroLabel className="text-accent">recent updates</MicroLabel>
              <span className="micro !text-[8px]">across the fleet</span>
            </div>
            <div className="mt-4 max-h-96 space-y-1 overflow-y-auto">
              {updates.length === 0 ? (
                <p className="py-6 text-center text-xs text-faint">No vessel updates recorded yet.</p>
              ) : (
                updates.map((u) => (
                  <div key={u.id} className="flex items-start gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-raised/40">
                    <Wrench className="mt-0.5 size-3.5 shrink-0 text-violet" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs text-ink">
                        {u.agentName ? (
                          <Link href={u.agentId ? `/studio/${u.agentId}` : "/studio"} className="font-medium hover:text-accent">
                            {u.agentName}
                          </Link>
                        ) : (
                          <span className="font-mono text-muted">{u.actor.slice(0, 10)}…</span>
                        )}
                        <span className="text-muted"> — {u.detail ?? "vessel updated"}</span>
                      </p>
                      <p className="mt-0.5 font-mono text-[10px] text-faint"><TimeAgo at={u.at} /></p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
