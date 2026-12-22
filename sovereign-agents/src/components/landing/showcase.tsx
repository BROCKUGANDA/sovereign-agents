"use client";

import { motion } from "framer-motion";
import { SectionHeading } from "@/components/ui/panel";
import { AgentCard } from "@/components/ui/agent-card";
import type { Agent, Creator } from "@/lib/types";

export function Showcase({ agents, creators }: { agents: Agent[]; creators: Creator[] }) {
  const featured = agents.filter((a) => a.status !== "draft").sort((a, b) => b.views - a.views).slice(0, 8);
  const creatorName = (id: string) => creators.find((c) => c.id === id)?.name;
  return (
    <section className="relative mx-auto max-w-7xl px-6 py-24">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <SectionHeading
          eyebrow="Living identities"
          title={<>Agents currently <span className="text-spectrum">in the constellation</span></>}
          description="Not profile pictures. Sovereign entities with provenance, capabilities, runtimes and metaverse presence."
        />
        <a href="/explore" className="micro group flex items-center gap-2 text-accent">
          view all agents
          <span className="h-px w-8 bg-accent transition-all group-hover:w-12" />
        </a>
      </div>
      <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {featured.map((agent, i) => (
          <motion.div
            key={agent.id}
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ delay: (i % 4) * 0.08, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          >
            <AgentCard agent={agent} creatorName={creatorName(agent.creatorId)} />
          </motion.div>
        ))}
      </div>
    </section>
  );
}
