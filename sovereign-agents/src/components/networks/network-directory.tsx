"use client";

import { useMemo, useState } from "react";
import { Activity, Check, Copy, Cpu, ExternalLink, Gauge, Globe2, User } from "lucide-react";
import { NETWORKS } from "@/lib/networks";
import { useNetworksLoaded, type NetworkRow } from "@/lib/networks-client";
import { useWallet } from "@/stores/wallet";
import { useToast } from "@/components/ui/toast";
import { PageHeader, Panel, SectionHeading, Skeleton, Stat } from "@/components/ui/panel";
import { Badge, MicroLabel, StatusPill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/input";
import { NetworkLogo } from "@/components/ui/network-logo";
import { truncateAddress } from "@/lib/format";
import { cn } from "@/lib/utils";

interface BalanceResponse {
  balanceEth: number | null;
  chainOk: boolean;
  blockNumber: number | null;
  symbol?: string;
  network?: { key: string; chainId: number; name: string } | null;
  usd?: number | null;
  priceUsd?: number | null;
}

function formatBlock(n: number | null | undefined): string {
  return n === null || n === undefined ? "â€”" : `#${n.toLocaleString()}`;
}

function formatGwei(v: number | null | undefined): string {
  if (v === null || v === undefined) return "â€”";
  if (v < 0.001) return `${(v * 1e6).toFixed(0)} wei/gas`;
  return `${v.toFixed(3)} gwei`;
}

/**
 * The multichain directory: every registry network with its official logo,
 * live RPC status (block, gas, latency), contract deployment and native
 * token price. All values come from GET /api/networks (server-side Alchemy +
 * CoinGecko calls), refreshed automatically.
 */
export function NetworkDirectory() {
  const payload = useNetworksLoaded();
  const [filter, setFilter] = useState<"all" | "mainnet" | "testnet" | "deployed">("all");
  const address = useWallet((s) => s.address);
  const { toast } = useToast();
  const [copied, setCopied] = useState<string | null>(null);
  const [balanceNet, setBalanceNet] = useState<string | null>(null);
  const [balance, setBalance] = useState<BalanceResponse | null>(null);
  const [balanceLoading, setBalanceLoading] = useState(false);

  const networks: NetworkRow[] = payload?.networks ?? [];
  const rows = useMemo(() => {
    if (filter === "mainnet") return networks.filter((n) => !n.testnet);
    if (filter === "testnet") return networks.filter((n) => n.testnet);
    if (filter === "deployed") return networks.filter((n) => n.deployment.deployed);
    return networks;
  }, [networks, filter]);

  const okCount = networks.filter((n) => n.status.ok).length;
  const deployedCount = networks.filter((n) => n.deployment.deployed).length;
  const prices = payload?.prices;

  const copy = (value: string) => {
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopied(value);
    setTimeout(() => setCopied(null), 1400);
  };

  const checkBalance = async (key: string) => {
    if (!address) {
      toast({ kind: "info", title: "Connect a wallet", body: "Connect a wallet to read your balance on each network." });
      return;
    }
    setBalanceNet(key);
    setBalanceLoading(true);
    setBalance(null);
    try {
      const res = await fetch(`/api/wallet/balance?network=${encodeURIComponent(key)}`, { cache: "no-store" });
      const j = (await res.json()) as BalanceResponse;
      setBalance(j);
    } catch (e) {
      toast({ kind: "error", title: "Balance check failed", body: e instanceof Error ? e.message : "Try again." });
    } finally {
      setBalanceLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 md:pt-32">
      <PageHeader
        eyebrow="Multichain network"
        title={
          <>
            One identity, <span className="text-spectrum">{NETWORKS.length} networks</span>
          </>
        }
        description="Sovereign Agents speaks to Ethereum, Base, Arbitrum and Polygon (mainnet + testnets) through Alchemy, Base Vibenet over its public RPC, plus the self-hosted devnet. Starknet (mainnet + Sepolia) is tracked read-only as a Cairo VM network with its own live RPC status. Deployed EVM contract addresses and native-token prices below — read straight from the networks."
        actions={
          <>
            <Button variant="secondary" href="/docs#contracts">
              Contract reference
            </Button>
            <Button variant="primary" href="/create">
              Forge an agent
            </Button>
          </>
        }
      />

      <div className="mt-10 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Networks in registry" value={NETWORKS.length} sub={`${NETWORKS.filter((n) => !n.testnet).length} mainnet Â· ${NETWORKS.filter((n) => n.testnet).length} testnet/devnet`} />
        <Stat label="RPC live" value={payload ? `${okCount}/${networks.length}` : "â€¦"} sub="Alchemy + public RPC + devnet" />
        <Stat label="Contract suites deployed" value={payload ? deployedCount : "â€¦"} sub="7 contracts each" />
        <Stat
          label="ETH / USD"
          value={prices?.ETH !== null && prices?.ETH !== undefined ? `$${Number(prices.ETH).toLocaleString("en-US", { maximumFractionDigits: 2 })}` : "â€¦"}
          sub={prices?.source ? `source: ${prices.source}` : "loading"}
        />
      </div>

      <div className="mt-10 flex flex-wrap items-center gap-2" role="group" aria-label="Filter networks">
        {(
          [
            { id: "all", label: "All networks" },
            { id: "mainnet", label: "Mainnet" },
            { id: "testnet", label: "Testnets" },
            { id: "deployed", label: "Deployed" },
          ] as const
        ).map((f) => (
          <Chip key={f.id} active={filter === f.id} onClick={() => setFilter(f.id)}>
            {f.label}
          </Chip>
        ))}
        <span className="ml-auto font-mono text-[10px] uppercase tracking-wider text-faint">
          {payload ? `refreshed ${new Date(payload.generatedAt).toUTCString().slice(17, 25)} UTC` : "loadingâ€¦"}
        </span>
      </div>

      {!payload ? (
        <div className="mt-6 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-64" />
          ))}
        </div>
      ) : (
        <div className="mt-6 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((n) => (
            <Panel key={n.key} id={`network-${n.key}`} className="flex flex-col p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span
                    className="flex size-11 shrink-0 items-center justify-center rounded-xl border"
                    style={{ borderColor: `${n.color}55`, background: `${n.color}14` }}
                  >
                    <NetworkLogo networkKey={n.key} size={26} />
                  </span>
                  <div className="min-w-0">
                    <h2 className="truncate font-display text-lg font-semibold tracking-tight text-ink">{n.name}</h2>
                    <p className="font-mono text-[10px] text-faint">{n.chainLabel ?? n.chainId}</p>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1.5">
                  <StatusPill status={n.status.ok ? "active" : "error"} />
                  <div className="flex items-center gap-1.5">
                    {n.vm === "cairo" && <Badge tone="violet">Cairo VM</Badge>}
                    <Badge tone={n.testnet ? "gold" : "cyan"}>{n.testnet ? "testnet" : "mainnet"}</Badge>
                  </div>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-3 gap-2 rounded-xl border border-line bg-obsidian/50 p-3 text-center">
                <div>
                  <div className="micro !text-[8px] text-faint">Block</div>
                  <div className="mt-1 truncate font-mono text-xs text-ink">{formatBlock(n.status.blockNumber)}</div>
                </div>
                <div>
                  <div className="micro !text-[8px] text-faint">Gas</div>
                  <div className="mt-1 truncate font-mono text-xs text-ink">{formatGwei(n.status.gasGwei)}</div>
                </div>
                <div>
                  <div className="micro !text-[8px] text-faint">Latency</div>
                  <div className="mt-1 truncate font-mono text-xs text-ink">{n.status.latencyMs !== null ? `${n.status.latencyMs} ms` : "â€”"}</div>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-line bg-obsidian/40 px-3 py-2.5">
                <span className="flex items-center gap-2 text-xs text-muted">
                  <Gauge className="size-3.5 text-accent" aria-hidden="true" />
                  {n.symbol} price
                </span>
                <span className="font-mono text-xs text-ink">
                  {typeof n.price === "number" ? `$${n.price.toLocaleString("en-US", { maximumFractionDigits: 4 })}` : "â€”"}
                </span>
              </div>

              <div className="mt-4 flex-1">
                <MicroLabel>Contract suite</MicroLabel>
                {n.vm === "cairo" ? (
                  <p className="mt-2 text-xs leading-relaxed text-faint">
                    Cairo VM network â€” live RPC status is tracked read-only. The Solidity EVM contract suite does not execute on Starknet; deploying there requires a separate Cairo contract port.
                  </p>
                ) : n.deployment.deployed && n.deployment.contracts ? (
                  <div className="mt-2 space-y-1.5">
                    {(["identity", "marketplace", "license"] as const).map((k) => {
                      const addr = n.deployment.contracts?.[k];
                      if (!addr) return null;
                      return (
                        <div key={k} className="flex items-center gap-2 rounded-lg border border-line bg-void/50 px-2.5 py-1.5">
                          <span className="w-20 shrink-0 font-mono text-[9px] uppercase tracking-wider text-faint">{k}</span>
                          <span className="min-w-0 flex-1 truncate font-mono text-[10px] text-cyanx">{addr}</span>
                          <button
                            type="button"
                            onClick={() => copy(addr)}
                            aria-label={`Copy ${k} contract address`}
                            className="shrink-0 rounded p-1 text-faint transition-colors hover:text-ink"
                          >
                            {copied === addr ? <Check className="size-3 text-accent" /> : <Copy className="size-3" />}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="mt-2 text-xs leading-relaxed text-faint">
                    No suite deployed on this network yet. Deployment happens automatically at boot when a funded deployer key is configured for it.
                  </p>
                )}
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4">
                {n.vm === "cairo" ? (
                  <Badge tone="outline">Read-only RPC</Badge>
                ) : (
                  <Button variant="secondary" size="sm" onClick={() => void checkBalance(n.key)} disabled={balanceLoading && balanceNet === n.key}>
                    {balanceLoading && balanceNet === n.key ? "Readingâ€¦" : "Check my balance"}
                  </Button>
                )}
                {n.explorerUrl && (
                  <a
                    href={n.explorerUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-cyanx hover:underline"
                  >
                    Explorer <ExternalLink className="size-3" aria-hidden="true" />
                  </a>
                )}
                {n.faucetUrl && (
                  <a
                    href={n.faucetUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-cyanx hover:underline"
                  >
                    Faucet <ExternalLink className="size-3" aria-hidden="true" />
                  </a>
                )}
                <span className="ml-auto font-mono text-[9px] uppercase tracking-wider text-faint">
                  {n.rpcSource === "alchemy" ? "Alchemy" : n.rpcSource === "public" ? "public RPC" : n.rpcSource === "local" ? "local node" : "unconfigured"}
                </span>
              </div>
            </Panel>
          ))}
        </div>
      )}

      {balance && balanceNet && (
        <Panel className="mt-8 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <NetworkLogo networkKey={balanceNet} size={22} />
              <div>
                <div className="micro">Wallet balance Â· {balance.network?.name ?? balanceNet}</div>
                <div className="mt-1 font-mono text-xs text-faint">{address}</div>
              </div>
            </div>
            <div className="text-right">
              <div className="font-display text-2xl font-semibold text-ink">
                {balance.chainOk && balance.balanceEth !== null
                  ? `${balance.balanceEth.toLocaleString("en-US", { maximumFractionDigits: 6 })} ${balance.symbol ?? "ETH"}`
                  : "unavailable"}
              </div>
              {balance.usd !== null && balance.usd !== undefined && (
                <div className="mt-1 font-mono text-[10px] text-faint">â‰ˆ ${balance.usd.toLocaleString("en-US", { maximumFractionDigits: 2 })}</div>
              )}
            </div>
          </div>
        </Panel>
      )}

      <section className="mt-16">
        <SectionHeading eyebrow="Registry" title="Every network at a glance" className="max-w-lg" />
        <Panel className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className="border-b border-line">
                {["Network", "Chain ID", "RPC", "Block", "Gas", "Contracts", "Native token"].map((h) => (
                  <th key={h} className="micro px-4 py-3 font-medium">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(payload?.networks ?? []).map((n) => (
                <tr key={n.key} className="border-b border-line/60 last:border-0">
                  <td className="px-4 py-3">
                    <span className="flex items-center gap-2.5">
                      <NetworkLogo networkKey={n.key} size={18} />
                      <span className="font-medium text-ink">{n.name}</span>
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-muted">{n.chainLabel ?? n.chainId}</td>
                  <td className="px-4 py-3">
                    <span className={cn("inline-flex items-center gap-1.5 font-mono text-xs", n.status.ok ? "text-accent" : "text-danger")}>
                      <span className={cn("size-1.5 rounded-full", n.status.ok ? "bg-accent" : "bg-danger")} />
                      {n.status.ok ? "live" : n.status.error ? "error" : "down"}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-muted">{formatBlock(n.status.blockNumber)}</td>
                  <td className="px-4 py-3 font-mono text-xs text-muted">{formatGwei(n.status.gasGwei)}</td>
                  <td className="px-4 py-3">
                    {n.vm === "cairo" ? (
                      <Badge tone="violet">Cairo VM</Badge>
                    ) : n.deployment.deployed ? (
                      <Badge tone="accent">deployed</Badge>
                    ) : (
                      <Badge tone="neutral">none</Badge>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-muted">
                    {n.symbol} {typeof n.price === "number" ? `Â· $${n.price.toLocaleString("en-US", { maximumFractionDigits: 4 })}` : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      </section>

      <div className="mt-10 grid gap-5 md:grid-cols-3">
        <Panel className="p-5">
          <Activity className="size-5 text-accent" aria-hidden="true" />
          <h2 className="mt-3 font-display text-base font-semibold text-ink">Live RPC status</h2>
          <p className="mt-1.5 text-xs leading-relaxed text-muted">
            Block height, gas price and latency are read from each network every 20 seconds — through Alchemy (server-side key, never sent to the browser) or the network&apos;s public RPC where one is published (Base Vibenet).
          </p>
        </Panel>
        <Panel className="p-5">
          <Cpu className="size-5 text-cyanx" aria-hidden="true" />
          <h2 className="mt-3 font-display text-base font-semibold text-ink">Same contracts everywhere</h2>
          <p className="mt-1.5 text-xs leading-relaxed text-muted">
            Each deployed EVM network runs the identical seven-contract suite (ERC-721 identity, ERC-1155 assets, marketplace, auction, license, delegation, fees). Starknet is tracked read-only as a Cairo VM network; its native execution layer requires Cairo contracts.
          </p>
        </Panel>
        <Panel className="p-5">
          <Globe2 className="size-5 text-violet" aria-hidden="true" />
          <h2 className="mt-3 font-display text-base font-semibold text-ink">Prices from CoinGecko</h2>
          <p className="mt-1.5 text-xs leading-relaxed text-muted">
            USD estimates use live CoinGecko quotes (Alchemy Prices API as fallback), cached for 60 seconds. No exchange rate is hard-coded.
          </p>
        </Panel>
      </div>

      {address && (
        <p className="mt-8 flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-faint">
          <User className="size-3" aria-hidden="true" />
          connected wallet {truncateAddress(address, 6)} Â· balances read on demand per network
        </p>
      )}
    </div>
  );
}
