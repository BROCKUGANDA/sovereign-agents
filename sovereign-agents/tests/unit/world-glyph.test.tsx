import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { WorldGlyph } from "../../src/components/arena/world-glyph";
import { WORLD_META, worldMeta } from "../../src/components/arena/arena-ui";

const WORLDS = ["combat", "intelligence", "economy", "exploration", "cooperative", "adversarial"];

describe("Arena world glyphs", () => {
  test("world metadata has no emoji icon field", () => {
    for (const id of WORLDS) {
      expect(worldMeta(id).label).toBeTruthy();
      expect((WORLD_META[id] as unknown as { icon?: string }).icon).toBeUndefined();
    }
  });

  test("each world renders a custom currentColor SVG glyph with no emoji", () => {
    const seen = new Set<string>();
    for (const id of WORLDS) {
      const html = renderToStaticMarkup(<WorldGlyph world={id} size={22} />);
      expect(html).toContain("<svg");
      expect(html).toContain('stroke="currentColor"');
      expect(html).toContain(`data-world-glyph="${id}"`);
      expect(html).toContain('aria-hidden="true"');
      expect(/[\u{1F300}-\u{1FAFF}]/u.test(html)).toBe(false);
      seen.add(html);
    }
    expect(seen.size).toBe(WORLDS.length);
    // Unknown worlds degrade to a themed fallback glyph rather than an emoji.
    const fallback = renderToStaticMarkup(<WorldGlyph world="unknown" />);
    expect(fallback).toContain('data-world-glyph="unknown"');
    expect(fallback).toContain("<svg");
  });
});
