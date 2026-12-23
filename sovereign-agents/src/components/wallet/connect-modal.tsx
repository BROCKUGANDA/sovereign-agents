"use client";


import { Wallet, Globe, Mail, FlaskConical, ChevronRight, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { useWallet } from "@/stores/wallet";
import { Modal } from "@/components/ui/modal";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";

const WALLETS = [
  {
    id: "demo",
    name: "Demo Wallet",
    desc: "Instant simulated wallet — funded with 24.5 ETH",
    icon: FlaskConical,
    tone: "text-accent",
    badge: "recommended",
  },
  {
    id: "browser",
    name: "Browser Wallet",
    desc: "Connect an injected EVM wallet (MetaMask, Rabby…) with a signed message",
    icon: Wallet,
    tone: "text-violet",
  },
  {
    id: "walletconnect",
    name: "WalletConnect",
    desc: "Scan with a mobile wallet — simulated session in this preview",
    icon: Globe,
    tone: "text-cyanx",
  },
  {
    id: "email",
    name: "Email Wallet",
    desc: "Custodial signing via magic link — simulated",
    icon: Mail,
    tone: "text-gold",
  },
];

interface InjectedProvider {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
}

function injectedProvider(): InjectedProvider | null {
  const eth = (window as unknown as { ethereum?: InjectedProvider }).ethereum;
  return eth && typeof eth.request === "function" ? eth : null;
}

export function ConnectModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const connect = useWallet((s) => s.connect);
  const [pending, setPending] = useState<string | null>(null);
  const { toast } = useToast();

  const connectBrowserWallet = async () => {
    const eth = injectedProvider();
    if (!eth) throw new Error("No browser wallet detected — install MetaMask or use the Demo Wallet");
    const accounts = (await eth.request({ method: "eth_requestAccounts" })) as string[];
    const address = accounts?.[0];
    if (!address || !/^0x[a-fA-F0-9]{40}$/.test(address)) throw new Error("The browser wallet returned no account");
    const chainHex = (await eth.request({ method: "eth_chainId" }).catch(() => "0x1")) as string;
    const chainId = Number.parseInt(chainHex, 16) || 1;
    // 1. request a one-time nonce + exact SIWE-style message from the server
    const nonceRes = await fetch(`/api/wallet/nonce?address=${encodeURIComponent(address)}&chainId=${chainId}`);
    if (!nonceRes.ok) throw new Error("Could not obtain a sign-in nonce");
    const { nonce, message } = (await nonceRes.json()) as { nonce: string; message: string };
    // 2. ask the user to sign it (personal_sign / EIP-191)
    const signature = (await eth.request({ method: "personal_sign", params: [message, address] })) as string;
    if (!signature) throw new Error("Signature request was rejected");
    return { address, chainId, signature, nonce, message };
  };

  const handleConnect = async (id: string) => {
    setPending(id);
    try {
      let address: string;
      let chainId = 1;
      let signature: string | undefined;
      let nonce: string | undefined;
      let message: string | undefined;

      if (id === "browser") {
        const b = await connectBrowserWallet();
        address = b.address;
        chainId = b.chainId;
        signature = b.signature;
        nonce = b.nonce;
        message = b.message;
      } else {
        // Simulated providers — clearly labelled in the UI. The preview has no
        // wallet extension and no custody; the address is ephemeral per session.
        {
          const { promise, resolve } = Promise.withResolvers<void>();
          setTimeout(resolve, 700);
          await promise;
        }
        const bytes = crypto.getRandomValues(new Uint8Array(20));
        address = "0x" + Array.from(bytes, (x) => x.toString(16).padStart(2, "0")).join("");
        chainId = 1;
      }

      const result = await connect(address, chainId, id, signature, nonce, message);
      if (!result.ok) throw new Error(result.error ?? "Wallet connection failed");
      onClose();
      toast({
        kind: "success",
        title: "Wallet connected",
        body: id === "browser" ? `${address.slice(0, 10)}… — signature verified` : `${address.slice(0, 10)}… — simulated session`,
      });
    } catch (e) {
      toast({ kind: "error", title: "Connection failed", body: e instanceof Error ? e.message : "Try again." });
    } finally {
      setPending(null);
    }
  };

  return (
    <Modal open={open} onClose={onClose} eyebrow="Authentication" title="Connect your wallet">
      <div className="mb-4 flex items-start gap-3 rounded-xl border border-gold/25 bg-gold/5 px-4 py-3">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-gold" />
        <p className="text-xs leading-relaxed text-muted">
          Browser wallet connections are verified by an EIP-191 signature over a one-time SIWE-style message. The
          other options run in <span className="text-gold">simulated mode</span> — this preview moves no real funds.
        </p>
      </div>
      <div className="space-y-2.5">
        {WALLETS.map((w) => {
          const Icon = w.icon;
          const isPending = pending === w.id;
          return (
            <button
              key={w.id}
              onClick={() => handleConnect(w.id)}
              disabled={!!pending}
              className="group flex w-full items-center gap-4 rounded-xl border border-line bg-obsidian/50 px-4 py-4 text-left transition-all hover:border-accent/40 hover:bg-raised/60 disabled:opacity-50"
            >
              <span className={`flex size-10 items-center justify-center rounded-xl border border-line bg-raised/60 ${w.tone}`}>
                {isPending ? (
                  <span className="block size-4 animate-spin rounded-full border-2 border-accent border-t-transparent" />
                ) : (
                  <Icon className="size-[18px]" />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2 text-sm font-semibold text-ink">
                  {w.name}
                  {w.badge && <Badge tone="accent">{w.badge}</Badge>}
                </span>
                <span className="mt-0.5 block truncate text-xs text-muted">{w.desc}</span>
              </span>
              <ChevronRight className="size-4 text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-accent" />
            </button>
          );
        })}
      </div>
      <p className="mt-4 text-center font-mono text-[10px] leading-relaxed text-faint">
        DOMAIN-BOUND SIGNATURE · SINGLE-USE NONCE · HTTPONLY SESSION
      </p>
    </Modal>
  );
}

export function ConnectButton({ className }: { className?: string }) {
  const address = useWallet((s) => s.address);
  const connecting = useWallet((s) => s.connecting);
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        onClick={() => address || setOpen(true)}
        className={`group relative inline-flex h-10 items-center gap-2.5 overflow-hidden rounded-xl border border-accent/40 bg-spectrum px-5 text-sm font-semibold text-void shadow-[0_0_28px_-8px_rgba(46,230,168,0.7)] transition-all hover:brightness-110 active:scale-[0.97] ${className ?? ""}`}
      >
        <Wallet className="size-4" />
        {connecting ? "Connecting…" : address ? "Wallet connected" : "Connect Wallet"}
      </button>
      <ConnectModal open={open} onClose={() => setOpen(false)} />
    </>
  );
}

export { WALLETS };
