import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { ErrorState, InlineErrorState } from "../../src/components/ui/error-state";
import { ConstellationLoader, ConstellationOrb, PassportSkeleton, ShimmerBar } from "../../src/components/ui/loading-states";

describe("themed loading states", () => {
  test("orb and shimmer bars are decorative and reduce motion", () => {
    const orb = renderToStaticMarkup(<ConstellationOrb size={48} />);
    expect(orb).toContain('aria-hidden="true"');
    expect(orb).toContain("motion-reduce:animate-none");
    const bar = renderToStaticMarkup(<ShimmerBar className="h-4 w-20" />);
    expect(bar).toContain('aria-hidden="true"');
    expect(bar).toContain("animate-shimmer");
    expect(bar).toContain("motion-reduce:animate-none");
  });

  test("loader announces status and exposes a screen-reader label", () => {
    const html = renderToStaticMarkup(<ConstellationLoader label="Synchronising genesis records" detail="Resolving tier policies" />);
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain("Synchronising genesis records");
    expect(html).toContain("Resolving tier policies");
    expect(html).toContain("sr-only");
  });

  test("passport skeleton is a busy status region with hidden loading copy", () => {
    const html = renderToStaticMarkup(<PassportSkeleton />);
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('role="status"');
    expect(html).toContain("Reconstructing Agent Passport");
  });
});

describe("themed error states", () => {
  test("segment error exposes alert semantics, trace digest and recovery actions", () => {
    const html = renderToStaticMarkup(
      <ErrorState eyebrow="arena segment fault" title="The Colosseum dimmed briefly" description="Retry the view" digest="abc123" onRetry={() => {}} homeHref="/arena" homeLabel="Arena hub" />
    );
    expect(html).toContain('role="alert"');
    expect(html).toContain('aria-live="assertive"');
    expect(html).toContain('data-error-state="segment"');
    expect(html).toContain("The Colosseum dimmed briefly");
    expect(html).toContain("TRACE abc123");
    expect(html).toContain("Try again");
    expect(html).toContain('href="/arena"');
  });

  test("compact/inline errors keep the panel frame and optional retry", () => {
    const compact = renderToStaticMarkup(<ErrorState compact title="Compact failure" />);
    expect(compact).toContain('data-error-state="compact"');
    expect(compact).toContain("Compact failure");
    const inline = renderToStaticMarkup(<InlineErrorState title="Feed offline" detail="HTTP 503" onRetry={() => {}} />);
    expect(inline).toContain('data-error-state="inline"');
    expect(inline).toContain("Feed offline");
    expect(inline).toContain("HTTP 503");
    expect(inline).toContain("Retry");
  });
});
