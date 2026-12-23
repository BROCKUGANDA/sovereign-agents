import { describe, expect, test } from "bun:test";
import {
  detectAttack,
  hasDangerousKeys,
  isAddress,
  isId,
  isPositiveNumber,
  isRating,
  originAllowed,
  sanitizeText,
} from "../../src/lib/security";
import {
  createSessionToken,
  verifySessionToken,
  issueNonce,
  consumeNonce,
  buildSignInMessage,
} from "../../src/lib/session";

const req = (headers: Record<string, string> = {}, url = "https://agents.aiazimara.com/api/x", method = "POST") =>
  new Request(url, { method, headers });

describe("originAllowed (CSRF)", () => {
  test("allows absent Origin (non-browser clients)", () => {
    expect(originAllowed(req())).toBe(true);
  });
  test("allows same-origin request", () => {
    expect(originAllowed(req({ origin: "https://agents.aiazimara.com" }))).toBe(true);
  });
  test("rejects cross-site Origin", () => {
    expect(originAllowed(req({ origin: "https://evil.example" }))).toBe(false);
  });
  test("rejects null Origin", () => {
    expect(originAllowed(req({ origin: "null" }))).toBe(false);
  });
  test("matches X-Forwarded-Host behind a proxy", () => {
    expect(
      originAllowed(req({ origin: "https://agents.aiazimara.com", "x-forwarded-host": "agents.aiazimara.com" }, "http://internal:10000/api/x"))
    ).toBe(true);
  });
  test("rejects javascript: origin", () => {
    expect(originAllowed(req({ origin: "javascript:alert(1)" }))).toBe(false);
  });
});

describe("detectAttack (WAF-lite)", () => {
  test.each([
    ["/api/search?q=../../etc/passwd", "path traversal"],
    ["/api/search?q=%3Cscript%3Ealert(1)%3C/script%3E", "xss payload"],
    ["/api/search?q=union%20select%20password", "sql injection"],
    ["/api/search?q=%7B%22__proto__%22%3A%7B%7D%7D", "prototype pollution"],
    ["/.env", "sensitive file"],
    ["/wp-admin", "scanner probe"],
  ])("blocks %s", (url, label) => {
    expect(detectAttack(url)).toBe(label);
  });
  test("lets normal queries through", () => {
    expect(detectAttack("/agents/ag-atlas")).toBeNull();
    expect(detectAttack("/api/search?q=atlas")).toBeNull();
  });
});

describe("input validation", () => {
  test("isAddress", () => {
    expect(isAddress("0x7C3F1924a5D8e01B7fA4c6E902dD3B1a8F5c04E2")).toBe(true);
    expect(isAddress("0x123")).toBe(false);
    expect(isAddress("0X7C3F1924a5D8e01B7fA4c6E902dD3B1a8F5c04E2")).toBe(false);
    expect(isAddress(123)).toBe(false);
  });
  test("isRating only accepts 1..5 integers", () => {
    expect(isRating(1)).toBe(true);
    expect(isRating(5)).toBe(true);
    expect(isRating(0)).toBe(false);
    expect(isRating(6)).toBe(false);
    expect(isRating(4.5)).toBe(false);
    expect(isRating("5")).toBe(false);
  });
  test("isPositiveNumber rejects NaN and Infinity", () => {
    expect(isPositiveNumber(1)).toBe(true);
    expect(isPositiveNumber(0)).toBe(false);
    expect(isPositiveNumber(-1)).toBe(false);
    expect(isPositiveNumber(NaN)).toBe(false);
    expect(isPositiveNumber(Infinity)).toBe(false);
  });
  test("isId restricts to safe identifiers", () => {
    expect(isId("ag-atlas")).toBe(true);
    expect(isId("../../etc")).toBe(false);
    expect(isId("a b")).toBe(false);
  });
  test("sanitizeText strips tags and control characters", () => {
    expect(sanitizeText("<script>alert(1)</script> hello")).toBe("alert(1) hello");
    expect(sanitizeText("a\u0000b\u001Fc")).toBe("abc");
    expect(sanitizeText("x".repeat(1000), 10)).toBe("x".repeat(10));
    expect(sanitizeText(42)).toBe("");
  });
  describe("hasDangerousKeys", () => {
    test("detects __proto__ at top level", () => {
      expect(hasDangerousKeys(JSON.parse('{"__proto__":{"polluted":true}}'))).toBe(true);
    });
    test("detects nested constructor/prototype keys", () => {
      expect(hasDangerousKeys({ a: { constructor: { x: 1 } } })).toBe(true);
      expect(hasDangerousKeys({ list: [{ prototype: 1 }] })).toBe(true);
    });
    test("allows normal objects", () => {
      expect(hasDangerousKeys({ name: "ATLAS-7", tags: ["a", "b"] })).toBe(false);
    });
  });
});

describe("signed sessions", () => {
  const input = { address: "0x7C3F1924a5D8e01B7fA4c6E902dD3B1a8F5c04E2", chainId: 1, provider: "devnet", simulated: false };
  test("round-trips a valid token", () => {
    const { token, payload } = createSessionToken(input);
    const verified = verifySessionToken(token);
    expect(verified?.address).toBe(input.address);
    expect(verified?.expiresAt).toBe(payload.expiresAt);
  });
  test("rejects tampered payloads", () => {
    const { token } = createSessionToken(input);
    const [encoded, sig] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ ...input, issuedAt: 0, expiresAt: Date.now() + 1e9 })).toString("base64url");
    expect(verifySessionToken(`${forged}.${sig}`)).toBeNull();
    expect(verifySessionToken(`${encoded}.${"0".repeat(64)}`)).toBeNull();
  });
  test("rejects malformed tokens", () => {
    expect(verifySessionToken(undefined)).toBeNull();
    expect(verifySessionToken("garbage")).toBeNull();
    expect(verifySessionToken("a.b.c")).toBeNull();
  });
});

describe("SIWE-style nonces", () => {
  test("nonce is single-use", () => {
    const { nonce } = issueNonce();
    expect(consumeNonce(nonce)).toBe(true);
    expect(consumeNonce(nonce)).toBe(false);
  });
  test("unknown nonce is rejected", () => {
    expect(consumeNonce("not-a-real-nonce")).toBe(false);
    expect(consumeNonce(undefined)).toBe(false);
  });
  test("message contains domain, address, chain and nonce", () => {
    const msg = buildSignInMessage({
      address: "0x7C3F1924a5D8e01B7fA4c6E902dD3B1a8F5c04E2",
      chainId: 1,
      nonce: "abc123",
      issuedAt: "2026-01-01T00:00:00.000Z",
      expiresAt: "2026-01-01T00:05:00.000Z",
      host: "agents.aiazimara.com",
    });
    expect(msg).toContain("agents.aiazimara.com wants you to sign in");
    expect(msg).toContain("0x7C3F1924a5D8e01B7fA4c6E902dD3B1a8F5c04E2");
    expect(msg).toContain("Chain ID: 1");
    expect(msg).toContain("Nonce: abc123");
  });
});
