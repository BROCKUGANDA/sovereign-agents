import Link from "next/link";
import { ArrowUpRight, CheckCircle2, Clock3 } from "lucide-react";
import { SectionHeading, Stat } from "@/components/ui/panel";
import { StatusPill } from "@/components/ui/badge";
import type { Platform } from "@/lib/types";

const platformLogos: Record<string, string> = {
  "pf-hyperfy": "/logos/platforms/hyperfy.webp",
  "pf-decentraland": "/logos/platforms/decentraland.png",
  "pf-somnium": "/logos/platforms/somnium.png",
  "pf-voxels": "/logos/platforms/voxels.png",
  "pf-spatial": "/logos/platforms/spatial.png",
};

const platformLogosWithPlate = new Set(["pf-hyperfy", "pf-somnium"]);

export function Destinations({ platforms }: { platforms: Platform[] }) {
  return (
    <section className="relative mx-auto max-w-7xl px-6 py-24">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <SectionHeading
          eyebrow="Interoperability gateway"
          title={<>One identity, <span className="text-spectrum">many worlds</span></>}
          description="Independent adapters per destination — asset conversion, identity mapping, deployment verification and continuous synchronization."
        />
        <a href="/metaverse/destinations" className="micro group flex items-center gap-2 text-accent">
          all destinations
          <ArrowUpRight className="size-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </a>
      </div>
      <div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {platforms.map((p) => {
          const logo = platformLogos[p.id];
          const logoPlate = !!logo && platformLogosWithPlate.has(p.id);
          return (
          <div
            key={p.id}
            className="panel panel-hover relative overflow-hidden p-6"
          >
            <div
              className="pointer-events-none absolute -right-10 -top-10 size-36 rounded-full blur-3xl"
              style={{ background: `hsl(${p.hue} 80% 60% / 0.14)` }}
            />
            <div className="flex items-start justify-between gap-3">
              <div
                className="flex size-11 items-center justify-center rounded-xl border font-display text-lg font-bold"
                style={{
                  borderColor: logoPlate ? "rgba(11, 18, 32, 0.10)" : `hsl(${p.hue} 80% 65% / 0.4)`,
                  background: logoPlate ? "#ffffff" : `hsl(${p.hue} 80% 60% / 0.1)`,
                  color: `hsl(${p.hue} 85% 70%)`,
                }}
              >
                {logo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={logo}
                    alt=""
                    width={28}
                    height={28}
                    loading="lazy"
                    decoding="async"
                    aria-hidden="true"
                    className="size-7 object-contain"
                  />
                ) : (
                  p.name[0]
                )}
              </div>
              <StatusPill status={p.status} />
            </div>
            <h3 className="mt-4 font-display text-lg font-semibold text-ink">{p.name}</h3>
            <p className="mt-2 line-clamp-2 text-[13px] leading-relaxed text-muted">{p.description}</p>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {p.formats.map((f) => (
                <span key={f} className="rounded-md border border-line bg-raised/40 px-2 py-0.5 font-mono text-[10px] text-muted">
                  {f}
                </span>
              ))}
            </div>
            <div className="mt-5 flex items-center justify-between border-t border-line pt-4 text-xs text-faint">
              <span className="flex items-center gap-1.5">
                {p.status === "coming" ? <Clock3 className="size-3.5" /> : <CheckCircle2 className="size-3.5 text-accent" />}
                {p.deployments} deployments
              </span>
              {p.latencyMs > 0 && <span className="font-mono">{p.latencyMs}ms live probe</span>}
            </div>
          </div>
          );
        })}
        <a
          href="/metaverse/deployments"
          className="group relative flex min-h-[220px] flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-line p-6 text-center transition-colors hover:border-accent/40"
        >
          <div className="flex size-12 items-center justify-center rounded-xl border border-line bg-raised/40 transition-transform group-hover:scale-110">
            <ArrowUpRight className="size-5 text-accent" />
          </div>
          <span className="font-display text-lg font-semibold text-ink">Deploy an agent</span>
          <span className="text-xs text-muted">Open the deployment console</span>
        </a>
      </div>
    </section>
  );
}

export function ExchangeSpotlight({
  stats,
  topAgents,
}: {
  stats: { volumeEth: number; floors: number; agents: number };
  topAgents: { name: string; price: number; tokenId?: string; id: string }[];
}) {
  return (
    <section className="relative border-y border-line bg-obsidian/40 py-24">
      <div className="mx-auto max-w-7xl px-6">
        <div className="grid items-center gap-12 lg:grid-cols-2">
          <div>
            <SectionHeading
              eyebrow="Sovereign Exchange"
              title={<>A marketplace that <span className="text-spectrum">honors creators</span></>}
              description="Signed orders, atomic settlement, ERC-2981 royalties on every sale. Fixed-price, auctions, offers and bundles — with transparent fees and complete receipts."
            />
            <div className="mt-8 grid grid-cols-3 gap-4">
              <Stat label="Exchange volume" value={`${stats.volumeEth} ETH`} />
              <Stat label="Collection floor" value={`${stats.floors} ETH`} />
              <Stat label="Agents in registry" value={`${stats.agents}`} />
            </div>
          </div>
          <div className="panel relative overflow-hidden p-6">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-px shimmer-line" />
            <div className="micro mb-5 flex items-center justify-between">
              <span>live trades · on-chain</span>
              <span className="flex items-center gap-1.5 text-accent">
                <span className="size-1.5 animate-pulse-glow rounded-full bg-accent" /> streaming
              </span>
            </div>
            <div className="space-y-2.5">
              {topAgents.map((a) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between rounded-xl border border-line bg-obsidian/50 px-4 py-3"
                >
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-[10px] text-faint">#{a.tokenId ?? "—"}</span>
                    <span className="text-sm font-medium text-ink">{a.name}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-sm text-accent">{a.price} ETH</span>
                    <span className="micro !text-[8px]">sold</span>
                  </div>
                </div>
              ))}
            </div>
            <Link prefetch={false}
              href="/marketplace"
              className="mt-6 flex h-11 items-center justify-center gap-2 rounded-xl border border-accent/40 bg-accent/10 text-sm font-semibold text-accent transition-all hover:bg-accent/20"
            >
              Enter the Exchange <ArrowUpRight className="size-4" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
