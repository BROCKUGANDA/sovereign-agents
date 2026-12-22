"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, Fingerprint, ScrollText, Scale, Radar } from "lucide-react";

export function Trust() {
  const items = [
    { icon: Fingerprint, title: "Verifiable ownership", desc: "Every ownership claim resolves against finalized chain state — never an unconfirmed transaction." },
    { icon: ScrollText, title: "Complete provenance", desc: "Creation, mints, transfers, sales, licenses and deployments — a full identity history, on record." },
    { icon: Scale, title: "Explicit commercial rights", desc: "Licensing is separate from ownership. Personal, commercial, game, media and exclusive scopes with clear terms." },
    { icon: Radar, title: "Reputation without fabrication", desc: "Trust signals derive from verifiable activity records with published methodology — no invented scores." },
  ];
  return (
    <section className="relative mx-auto max-w-7xl px-6 py-24">
      <div className="grid gap-12 lg:grid-cols-[1fr_1.2fr]">
        <div>
          <div className="micro mb-3 text-accent">provenance & trust</div>
          <h2 className="font-display text-4xl font-semibold tracking-tight text-ink md:text-5xl">
            Trust is not claimed.
            <br />
            <span className="text-spectrum">It is verified.</span>
          </h2>
          <p className="mt-5 max-w-md text-[15px] leading-relaxed text-muted">
            The Provenance &amp; Trust Network underlies every pillar of the platform. If a statement cannot be
            verified against indexed transactions and signed records, it is not shown as fact.
          </p>
          <Link href="/docs" className="group mt-7 inline-flex items-center gap-2 text-sm font-medium text-accent">
            Read the trust methodology
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
          </Link>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {items.map((item, i) => {
            const Icon = item.icon;
            return (
              <motion.div
                key={item.title}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-60px" }}
                transition={{ delay: i * 0.08, duration: 0.5 }}
                className="panel panel-hover p-6"
              >
                <Icon className="size-5 text-accent" />
                <h3 className="mt-4 font-display text-base font-semibold text-ink">{item.title}</h3>
                <p className="mt-2 text-[13px] leading-relaxed text-muted">{item.desc}</p>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function FinalCta() {
  return (
    <section className="relative mx-auto max-w-7xl px-6 pb-8 pt-10">
      <motion.div
        initial={{ opacity: 0, y: 30 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-80px" }}
        transition={{ duration: 0.7 }}
        className="border-spectrum relative overflow-hidden rounded-3xl px-8 py-16 text-center md:py-24"
      >
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(46,230,168,0.12),transparent_65%)]" />
        <div className="pointer-events-none absolute -left-20 top-0 h-full w-64 rotate-12 bg-gradient-to-b from-accent/10 to-transparent blur-2xl" />
        <div className="pointer-events-none absolute -right-20 top-0 h-full w-64 -rotate-12 bg-gradient-to-b from-violet/10 to-transparent blur-2xl" />
        <div className="relative">
          <div className="micro mb-5 text-accent">begin the journey</div>
          <h2 className="mx-auto max-w-3xl font-display text-4xl font-bold leading-[1.05] tracking-tight text-ink md:text-6xl">
            Forge an identity the metaverse will <span className="text-spectrum">remember</span>.
          </h2>
          <p className="mx-auto mt-6 max-w-xl text-[15px] leading-relaxed text-muted">
            Connect a simulated wallet, forge your first agent, mint it on the simulated chain and walk it into an
            open world — end to end, in minutes.
          </p>
          <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
            <Link
              href="/create"
              className="group inline-flex items-center gap-2.5 rounded-xl bg-spectrum px-8 py-4 text-[15px] font-semibold text-void shadow-[0_0_50px_-10px_rgba(46,230,168,0.8)] transition-all hover:brightness-110 active:scale-[0.98]"
            >
              Start forging
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
            </Link>
            <Link
              href="/dashboard"
              className="rounded-xl border border-line bg-raised/50 px-8 py-4 text-[15px] font-medium text-ink backdrop-blur transition-colors hover:border-accent/40"
            >
              View the dashboard
            </Link>
          </div>
        </div>
      </motion.div>
    </section>
  );
}
