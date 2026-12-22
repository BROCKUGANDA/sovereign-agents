"use client";

import { useCallback, useEffect, useState } from "react";
import { MessageSquareQuote, PenLine, ThumbsUp } from "lucide-react";
import type { Review } from "@/lib/types";
import { truncateAddress } from "@/lib/format";
import { useWallet } from "@/stores/wallet";
import { useToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Field, Input, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { EmptyState } from "@/components/ui/empty-state";
import { Panel } from "@/components/ui/panel";
import { SkeletonRows } from "@/components/ui/skeleton";
import { RatingStars, RatingSummary } from "@/components/ui/rating-stars";
import { TimeAgo } from "@/components/ui/time";
import { cn } from "@/lib/utils";

/* ── reviews panel ───────────────────────────────────────
   Loads GET /api/reviews?agentId= on mount (server-rendered
   seed data paints instantly, the API call keeps it fresh),
   renders the rating distribution, helpful voting via PATCH,
   and a "write a review" composer posting to the API. */

export function ReviewsPanel({
  agentId,
  agentName,
  initialReviews,
}: {
  agentId: string;
  agentName: string;
  initialReviews?: Review[];
}) {
  const { toast } = useToast();
  const address = useWallet((s) => s.address);

  const [reviews, setReviews] = useState<Review[]>(initialReviews ?? []);
  const [loading, setLoading] = useState(!initialReviews);
  const [voted, setVoted] = useState<string[]>([]);
  const [writing, setWriting] = useState(false);

  /* raw fetcher — callers settle state from async continuations only */
  const fetchReviews = useCallback(
    () =>
      fetch(`/api/reviews?agentId=${encodeURIComponent(agentId)}`).then(async (res) => {
        if (!res.ok) throw new Error(`Request failed (${res.status})`);
        return (await res.json()) as { reviews: Review[] };
      }),
    [agentId]
  );

  /* fetch on mount — a quiet refresh when server-seeded data is already on screen */
  useEffect(() => {
    let cancelled = false;
    fetchReviews()
      .then((data) => {
        if (cancelled) return;
        setReviews(data.reviews);
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        if (initialReviews === undefined) {
          toast({ kind: "error", title: "Could not load reviews", body: "The review service is unreachable — try again shortly." });
        }
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fetchReviews, initialReviews, toast]);

  const count = reviews.length;
  const avg = count ? reviews.reduce((s, r) => s + r.rating, 0) / count : 0;
  const distribution = [5, 4, 3, 2, 1].map((star) => ({
    star,
    n: reviews.filter((r) => r.rating === star).length,
  }));

  const markHelpful = async (review: Review) => {
    if (voted.includes(review.id)) return;
    setVoted((prev) => [...prev, review.id]);
    try {
      const res = await fetch("/api/reviews", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: review.id }),
      });
      if (!res.ok) throw new Error("bad status");
      const { review: updated } = (await res.json()) as { review: Review };
      setReviews((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      toast({ kind: "success", title: "Marked helpful", body: "Thanks — the review's signal weight went up." });
    } catch {
      toast({ kind: "error", title: "Vote not recorded", body: "The review service is unreachable — try again." });
    }
  };

  return (
    <div className="space-y-4">
      {/* summary + distribution */}
      <Panel className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <RatingSummary rating={avg} count={count} />
            {count > 0 && <span className="text-xs text-faint">across {count} community {count === 1 ? "review" : "reviews"}</span>}
          </div>
          <Button variant="primary" size="sm" icon={<PenLine className="size-3.5" />} onClick={() => setWriting(true)}>
            Write a review
          </Button>
        </div>

        {count > 0 && (
          <div className="mt-5 space-y-2 border-t border-line pt-4">
            {distribution.map(({ star, n }) => (
              <div key={star} className="flex items-center gap-3">
                <span className="w-9 shrink-0 font-mono text-[11px] text-muted">{star} ★</span>
                <div className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-raised" aria-hidden>
                  <div
                    className="h-full rounded-full bg-gold transition-all duration-500"
                    style={{ width: count ? `${Math.round((n / count) * 100)}%` : "0%" }}
                  />
                </div>
                <span className="w-7 shrink-0 text-right font-mono text-[11px] text-faint">{n}</span>
              </div>
            ))}
          </div>
        )}
      </Panel>

      {/* list */}
      {loading && count === 0 ? (
        <div aria-busy="true">
          <SkeletonRows count={4} />
        </div>
      ) : count === 0 ? (
        <EmptyState
          icon={<MessageSquareQuote className="size-7" />}
          title="No reviews yet"
          body={`${agentName} has not been reviewed yet — be the first to describe what it is like to deploy.`}
          action={
            <Button variant="outline" size="sm" onClick={() => setWriting(true)}>
              Write the first review
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {reviews.map((r) => {
            const hasVoted = voted.includes(r.id);
            return (
              <Panel key={r.id} className="p-5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <RatingStars value={r.rating} />
                  {r.verified && <Badge tone="accent">verified holder</Badge>}
                  <TimeAgo at={r.createdAt} className="ml-auto font-mono text-[10px] text-faint" />
                </div>
                <h4 className="mt-2.5 font-display text-[15px] font-semibold tracking-tight text-ink">{r.title}</h4>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">{r.body}</p>
                <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
                  <span className="text-xs text-faint">
                    by <span className="text-muted">{r.author}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => markHelpful(r)}
                    disabled={hasVoted}
                    aria-label={hasVoted ? "You marked this review helpful" : "Mark this review as helpful"}
                    className={cn(
                      "inline-flex touch-target items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-all",
                      hasVoted
                        ? "border-accent/40 bg-accent/10 text-accent"
                        : "border-line bg-raised/50 text-muted hover:border-accent/40 hover:text-ink"
                    )}
                  >
                    <ThumbsUp className={cn("size-3.5", hasVoted && "text-accent")} aria-hidden />
                    Helpful ({r.helpful})
                  </button>
                </div>
              </Panel>
            );
          })}
        </div>
      )}

      <WriteReviewModal
        open={writing}
        onClose={() => setWriting(false)}
        agentId={agentId}
        agentName={agentName}
        author={address ?? "anonymous"}
        onPosted={() => {
          fetchReviews()
            .then((data) => setReviews(data.reviews))
            .catch(() => {});
        }}
      />
    </div>
  );
}

/* ── composer ── */

function WriteReviewModal({
  open,
  onClose,
  agentId,
  agentName,
  author,
  onPosted,
}: {
  open: boolean;
  onClose: () => void;
  agentId: string;
  agentName: string;
  author: string;
  onPosted: () => void;
}) {
  const { toast } = useToast();
  const [rating, setRating] = useState(0);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [ratingError, setRatingError] = useState<string | null>(null);
  const [bodyError, setBodyError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const reset = () => {
    setRating(0);
    setTitle("");
    setBody("");
    setRatingError(null);
    setBodyError(null);
  };

  const submit = async () => {
    let ok = true;
    if (rating < 1) {
      setRatingError("Select a star rating");
      ok = false;
    } else {
      setRatingError(null);
    }
    if (body.trim().length < 10) {
      setBodyError("Reviews need at least 10 characters of detail");
      ok = false;
    } else {
      setBodyError(null);
    }
    if (!ok) return;

    setPending(true);
    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agentId, author, rating, title: title.trim(), body: body.trim() }),
      });
      if (!res.ok) {
        const p = (await res.json().catch(() => ({}))) as { title?: string; detail?: string };
        toast({ kind: "error", title: p.title ?? "Could not post review", body: p.detail });
        return;
      }
      toast({ kind: "success", title: "Review posted", body: `Your take on ${agentName} is live on the record.` });
      onClose();
      reset();
      onPosted();
    } catch {
      toast({ kind: "error", title: "Network error", body: "The review could not be submitted — try again." });
    } finally {
      setPending(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} eyebrow="Reviews" title={`Review ${agentName}`}>
      <div className="space-y-5">
        <Field label="Your rating" required>
          <RatingStars value={rating} onChange={setRating} size="lg" label={`Rate ${agentName}`} />
          {ratingError && (
            <p role="alert" className="text-xs text-danger">
              {ratingError}
            </p>
          )}
        </Field>

        <Field label="Title" hint="optional — one sharp line">
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Cartography powerhouse"
            maxLength={120}
          />
        </Field>

        <Field label="Review" required>
          <Textarea
            value={body}
            onChange={(e) => {
              setBody(e.target.value);
              if (bodyError) setBodyError(null);
            }}
            placeholder="What did you deploy it for, and how did it hold up?"
            maxLength={2000}
            aria-invalid={!!bodyError}
          />
          {bodyError && (
            <p role="alert" className="text-xs text-danger">
              {bodyError}
            </p>
          )}
        </Field>

        <p className="text-[11px] text-faint">
          Posting as <span className="font-mono text-muted">{author.startsWith("0x") ? truncateAddress(author) : author}</span>
          {author === "anonymous" && " — connect a wallet to sign your reviews"}
        </p>

        <div className="flex gap-3">
          <Button variant="secondary" size="md" full onClick={onClose}>
            Discard
          </Button>
          <Button variant="primary" size="md" full onClick={submit} disabled={pending}>
            {pending ? "Posting…" : "Post review"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
