import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import {
  NETWORK_LOGO_COMPONENTS,
  WALLET_LOGO_COMPONENTS,
  NetworkBrandLogo,
  WalletBrandLogo,
} from "../../src/components/ui/brand-logos";
import { NetworkLogo } from "../../src/components/ui/network-logo";
import { NETWORKS, networkByKey } from "../../src/lib/networks";
import { KNOWN_WALLETS } from "../../src/lib/chain/wallets";
import { config as proxyConfig } from "../../src/proxy";

function attributeValues(html: string, attr: string): string[] {
  return [...html.matchAll(new RegExp(`${attr}="([^"]*)"`, "g"))].map((m) => m[1]);
}

describe("inline brand logos", () => {
  test("every network in the registry has an inline logo component", () => {
    for (const net of NETWORKS) {
      const key = net.logo.replace(/^.*\//, "").replace(/\.svg$/, "");
      expect(key in NETWORK_LOGO_COMPONENTS).toBe(true);
    }
  });

  test("every catalog wallet has an inline logo component", () => {
    for (const w of KNOWN_WALLETS) {
      expect(w.icon).toMatch(/^\/wallets\/[a-z0-9-]+\.svg$/);
      const key = w.icon.replace(/^\/wallets\//, "").replace(/\.svg$/, "");
      expect(key in WALLET_LOGO_COMPONENTS).toBe(true);
    }
  });

  test("NetworkLogo renders inline SVG (no <img>, no network request) for every registry network", () => {
    for (const net of NETWORKS) {
      const html = renderToStaticMarkup(<NetworkLogo chainId={net.chainId} size={18} />);
      expect(html).toContain("<svg");
      expect(html).not.toContain("<img");
      expect(html).toContain('aria-hidden="true"');
      expect(html).toContain('width="18"');
      expect(html).toContain('height="18"');
      // Only the SVG namespace may appear as a URL; no external resource references.
      expect(html.replace('xmlns="http://www.w3.org/2000/svg"', "")).not.toContain("http");
      expect(html).not.toContain("<image");
    }
    // networkKey lookup works the same way
    const devnet = renderToStaticMarkup(<NetworkLogo networkKey="devnet" size={16} />);
    expect(devnet).toContain("<svg");
    expect(devnet).not.toContain("<img");
  });

  test("unknown networks degrade to a marker, not an image request", () => {
    const html = renderToStaticMarkup(<NetworkLogo chainId={999999} size={12} />);
    expect(html).not.toContain("<img");
    expect(html).not.toContain("<svg");
    expect(html).toContain('width:12px');
  });

  test("wallet logos render inline SVG and reject unknown names", () => {
    for (const w of KNOWN_WALLETS) {
      const html = renderToStaticMarkup(<WalletBrandLogo name={w.icon} size={28} />);
      expect(html).toContain("<svg");
      expect(html).toContain('width="28"');
      expect(html).not.toContain("<img");
    }
    expect(renderToStaticMarkup(<WalletBrandLogo name="/wallets/unknown-wallet.svg" />)).toBe("");
  });

  test("inlined gradient / clipPath ids are unique per logo so several can coexist on one page", () => {
    const ids: string[] = [];
    for (const name of Object.keys(NETWORK_LOGO_COMPONENTS)) {
      const html = renderToStaticMarkup(<NetworkBrandLogo name={`/logos/${name}.svg`} />);
      ids.push(...attributeValues(html, "id"));
    }
    for (const name of Object.keys(WALLET_LOGO_COMPONENTS)) {
      const html = renderToStaticMarkup(<WalletBrandLogo name={`/wallets/${name}.svg`} />);
      ids.push(...attributeValues(html, "id"));
    }
    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("edge middleware matcher", () => {
  test("static brand assets are excluded from the security proxy", () => {
    const matcher = proxyConfig.matcher[0];
    // Convert Next.js route matcher to the path regexes it matches:
    // `/((?!...).*)` - excluded prefixes can't match.
    const excludes = matcher.match(/\(\?!([^)]+)\)/);
    expect(excludes).not.toBeNull();
    const prefixes = excludes![1].split("|");
    expect(prefixes).toContain("logos/");
    expect(prefixes).toContain("wallets/");
    expect(prefixes).toContain("icon.svg");
    const notMatched = new RegExp(`^/(${prefixes.join("|")})`);
    expect(notMatched.test("/logos/ethereum.svg")).toBe(true);
    expect(notMatched.test("/wallets/metamask.svg")).toBe(true);
    expect(notMatched.test("/icon.svg")).toBe(true);
    expect(notMatched.test("/agents/ag-atlas")).toBe(false);
    expect(notMatched.test("/api/health")).toBe(false);
  });
});

describe("network registry logo paths", () => {
  test("every network logo path resolves to a registry entry's inline component", () => {
    for (const net of NETWORKS) {
      const found = networkByKey(net.key);
      expect(found).toBeTruthy();
      expect(found!.logo).toBe(net.logo);
    }
  });
});
