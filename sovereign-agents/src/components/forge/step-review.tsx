"use client";

import { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowUpRight,
  BadgeCheck,
  Check,
  ExternalLink,
  Sparkles,
  Wallet as WalletIcon,
} from "lucide-react";
import { Badge, MicroLabel, StatusPill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Panel, Skeleton } from "@/components/ui/panel";
import { AgentPortrait } from "@/components/ui/portrait";
import { AgentAvatar3D } from "@/components/three/agent-avatar-3d";
import { ConnectModal } from "@/components/wallet/connect-modal";
import { useTx } from "@/components/providers";
import { useToast } from "@/components/ui/toast";
import { useWallet } from "@/stores/wallet";
import { getWagmiConfig } from "@/lib/chain/wagmi";
import { mintIdentityWithVoucherOnChain } from "@/lib/chain/client-tx";
import { useDraft, slugify } from "@/stores/draft";
import { WizardFooter, useMounted } from "@/components/forge/wizard-shell";
import { capById, CATEGORIES, RUNTIME_PROVIDERS } from "@/lib/catalog";
import type { AgentForm, Rarity } from "@/lib/types";
import { cn } from "@/lib/utils";

interface MintedSnapshot {
  agentId: string;
  name: string;
  form: AgentForm;
  rarity: Rarity;
  tokenId?: string;
}

export function ReviewStep() {
  const mounted = useMounted();
  const draft = useDraft((s) => s.draft);
  const update = useDraft((s) => s.update);
  const reset = useDraft((s) => s.reset);
  const address = useWallet((s) => s.address);
  const chainId = useWallet((s) => s.chainId);
  const { runTx } = useTx();
  const { toast } = useToast();

  const [connectOpen, setConnectOpen] = useState(false);
  const [minting, setMinting] = useState(false);
  const [minted, setMinted] = useState<MintedSnapshot | null>(null);

  const nameOk = draft.name.trim().length >= 2 && draft.name.trim().length <= 40;
  const taglineOk = draft.tagline.trim().length >= 1 && draft.tagline.length <= 90;
  const descriptionOk = draft.description.trim().length >= 40;
  const capsOk = draft.capabilities.length >= 1;
  const royaltyOk = draft.royaltyBps <= 1000;
  const allReady = nameOk && taglineOk && descriptionOk && capsOk && royaltyOk;

  const startMint = async () => {
    if (minting || minted) return;
    if (!address) {
      setConnectOpen(true);
      return;
    }
    setMinting(true);
    const snapshot: MintedSnapshot = {
      agentId: draft.agentId ?? "",
      name: draft.name.trim(),
      form: { ...draft.form },
      rarity: draft.rarity,
    };
    try {
      let agentId = draft.agentId;
      if (!agentId) {
        const res = await fetch("/api/agents", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: draft.name.trim(),
            tagline: draft.tagline.trim(),
            description: draft.description.trim(),
            category: draft.category,
            identifier: draft.identifier || slugify(draft.name),
            creatorId: "cr-local",
            owner: address,
            form: draft.form,
            capabilities: draft.capabilities,
            traits: draft.traits,
            stats: draft.stats,
            languages: draft.languages,
            availability: draft.availability,
            runtime: draft.runtime,
            royaltyBps: draft.royaltyBps,
            licenseTerms: draft.licenseTerms,
            rarity: draft.rarity,
            collectionId: draft.collectionId || undefined,
          }),
        });
        if (!res.ok) throw new Error("The forge rejected the draft — check required fields.");
        const { agent } = (await res.json()) as { agent: { id: string } };
        agentId = agent.id;
        snapshot.agentId = agent.id;
        update({ agentId });
      }
      // 1. Server-authoritative genesis preparation: resolves the tier from
      // policy, reserves an edition and signs the EIP-712 supply voucher.
      const prepRes = await fetch(`/api/agents/${agentId}/prepare-mint`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source: "creator", idempotencyKey: `forge:${agentId}` }),
      });
      const prep = (await prepRes.json().catch(() => ({}))) as {
        voucher?: import("@/lib/chain/client-tx").MintVoucherInput;
        voucherSignature?: string;
        record?: { tier: string; editionNumber: number; supplyCap: number };
        detail?: string;
        title?: string;
      };
      if (!prepRes.ok || !prep.voucher || !prep.voucherSignature) {
        throw new Error(prep.detail ?? prep.title ?? "The genesis policy rejected this mint.");
      }
      const config = getWagmiConfig();
      const metadataURI = `${window.location.origin}/api/agents/${agentId}/metadata`;
      runTx({
        kind: "mint",
        title: `Mint ${draft.name.trim()} as ERC-721`,
        payload: { agentId },
        summary: [
          { label: "Standard", value: "ERC-721 - AgentIdentityNFTV2 (platform voucher)" },
          { label: "Genesis tier", value: `${(prep.record?.tier ?? "initiate").toUpperCase()} - edition #${prep.record?.editionNumber ?? 1}${prep.record?.supplyCap ? ` / ${prep.record.supplyCap}` : ""}` },
          { label: "Royalty", value: `${draft.royaltyBps / 100}% (ERC-2981)` },
          { label: "Vessel", value: `${draft.form.type} · ${draft.form.primary}` },
          { label: "Metadata", value: metadataURI },
        ],
        chainId,
        send: () => mintIdentityWithVoucherOnChain(config, prep.voucher!, prep.voucherSignature!, metadataURI, (address ?? "0x0000000000000000000000000000000000000000") as `0x${string}`, draft.royaltyBps),
        onSuccess: async () => {
          try {
            const r = await fetch(`/api/agents/${agentId}`);
            const { agent } = await r.json();
            snapshot.tokenId = agent.tokenId;
          } catch {
            /* tokenId optional for the celebration view */
          }
          setMinted(snapshot);
          reset();
          toast({
            kind: "chain",
            title: "Identity sealed on-chain",
            body: `${snapshot.name} is now a sovereign ERC-721 identity.`,
          });
        },
      });
    } catch (e) {
      toast({
        kind: "error",
        title: "Mint aborted",
        body: e instanceof Error ? e.message : "Something failed in the forge. Try again.",
      });
    } finally {
      setMinting(false);
    }
  };

  if (!mounted) {
    return (
      <div className="grid gap-8 lg:grid-cols-[1.05fr_1fr]">
        <Skeleton className="h-[520px]" />
        <Skeleton className="h-[520px]" />
      </div>
    );
  }

  /* ── celebration ── */
  if (minted) {
    return (
      <div className="relative">
        <CelebrationBurst />
        <div className="relative mx-auto max-w-3xl text-center">
          <motion.div
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 260, damping: 20 }}
            className="mx-auto flex size-20 items-center justify-center rounded-full border border-accent/50 bg-accent/10 shadow-[0_0_60px_-10px_rgba(46,230,168,0.8)]"
          >
            <BadgeCheck className="size-9 text-accent" />
          </motion.div>
          <div className="micro mt-8 text-accent">identity sealed</div>
          <motion.h2
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
            className="mt-3 font-display text-4xl font-semibold tracking-tight text-ink md:text-5xl"
          >
            <span className="text-spectrum">{minted.name}</span> lives on-chain
          </motion.h2>
          <motion.p
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.25 }}
            className="mx-auto mt-4 max-w-lg text-[15px] leading-relaxed text-muted"
          >
            ERC-721 #{minted.tokenId ?? "…"} minted from the Sovereign Identity Contract. Provenance is
            permanent, royalties are enforced, and the vessel is yours alone.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.35 }}
            className="relative mx-auto mt-10 max-w-md"
          >
            <div className="relative overflow-hidden rounded-2xl border border-line bg-obsidian/60">
              <AgentPortrait form={minted.form} seed={minted.agentId} showRarity={minted.rarity} className="aspect-square" />
            </div>
            <div className="mt-4 flex items-center justify-center gap-2">
              <StatusPill status="minted" />
              <Badge tone="outline">token #{minted.tokenId ?? "…"}</Badge>
              <StatusPill status={minted.rarity} />
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.45 }}
            className="mt-10 flex flex-wrap items-center justify-center gap-3"
          >
            <Button variant="primary" size="lg" href={`/genesis/reveal/${minted.agentId}`} trailing={<ArrowUpRight className="size-4" />}>
              Play genesis reveal
            </Button>
            <Button variant="secondary" size="lg" href={`/agents/${minted.agentId}`}>
              View your agent
            </Button>
            <Button variant="secondary" size="lg" href={`/studio/${minted.agentId}`}>
              Open in Studio
            </Button>
            <Button variant="outline" size="lg" href={`/arena/training`}>
              Test in the Arena
            </Button>
            <Button variant="ghost" size="lg" href="/metaverse">
              Deploy to metaverse
            </Button>
          </motion.div>
          <p className="mt-10 font-mono text-[10px] tracking-wider text-faint">
            ON-CHAIN IDENTITY · AGENTIDENTITYNFT (ERC-721) · ERC-2981 ROYALTIES
          </p>
        </div>
      </div>
    );
  }

  /* ── pre-mint review ── */
  const categoryLabel = CATEGORIES.find((c) => c.id === draft.category)?.label ?? draft.category;
  const providerLabel = RUNTIME_PROVIDERS.find((p) => p.id === draft.runtime.provider)?.label ?? draft.runtime.provider;

  const checklist: { ok: boolean; label: string; detail: string; fix?: string }[] = [
    { ok: nameOk, label: "Agent name", detail: nameOk ? `"${draft.name.trim()}"` : "2–40 characters required", fix: "/create/identity" },
    { ok: taglineOk, label: "Tagline", detail: taglineOk ? `"${draft.tagline.trim()}"` : "A one-line tagline is required", fix: "/create/identity" },
    { ok: descriptionOk, label: "Description", detail: descriptionOk ? `${draft.description.trim().length} characters` : `${draft.description.trim().length}/40 minimum characters`, fix: "/create/identity" },
    { ok: capsOk, label: "Capabilities", detail: capsOk ? `${draft.capabilities.length} declared` : "Declare at least one capability", fix: "/create/capabilities" },
    { ok: true, label: "Form configured", detail: `${draft.form.type} vessel · glow ${Math.round(draft.form.glow * 100)}% · speed ${Math.round(draft.form.speed * 100)}%`, fix: "/create/appearance" },
    { ok: royaltyOk, label: "Royalty within bounds", detail: royaltyOk ? `${draft.royaltyBps / 100}% (ERC-2981)` : "Royalty cannot exceed 10%", fix: "/create/metadata" },
  ];

  return (
    <div className="grid gap-8 lg:grid-cols-[1.05fr_1fr]">
      {/* ── left: vessel + identity card ── */}
      <div className="space-y-6">
        <div className="relative overflow-hidden rounded-2xl border border-line bg-gradient-to-b from-obsidian/80 to-void">
          <div className="pointer-events-none absolute inset-4 z-10">
            <span className="absolute left-0 top-0 size-6 border-l border-t" style={{ borderColor: draft.form.primary, opacity: 0.7 }} />
            <span className="absolute right-0 top-0 size-6 border-r border-t" style={{ borderColor: draft.form.primary, opacity: 0.7 }} />
            <span className="absolute bottom-0 left-0 size-6 border-b border-l" style={{ borderColor: draft.form.secondary, opacity: 0.7 }} />
            <span className="absolute bottom-0 right-0 size-6 border-b border-r" style={{ borderColor: draft.form.secondary, opacity: 0.7 }} />
          </div>
          <div className="absolute inset-x-0 top-0 z-10 flex items-center justify-between px-7 py-5">
            <MicroLabel className="text-accent">final preview · live</MicroLabel>
            <MicroLabel className="!text-[8px]">{draft.form.type} class</MicroLabel>
          </div>
          <AgentAvatar3D form={draft.form} interactive showFloor className="h-[400px] md:h-[440px]" />
        </div>

        <Panel className="p-6">
          <div className="flex items-start gap-5">
            <div className="relative size-20 shrink-0 overflow-hidden rounded-xl border border-line bg-void/60">
              <AgentPortrait form={draft.form} seed={draft.identifier || slugify(draft.name) || "forge"} className="absolute inset-0" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-xl font-semibold tracking-tight text-ink">
                  {draft.name.trim() || "Unnamed Vessel"}
                </h3>
                <StatusPill status={draft.rarity} />
              </div>
              <p className="mt-1 text-[13px] leading-snug text-muted">
                {draft.tagline.trim() || "No tagline yet"}
              </p>
            </div>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 border-t border-line pt-5 text-xs sm:grid-cols-3">
            <InfoCell label="category" value={categoryLabel} />
            <InfoCell label="royalty" value={`${draft.royaltyBps / 100}%`} />
            <InfoCell label="availability" value={draft.availability} />
            <InfoCell label="languages" value={draft.languages.join(", ") || "—"} />
            <InfoCell label="runtime" value={providerLabel} />
            <InfoCell label="model" value={draft.runtime.model} />
          </div>
          {draft.capabilities.length > 0 && (
            <div className="mt-5 flex flex-wrap gap-1.5 border-t border-line pt-5">
              {draft.capabilities.map((c) => (
                <Badge key={c} tone="cyan">{capById(c)?.short ?? c}</Badge>
              ))}
            </div>
          )}
          {draft.traits.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-1.5">
              {draft.traits.map((t, i) => (
                <Badge key={t.label + i} tone="outline">{t.label} {t.value}</Badge>
              ))}
            </div>
          )}
        </Panel>
      </div>

      {/* ── right: readiness + mint ── */}
      <div className="space-y-6">
        <Panel glow className="p-6">
          <div className="flex items-center justify-between">
            <MicroLabel className="text-accent">mint readiness</MicroLabel>
            <span className="font-mono text-xs text-muted">
              {checklist.filter((c) => c.ok).length}/{checklist.length}
            </span>
          </div>
          <div className="mt-5 space-y-2.5">
            {checklist.map((item) => (
              <div
                key={item.label}
                className={cn(
                  "flex items-center gap-3.5 rounded-xl border px-4 py-3",
                  item.ok ? "border-accent/25 bg-accent/[0.05]" : "border-gold/30 bg-gold/[0.06]"
                )}
              >
                <span
                  className={cn(
                    "flex size-6 shrink-0 items-center justify-center rounded-full border",
                    item.ok ? "border-accent/50 bg-accent/15 text-accent" : "border-gold/50 bg-gold/10 text-gold"
                  )}
                >
                  {item.ok ? <Check className="size-3" strokeWidth={3} /> : <AlertTriangle className="size-3" />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className={cn("text-[13px] font-medium", item.ok ? "text-ink" : "text-gold")}>{item.label}</div>
                  <div className="truncate text-[11px] text-faint">{item.detail}</div>
                </div>
                {!item.ok && item.fix && (
                  <Link href={item.fix} className="shrink-0 font-mono text-[10px] text-accent hover:underline">
                    fix →
                  </Link>
                )}
              </div>
            ))}
          </div>
        </Panel>

        {/* wallet / mint panel */}
        {!address ? (
          <Panel className="p-6">
            <div className="flex items-start gap-4">
              <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-gold/40 bg-gold/10 text-gold">
                <WalletIcon className="size-5" />
              </div>
              <div className="min-w-0">
                <h3 className="font-display text-lg font-semibold text-ink">Connect a wallet to mint</h3>
                <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
                  Minting signs the identity into the Sovereign Identity Contract and assigns token
                  ownership. Transactions are signed by your wallet and verified on-chain.
                </p>
                <div className="mt-5 flex flex-wrap gap-3">
                  <Button variant="primary" onClick={() => setConnectOpen(true)} icon={<WalletIcon className="size-4" />}>
                    Connect wallet
                  </Button>
                  <Button variant="ghost" href="/docs" trailing={<ExternalLink className="size-3.5" />}>
                    How minting works
                  </Button>
                </div>
              </div>
            </div>
          </Panel>
        ) : (
          <Panel className="p-6">
            <div className="flex items-center justify-between">
              <MicroLabel className="text-accent">mint parameters</MicroLabel>
              <StatusPill status="connected" />
            </div>
            <div className="mt-5 space-y-3 rounded-xl border border-line bg-obsidian/50 p-4 text-xs">
              <div className="flex items-baseline justify-between gap-4">
                <span className="text-muted">Standard</span>
                <span className="font-medium text-ink">ERC-721 · Sovereign Identity Contract</span>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <span className="text-muted">Royalty</span>
                <span className="font-medium text-ink">{draft.royaltyBps / 100}% (ERC-2981)</span>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <span className="text-muted">Minting to</span>
                <span className="font-mono text-ink">{address.slice(0, 10)}…</span>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <span className="text-muted">Metadata</span>
                <span className="font-medium text-ink">pinned to IPFS at mint</span>
              </div>
            </div>
            <p className="mt-4 text-[11px] leading-relaxed text-faint">
              The mint transaction creates a server-side draft first, then broadcasts. Once confirmed, the
              draft is cleared from this device and provenance is permanent.
            </p>
            <Button
              variant="primary"
              full
              className="mt-5"
              disabled={!allReady || minting}
              onClick={startMint}
              icon={<Sparkles className="size-4" />}
            >
              {minting ? "Preparing transaction…" : "Mint ERC-721 Identity"}
            </Button>
            <p className="mt-4 text-center font-mono text-[10px] tracking-wider text-faint">
              ON-CHAIN IDENTITY · AGENTIDENTITYNFT (ERC-721) · ERC-2981 ROYALTIES
            </p>
          </Panel>
        )}
      </div>

      <WizardFooter
        canContinue={allReady && !!address && !minting && !minted}
        continueLabel="Mint ERC-721 Identity"
        hint="seals provenance on-chain"
        onContinue={startMint}
      />
      <ConnectModal open={connectOpen} onClose={() => setConnectOpen(false)} />
    </div>
  );
}

function InfoCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <div className="micro">{label}</div>
      <div className="mt-1 truncate text-[12px] text-ink" title={value}>
        {value}
      </div>
    </div>
  );
}

/* sparkles burst for the celebration state */
function CelebrationBurst() {
  const particles = Array.from({ length: 26 }, (_, i) => {
    const angle = (i / 26) * Math.PI * 2 + (i % 3) * 0.2;
    const dist = 180 + ((i * 37) % 220);
    return {
      x: Math.cos(angle) * dist,
      y: Math.sin(angle) * dist * 0.72,
      size: 8 + ((i * 13) % 14),
      delay: (i % 7) * 0.09,
      color: ["#2ee6a8", "#3fd9ff", "#8f7bff", "#e879f9"][i % 4],
      opacity: 0.85,
    };
  });
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      <div className="absolute left-1/2 top-24">
        {particles.map((p, i) => (
          <motion.span
            key={i}
            className="absolute"
            initial={{ x: 0, y: 0, opacity: 0, scale: 0.3 }}
            animate={{ x: p.x, y: p.y, opacity: [0, p.opacity, 0], scale: [0.4, 1, 0.5] }}
            transition={{ duration: 1.9, delay: p.delay, ease: "easeOut" }}
            style={{ color: p.color }}
          >
            <Sparkles style={{ width: p.size, height: p.size }} />
          </motion.span>
        ))}
      </div>
    </div>
  );
}
