import type { Metadata } from "next";
import { getModeration } from "@/lib/db";
import { ModerationView } from "@/components/admin/moderation-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Moderation — Admin Console",
  description:
    "Trust & safety queue — review, approve or reject reports filed against agents, listings and reviews.",
};

export default function AdminModerationPage() {
  const items = getModeration();
  return <ModerationView initial={items} />;
}
