"use client";

import { motion } from "framer-motion";
import { Hammer, Boxes, Globe2, ArrowLeftRight, ShieldCheck, Cpu, FileLock2, Layers } from "lucide-react";
import { SectionHeading } from "@/components/ui/panel";

const FEATURES = [
  {
    icon: Hammer,
    title: "Agent Identity Forge",
    desc: "Construct intelligent digital entities from the ground up — identity, personality, capabilities and provenance, minted as ERC-721.",
    span: "md:col-span-2",
    tone: "text-accent",
    glow: "group-hover:shadow-[0_0_60px_-18px_rgba(46,230,168,0.45)]",
  },
  {
    icon: Boxes,
    title: "Living Agent Studio",
    desc: "Interactive 3D customization, runtime configuration, equipment, animations and version management.",
    span: "",
    tone: "text-violet",
    glow: "group-hover:shadow-[0_0_60px_-18px_rgba(143,123,255,0.45)]",
  },
  {
    icon: Globe2,
    title: "Metaverse Deployment Network",
    desc: "One identity, many worlds. Platform adapters deploy your agent to Hyperfy, Decentraland and other configured destinations — with live status.",
    span: "",
    tone: "text-cyanx",
    glow: "group-hover:shadow-[0_0_60px_-18px_rgba(63,217,255,0.45)]",
  },
  {
    icon: ArrowLeftRight,
    title: "Sovereign Exchange",
    desc: "Fixed-price listings, English auctions, offers and atomic settlement with ERC-2981 royalties honored on every sale.",
    span: "",
    tone: "text-gold",
    glow: "group-hover:shadow-[0_0_60px_-18px_rgba(242,199,110,0.4)]",
  },
  {
    icon: ShieldCheck,
    title: "Provenance & Trust Network",
    desc: "Verifiable ownership, identity history, deployment records, permissions and reputation — every claim auditable on-chain.",
    span: "",
    tone: "text-magenta",
    glow: "group-hover:shadow-[0_0_60px_-18px_rgba(232,121,249,0.45)]",
  },
];

export function Bento() {
  return (
    <section className="relative mx-auto max-w-7xl px-6 py-24">
      <SectionHeading
        eyebrow="The five pillars"
        title={<>One platform. <span className="text-spectrum">Five sovereign systems.</span></>}
        description="Every product area belongs to the same coherent digital civilisation — precision-engineered, deeply interconnected, and built for production."
      />
      <div className="mt-12 grid gap-4 md:grid-cols-3">
        {FEATURES.map((f, i) => {
          const Icon = f.icon;
          return (
            <motion.div
              key={f.title}
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-80px" }}
              transition={{ delay: i * 0.07, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              className={`group panel panel-hover relative overflow-hidden p-7 ${f.span} ${f.glow}`}
            >
              <div className="pointer-events-none absolute -right-16 -top-16 size-44 rounded-full bg-current opacity-[0.05] blur-2xl transition-opacity group-hover:opacity-[0.12]" />
              <div className={`flex size-11 items-center justify-center rounded-xl border border-line bg-raised/60 ${f.tone}`}>
                <Icon className="size-5" />
              </div>
              <h3 className="mt-5 font-display text-xl font-semibold tracking-tight text-ink">{f.title}</h3>
              <p className="mt-2.5 text-sm leading-relaxed text-muted">{f.desc}</p>
              <div className="mt-5 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-faint">
                <span className="h-px w-6 bg-current" />
                0{i + 1} / system online
              </div>
            </motion.div>
          );
        })}
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-3">
        {[
          { icon: Cpu, title: "Runtime decoupled from ownership", desc: "NFT ownership never grants unrestricted agent authority — execution requires explicit, revocable permissions." },
          { icon: FileLock2, title: "Credentials sealed in vaults", desc: "API keys and model credentials live server-side in encrypted vaults — never in token metadata." },
          { icon: Layers, title: "ERC-721 + ERC-1155 economy", desc: "Unique agent identities plus equipment, wearables and editions in a unified digital economy." },
        ].map((f) => {
          const Icon = f.icon;
          return (
            <div key={f.title} className="panel panel-hover flex items-start gap-4 p-5">
              <Icon className="mt-0.5 size-4.5 shrink-0 text-accent" />
              <div>
                <div className="text-sm font-semibold text-ink">{f.title}</div>
                <p className="mt-1 text-xs leading-relaxed text-muted">{f.desc}</p>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
