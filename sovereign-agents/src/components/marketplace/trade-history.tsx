import type { ActivityEvent, Offer } from "@/lib/types";
import { DataTable } from "@/components/ui/table";
import { TimeAgo } from "@/components/ui/time";
import { EthPrice } from "@/components/ui/address";
import { MicroLabel, StatusPill } from "@/components/ui/badge";
import { Panel } from "@/components/ui/panel";
import { truncateAddress } from "@/lib/format";
import { cn } from "@/lib/utils";

/* ── trade history: the listing's offer record + on-chain activity (sales/lists/offers) ──
   Server component — data is passed in by the listing page. */

interface TradeRow {
  id: string;
  event: string;
  note?: string;
  noteIsStatus?: boolean;
  actor: string;
  amountEth?: number;
  at: string;
}

/** Same actor + amount within the same minute is the same trade (offers land in both stores). */
const dedupeKey = (actor: string, amountEth: number | undefined, at: string) =>
  `${actor}|${amountEth ?? ""}|${Math.round(new Date(at).getTime() / 60_000)}`;

export function TradeHistory({
  offers,
  activity,
  agentName,
  className,
}: {
  offers: Offer[];
  activity: ActivityEvent[];
  agentName?: string;
  className?: string;
}) {
  const offerRows: TradeRow[] = offers.map((o) => ({
    id: o.id,
    event: "Offer",
    note: o.status,
    noteIsStatus: true,
    actor: o.from,
    amountEth: o.amountEth,
    at: o.createdAt,
  }));

  const known = new Set(offerRows.map((r) => dedupeKey(r.actor, r.amountEth, r.at)));
  const activityRows: TradeRow[] = activity
    .filter(
      (e) =>
        (e.type === "sale" || e.type === "list" || e.type === "offer") &&
        !known.has(dedupeKey(e.actor, e.amountEth, e.at))
    )
    .map((e) => ({
      id: e.id,
      event: e.type === "sale" ? "Sale" : e.type === "list" ? "Listing" : "Offer",
      note: e.detail,
      actor: e.actor,
      amountEth: e.amountEth,
      at: e.at,
    }));

  const rows = [...offerRows, ...activityRows]
    .sort((a, b) => +new Date(b.at) - +new Date(a.at))
    .slice(0, 25);

  return (
    <Panel className={cn("overflow-hidden", className)}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
        <div className="flex items-center gap-2.5">
          <MicroLabel bright>Trade history</MicroLabel>
          <span className="font-mono text-[10px] text-faint">{rows.length} events</span>
        </div>
        <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-faint">
          offers · sales · listings
        </span>
      </div>
      {/* mobile scroll a11y: focusable scroll region */}
      <div
        className="scroll-region"
        tabIndex={0}
        role="region"
        aria-label={`Trade history for ${agentName ?? "this agent"} — scrollable table`}
      >
        <DataTable
          className="rounded-none border-0"
          empty="No trades recorded yet — this listing is waiting for its first move."
          columns={[
            {
              key: "event",
              label: "Event",
              render: (row: TradeRow) => (
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-ink">{row.event}</span>
                  {row.note &&
                    (row.noteIsStatus ? (
                      <StatusPill status={row.note} />
                    ) : (
                      <span className="truncate text-[11px] text-faint" title={row.note}>
                        {row.note}
                      </span>
                    ))}
                </span>
              ),
            },
            {
              key: "actor",
              label: "Actor",
              render: (row: TradeRow) => (
                <span className="font-mono text-xs text-muted" title={row.actor}>
                  {truncateAddress(row.actor)}
                </span>
              ),
            },
            {
              key: "amount",
              label: "Amount",
              className: "text-right",
              render: (row: TradeRow) => (
                <span className="inline-flex justify-end">
                  <EthPrice eth={row.amountEth} size="sm" />
                </span>
              ),
            },
            {
              key: "when",
              label: "When",
              className: "text-right",
              render: (row: TradeRow) => (
                <TimeAgo at={row.at} className="font-mono text-[11px] text-faint" />
              ),
            },
          ]}
          rows={rows}
        />
      </div>
    </Panel>
  );
}
