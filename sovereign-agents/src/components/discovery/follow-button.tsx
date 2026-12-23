"use client";

import { useState } from "react";
import { UserPlus, UserCheck } from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

/* ── optimistic local follow toggle (no server account system — by design) ── */

export function FollowButton({
  creatorName,
  followers,
  className,
}: {
  creatorName: string;
  followers: number;
  className?: string;
}) {
  const { toast } = useToast();
  const [following, setFollowing] = useState(false);
  const count = followers + (following ? 1 : 0);

  const toggle = () => {
    setFollowing((v) => {
      const next = !v;
      toast(
        next
          ? { kind: "success", title: `Following ${creatorName}`, body: "New mints and listings will surface in your signal" }
          : { kind: "info", title: `Unfollowed ${creatorName}`, body: "Their signal left your stream" }
      );
      return next;
    });
  };

  return (
    <div className={cn("flex items-center gap-3", className)}>
      <Button
        variant={following ? "secondary" : "primary"}
        size="md"
        onClick={toggle}
        icon={following ? <UserCheck className="size-4" /> : <UserPlus className="size-4" />}
      >
        {following ? "Following" : "Follow"}
      </Button>
      <div className="text-right">
        <div className="font-display text-xl font-semibold tracking-tight text-ink">{formatNumber(count)}</div>
        <div className="micro !text-[8px] text-faint">followers</div>
      </div>
    </div>
  );
}
