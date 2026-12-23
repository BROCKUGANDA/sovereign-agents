export function truncateAddress(addr?: string, size = 4): string {
  if (!addr) return "—";
  if (addr.length < 12) return addr;
  return `${addr.slice(0, 2 + size)}…${addr.slice(-size)}`;
}

export function truncateHash(hash?: string): string {
  if (!hash) return "—";
  return `${hash.slice(0, 10)}…${hash.slice(-8)}`;
}

export function formatEth(n?: number, maxDigits = 3): string {
  if (n === undefined || n === null) return "—";
  return n.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDigits,
  });
}

/**
 * Format a USD value. Pass the live rate (ETH/USD from CoinGecko via the
 * price store) — there is no hard-coded rate; without a live quote the
 * value is an em dash rather than a fabricated number.
 */
export function ethToUsd(n?: number, rate?: number | null): string {
  if (n === undefined || n === null || rate === undefined || rate === null) return "—";
  const usd = n * rate;
  if (usd >= 1000) return `$${usd.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
  return `$${usd.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
}

/** Format a raw USD amount. */
export function formatUsd(usd?: number | null): string {
  if (usd === undefined || usd === null || !Number.isFinite(usd)) return "—";
  if (usd >= 1000) return `$${usd.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
  return `$${usd.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
}

export function timeAgo(iso: string | number | Date): string {
  const t = new Date(iso).getTime();
  const diff = Date.now() - t;
  const s = Math.max(1, Math.floor(diff / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d}d ago`;
  const mo = Math.floor(d / 30);
  if (mo < 12) return `${mo}mo ago`;
  return `${Math.floor(mo / 12)}y ago`;
}

export function timeUntil(iso: string | number | Date): string {
  const t = new Date(iso).getTime();
  const diff = t - Date.now();
  if (diff <= 0) return "ended";
  const h = Math.floor(diff / 3_600_000);
  const m = Math.floor((diff % 3_600_000) / 60_000);
  const d = Math.floor(h / 24);
  if (d > 0) return `${d}d ${h % 24}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

export function formatDate(iso: string | number | Date): string {
  /* UTC keeps server-rendered and hydrated output identical in every timezone */
  return new Date(iso).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function formatNumber(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return `${n}`;
}

export function randomHex(len: number): string {
  const chars = "0123456789abcdef";
  let out = "";
  for (let i = 0; i < len; i++) out += chars[Math.floor(Math.random() * 16)];
  return out;
}

export function randomAddress(): string {
  return "0x" + randomHex(40);
}

export function randomTxHash(): string {
  return "0x" + randomHex(64);
}

export function randomBlock(): number {
  return 19_800_000 + Math.floor(Math.random() * 400_000);
}
