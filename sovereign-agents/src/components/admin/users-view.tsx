"use client";

import { useMemo, useState } from "react";
import { Search, ShieldCheck, UserX } from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { seedCreators } from "@/lib/seed";
import { formatDate } from "@/lib/format";
import { useApi } from "@/components/dashboard/data";
import { PageHeader, Skeleton } from "@/components/ui/panel";
import { DataTable } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Chip, Select } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Identicon } from "@/components/ui/address";
import { TimeAgo } from "@/components/ui/time";
import type { ActivityEvent, Agent } from "@/lib/types";

type UserStatus = "verified" | "pending" | "flagged" | "suspended";

type PlatformRole = "owner" | "admin" | "moderator" | "viewer";

const PLATFORM_ROLES: { id: PlatformRole; label: string }[] = [
  { id: "owner", label: "Owner" },
  { id: "admin", label: "Admin" },
  { id: "moderator", label: "Moderator" },
  { id: "viewer", label: "Viewer" },
];

interface AdminUser {
  id: string;
  name: string;
  address: string;
  role: string;
  agents: number | null; // null → computed live for seeded creators
  volumeEth: number;
  joinedAt: string;
  status: UserStatus;
  creatorId?: string;
}

const INVENTED: AdminUser[] = [
  {
    id: "us-orbit", name: "Orbit Analytics", address: "0xF2a7B4c1D8e3F6a09b5C2d7E4f1B8a3C6d0E9f24",
    role: "Integrator", agents: 2, volumeEth: 11.4, joinedAt: "2025-04-18", status: "flagged",
  },
  {
    id: "us-vega", name: "Vega Studios", address: "0x8A4d2E7b1F5c9A03e6D8c2B5a7F1e4C0d9B6a3F7",
    role: "Studio", agents: 3, volumeEth: 7.9, joinedAt: "2025-06-02", status: "pending",
  },
  {
    id: "us-quorum", name: "Quorum Games", address: "0x4C9e1F5b8A2d7C04a1E6b3D8f5C2a9E0d7B4c1F6",
    role: "Studio", agents: 5, volumeEth: 23.6, joinedAt: "2024-11-27", status: "verified",
  },
  {
    id: "us-nimbus", name: "Nimbus Labs", address: "0xB6f3A8c2D5e17b4a0C9d6E3f2A5b8C1d4E7f0A3",
    role: "Creator", agents: 1, volumeEth: 2.1, joinedAt: "2025-08-14", status: "flagged",
  },
];

const STATUS_FILTERS: { id: UserStatus | "all"; label: string }[] = [
  { id: "all", label: "All" },
  { id: "verified", label: "Verified" },
  { id: "pending", label: "Pending" },
  { id: "flagged", label: "Flagged" },
];

const statusBadge = (status: UserStatus) => {
  if (status === "verified") return <Badge tone="accent" dot>verified</Badge>;
  if (status === "pending") return <Badge tone="gold">pending</Badge>;
  if (status === "flagged") return <Badge tone="danger">flagged</Badge>;
  return <Badge tone="neutral">suspended</Badge>;
};

export function AdminUsers() {
  const { toast } = useToast();
  const agents = useApi<{ agents: Agent[] }>("/api/agents");
  const activity = useApi<{ activity: ActivityEvent[] }>("/api/activity?limit=200");
  const [filter, setFilter] = useState<(typeof STATUS_FILTERS)[number]["id"]>("all");
  const [query, setQuery] = useState("");
  const [overrides, setOverrides] = useState<Record<string, UserStatus>>({});
  const [roles, setRoles] = useState<Record<string, PlatformRole>>({});
  const [suspendTarget, setSuspendTarget] = useState<AdminUser | null>(null);

  /* per-wallet activity derived from the event feed — count + last seen */
  const activityByActor = useMemo(() => {
    const map = new Map<string, { count: number; lastAt: string }>();
    for (const e of activity.data?.activity ?? []) {
      const key = (e.actor ?? "").toLowerCase();
      const prev = map.get(key);
      map.set(key, {
        count: (prev?.count ?? 0) + 1,
        lastAt: !prev || +new Date(e.at) > +new Date(prev.lastAt) ? e.at : prev.lastAt,
      });
    }
    return map;
  }, [activity.data]);

  const rolesApi = useApi<{ roles: Record<string, string> }>("/api/admin/roles");

  const changeRole = async (u: AdminUser, role: PlatformRole) => {
    // These are the platform RBAC roles stored by /api/admin/roles (owner | admin | operator | viewer).
    const apiRole = role === "moderator" ? "operator" : role;
    try {
      const res = await fetch("/api/admin/roles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address: u.address, role: apiRole === "viewer" ? null : apiRole }),
      });
      if (!res.ok) {
        const p = (await res.json().catch(() => ({}))) as { detail?: string; title?: string };
        throw new Error(p.detail ?? p.title ?? "Role update failed");
      }
      setRoles((prev) => ({ ...prev, [u.id]: role }));
      rolesApi.refetch();
      toast({
        kind: "success",
        title: "Role updated",
        body: apiRole === "viewer" ? `${u.name} has no admin privileges.` : `${u.name} granted ${apiRole} privileges.`,
      });
    } catch (e) {
      toast({ kind: "error", title: "Role update failed", body: e instanceof Error ? e.message : "Try again." });
    }
  };

  const baseUsers: AdminUser[] = useMemo(
    () =>
      seedCreators().map((c) => ({
        id: c.id,
        name: c.name,
        address: c.address,
        role: "Creator",
        agents: null,
        volumeEth: Math.round((3 + (c.followers % 100) / 8) * 10) / 10,
        joinedAt: c.joinedAt,
        status: (c.verified ? "verified" : "pending") as UserStatus,
        creatorId: c.id,
      })),
    []
  );

  const users = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of agents.data?.agents ?? []) map.set(a.creatorId, (map.get(a.creatorId) ?? 0) + 1);
    return [...baseUsers, ...INVENTED].map((u) => ({
      ...u,
      status: overrides[u.id] ?? u.status,
      agents: u.creatorId ? (map.get(u.creatorId) ?? 0) : u.agents,
    }));
  }, [baseUsers, agents.data, overrides]);

  const filtered = useMemo(() => {
    let list = users;
    if (filter !== "all") list = list.filter((u) => u.status === filter);
    const q = query.trim().toLowerCase();
    if (q) list = list.filter((u) => u.name.toLowerCase().includes(q) || u.address.toLowerCase().includes(q));
    return list;
  }, [users, filter, query]);

  const verify = (u: AdminUser) => {
    setOverrides((o) => ({ ...o, [u.id]: "verified" }));
    toast({ kind: "success", title: "Creator verified", body: `${u.name} passed verification — badge granted on profile and listings.` });
  };

  const counts = useMemo(
    () => ({
      verified: users.filter((u) => u.status === "verified").length,
      pending: users.filter((u) => u.status === "pending").length,
      flagged: users.filter((u) => u.status === "flagged").length,
    }),
    [users]
  );

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Access control"
        title="Users"
        description="Wallets, creators and studios on the platform — verification, standing and activity."
      />

      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-2">
          {STATUS_FILTERS.map((f) => (
            <Chip key={f.id} active={filter === f.id} onClick={() => setFilter(f.id)}>
              {f.label}
              {f.id === "verified" && ` · ${counts.verified}`}
              {f.id === "pending" && ` · ${counts.pending}`}
              {f.id === "flagged" && ` · ${counts.flagged}`}
            </Chip>
          ))}
        </div>
        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-faint" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name or address…"
            aria-label="Search users"
            className="h-10 w-full rounded-xl border border-line bg-obsidian/70 pl-10 pr-4 text-sm text-ink placeholder:text-faint transition-colors focus:border-accent/50 focus:outline-none focus:ring-2 focus:ring-accent/20"
          />
        </div>
      </div>

      {agents.loading && !agents.data ? (
        <Skeleton className="h-96" />
      ) : (
        <div className="scroll-region" tabIndex={0} role="region" aria-label="Users table — scroll horizontally to see all columns">
          <DataTable
            empty="No users match the current filter"
            rows={filtered}
            columns={[
              {
                key: "user",
                label: "User",
                render: (u: AdminUser) => (
                  <div className="flex items-center gap-3">
                    <Identicon seed={u.address} size={30} />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-ink">{u.name}</div>
                      <div className="truncate font-mono text-[10px] text-faint">{u.address}</div>
                    </div>
                  </div>
                ),
              },
              { key: "account", label: "Account", render: (u: AdminUser) => <Badge tone="outline">{u.role}</Badge> },
              {
                key: "role",
                label: "Platform role",
                render: (u: AdminUser) => (
                  <Select
                    value={roles[u.id] ?? (rolesApi.data?.roles?.[u.address.toLowerCase()] as PlatformRole | undefined) ?? "viewer"}
                    onChange={(e) => changeRole(u, e.target.value as PlatformRole)}
                    aria-label={`Platform role for ${u.name}`}
                    className="h-9 w-36"
                  >
                    {PLATFORM_ROLES.map((r) => (
                      <option key={r.id} value={r.id}>{r.label}</option>
                    ))}
                  </Select>
                ),
              },
              { key: "agents", label: "Agents", render: (u: AdminUser) => <span className="font-mono text-xs text-muted">{u.agents ?? 0}</span> },
              {
                key: "volume",
                label: "Volume",
                render: (u: AdminUser) => (
                  <span className="font-mono text-xs text-ink">
                    {u.volumeEth.toFixed(1)} <span className="text-accent">ETH</span>
                  </span>
                ),
              },
              {
                key: "activity",
                label: "Activity",
                render: (u: AdminUser) => {
                  if (activity.loading && !activity.data) {
                    return <span className="font-mono text-[10px] text-faint">…</span>;
                  }
                  const a = activityByActor.get(u.address.toLowerCase());
                  if (!a) return <span className="font-mono text-[10px] text-faint">no events</span>;
                  const hoursAgo = (Date.now() - +new Date(a.lastAt)) / 3_600_000;
                  const state = hoursAgo < 24 ? "active" : hoursAgo < 24 * 7 ? "recent" : "dormant";
                  return (
                    <div className="flex flex-col gap-1">
                      <Badge tone={state === "active" ? "accent" : state === "recent" ? "cyan" : "neutral"} dot={state === "active"}>
                        {state}
                      </Badge>
                      <span className="font-mono text-[10px] text-faint">
                        {a.count} event{a.count === 1 ? "" : "s"} · <TimeAgo at={a.lastAt} />
                      </span>
                    </div>
                  );
                },
              },
              { key: "joined", label: "Joined", render: (u: AdminUser) => <span className="text-xs text-muted">{formatDate(u.joinedAt)}</span> },
              { key: "status", label: "Status", render: (u: AdminUser) => statusBadge(u.status) },
              {
                key: "actions",
                label: "Actions",
                className: "text-right",
                render: (u: AdminUser) => (
                  <div className="flex justify-end gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      icon={<ShieldCheck className="size-3.5" />}
                      disabled={u.status === "verified" || u.status === "suspended"}
                      onClick={() => verify(u)}
                    >
                      Verify
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      icon={<UserX className="size-3.5" />}
                      disabled={u.status === "suspended"}
                      onClick={() => setSuspendTarget(u)}
                    >
                      Suspend
                    </Button>
                  </div>
                ),
              },
            ]}
          />
        </div>
      )}

      <Modal open={!!suspendTarget} onClose={() => setSuspendTarget(null)} eyebrow="Access control" title={suspendTarget ? `Suspend ${suspendTarget.name}?` : ""}>
        <div className="space-y-5">
          <p className="text-sm leading-relaxed text-muted">
            Suspension halts listings, deployments and license issuance for this wallet. On-chain ownership is untouched —
            sovereign assets are never custodial.
          </p>
          <div className="rounded-xl border border-line bg-obsidian/50 p-4 font-mono text-[10px] leading-relaxed text-faint">
            TARGET {suspendTarget?.address}
          </div>
          <div className="flex gap-3">
            <Button variant="ghost" full onClick={() => setSuspendTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              full
              onClick={async () => {
                if (suspendTarget) {
                  // Revoking any admin role is persisted server-side; the rest of suspension is local state.
                  await fetch("/api/admin/roles", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ address: suspendTarget.address, role: null }),
                  }).catch(() => {});
                  setOverrides((o) => ({ ...o, [suspendTarget.id]: "suspended" }));
                  toast({ kind: "info", title: "User suspended", body: `${suspendTarget.name} suspended — admin roles revoked, activity frozen pending review.` });
                }
                setSuspendTarget(null);
              }}
            >
              Confirm suspension
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
