"use client";

import { useCallback, useEffect, useState } from "react";
import { MessageCircleQuestion, Sparkles } from "lucide-react";
import type { Question } from "@/lib/types";
import { useWallet } from "@/stores/wallet";
import { useToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Field, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { EmptyState } from "@/components/ui/empty-state";
import { Panel } from "@/components/ui/panel";
import { SkeletonRows } from "@/components/ui/skeleton";
import { TimeAgo } from "@/components/ui/time";
import { cn } from "@/lib/utils";

/* ── Q&A panel ──────────────────────────────────────────
   Loads GET /api/questions?agentId= on mount, renders the
   thread with answered blocks highlighted, asks new questions
   via POST, and lets the agent owner answer through PATCH. */

export function QAPanel({
  agentId,
  agentName,
  agentOwner,
  initialQuestions,
}: {
  agentId: string;
  agentName: string;
  agentOwner?: string;
  initialQuestions?: Question[];
}) {
  const { toast } = useToast();
  const address = useWallet((s) => s.address);
  const isAgentOwner = !!address && !!agentOwner && address.toLowerCase() === agentOwner.toLowerCase();

  const [questions, setQuestions] = useState<Question[]>(initialQuestions ?? []);
  const [loading, setLoading] = useState(!initialQuestions);
  const [asking, setAsking] = useState(false);
  const [answering, setAnswering] = useState<Question | null>(null);

  /* raw fetcher — callers settle state from async continuations only */
  const fetchQuestions = useCallback(
    () =>
      fetch(`/api/questions?agentId=${encodeURIComponent(agentId)}`).then(async (res) => {
        if (!res.ok) throw new Error(`Request failed (${res.status})`);
        return (await res.json()) as { questions: Question[] };
      }),
    [agentId]
  );

  /* fetch on mount — a quiet refresh when server-seeded data is already on screen */
  useEffect(() => {
    let cancelled = false;
    fetchQuestions()
      .then((data) => {
        if (cancelled) return;
        setQuestions(data.questions);
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        if (initialQuestions === undefined) {
          toast({ kind: "error", title: "Could not load Q&A", body: "The question service is unreachable — try again shortly." });
        }
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fetchQuestions, initialQuestions, toast]);

  const answered = questions.filter((q) => q.answer).length;

  return (
    <div className="space-y-4">
      {/* thread header */}
      <Panel className="flex flex-wrap items-center justify-between gap-3 p-5">
        <div className="flex flex-wrap items-center gap-2.5">
          <Badge tone={answered > 0 ? "accent" : "neutral"} dot={answered > 0}>
            {answered} answered
          </Badge>
          <span className="text-xs text-faint">
            {questions.length} {questions.length === 1 ? "question" : "questions"} on {agentName}
          </span>
        </div>
        <Button variant="primary" size="sm" icon={<MessageCircleQuestion className="size-3.5" />} onClick={() => setAsking(true)}>
          Ask a question
        </Button>
      </Panel>

      {/* thread */}
      {loading && questions.length === 0 ? (
        <div aria-busy="true">
          <SkeletonRows count={3} />
        </div>
      ) : questions.length === 0 ? (
        <EmptyState
          icon={<MessageCircleQuestion className="size-7" />}
          title="No questions yet"
          body={`Nothing has been asked about ${agentName} yet — open the thread and ask the creator anything.`}
          action={
            <Button variant="outline" size="sm" onClick={() => setAsking(true)}>
              Ask the first question
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {questions.map((q) => (
            <Panel
              key={q.id}
              className={cn("p-5 transition-colors", q.answer ? "border-accent/30 bg-accent/5" : undefined)}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <p className="min-w-0 flex-1 text-sm font-medium leading-relaxed text-ink">{q.body}</p>
                {q.answer ? (
                  <Badge tone="accent">answered</Badge>
                ) : (
                  <Badge tone="gold">awaiting creator</Badge>
                )}
              </div>
              <div className="mt-2 text-xs text-faint">
                by <span className="text-muted">{q.author}</span> · <TimeAgo at={q.createdAt} />
              </div>

              {q.answer ? (
                <div className="mt-3.5 rounded-xl border border-accent/25 bg-accent/5 p-4">
                  <div className="micro !text-[9px] text-accent">creator response</div>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted">{q.answer}</p>
                  <div className="micro mt-2 !text-[9px] text-faint">
                    answered by {q.answeredBy ?? "creator"} · <TimeAgo at={q.answeredAt ?? q.createdAt} />
                  </div>
                </div>
              ) : isAgentOwner ? (
                <div className="mt-3.5 border-t border-line pt-3.5">
                  <Button
                    variant="outline"
                    size="sm"
                    icon={<Sparkles className="size-3.5" />}
                    onClick={() => setAnswering(q)}
                  >
                    Answer question
                  </Button>
                </div>
              ) : null}
            </Panel>
          ))}
        </div>
      )}

      <AskQuestionModal
        open={asking}
        onClose={() => setAsking(false)}
        agentId={agentId}
        author={address ?? "anonymous"}
        onPosted={() => {
          fetchQuestions()
            .then((data) => setQuestions(data.questions))
            .catch(() => {});
        }}
      />

      <AnswerQuestionModal
        question={answering}
        agentName={agentName}
        onClose={() => setAnswering(null)}
        onAnswered={(question) => {
          setQuestions((prev) => prev.map((x) => (x.id === question.id ? question : x)));
          toast({ kind: "success", title: "Answer published", body: `Your response is now visible on ${agentName}'s record.` });
        }}
      />
    </div>
  );
}

/* ── owner answer composer ── */

function AnswerQuestionModal({
  question,
  agentName,
  onClose,
  onAnswered,
}: {
  question: Question | null;
  agentName: string;
  onClose: () => void;
  onAnswered: (q: Question) => void;
}) {
  const { toast } = useToast();
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const submit = async () => {
    if (!question) return;
    if (answer.trim().length < 5) {
      setError("Answers need at least 5 characters");
      return;
    }
    setError(null);
    setPending(true);
    try {
      const res = await fetch("/api/questions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: question.id, answer: answer.trim() }),
      });
      const payload = (await res.json().catch(() => ({}))) as { question?: Question; title?: string; detail?: string };
      if (!res.ok || !payload.question) {
        toast({ kind: "error", title: payload.title ?? "Could not publish answer", body: payload.detail });
        return;
      }
      onAnswered(payload.question);
      onClose();
      setAnswer("");
    } catch {
      toast({ kind: "error", title: "Network error", body: "The answer could not be submitted — try again." });
    } finally {
      setPending(false);
    }
  };

  return (
    <Modal open={!!question} onClose={onClose} eyebrow="Q&A" title="Answer as the agent owner">
      <div className="space-y-5">
        {question && (
          <div className="rounded-xl border border-line bg-obsidian/50 p-4 text-sm text-muted">
            <div className="micro !text-[9px] text-faint">question from {question.author}</div>
            <p className="mt-1.5 leading-relaxed text-ink">{question.body}</p>
          </div>
        )}
        <Field label={`Your answer on behalf of ${agentName}`} required hint="public — shown under the question">
          <Textarea
            value={answer}
            onChange={(e) => {
              setAnswer(e.target.value);
              if (error) setError(null);
            }}
            placeholder="Explain how the agent behaves, what it needs, or what it will never do…"
            maxLength={2000}
            aria-invalid={!!error}
          />
          {error && (
            <p role="alert" className="text-xs text-danger">
              {error}
            </p>
          )}
        </Field>
        <div className="flex gap-3">
          <Button variant="secondary" size="md" full onClick={onClose}>
            Discard
          </Button>
          <Button variant="primary" size="md" full onClick={submit} disabled={pending}>
            {pending ? "Publishing…" : "Publish answer"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

/* ── ask composer ── */

function AskQuestionModal({
  open,
  onClose,
  agentId,
  author,
  onPosted,
}: {
  open: boolean;
  onClose: () => void;
  agentId: string;
  author: string;
  onPosted: () => void;
}) {
  const { toast } = useToast();
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const submit = async () => {
    if (body.trim().length < 10) {
      setError("Questions need at least 10 characters");
      return;
    }
    setError(null);
    setPending(true);
    try {
      const res = await fetch("/api/questions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agentId, body: body.trim(), author }),
      });
      if (!res.ok) {
        const p = (await res.json().catch(() => ({}))) as { title?: string; detail?: string };
        toast({ kind: "error", title: p.title ?? "Could not post question", body: p.detail });
        return;
      }
      toast({ kind: "success", title: "Question posted", body: "The creator is notified — answers typically land within 48h." });
      onClose();
      setBody("");
      onPosted();
    } catch {
      toast({ kind: "error", title: "Network error", body: "The question could not be submitted — try again." });
    } finally {
      setPending(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} eyebrow="Q&A" title="Ask a question">
      <div className="space-y-5">
        <Field label="Your question" required hint="public — visible on the agent record">
          <Textarea
            value={body}
            onChange={(e) => {
              setBody(e.target.value);
              if (error) setError(null);
            }}
            placeholder="What do you want to know before deploying this agent?"
            maxLength={500}
            aria-invalid={!!error}
          />
          {error && (
            <p role="alert" className="text-xs text-danger">
              {error}
            </p>
          )}
        </Field>

        <p className="text-[11px] text-faint">
          Posting as <span className="font-mono text-muted">{author}</span>
          {author === "anonymous" && " — connect a wallet to attribute your questions"}
        </p>

        <div className="flex gap-3">
          <Button variant="secondary" size="md" full onClick={onClose}>
            Discard
          </Button>
          <Button variant="primary" size="md" full onClick={submit} disabled={pending}>
            {pending ? "Posting…" : "Post question"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
