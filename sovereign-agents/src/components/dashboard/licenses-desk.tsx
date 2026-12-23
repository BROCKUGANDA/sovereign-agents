"use client";

import { useMemo, useState } from "react";
import { Plus, Scale } from "lucide-react";
import { useWallet } from "@/stores/wallet";
import { useToast } from "@/components/ui/toast";
import { DEMO_ADDRESS } from "@/lib/seed";
import { LICENSE_TYPES } from "@/lib/catalog";
import { formatDate } from "@/lib/format";
import { useApi } from "@/components/dashboard/data";
import { PageHeader, Stat, Skeleton, EmptyState } from "@/components/ui/panel";
import { DataTable } from "@/components/ui/table";
import { Badge, StatusPill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Tabs } from "@/components/ui/tabs";
import { AddressChip, EthPrice } from "@/components/ui/address";
import type { Agent, License } from "@/lib/types";
import { getWagmiConfig } from "@/lib/chain/wagmi";
import { issueLicenseOnChain } from "@/lib/chain/client-tx";
import type { LicenseTypeId } from "@/lib/chain/config";

const ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/;

const licenseTone: Record<string, "accent" | "cyan" | "violet" | "magenta" | "gold" | "neutral"> = {
  personal: "neutral",
  commercial: "accent",
  game: "cyan",
  metaverse: "violet",
  media: "magenta",
  developer: "cyan",
  exclusive: "gold",
};

export function LicensesDesk() {
  const address = useWallet((s) => s.address);
  const owner = address ?? DEMO_ADDRESS;
  const { toast } = useToast();

  const analytics = useApi<{ agents: Agent[] }>(`/api/agents?owner=${owner}`);
  const agentsAll = useApi<{ agents: Agent[] }>("/api/agents");
  const licenses = useApi<{ licenses: License[] }>("/api/licenses");

  const [issueOpen, setIssueOpen] = useState(false);
  const [form, setForm] = useState({ agentId: "", licensee: "", type: "commercial", scope: "", revenue: "" });
  const [touched, setTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const owned = useMemo(() => (analytics.data?.agents ?? []).filter((a) => a.status !== "draft"), [analytics.data]);
  const ownedIds = useMemo(() => new Set(owned.map((a) => a.id)), [owned]);
  const agentById = useMemo(() => new Map((agentsAll.data?.agents ?? []).map((a) => [a.id, a])), [agentsAll.data]);

  const issued = useMemo(
    () => (licenses.data?.licenses ?? []).filter((l) => ownedIds.has(l.agentId)),
    [licenses.data, ownedIds]
  );
  const received = useMemo(
    () => (licenses.data?.licenses ?? []).filter((l) => l.licensee === owner),
    [licenses.data, owner]
  );

  const active = issued.filter((l) => l.status === "active");
  const expired = issued.filter((l) => l.status !== "active");
  const totalRevenue = issued.reduce((s, l) => s + (l.revenueEth ?? 0), 0);

  const licenseeValid = ADDRESS_RE.test(form.licensee);
  const licenseeError = touched && !licenseeValid ? "Enter a valid 0x address (40 hex characters)" : undefined;
  const agentError = touched && !form.agentId ? "Select an agent you own" : undefined;

  const openIssue = () => {
    setForm({ agentId: owned[0]?.id ?? "", licensee: "", type: "commercial", scope: "", revenue: "" });
    setTouched(false);
    setIssueOpen(true);
  };

  const submitIssue = async () => {
    setTouched(true);
    if (!form.agentId || !licenseeValid || !form.type) return;
    setSubmitting(true);
    try {
      const agent = agentById.get(form.agentId);
      let txHash: string | undefined;
      if (agent?.tokenId) {
        // Issue the license on-chain first (AgentLicenseRegistry.issueLicense)
        const config = getWagmiConfig();
        txHash = await issueLicenseOnChain(
          config,
          BigInt(agent.tokenId),
          form.licensee as `0x${string}`,
          form.type as LicenseTypeId,
          form.scope || "On-chain license",
          Math.floor(Date.now() / 1000) + 90 * 24 * 3600
        );
      }
      const res = await fetch("/api/licenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          agentId: form.agentId,
          licensee: form.licensee,
          type: form.type,
          scope: form.scope,
          revenueEth: form.revenue ? Number(form.revenue) : undefined,
          txHash,
        }),
      });
      if (!res.ok) throw new Error("License issue failed");
      const { license } = (await res.json()) as { license: License };
      const agentName = agentById.get(form.agentId)?.name ?? "Agent";
      toast({
        kind: "success",
        title: "License issued",
        body: `${license.type} license for ${agentName} recorded in the License Registry (${license.id}).`,
      });
      setIssueOpen(false);
      void licenses.refetch();
    } catch (e) {
      toast({ kind: "error", title: "License issue failed", body: e instanceof Error ? e.message : "The registry rejected the request — check the fields and try again." });
    } finally {
      setSubmitting(false);
    }
  };

  const licenseTable = (rows: License[]) => (
    <DataTable
      empty={received === rows ? "No licenses received — licenses granted to your address appear here." : "No licenses issued yet — grant usage rights to start earning."}
      rows={rows}
      columns={[
        {
          key: "agent",
          label: "Agent",
          render: (l: License) => (
            <a href={`/agents/${l.agentId}`} className="font-medium text-ink hover:text-accent">
              {agentById.get(l.agentId)?.name ?? l.agentId}
            </a>
          ),
        },
        { key: "licensee", label: "Licensee", render: (l: License) => <AddressChip address={l.licensee} size={16} /> },
        { key: "type", label: "Type", render: (l: License) => <Badge tone={licenseTone[l.type] ?? "neutral"}>{l.type}</Badge> },
        { key: "scope", label: "Scope", render: (l: License) => <span className="text-xs text-muted">{l.scope || "—"}</span> },
        { key: "issued", label: "Issued", render: (l: License) => <span className="text-xs text-muted">{formatDate(l.issuedAt)}</span> },
        { key: "expires", label: "Expires", render: (l: License) => <span className="text-xs text-muted">{l.expiresAt ? formatDate(l.expiresAt) : "—"}</span> },
        { key: "status", label: "Status", render: (l: License) => <StatusPill status={l.status} /> },
        { key: "revenue", label: "Revenue", className: "text-right", render: (l: License) => <EthPrice eth={l.revenueEth} size="sm" /> },
      ]}
    />
  );

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Licensing desk"
        title="Licenses"
        description="Grant usage rights over your agents — commercial, metaverse, game, media, developer or exclusive — with on-chain enforcement and ERC-2981 revenue capture."
        actions={
          <Button variant="primary" icon={<Plus className="size-4" />} onClick={openIssue} disabled={owned.length === 0}>
            Issue license
          </Button>
        }
      />

      <div className="grid grid-cols-3 gap-4">
        <Stat label="Active licenses" value={active.length} sub="in force" />
        <Stat label="Expired / revoked" value={expired.length} sub="historical" />
        <Stat label="Total revenue" value={<EthPrice eth={Math.round(totalRevenue * 100) / 100} size="lg" />} sub="lifetime" />
      </div>

      {licenses.loading && issued.length === 0 && received.length === 0 ? (
        <Skeleton className="h-80" />
      ) : (
        <Tabs
          tabs={[
            { id: "issued", label: "Issued", count: issued.length },
            { id: "received", label: "Received", count: received.length },
          ]}
        >
          {(tab) => licenseTable(tab === "received" ? received : issued)}
        </Tabs>
      )}

      {issued.length === 0 && !licenses.loading && (
        <EmptyState
          icon={<Scale className="size-8" />}
          title="No licenses issued yet"
          description="Licensing turns your agents into recurring revenue — grant a metaverse residency, a game integration or an exclusive scope."
          action={owned.length > 0 ? <Button variant="primary" size="sm" onClick={openIssue}>Issue your first license</Button> : <Button variant="primary" size="sm" href="/create">Forge an agent first</Button>}
        />
      )}

      <Modal open={issueOpen} onClose={() => setIssueOpen(false)} eyebrow="License registry" title="Issue license">
        <div className="space-y-5">
          <Field label="Agent" error={agentError} required>
            <Select value={form.agentId} onChange={(e) => setForm((f) => ({ ...f, agentId: e.target.value }))}>
              <option value="">Select an agent…</option>
              {owned.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}{a.tokenId ? ` · #${a.tokenId}` : ""}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Licensee address" hint="who receives the rights" error={licenseeError} required>
            <Input
              value={form.licensee}
              onChange={(e) => setForm((f) => ({ ...f, licensee: e.target.value }))}
              onBlur={() => setTouched(true)}
              placeholder="0x…"
              className="font-mono"
              spellCheck={false}
            />
          </Field>
          <Field label="License type" required>
            <Select value={form.type} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}>
              {LICENSE_TYPES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </Select>
          </Field>
          <p className="-mt-2 text-xs leading-relaxed text-faint">
            {LICENSE_TYPES.find((t) => t.id === form.type)?.blurb}
          </p>
          <Field label="Scope" hint="what exactly is permitted">
            <Input
              value={form.scope}
              onChange={(e) => setForm((f) => ({ ...f, scope: e.target.value }))}
              placeholder="e.g. Aurora Basin main stage residency"
            />
          </Field>
          <Field label="Upfront revenue (ETH)" hint="optional">
            <Input
              value={form.revenue}
              onChange={(e) => setForm((f) => ({ ...f, revenue: e.target.value }))}
              placeholder="0.0"
              type="number"
              min="0"
              step="0.01"
            />
          </Field>
          <div className="rounded-xl border border-line bg-obsidian/50 p-4 text-xs leading-relaxed text-faint">
            The license is recorded in the License Registry contract with a 90-day default term. Royalty splits defined
            by the agent&apos;s ERC-2981 configuration apply to downstream revenue.
          </div>
          <div className="flex gap-3">
            <Button variant="ghost" full onClick={() => setIssueOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" full onClick={submitIssue} disabled={submitting}>
              {submitting ? "Recording…" : "Issue license"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
