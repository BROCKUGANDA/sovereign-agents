import Link from "next/link";
import { Panel } from "@/components/ui/panel";
import { Button } from "@/components/ui/button";

export default function CollectionNotFound() {
  return (
    <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 md:pt-32">
      <Panel className="mx-auto max-w-xl p-10 text-center">
        <div className="micro text-accent">404 · collection not found</div>
        <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight text-ink">
          This world is not on any map
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          The collection you followed does not exist in the registry. Browse the curated worlds that do.
        </p>
        <div className="mt-8 flex justify-center gap-3">
          <Button variant="primary" href="/collections">
            All collections
          </Button>
          <Link
            href="/explore"
            className="flex h-10 items-center rounded-xl border border-line px-5 text-sm text-muted transition-colors hover:border-accent/40 hover:text-accent"
          >
            Back to explore
          </Link>
        </div>
      </Panel>
    </div>
  );
}
