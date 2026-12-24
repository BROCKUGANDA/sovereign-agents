import type { Agent, AgentForm, ActivityEvent, ProvenanceEvent } from "@/lib/types";
import { capById } from "@/lib/catalog";
import { tierForAgent } from "@/lib/genesis";
import { TimeAgo } from "@/components/ui/time";
import { cn, hashSeed } from "@/lib/utils";
import { AgentPortrait } from "./portrait";
import { Badge, MicroLabel, StatusPill } from "./badge";
import { EthPrice } from "./address";

/* ── Agent card: used across marketplace, explore, dashboard ── */

/** Minimal agent fields required to render an AgentCard (keeps client/RSC payloads small). */
export type AgentCardData = Pick<
  Agent,
  "id" | "name" | "tagline" | "rarity" | "status" | "tokenId" | "capabilities" | "genesisTier"
> & {
  form: Pick<AgentForm, "type" | "primary" | "secondary">;
  runtime: Pick<Agent["runtime"], "status">;
};

export function AgentCard({
  agent,
  creatorName,
  priceEth,
  listType,
  className,
  compact,
  verifiedRank = "Unverified",
  verifiedCapabilities = [],
  exhibitionOnly = false,
  originLabel,
  editionLabel,
  hasVerifiedRuntime = false,
}: {
  agent: AgentCardData;
  creatorName?: string;
  priceEth?: number;
  listType?: "fixed" | "auction";
  className?: string;
  compact?: boolean;
  /** Capability rank derived ONLY from verified runtime matches (never genesis rarity). */
  verifiedRank?: string;
  verifiedCapabilities?: string[];
  exhibitionOnly?: boolean;
  originLabel?: string;
  editionLabel?: string;
  hasVerifiedRuntime?: boolean;
}) {
  return (
    <a
      href={`/agents/${agent.id}`}
      className={cn("panel panel-hover group relative block overflow-hidden", className)}
    >
      <div className="relative aspect-[5/4] overflow-hidden border-b border-line bg-void/60">
        <AgentPortrait
          form={agent.form}
          seed={agent.id}
          className={cn("size-full transition-transform duration-700 group-hover:scale-[1.06]", compact && "scale-110")}
        />
        <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-obsidian/90 to-transparent" />
        <div className="absolute inset-x-3 top-3 z-10 flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            <StatusPill status={agent.rarity} />
            <span
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em]"
              style={{
                borderColor: `${tierForAgent(agent).color}66`,
                color: tierForAgent(agent).color,
                backgroundColor: `${tierForAgent(agent).color}14`,
              }}
              title={`Genesis tier: ${tierForAgent(agent).name}`}
            >
              ✦ {tierForAgent(agent).name}
            </span>
            {agent.status === "deployed" && <StatusPill status="deployed" />}
          </div>
          <span className="shrink-0" title="Capability rank from verified runtime matches only">
            <Badge tone={verifiedRank === "Unverified" ? "outline" : "accent"}>
              {verifiedRank}
            </Badge>
          </span>
        </div>
        <div className="absolute inset-x-3 bottom-3 z-10 flex items-end justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            {agent.runtime.status === "online" && <Badge tone="accent" dot>live runtime</Badge>}
            {exhibitionOnly && (
              <span title="Only simulated exhibition matches exist for this agent">
                <Badge tone="gold">Exhibition only - unverified</Badge>
              </span>
            )}
          </div>
          {priceEth !== undefined && (
            <div className="shrink-0 rounded-lg border border-line bg-void/70 px-2.5 py-1 backdrop-blur">
              <MicroLabel className="!text-[8px]">{listType === "auction" ? "top bid" : "price"}</MicroLabel>
              <EthPrice eth={priceEth} size="sm" className="mt-0.5 block" />
            </div>
          )}
        </div>
      </div>
      <div className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate font-display text-[17px] font-semibold tracking-tight text-ink">{agent.name}</h3>
            <p className="mt-0.5 truncate text-xs text-muted">{agent.tagline}</p>
          </div>
          {agent.tokenId && (
            <span className="shrink-0 rounded-md border border-line bg-raised/50 px-1.5 py-0.5 font-mono text-[10px] text-faint">
              #{agent.tokenId}
            </span>
          )}
        </div>
        <div className="mt-3 flex items-center justify-between gap-2">
          <span className="truncate text-xs text-faint">{creatorName ?? "unknown creator"}</span>
          <div className="flex gap-1">
            {agent.capabilities.slice(0, 2).map((c) => {
              const verified = verifiedCapabilities.includes(c);
              return (
                <span key={c} title={verified ? "Verified by a real runtime run" : "Declared only - not verified"}>
                  <Badge tone={verified ? "accent" : "outline"}>
                    {verified ? `${capById(c)?.short ?? c} verified` : (capById(c)?.short ?? c)}
                  </Badge>
                </span>
              );
            })}
          </div>
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10px] text-faint">
          <span className="truncate">{originLabel ?? "Genesis pending"}</span>
          <span className="font-mono">
            {verifiedCapabilities.length} verified cap{verifiedCapabilities.length === 1 ? "" : "s"}
            {editionLabel ? ` - ${editionLabel}` : ""}
          </span>
        </div>
        {hasVerifiedRuntime && <span className="sr-only">Has current verified runtime credentials</span>}
      </div>
    </a>
  );
}

/* ── capability radar ── */

export function CapabilityRadar({
  stats,
  className,
  size = 220,
}: {
  stats: Record<string, number>;
  className?: string;
  size?: number;
}) {
  const keys = Object.keys(stats);
  const cx = size / 2;
  const cy = size / 2;
  const r = size / 2 - 34;
  const angle = (i: number) => (Math.PI * 2 * i) / keys.length - Math.PI / 2;
  const point = (i: number, v: number) => [cx + Math.cos(angle(i)) * r * (v / 100), cy + Math.sin(angle(i)) * r * (v / 100)];
  const poly = keys.map((k, i) => point(i, stats[k]).join(",")).join(" ");
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className={cn("w-full", className)}>
      <defs>
        <linearGradient id="radar-fill" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#2ee6a8" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#8f7bff" stopOpacity="0.25" />
        </linearGradient>
      </defs>
      {[0.33, 0.66, 1].map((f) => (
        <polygon
          key={f}
          points={keys.map((_, i) => point(i, 100 * f).join(",")).join(" ")}
          fill="none"
          stroke="rgba(148,163,184,0.14)"
          strokeWidth="1"
        />
      ))}
      {keys.map((_, i) => (
        <line key={i} x1={cx} y1={cy} x2={point(i, 100)[0]} y2={point(i, 100)[1]} stroke="rgba(148,163,184,0.14)" strokeWidth="1" />
      ))}
      <polygon points={poly} fill="url(#radar-fill)" stroke="#2ee6a8" strokeWidth="1.6" />
      {keys.map((k, i) => {
        const [x, y] = point(i, stats[k]);
        return <circle key={k} cx={x} cy={y} r="2.6" fill="#2ee6a8" />;
      })}
      {keys.map((k, i) => {
        const [x, y] = point(i, 122);
        return (
          <text
            key={k}
            x={x}
            y={y}
            textAnchor="middle"
            dominantBaseline="middle"
            className="fill-[#8e97b3] font-mono"
            style={{ fontSize: 9, letterSpacing: "0.12em", textTransform: "uppercase" }}
          >
            {k}
          </text>
        );
      })}
    </svg>
  );
}

/* ── sparkline ── */

export function Sparkline({
  data,
  className,
  width = 120,
  height = 36,
  color = "#2ee6a8",
}: {
  data: number[];
  className?: string;
  width?: number;
  height?: number;
  color?: string;
}) {
  if (!data.length) return null;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = max - min || 1;
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * width},${height - 3 - ((v - min) / span) * (height - 8)}`);
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className={cn("w-full", className)} preserveAspectRatio="none">
      <defs>
        <linearGradient id={`sp${hashSeed(data.join(","))}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.3" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={`0,${height} ${pts.join(" ")} ${width},${height}`} fill={`url(#sp${hashSeed(data.join(","))})`} />
      <polyline points={pts.join(" ")} fill="none" stroke={color} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

/* ── provenance timeline ── */

const provIcon: Record<string, string> = {
  created: "◆", minted: "✦", transferred: "→", listed: "◈", sold: "◎",
  deployed: "▲", licensed: "⚖", updated: "↻", offer: "≡",
};

export function Timeline({ events, className }: { events: ProvenanceEvent[]; className?: string }) {
  return (
    <div className={cn("relative space-y-0", className)}>
      {events.map((e, i) => (
        <div key={e.id} className="relative flex gap-4 pb-6 last:pb-0">
          {i < events.length - 1 && <div className="absolute left-[15px] top-8 h-full w-px bg-gradient-to-b from-line to-transparent" />}
          <div
            className={cn(
              "z-10 flex size-8 shrink-0 items-center justify-center rounded-full border text-[11px]",
              e.type === "minted"
                ? "border-accent/50 bg-accent/15 text-accent shadow-[0_0_16px_-4px_rgba(46,230,168,0.7)]"
                : e.type === "sold" || e.type === "deployed"
                  ? "border-violet/50 bg-violet/10 text-violet"
                  : "border-line bg-raised text-muted"
            )}
          >
            {provIcon[e.type] ?? "•"}
          </div>
          <div className="min-w-0 flex-1 pt-0.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-sm font-medium text-ink">{e.title}</span>
              <TimeAgo at={e.at} className="font-mono text-[10px] text-faint" />
            </div>
            {e.detail && <p className="mt-1 text-xs leading-relaxed text-muted">{e.detail}</p>}
            {e.txHash && (
              <a href={`/scan/${e.txHash}`} className="mt-1.5 inline-flex items-center gap-1 font-mono text-[10px] text-cyanx hover:underline">
                {e.txHash.slice(0, 18)}… ↗
              </a>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

/* ── activity row ── */

const actTone: Record<string, string> = {
  mint: "text-cyanx", sale: "text-accent", list: "text-violet", offer: "text-gold",
  transfer: "text-muted", deploy: "text-violet", license: "text-gold", follow: "text-muted", update: "text-muted",
};

export function ActivityRow({ event, agentName, className }: { event: ActivityEvent; agentName?: string; className?: string }) {
  return (
    <div className={cn("flex items-center gap-3.5 rounded-xl border border-transparent px-3 py-2.5 transition-colors hover:border-line hover:bg-raised/30", className)}>
      <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg border border-line bg-obsidian/60 text-xs font-semibold", actTone[event.type])}>
        {event.type.slice(0, 2).toUpperCase()}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm text-ink">
          <span className="font-mono text-xs text-muted">{event.actor.slice(0, 8)}…</span>{" "}
          <span className="text-muted">{event.detail ?? event.type}</span>
          {agentName && <> · <a href={`/agents/${event.agentId}`} className="font-medium text-ink hover:text-accent">{agentName}</a></>}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        {event.amountEth !== undefined && <EthPrice eth={event.amountEth} size="sm" />}
        <TimeAgo at={event.at} className="font-mono text-[10px] text-faint" />
      </div>
    </div>
  );
}
