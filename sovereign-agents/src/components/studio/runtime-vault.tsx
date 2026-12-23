"use client";

import { useState } from "react";
import { CheckCircle2, KeyRound, Loader2, PlugZap, ShieldCheck, Trash2, XCircle } from "lucide-react";
import { useApi } from "@/components/dashboard/data";
import { useWallet } from "@/stores/wallet";
import { useToast } from "@/components/ui/toast";
import { Panel } from "@/components/ui/panel";
import { Badge, MicroLabel } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { RUNTIME_PROVIDERS } from "@/lib/catalog";
import type { Agent } from "@/lib/types";

interface RuntimeState {
  agentId: string;
  runtime: { provider: string; model: string; status: string; endpoint: string | null };
  vault: {
    agentId: string;
    provider: string;
    stored: boolean;
    updatedAt: string;
    lastTest: { ok: boolean; latencyMs: number | null; status: number | null; detail: string; at: string } | null;
  } | null;
}

/**
 * Encrypted runtime credential vault (owner only).
 * Credentials are encrypted server-side with AES-256-GCM and never returned in plaintext.
 * The test action performs a real HTTP probe of the agent's runtime endpoint.
 */
export function RuntimeVault({ agent }: { agent: Agent }) {
  const { toast } = useToast();
  const address = useWallet((s) => s.address);
  const isOwner = !!address && address.toLowerCase() === agent.owner.toLowerCase();
  const state = useApi<RuntimeState>(isOwner ? `/api/agents/${agent.id}/runtime` : null);
  const [provider, setProvider] = useState(agent.runtime.provider === "unbound" ? "openai" : agent.runtime.provider);
  const [credential, setCredential] = useState("");
  const [endpoint, setEndpoint] = useState(agent.runtime.endpoint ?? "");
  const [busy, setBusy] = useState<string | null>(null);
  const [localStatus, setLocalStatus] = useState<RuntimeState["vault"] | null>(null);

  const vault = localStatus ?? state.data?.vault ?? null;

  const call = async (body: Record<string, unknown>, label: string) => {
    setBusy(label);
    try {
      const res = await fetch(`/api/agents/${agent.id}/runtime`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = (await res.json().catch(() => ({}))) as { vault?: RuntimeState["vault"]; lastTest?: NonNullable<RuntimeState["vault"]>["lastTest"]; detail?: string; title?: string; error?: string };
      if (!res.ok) throw new Error(json.detail ?? json.title ?? json.error ?? `Request failed (${res.status})`);
      return json;
    } finally {
      setBusy(null);
    }
  };

  const store = async () => {
    if (credential.trim().length < 4) {
      toast({ kind: "info", title: "Enter a credential", body: "The credential is encrypted before storage and never shown again." });
      return;
    }
    try {
      const json = await call({ action: "store", provider, credential: credential.trim() }, "store");
      if (json.vault) setLocalStatus(json.vault);
      setCredential("");
      state.refetch();
      toast({ kind: "success", title: "Credential encrypted & stored", body: "AES-256-GCM on the server. It is never sent back to the browser." });
    } catch (e) {
      toast({ kind: "error", title: "Could not store credential", body: e instanceof Error ? e.message : "Try again" });
    }
  };

  const test = async () => {
    try {
      const json = await call({ action: "test", endpoint: endpoint.trim() || undefined }, "test");
      if (json.lastTest) {
        setLocalStatus((prev) => (prev ? { ...prev, lastTest: json.lastTest! } : prev));
        toast({
          kind: json.lastTest.ok ? "success" : "error",
          title: json.lastTest.ok ? "Runtime endpoint reachable" : "Runtime endpoint unreachable",
          body: json.lastTest.detail,
        });
      }
      state.refetch();
    } catch (e) {
      toast({ kind: "error", title: "Connection test failed", body: e instanceof Error ? e.message : "Try again" });
    }
  };

  const remove = async () => {
    try {
      await call({ action: "delete" }, "delete");
      setLocalStatus(null);
      state.refetch();
      toast({ kind: "info", title: "Credential removed", body: "The stored ciphertext was deleted." });
    } catch (e) {
      toast({ kind: "error", title: "Could not remove credential", body: e instanceof Error ? e.message : "Try again" });
    }
  };

  if (!isOwner) {
    return (
      <Panel className="p-6">
        <div className="flex items-center gap-2">
          <KeyRound className="size-4 text-faint" aria-hidden="true" />
          <MicroLabel>Runtime credential vault</MicroLabel>
        </div>
        <p className="mt-3 text-sm text-muted">
          Only the wallet that owns {agent.name} can manage runtime credentials. Connect the owner wallet to inspect or update the encrypted vault.
        </p>
      </Panel>
    );
  }

  return (
    <Panel className="p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <KeyRound className="size-4 text-accent" aria-hidden="true" />
          <MicroLabel bright>Runtime credential vault</MicroLabel>
        </div>
        {vault ? <Badge tone="accent" dot>credential stored</Badge> : <Badge tone="neutral">no credential</Badge>}
      </div>
      <p className="mt-2 text-xs leading-relaxed text-muted">
        Credentials are encrypted with AES-256-GCM on the server and never returned to the browser or written into NFT metadata.
      </p>

      {state.loading ? (
        <div className="mt-4 h-10 animate-pulse rounded-lg bg-raised/70" />
      ) : (
        <>
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <Field label="Provider">
              <Select value={provider} onChange={(e) => setProvider(e.target.value)}>
                {RUNTIME_PROVIDERS.map((p) => (
                  <option key={p.id} value={p.id}>{p.label}</option>
                ))}
              </Select>
            </Field>
            <Field label="Credential" hint="write-only · never shown again">
              <Input
                type="password"
                autoComplete="off"
                value={credential}
                onChange={(e) => setCredential(e.target.value)}
                placeholder={vault ? "•••••••• (stored) — enter a new value to replace" : "sk-… / api secret"}
              />
            </Field>
          </div>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button variant="primary" size="md" onClick={() => void store()} disabled={busy !== null} icon={busy === "store" ? <Loader2 className="size-4 animate-spin" /> : <ShieldCheck className="size-4" />}>
              {busy === "store" ? "Encrypting…" : vault ? "Replace credential" : "Encrypt & store"}
            </Button>
            {vault && (
              <Button variant="danger" size="md" onClick={() => void remove()} disabled={busy !== null} icon={<Trash2 className="size-4" />}>
                Remove
              </Button>
            )}
          </div>

          <div className="mt-6 border-t border-line pt-5">
            <MicroLabel>Live runtime connection test</MicroLabel>
            <div className="mt-3 flex flex-col gap-3 sm:flex-row">
              <Input
                value={endpoint}
                onChange={(e) => setEndpoint(e.target.value)}
                placeholder={state.data?.runtime.endpoint ?? "https://your-runtime.example.com/health"}
                aria-label="Runtime endpoint URL"
                className="flex-1"
              />
              <Button variant="secondary" size="md" onClick={() => void test()} disabled={busy !== null} icon={busy === "test" ? <Loader2 className="size-4 animate-spin" /> : <PlugZap className="size-4" />}>
                {busy === "test" ? "Probing…" : "Test connection"}
              </Button>
            </div>
            <p className="mt-2 text-[11px] text-faint">
              Performs a real HTTP GET to the endpoint (5s timeout, private/loopback addresses refused). The stored credential is sent as a Bearer token only when one exists.
            </p>
            {vault?.lastTest && (
              <div className={`mt-4 flex items-start gap-3 rounded-xl border p-4 text-xs ${vault.lastTest.ok ? "border-accent/30 bg-accent/5" : "border-danger/30 bg-danger/5"}`}>
                {vault.lastTest.ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" /> : <XCircle className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden="true" />}
                <div className="min-w-0">
                  <div className="font-medium text-ink">{vault.lastTest.ok ? "Reachable" : "Unreachable"}</div>
                  <div className="mt-0.5 text-muted">{vault.lastTest.detail}</div>
                  <div className="mt-1 font-mono text-[10px] text-faint">
                    HTTP {vault.lastTest.status ?? "—"} · {vault.lastTest.latencyMs ?? "—"}ms · {new Date(vault.lastTest.at).toLocaleString()}
                  </div>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </Panel>
  );
}
