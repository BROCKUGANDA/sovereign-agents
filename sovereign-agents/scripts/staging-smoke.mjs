#!/usr/bin/env node
/**
 * Staging / production smoke verification for Sovereign Agents.
 *
 * Usage:
 *   STAGING_URL=https://sovereign-agents-staging.onrender.com node scripts/staging-smoke.mjs
 *   node scripts/staging-smoke.mjs https://agents.aiazimara.com
 *
 * Checks: health, chain (V2 identity), Decentraland Catalyst reachability
 * through the app adapter, bundles, equipment market, reputation, OTLP status
 * and key rendered routes. Exits non-zero on any failure.
 */
const base = (process.argv[2] || process.env.STAGING_URL || "http://127.0.0.1:3000").replace(/\/+$/, "");

const checks = [];
async function check(name, fn) {
  try {
    const detail = await fn();
    checks.push({ name, ok: true, detail });
    console.log(`PASS ${name}${detail ? ` — ${detail}` : ""}`);
  } catch (e) {
    checks.push({ name, ok: false, detail: e instanceof Error ? e.message : String(e) });
    console.error(`FAIL ${name} — ${e instanceof Error ? e.message : e}`);
  }
}

async function json(path) {
  const r = await fetch(base + path, { headers: { accept: "application/json" } });
  if (!r.ok) throw new Error(`${path} HTTP ${r.status}`);
  return r.json();
}

await check("health", async () => {
  const j = await json("/api/health");
  if (j.status !== "ok") throw new Error(`status=${j.status}`);
  if (!j.persistence?.postgres?.ok) throw new Error("postgres not ok");
  return `node=${j.node} kvs=${j.data?.agents} chain=${j.chain?.chainId}`;
});

await check("chain V2", async () => {
  const j = await json("/api/chain");
  if (j.identityVersion !== 2) throw new Error(`identityVersion=${j.identityVersion}`);
  if (!j.configured || !j.rpcOk) throw new Error("chain not configured/rpc down");
  return `identity=${j.contracts?.identity}`;
});

await check("decentraland adapter reachability", async () => {
  const r = await fetch(`${base}/api/metaverse/adapters?platformId=pf-decentraland`);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const j = await r.json();
  if (!j.authenticated) throw new Error(j.detail || "not authenticated");
  return j.detail;
});

await check("bundles API", async () => {
  const j = await json("/api/marketplace/bundles?status=active");
  if (!Array.isArray(j.bundles)) throw new Error("missing bundles array");
  return `${j.bundles.length} active`;
});

await check("equipment market API", async () => {
  const j = await json("/api/marketplace/equipment?status=active");
  if (!Array.isArray(j.listings)) throw new Error("missing listings array");
  return `${j.listings.length} active`;
});

await check("reputation API", async () => {
  const j = await json("/api/reputation?limit=5");
  if (!Array.isArray(j.leaderboard)) throw new Error("missing leaderboard");
  return `${j.leaderboard.length} ranked · algo v${j.algorithm?.version}`;
});

await check("OTLP collector", async () => {
  const j = await json("/api/otlp/status");
  if (!j.collector?.enabled) throw new Error("collector endpoint not configured");
  return `${j.collector.totalSpans} spans / ${j.collector.totalBatches} batches`;
});

for (const route of ["/", "/marketplace", "/marketplace/bundles", "/marketplace/equipment", "/arena", "/genesis"]) {
  await check(`route ${route}`, async () => {
    const r = await fetch(base + route, { redirect: "manual" });
    if (r.status !== 200 && r.status !== 307) throw new Error(`HTTP ${r.status}`);
    return `HTTP ${r.status}`;
  });
}

const failed = checks.filter((c) => !c.ok);
console.log(JSON.stringify({ base, passed: checks.length - failed.length, failed: failed.length }, null, 2));
process.exit(failed.length ? 1 : 0);
