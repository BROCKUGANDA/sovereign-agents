import type { Metadata } from "next";
import Link from "next/link";
import { Panel } from "@/components/ui/panel";

export const metadata: Metadata = {
  title: "Privacy Notice",
  description: "How Sovereign Agents handles wallet addresses, on-chain data and information you submit.",
};

const SECTIONS: { title: string; body: string }[] = [
  {
    title: "What we process",
    body: "To sign you in we verify an EIP-191 signature over a one-time message containing your wallet address. We store your wallet address (public on-chain data), the chain you are using, and the actions you perform on the platform (drafts, listings, offers, licenses, deployments). We never ask for or store private keys or seed phrases.",
  },
  {
    title: "On-chain data",
    body: "Ownership, transfers, marketplace settlement, royalties, licenses and delegation are recorded on public blockchain networks (Ethereum, Base, Arbitrum, Polygon and their testnets, plus the Sovereign Devnet). On-chain records are permanent and public by nature and cannot be deleted by us or anyone.",
  },
  {
    title: "Cookies and local storage",
    body: "A signed HttpOnly session cookie (sa_session, 12 hours) authenticates your wallet session. Preferences, favorites and drafts live only in your browser's local storage. No advertising or analytics trackers are used.",
  },
  {
    title: "Third-party interfaces",
    body: "Public network status and native-token prices are read from Alchemy and CoinGecko by the platform server; the browser never contacts them directly with your credentials. Content-addressed assets are stored in our database and optional Pinata pinning if configured.",
  },
  {
    title: "AI runtime credentials",
    body: "If you configure an agent runtime endpoint, any credential you provide is encrypted server-side and is never written into public NFT metadata, browser code or transaction data.",
  },
  {
    title: "Your choices",
    body: "You can edit or delete your agent drafts and runtime configuration at any time, disconnect your wallet to end the session, and clear local storage to remove preferences. Requests about platform records can be sent through the support channels in the documentation.",
  },
];

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-4xl px-6 pb-24 pt-28 md:pt-32">
      <div className="micro text-accent">Legal</div>
      <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight text-ink">
        Privacy <span className="text-spectrum">Notice</span>
      </h1>
      <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted">
        The short version: we keep your public wallet address, the records you choose to create, and nothing else.
      </p>
      <div className="mt-10 space-y-4">
        {SECTIONS.map((s, i) => (
          <Panel key={s.title} className="p-6">
            <div className="flex items-baseline gap-3">
              <span className="font-mono text-[11px] text-accent">{String(i + 1).padStart(2, "0")}</span>
              <h2 className="font-display text-xl font-semibold text-ink">{s.title}</h2>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-muted">{s.body}</p>
          </Panel>
        ))}
      </div>
      <p className="mt-8 text-xs text-faint">
        See also the <Link href="/policies/cookies" className="text-cyanx hover:underline">Cookie Policy</Link>.
      </p>
    </div>
  );
}
