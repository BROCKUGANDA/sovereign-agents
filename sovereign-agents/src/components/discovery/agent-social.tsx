"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Flag } from "lucide-react";
import type { Agent } from "@/lib/types";
import { usePrefs } from "@/stores/prefs";
import { useToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { Field, Select, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Panel } from "@/components/ui/panel";
import { CopyButton, ShareButton } from "@/components/ui/copy-share";

/* ── agent social bar ────────────────────────────────────
   Share / copy actions plus the moderation report flow.
   Also the single mount-point that records this agent into
   the device's recently-viewed history. */

const REPORT_REASONS = [
  { id: "spam", label: "Spam" },
  { id: "misleading", label: "Misleading metadata" },
  { id: "license", label: "License dispute" },
  { id: "other", label: "Other" },
];

const emptySubscribe = () => () => {};
function useMounted() {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

export function AgentSocial({ agent }: { agent: Agent }) {
  const pushRecent = usePrefs((s) => s.pushRecent);

  const [reportOpen, setReportOpen] = useState(false);

  /* record this agent into the recently-viewed history — once per mount,
     guarded against React StrictMode's double effect invocation and
     deferred until the persisted prefs store has rehydrated */
  const recordedRef = useRef(false);
  useEffect(() => {
    const record = () => {
      if (recordedRef.current) return;
      recordedRef.current = true;
      pushRecent({ type: "agent", id: agent.id, name: agent.name, href: `/agents/${agent.id}` });
    };
    if (usePrefs.persist.hasHydrated()) {
      record();
      return;
    }
    return usePrefs.persist.onFinishHydration(() => record());
  }, [agent.id, agent.name, pushRecent]);

  /* shareable absolute URL — only readable after mount (SSR renders the path) */
  const mounted = useMounted();
  const shareUrl = mounted ? window.location.href : `/agents/${agent.id}`;

  return (
    <>
      <Panel className="flex flex-wrap items-center gap-2 p-3.5">
        <span className="micro mr-1.5 !text-[9px] text-faint">signal</span>
        <ShareButton title={agent.name} text={`${agent.name} — ${agent.tagline}`} />
        <CopyButton value={shareUrl} label="Copy link" />
        <Button
          variant="ghost"
          size="sm"
          icon={<Flag className="size-3.5" />}
          className="ml-auto"
          onClick={() => setReportOpen(true)}
        >
          Report agent
        </Button>
      </Panel>

      <ReportModal open={reportOpen} onClose={() => setReportOpen(false)} agent={agent} />
    </>
  );
}

/* ── moderation report — client-side demo queue ── */

function ReportModal({ open, onClose, agent }: { open: boolean; onClose: () => void; agent: Agent }) {
  const { toast } = useToast();
  const [reason, setReason] = useState("");
  const [detail, setDetail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const reset = () => {
    setReason("");
    setDetail("");
    setError(null);
    setPending(false);
  };

  const submit = async () => {
    if (!reason) {
      setError("Select a reason for the report");
      return;
    }
    setError(null);
    setPending(true);
    try {
      const label = REPORT_REASONS.find((r) => r.id === reason)?.label ?? reason;
      const res = await fetch("/api/moderation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "agent",
          refId: agent.id,
          refLabel: `${agent.name} (${agent.id})`,
          reason: label,
          detail: detail.trim(),
        }),
      });
      if (!res.ok) {
        const p = (await res.json().catch(() => ({}))) as { title?: string; detail?: string };
        throw new Error(p.detail ?? p.title ?? "The report was rejected");
      }
      onClose();
      reset();
      toast({
        kind: "success",
        title: "Report submitted to moderation queue",
        body: `${agent.name} will be reviewed by the moderation desk.`,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not submit the report — try again.");
    } finally {
      setPending(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} eyebrow="Moderation" title={`Report ${agent.name}`}>
      <div className="space-y-5">
        <Field label="Reason" required>
          <Select
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              if (error) setError(null);
            }}
            aria-invalid={!reason && !!error}
          >
            <option value="">Select a reason…</option>
            {REPORT_REASONS.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </Select>
          {error && (
            <p role="alert" className="text-xs text-danger">
              {error}
            </p>
          )}
        </Field>

        <Field label="Detail" hint="optional — context helps moderators">
          <Textarea
            value={detail}
            onChange={(e) => setDetail(e.target.value)}
            placeholder="What went wrong? Be specific — links, transcripts and chain data all help."
            maxLength={2000}
          />
        </Field>

        <p className="text-[11px] leading-relaxed text-faint">
          Reports enter the platform moderation queue for review. Reviewers see your reason and detail.
        </p>

        <div className="flex gap-3">
          <Button variant="secondary" size="md" full onClick={onClose}>
            Discard
          </Button>
          <Button variant="danger" size="md" full onClick={submit} disabled={pending}>
            {pending ? "Submitting…" : "Submit report"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
