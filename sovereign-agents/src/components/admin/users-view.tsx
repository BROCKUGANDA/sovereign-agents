"use client";

import { useMemo, useState } from "react";
import { Search, ShieldCheck, UserX } from "lucide-react";
import { useToast } from "@/components/ui/toast";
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
import type { ActivityEvent, Agent, UserProfile } from "@/lib/types";

type UserStatus = "verified" | "pending" | "flagged" | "suspended";

type PlatformRole = "owner" | "admin" | "moderator" | "viewer";

const PLATFORM_ROLES: { id: PlatformRole; label: string }[] = [
  { id: "owner", label: "Owner" },
  { id: "admin", label: "Admin" },
  { id: "moderator", label: "Moderator" },
  { id: "viewer", label: "Viewer" },
];

interface CreatorRow {
  id: string;
  name: string;
  handle: string;
  address: string;
  bio: string;
  verified: boolean;
  followers: number;
  joinedAt: string;
}

interface AdminUser {
  id: string;
  name: string;
  address: string;
  role: string;
  agents: number;
  volumeEth: number;
  joinedAt: string;
  status: UserStatus;
  creatorId?: string;
  evidence: string;
}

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

/**
 * Users console — every row is derived from real server records:
 * creators (`/api/creators`), stored wallet profiles (`/api/profile?all=1`),
 * admin roles (`/api/admin/roles`), agents (`/api/agents`) and activity.
 * Verification persists through PATCH /api/creators; role changes persist
 * through POST /api/admin/roles.
 */
export function AdminUsers() {
  const { toast } = useToast();
  const agents = useApi<{ agents: Agent[] }>("/api/agents");
  const activity = useApi<{ activity: ActivityEvent[] }>("/api/activity?limit=200");
  const creatorsApi = useApi<{ creators: CreatorRow[] }>("/api/creators");
  const profilesApi = useApi<{ profiles: UserProfile[] }>("/api/profile?all=1");
  const rolesApi = useApi<{ roles: Record<string, string> }>("/api/admin/roles");

  const [filter, setFilter] = useState<(typeof STATUS_FILTERS)[number]["id"]>("all");
  const [query, setQuery] = useState("");
  const [overrides, setOverrides] = useState<Record<string, UserStatus>>({});
  const [roleOverrides, setRoleOverrides] = useState<Record<string, PlatformRole>>({});
  const [suspendTarget, setSuspendTarget] = useState<AdminUser | null>(null);

  const activityByActor = useMemo(() => {
    const map = new Map<string, { count: number; lastAt: string }>();
    for (const e of activity.data?.activity ?? []) {
      const key = (e.actor ?? "").toLowerCase();
      if (!key) continue;
      const prev = map.get(key);
      map.set(key, {
        count: (prev?.count ?? 0) + 1,
        lastAt: !prev || +new Date(e.at) > +new Date(prev.lastAt) ? e.at : prev.lastAt,
      });
    }
    return map;
  }, [activity.data]);

  const changeRole = async (u: AdminUser, role: PlatformRole) => {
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
      setRoleOverrides((prev) => ({ ...prev, [u.id]: role }));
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

  const users: AdminUser[] = useMemo(() => {
    const agentCounts = new Map<string, number>();
    for (const a of agents.data?.agents ?? []) {
      const key = a.owner.toLowerCase();
      agentCounts.set(key, (agentCounts.get(key) ?? 0) + 1);
    }

    const rows: AdminUser[] = [];
    const seen = new Set<string>();

    // 1. Creators (real records from /api/creators)
    for (const c of creatorsApi.data?.creators ?? []) {
      const key = c.address.toLowerCase();
      seen.add(key);
      const profile = profilesApi.data?.profiles?.find((p) => p.address.toLowerCase() === key);
      rows.push({
        id: c.id,
        name: profile?.displayName || c.name,
        address: c.address,
        role: "Creator",
        agents: (agents.data?.agents ?? []).filter((a) => a.creatorId === c.id || a.owner.toLowerCase() === key).length,
        volumeEth: 0,
        joinedAt: c.joinedAt,
        status: c.verified ? "verified" : "pending",
        creatorId: c.id,
        evidence: c.verified ? "Creator record verified" : "Awaiting verification",
      });
    }

    // 2. Stored wallet profiles not already covered by a creator record
    for (const p of profilesApi.data?.profiles ?? []) {
      const key = p.address.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const role = (rolesApi.data?.roles ?? {})[key];
      rows.push({
        id: `profile-${key.slice(0, 10)}`,
        name: p.displayName || `${p.address.slice(0, 6)}…${p.address.slice(-4)}`,
        address: p.address,
        role: role ? `Admin · ${role}` : "Wallet",
        agents: agentCounts.get(key) ?? 0,
        volumeEth: 0,
        joinedAt: p.createdAt ?? new Date().toISOString(),
        status: role ? "verified" : "pending",
        evidence: role ? `Platform role: ${role}` : "Profile stored by wallet",
      });
    }

    // 3. Admin role holders not in the above sets
    for (const [addr, role] of Object.entries(rolesApi.data?.roles ?? {})) {
      if (seen.has(addr)) continue;
      seen.add(addr);
      const profile = profilesApi.data?.profiles?.find((p) => p.address.toLowerCase() === addr);
      rows.push({
        id: `admin-${addr.slice(0, 10)}`,
        name: profile?.displayName || `${addr.slice(0, 6)}…${addr.slice(-4)}`,
        address: addr,
        role: `Admin · ${role}`,
        agents: agentCounts.get(addr) ?? 0,
        volumeEth: 0,
        joinedAt: profile?.createdAt ?? new Date().toISOString(),
        status: "verified",
        evidence: `Platform role: ${role}`,
      });
    }

    return rows.map((u) => ({
      ...u,
      status: overrides[u.id] ?? overrides[u.address.toLowerCase()] ?? u.status,
    }));
  }, [creatorsApi.data, profilesApi.data, rolesApi.data, agents.data, overrides]);

  const filtered = useMemo(() => {
    let list = users;
    if (filter !== "all") list = list.filter((u) => u.status === filter);
    const q = query.trim().toLowerCase();
    if (q) list = list.filter((u) => u.name.toLowerCase().includes(q) || u.address.toLowerCase().includes(q) || u.role.toLowerCase().includes(q));
    return list;
  }, [users, filter, query]);

  const verify = async (u: AdminUser) => {
    try {
      const res = await fetch("/api/creators", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ creatorId: u.creatorId, address: u.address, verified: true }),
      });
      if (!res.ok) {
        const p = (await res.json().catch(() => ({}))) as { detail?: string; title?: string };
        throw new Error(p.detail ?? p.title ?? "Verification failed");
      }
      setOverrides((o) => ({ ...o, [u.id]: "verified" }));
      creatorsApi.refetch();
      toast({ kind: "success", title: "Creator verified", body: `${u.name} passed verification — badge granted on profile and listings.` });
    } catch (e) {
      toast({ kind: "error", title: "Verification failed", body: e instanceof Error ? e.message : "Try again." });
    }
  };

  const counts = useMemo(
    () => ({
      verified: users.filter((u) => u.status === "verified").length,
      pending: users.filter((u) => u.status === "pending").length,
      flagged: users.filter((u) => u.status === "flagged").length,
    }),
    [users]
  );

  const loading = agents.loading || creatorsApi.loading || profilesApi.loading || rolesApi.loading;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Access control"
        title="Users"
        description="Creators, wallets with stored profiles and administrators — derived from live platform records."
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
            placeholder="Search name, address or role…"
            aria-label="Search users"
            className="h-10 w-full rounded-xl border border-line bg-obsidian/70 pl-10 pr-4 text-sm text-ink placeholder:text-faint transition-colors focus:border-accent/50 focus:outline-none focus:ring-2 focus:ring-accent/20"
          />
        </div>
      </div>

      {loading && users.length === 0 ? (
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
              {
                key: "account",
                label: "Account",
                render: (u: AdminUser) => (
                  <div className="flex flex-col gap-1">
                    <Badge tone="outline">{u.role}</Badge>
                    <span className="text-[10px] text-faint">{u.evidence}</span>
                  </div>
                ),
              },
              {
                key: "role",
                label: "Platform role",
                render: (u: AdminUser) => (
                  <Select
                    value={roleOverrides[u.id] ?? ((rolesApi.data?.roles?.[u.address.toLowerCase()] as PlatformRole | undefined) ?? "viewer")}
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
              { key: "agents", label: "Agents", render: (u: AdminUser) => <span className="font-mono text-xs text-muted">{u.agents}</span> },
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
                      onClick={() => void verify(u)}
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
            Suspension revokes any administrator role for this wallet. On-chain ownership is untouched — sovereign
            assets are never custodial.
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
                  try {
                    const res = await fetch("/api/admin/roles", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ address: suspendTarget.address, role: null }),
                    });
                    if (!res.ok) {
                      const p = (await res.json().catch(() => ({}))) as { detail?: string; title?: string };
                      throw new Error(p.detail ?? p.title ?? `Request failed (${res.status})`);
                    }
                    setOverrides((o) => ({ ...o, [suspendTarget.id]: "suspended", [suspendTarget.address.toLowerCase()]: "suspended" }));
                    rolesApi.refetch();
                    toast({ kind: "info", title: "User suspended", body: `${suspendTarget.name} suspended — admin roles revoked.` });
                  } catch (e) {
                    toast({ kind: "error", title: "Suspension failed", body: e instanceof Error ? e.message : "Try again." });
                  }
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
