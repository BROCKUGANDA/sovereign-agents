"use client";

import { motion } from "framer-motion";
import { Hammer, Shapes, BadgeCheck, Store, Globe2, Rocket } from "lucide-react";
import { SectionHeading } from "@/components/ui/panel";

const STEPS = [
  { icon: Hammer, title: "Forge", desc: "Define identity, personality, capabilities and runtime bindings.", tone: "#2ee6a8" },
  { icon: Shapes, title: "Sculpt", desc: "Shape the 3D vessel — form, materials, glow, animation.", tone: "#3fd9ff" },
  { icon: BadgeCheck, title: "Mint", desc: "Seal provenance as ERC-721 with ERC-2981 royalties.", tone: "#8f7bff" },
  { icon: Store, title: "Exchange", desc: "List, auction, license — settle atomically on-chain.", tone: "#e879f9" },
  { icon: Globe2, title: "Deploy", desc: "Go live across metaverse destinations with live sync.", tone: "#f2c76e" },
];

export function Journey() {
  return (
    <section className="relative overflow-hidden border-y border-line bg-obsidian/40 py-24">
      <div className="pointer-events-none absolute left-1/2 top-0 h-full w-[130%] -translate-x-1/2 step-dots opacity-40" />
      <div className="relative mx-auto max-w-7xl px-6">
        <SectionHeading
          align="center"
          eyebrow="The sovereign journey"
          title={<>From spark to <span className="text-spectrum">living presence</span></>}
          description="Five stages. One continuous, verifiable chain of custody — from the first draft to a walking, talking citizen of open worlds."
        />
        <div className="relative mt-16 grid gap-6 md:grid-cols-5">
          <div className="pointer-events-none absolute left-0 right-0 top-[26px] hidden h-px bg-gradient-to-r from-transparent via-line to-transparent md:block" />
          {STEPS.map((s, i) => {
            const Icon = s.icon;
            return (
              <motion.div
                key={s.title}
                initial={{ opacity: 0, y: 22 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-60px" }}
                transition={{ delay: i * 0.1, duration: 0.55 }}
                className="relative flex flex-col items-center text-center"
              >
                <div
                  className="relative z-10 flex size-[52px] items-center justify-center rounded-2xl border bg-obsidian"
                  style={{ borderColor: `${s.tone}55`, boxShadow: `0 0 30px -8px ${s.tone}66` }}
                >
                  <Icon className="size-5" style={{ color: s.tone }} />
                </div>
                <div className="mt-4 font-mono text-[9px] uppercase tracking-[0.24em] text-faint">
                  stage 0{i + 1}
                </div>
                <h3 className="mt-1.5 font-display text-lg font-semibold text-ink">{s.title}</h3>
                <p className="mt-2 max-w-[210px] text-xs leading-relaxed text-muted">{s.desc}</p>
              </motion.div>
            );
          })}
        </div>
        <motion.div
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true }}
          transition={{ delay: 0.6 }}
          className="mx-auto mt-14 flex w-fit items-center gap-3 rounded-full border border-accent/30 bg-accent/5 px-6 py-3"
        >
          <Rocket className="size-4 text-accent" />
          <span className="text-sm text-muted">
            A complete draft can be created in <span className="font-semibold text-ink">under five minutes</span>
          </span>
        </motion.div>
      </div>
    </section>
  );
}
