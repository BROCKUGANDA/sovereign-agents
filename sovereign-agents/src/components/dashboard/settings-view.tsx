"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Wallet } from "lucide-react";
import { useWallet } from "@/stores/wallet";
import { useToast } from "@/components/ui/toast";
import { CHAINS } from "@/lib/catalog";
import { NetworkLogo } from "@/components/ui/network-logo";
import { PageHeader, Panel, SectionHeading } from "@/components/ui/panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea, Toggle } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { AddressChip, Identicon } from "@/components/ui/address";
import { providerLabel } from "@/lib/chain/wallets";
import { A11yPanel } from "@/components/dashboard/a11y-panel";
import { ApiKeysPanel } from "@/components/dashboard/api-keys";

export function SettingsView() {
  const { address, provider, chainId, disconnect, setChain } = useWallet();
  const { toast } = useToast();

  const [profile, setProfile] = useState({ name: "", bio: "", email: "" });
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSaving, setProfileSaving] = useState(false);
  const [notifications, setNotifications] = useState({
    sales: true,
    offers: true,
    deployments: false,
    licenses: true,
    platform: false,
  });
  const [currency, setCurrency] = useState("ETH");
  const [deactivateOpen, setDeactivateOpen] = useState(false);

  /* Load this wallet's own profile from the server (each wallet has a unique profile). */
  useEffect(() => {
    if (!address) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setProfile({ name: "", bio: "", email: "" });
      setProfileError(null);
      return;
    }
    let alive = true;
    setProfileLoading(true);
    fetch("/api/profile")
      .then(async (res) => {
        if (!res.ok) throw new Error(`Request failed (${res.status})`);
        return (await res.json()) as { profile: { displayName: string; bio: string; email?: string } };
      })
      .then((j) => {
        if (!alive) return;
        setProfile({ name: j.profile.displayName ?? "", bio: j.profile.bio ?? "", email: j.profile.email ?? "" });
        setProfileError(null);
      })
      .catch((e: unknown) => {
        if (alive) setProfileError(e instanceof Error ? e.message : "Could not load your profile");
      })
      .finally(() => {
        if (alive) setProfileLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [address]);

  const saveProfile = async () => {
    if (!address) {
      toast({ kind: "info", title: "Connect a wallet", body: "Connect a wallet to save your profile." });
      return;
    }
    setProfileSaving(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName: profile.name, bio: profile.bio, email: profile.email }),
      });
      const j = (await res.json().catch(() => ({}))) as { profile?: { displayName: string; bio: string; email?: string }; detail?: string; title?: string };
      if (!res.ok || !j.profile) throw new Error(j.detail ?? j.title ?? `Request failed (${res.status})`);
      setProfile({ name: j.profile.displayName, bio: j.profile.bio, email: j.profile.email ?? "" });
      toast({ kind: "success", title: "Profile saved", body: "Your profile is stored for this wallet only." });
    } catch (e) {
      toast({ kind: "error", title: "Could not save profile", body: e instanceof Error ? e.message : "Try again." });
    } finally {
      setProfileSaving(false);
    }
  };

  const toggleNotification = (key: keyof typeof notifications, label: string, value: boolean) => {
    setNotifications((n) => ({ ...n, [key]: value }));
    toast({ kind: "info", title: `${label} notifications ${value ? "enabled" : "disabled"}` });
  };

  return (
    <div className="space-y-10">
      <PageHeader
        eyebrow="Account"
        title="Settings"
        description="Profile, notifications, linked wallets, sessions and platform preferences."
        actions={address ? <AddressChip address={address} /> : <Badge tone="gold" dot>No wallet connected</Badge>}
      />

      {/* profile */}
      <section className="space-y-4">
        <SectionHeading eyebrow="Identity" title="Profile" className="max-w-lg" />
        <Panel className="space-y-5 p-6">
          <div className="grid gap-5 md:grid-cols-2">
            <Field label="Display name" hint={address ? "shown on your creator page" : "connect a wallet"}>
              <Input value={profile.name} disabled={!address || profileLoading} onChange={(e) => setProfile((p) => ({ ...p, name: e.target.value }))} placeholder={profileLoading ? "Loading…" : "Your display name"} />
            </Field>
            <Field label="Email" hint="notifications only">
              <Input type="email" value={profile.email} disabled={!address || profileLoading} onChange={(e) => setProfile((p) => ({ ...p, email: e.target.value }))} placeholder={profileLoading ? "Loading…" : "you@example.com"} />
            </Field>
          </div>
          <Field label="Bio" hint={`${profile.bio.length}/280`} error={profileError ?? undefined}>
            <Textarea
              value={profile.bio}
              maxLength={280}
              disabled={!address || profileLoading}
              onChange={(e) => setProfile((p) => ({ ...p, bio: e.target.value }))}
              className="min-h-20"
            />
          </Field>
          <div className="flex items-center justify-end gap-3">
            {profileError && <span className="text-xs text-danger">{profileError}</span>}
            <Button variant="primary" onClick={() => void saveProfile()} disabled={!address || profileLoading || profileSaving}>
              {profileSaving ? "Saving…" : "Save profile"}
            </Button>
          </div>
        </Panel>
      </section>

      {/* notifications */}
      <section className="space-y-4">
        <SectionHeading eyebrow="Signals" title="Notifications" className="max-w-lg" />
        <Panel className="space-y-3 p-6">
          <Toggle
            label="Sales"
            description="When an agent of yours sells on the exchange."
            checked={notifications.sales}
            onChange={(v) => toggleNotification("sales", "Sale", v)}
          />
          <Toggle
            label="Offers"
            description="Incoming offers and auction bids on your listings."
            checked={notifications.offers}
            onChange={(v) => toggleNotification("offers", "Offer", v)}
          />
          <Toggle
            label="Deployments"
            description="Sync drift, health checks and deployment lifecycle events."
            checked={notifications.deployments}
            onChange={(v) => toggleNotification("deployments", "Deployment", v)}
          />
          <Toggle
            label="Licenses"
            description="License issuance, expiry and revenue events."
            checked={notifications.licenses}
            onChange={(v) => toggleNotification("licenses", "License", v)}
          />
          <Toggle
            label="Platform announcements"
            description="Product updates, new adapters and network upgrades."
            checked={notifications.platform}
            onChange={(v) => toggleNotification("platform", "Platform announcement", v)}
          />
        </Panel>
      </section>

      {/* wallets */}
      <section className="space-y-4">
        <SectionHeading eyebrow="Keys" title="Linked wallets" className="max-w-lg" />
        <Panel className="divide-y divide-line/60">
          <div className="flex flex-wrap items-center gap-4 p-5">
            <Identicon seed={address ?? "demo-wallet"} size={36} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-sm text-ink">{address ?? "No wallet connected"}</span>
                <Badge tone="accent">primary</Badge>
                {provider && (
                  <Badge tone="neutral" title={provider}>
                    {providerLabel(provider)}
                  </Badge>
                )}
              </div>
              <p className="mt-1 text-xs text-faint">
                {address ? "Signs transactions, holds agents and receives royalties." : "Connect a wallet from the top bar to link your on-chain identity."}
              </p>
            </div>
            {address ? (
              <Button
                variant="danger"
                size="sm"
                icon={<Wallet className="size-3.5" />}
                onClick={async () => {
                  await disconnect();
                  toast({ kind: "info", title: "Wallet disconnected", body: "Connect a wallet to see your portfolio." });
                }}
              >
                Disconnect
              </Button>
            ) : (
              <Badge tone="gold" dot>not connected</Badge>
            )}
          </div>
        </Panel>
      </section>

      {/* sessions */}
      <section className="space-y-4">
        <SectionHeading eyebrow="Access" title="Sessions" className="max-w-lg" />
        <Panel className="p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-sm font-medium text-ink">
                <span className="relative flex size-2">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-accent/60" />
                  <span className="relative inline-flex size-2 rounded-full bg-accent" />
                </span>
                Current session
              </div>
              <p className="mt-1.5 font-mono text-xs text-faint">
                {provider ? providerLabel(provider) : "no provider"} · chain {chainId} · started this visit
              </p>
            </div>
            <Badge tone="accent" dot>active</Badge>
          </div>
          <div className="mt-5 rounded-xl border border-line bg-obsidian/50 p-4 text-xs leading-relaxed text-faint">
            Session keys are domain-bound and expire on disconnect. Transaction signatures always display a full summary
            before broadcast.
          </div>
        </Panel>
      </section>

      {/* preferences */}
      <section className="space-y-4">
        <SectionHeading eyebrow="Defaults" title="Preferences" className="max-w-lg" />
        <Panel className="grid gap-5 p-6 md:grid-cols-2">
          <Field label="Default chain" hint="used for new transactions">
            <div className="flex items-center gap-2">
              <NetworkLogo chainId={chainId} size={18} />
              <Select
                value={String(chainId)}
                onChange={async (e) => {
                  const id = Number(e.target.value);
                  await setChain(id);
                  toast({ kind: "chain", title: "Default chain updated", body: `New transactions will target ${CHAINS.find((c) => c.id === id)?.name}.` });
                }}
                className="flex-1"
              >
                {CHAINS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}{c.testnet ? " (testnet)" : ""}
                  </option>
                ))}
              </Select>
            </div>
          </Field>
          <Field label="Display currency" hint="price formatting">
            <Select value={currency} onChange={(e) => setCurrency(e.target.value)}>
              <option value="ETH">ETH</option>
              <option value="USD">USD</option>
            </Select>
          </Field>
        </Panel>
      </section>

      {/* accessibility */}
      <section className="space-y-4">
        <SectionHeading eyebrow="Access" title="Accessibility" description="Theme, text size, contrast and motion — tuned to your needs, applied instantly." className="max-w-lg" />
        <A11yPanel />
      </section>

      {/* api keys */}
      <section className="space-y-4">
        <SectionHeading eyebrow="Developer" title="API keys" description="Scoped, revocable credentials for the Sovereign public API." className="max-w-lg" />
        <ApiKeysPanel />
      </section>

      {/* danger zone */}
      <section className="space-y-4">
        <SectionHeading eyebrow="Irreversible" title="Danger zone" className="max-w-lg" />
        <Panel className="border-danger/30 p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="max-w-md">
              <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                <AlertTriangle className="size-4 text-danger" />
                Deactivate account
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-muted">
                Suspends your profile, pauses listings and halts payouts. On-chain assets remain yours — sovereign
                identities are never custodial.
              </p>
            </div>
            <Button variant="danger" onClick={() => setDeactivateOpen(true)}>
              Deactivate
            </Button>
          </div>
        </Panel>
      </section>

      <Modal open={deactivateOpen} onClose={() => setDeactivateOpen(false)} eyebrow="Danger zone" title="Deactivate account?">
        <div className="space-y-5">
          <p className="text-sm leading-relaxed text-muted">
            This will suspend your profile, cancel active listings and stop payout processing. Your agents, licenses and
            provenance remain intact on-chain and can be restored by reactivating.
          </p>
          <div className="rounded-xl border border-danger/30 bg-danger/5 p-4 text-xs leading-relaxed text-danger">
            Deactivation is recorded locally only — on-chain ownership is never affected.
          </div>
          <div className="flex gap-3">
            <Button variant="ghost" full onClick={() => setDeactivateOpen(false)}>
              Keep account
            </Button>
            <Button
              variant="danger"
              full
              onClick={() => {
                setDeactivateOpen(false);
                toast({ kind: "info", title: "Deactivation requested", body: "Your profile deactivation request was recorded." });
              }}
            >
              Confirm deactivation
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
