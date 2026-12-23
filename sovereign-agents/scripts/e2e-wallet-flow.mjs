/**
 * Interactive wallet-flow acceptance through the live UI:
 *   connect -> create agent -> mint V2 -> transfer -> switch wallet -> list fixed price
 *   -> switch wallet -> purchase (fillOrder) -> Studio GLB -> deploy to Decentraland adapter
 *   -> auction create -> bid -> settle -> auction cancel
 *
 * Runs against a fresh Anvil devnet + production Next build + a local
 * Decentraland publishing-gateway stub configured via DECENTRALAND_DEPLOY_API_URL
 * (reachability/auth uses the real https://peer-testing.decentraland.org server).
 *
 * Usage: node scripts/e2e-wallet-flow.mjs
 * Requires: playwright-core (dev-only, --no-save), Anvil path in ANVIL_BIN.
 */
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { chromium } from "playwright-core";

const ROOT = path.resolve(import.meta.dirname, "..");
const ANVIL_PORT = 8548;
const APP_PORT = 3195;
const PLATFORM_PORT = 8788;
const BASE = `http://127.0.0.1:${APP_PORT}`;
const RPC = `http://127.0.0.1:${ANVIL_PORT}`;
const CHROMIUM = process.env.CHROMIUM_PATH || "C:/Users/HP/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe";
const ANVIL = process.env.ANVIL_BIN || "anvil";
const ACCOUNT_0 = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266";
const ACCOUNT_1 = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8";
const AGENT_NAME = `E2E Sovereign ${Date.now().toString(36).slice(-4)}`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log("[e2e]", ...a);

async function waitFor(fn, label, timeoutMs = 120000, interval = 500) {
  const start = Date.now();
  let lastErr;
  while (Date.now() - start < timeoutMs) {
    try {
      const v = await fn();
      if (v) return v;
    } catch (e) {
      lastErr = e;
    }
    await sleep(interval);
  }
  throw new Error(`Timed out waiting for ${label}${lastErr ? `: ${lastErr.message}` : ""}`);
}

function startDecentralandGatewayStub() {
  const deployed = new Map();
  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      res.setHeader("content-type", "application/json");
      const url = new URL(req.url, `http://127.0.0.1:${PLATFORM_PORT}`);
      if (req.method === "GET" && url.pathname === "/health") {
        res.writeHead(200);
        res.end(JSON.stringify({ ok: true }));
        return;
      }
      // Decentraland publishing gateway contract: POST /deploy, GET /deploy/:id.
      if (req.method === "POST" && url.pathname === "/deploy") {
        let parsed = {};
        try { parsed = JSON.parse(body || "{}"); } catch { /* ignore */ }
        const id = `dcl-e2e-${Date.now().toString(36)}`;
        const record = {
          id,
          status: "live",
          url: `https://play.decentraland.org/?position=0,0&deployment=${id}`,
          agentId: parsed.agentId,
          catalystContentUrl: parsed.catalystContentUrl,
        };
        deployed.set(id, record);
        res.writeHead(201);
        res.end(JSON.stringify({ deploymentId: id, url: record.url, status: "live" }));
        return;
      }
      const m = url.pathname.match(/^\/deploy\/(.+)$/);
      if (m && req.method === "GET") {
        const rec = deployed.get(decodeURIComponent(m[1]));
        res.writeHead(rec ? 200 : 404);
        res.end(JSON.stringify(rec ?? { error: "not found" }));
        return;
      }
      res.writeHead(404);
      res.end(JSON.stringify({ error: "not found" }));
    });
  });
  return new Promise((resolve) => server.listen(PLATFORM_PORT, "127.0.0.1", () => resolve(server)));
}

async function main() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "sovereign-e2e-"));
  const stub = await startDecentralandGatewayStub();
  const anvil = spawn(ANVIL, ["--port", String(ANVIL_PORT), "--chain-id", "31337", "--silent"], { stdio: "ignore", windowsHide: true });
  const env = {
    ...process.env,
    PORT: String(APP_PORT),
    RPC_URL: RPC,
    CHAIN_ID: "31337",
    CHAIN_MODE: "devnet",
    CHAIN_NAME: "Sovereign E2E Devnet",
    NEXT_PUBLIC_RPC_URL: "/api/rpc",
    SOVEREIGN_DATA_DIR: dataDir,
    SOVEREIGN_ADMIN_ADDRESS: ACCOUNT_0,
    DEPLOYER_PRIVATE_KEY: "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80",
    GENESIS_VOUCHER_PRIVATE_KEY: "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80",
    DECENTRALAND_CONTENT_URL: "https://peer-testing.decentraland.org/content",
    DECENTRALAND_CATALYST_URL: "https://peer-testing.decentraland.org",
    DECENTRALAND_DEPLOY_API_URL: `http://127.0.0.1:${PLATFORM_PORT}`,
    NEXT_TELEMETRY_DISABLED: "1",
  };
  const serverLog = [];
  const app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(APP_PORT)], { cwd: ROOT, env, stdio: ["ignore", "pipe", "pipe"] });
  app.stdout.on("data", (d) => serverLog.push(d.toString()));
  app.stderr.on("data", (d) => serverLog.push(d.toString()));
  let browser;
  let failed = false;
  const results = {};
  try {
    await waitFor(async () => {
      const r = await fetch(`${RPC}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_chainId", params: [] }) });
      return r.ok;
    }, "anvil", 30000);
    await waitFor(async () => {
      const r = await fetch(`${BASE}/api/chain`);
      if (!r.ok) return false;
      const j = await r.json();
      return j.configured && j.contracts?.identity ? j : false;
    }, "app chain deployment", 120000, 1000);
    log("stack ready", BASE);

    browser = await chromium.launch({ headless: true, executablePath: CHROMIUM, args: ["--no-sandbox"] });
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const page = await context.newPage();
    const consoleErrors = [];
    const pageErrors = [];
    page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });
    page.on("pageerror", (e) => pageErrors.push(e.message));
    page.setDefaultTimeout(45000);

    const dialog = () => page.getByRole("dialog").last();
    const clickButton = async (scope, name, opts = {}) => {
      const btn = scope.getByRole("button", { name, ...opts }).first();
      await btn.waitFor({ state: "visible" });
      await btn.click();
    };
    const connectDevnet = async (which) => {
      await page.getByRole("button", { name: "Connect", exact: true }).first().click();
      log(`connect modal open (#${which})`);
      const d = dialog();
      await d.getByRole("button", { name: new RegExp(`Devnet account #${which}`) }).click();
      log(`clicked devnet #${which}`);
      await waitFor(async () => {
        const btn = page.locator("header button").filter({ hasText: which === 0 ? "0xf39F" : "0x7099" }).first();
        return (await btn.count()) > 0;
      }, `wallet #${which} connected`, 30000);
      // session cookie round-trip
      const r = await context.request.get(`${BASE}/api/profile`);
      if (r.status() === 401) throw new Error("Session cookie missing after connect");
      log(`wallet #${which} session ready`);
    };
    const switchWallet = async (to, label) => {
      const current = to === 0 ? "0x7099" : "0xf39F";
      log(`switching wallet: looking for ${current}`);
      const btn = page.locator("header button").filter({ hasText: current }).first();
      await btn.click();
      log("account menu open");
      await page.getByRole("button", { name: "Disconnect" }).click();
      log("disconnected");
      await connectDevnet(to);
      log(`wallet switched to #${to} (${label})`);
    };
    const confirmTxModal = async (extraWait) => {
      const d = dialog();
      await d.getByRole("button", { name: /Sign & Send/ }).click();
      log("sign & send clicked");
      await d.getByText("Transaction confirmed").waitFor({ timeout: 90000 });
      log("transaction confirmed visible");
      if (extraWait) { await extraWait(); log("extra wait done"); }
      await d.getByRole("button", { name: "Done", exact: true }).click();
      log("done clicked");
      await d.waitFor({ state: "hidden", timeout: 15000 }).catch(() => {});
      log("tx modal closed");
    };
    const getAgent = async (id) => {
      const r = await context.request.get(`${BASE}/api/agents/${id}`);
      return (await r.json()).agent;
    };

    // 1. Connect devnet #0
    await page.goto(BASE, { waitUntil: "domcontentloaded" });
    await connectDevnet(0);
    log("connected wallet #0");
    results.connect = { ok: true, address: ACCOUNT_0 };

    // 2. Create agent through the Forge
    await page.goto(`${BASE}/create/identity`, { waitUntil: "domcontentloaded" });
    const nameInput = page.locator('input[placeholder="e.g. ATLAS-7"]');
    await nameInput.fill(AGENT_NAME);
    await page.locator('input[placeholder="One line the metaverse will remember you by"]').fill("Acceptance-tested sovereign agent");
    await page.locator('textarea[placeholder^="What is this agent"]').fill("A complete end-to-end acceptance agent forged through the live UI, covering mint, transfer, listing, purchase and deploy.");
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page.waitForURL("**/create/appearance");
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page.waitForURL("**/create/capabilities");
    await page.getByRole("button", { name: /Coding & Debugging/ }).click();
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page.waitForURL("**/create/metadata");
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page.waitForURL("**/create/review");
    await page.getByText("Genesis provenance").waitFor();
    const mintButton = page.getByRole("button", { name: /Mint ERC-721 Identity/ }).first();
    await mintButton.waitFor({ state: "visible" });
    await waitFor(async () => !(await mintButton.isDisabled()), "mint button enabled", 15000);
    const agentRespPromise = page.waitForResponse((r) => /\/api\/agents$/.test(r.url()) && r.request().method() === "POST");
    await mintButton.click();
    const agentResp = await agentRespPromise;
    const created = (await agentResp.json()).agent;
    const agentId = created.id;
    log("agent draft created", agentId);
    await confirmTxModal();
    await page.getByText("lives on-chain").waitFor({ timeout: 30000 });
    await waitFor(async () => (await getAgent(agentId)).status === "minted" && (await getAgent(agentId)).tokenId !== undefined, "minted agent persisted", 30000);
    results.mint = { ok: true, agentId, agent: await getAgent(agentId) };
    results.mint = { ok: true, agentId, tokenId: (await getAgent(agentId)).tokenId, contract: (await getAgent(agentId)).contract };
    log("minted token", results.mint.tokenId);

    // 3. Transfer to devnet #1 through agent detail UI
    await page.goto(`${BASE}/agents/${agentId}`, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Transfer", exact: true }).click();
    const td = dialog();
    await td.locator("input").first().fill(ACCOUNT_1);
    await td.getByRole("button", { name: /Continue to signing/ }).click();
    await confirmTxModal();
    await waitFor(async () => (await getAgent(agentId)).owner.toLowerCase() === ACCOUNT_1.toLowerCase(), "ownership transferred on server", 30000);
    results.transfer = { ok: true, from: ACCOUNT_0, to: ACCOUNT_1, owner: (await getAgent(agentId)).owner };
    log("transferred to", ACCOUNT_1);

    // 4. Switch to devnet #1 and list for sale (fixed price)
    await switchWallet(1, "Collector");
    log("reloading agent page as collector");
    await page.reload({ waitUntil: "domcontentloaded" });
    log("agent page reloaded");
    await page.getByRole("button", { name: /List for sale/ }).click();
    log("list modal open");
    const ld = dialog();
    await ld.locator('input[placeholder="0.00"]').fill("1.25");
    await ld.getByRole("button", { name: /Continue to signing/ }).click();
    log("list continue clicked");
    const listingRespPromise = page.waitForResponse((r) => r.url().includes("/api/marketplace/listings") && r.request().method() === "POST");
    await confirmTxModal(async () => {
      await listingRespPromise;
    });
    const listingResp = await listingRespPromise;
    if (!listingResp.ok()) throw new Error(`Listing sync failed: HTTP ${listingResp.status()}`);
    const listing = await waitFor(async () => {
      const r = await context.request.get(`${BASE}/api/marketplace/listings?seller=${ACCOUNT_1}&status=active`);
      const j = await r.json();
      return (j.listings ?? []).find((l) => l.agentId === agentId && l.order) || null;
    }, "active listing with signed order", 30000, 400);
    const listingId = listing.id;
    const listingOrder = listing.order;
    results.listing = { ok: true, listingId, hasOrder: !!listingOrder, priceEth: listing.priceEth, seller: listing.seller };
    log("listed", listingId, "order", !!listingOrder);
    if (!listingOrder) throw new Error("Listing has no signed order");

    // 5. Switch to devnet #0 and purchase via BuyConfirmModal
    await switchWallet(0, "Operator");
    await page.goto(`${BASE}/marketplace/${listingId}`, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /Buy now/ }).click();
    const bd = dialog();
    await bd.getByText(/Confirm purchase/).waitFor();
    const buyTxPromise = page.waitForResponse((r) => /\/api\/tx$/.test(r.url()) && r.request().method() === "POST");
    await bd.getByRole("button", { name: /Sign & pay/ }).click();
    await bd.getByText("Purchase finalized").waitFor({ timeout: 90000 });
    await buyTxPromise;
    await bd.getByRole("button", { name: "Done", exact: true }).click();
    await waitFor(async () => (await getAgent(agentId)).owner.toLowerCase() === ACCOUNT_0.toLowerCase(), "purchase ownership on server", 30000);
    results.purchase = { ok: true, buyer: ACCOUNT_0, owner: (await getAgent(agentId)).owner, priceEth: 1.25 };
    log("purchased; owner now", results.purchase.owner);

    // 6. Attach a processed 3D asset through the Studio asset forge
    await page.goto(`${BASE}/studio/${agentId}/assets`, { waitUntil: "domcontentloaded" });
    const assetRespPromise = page.waitForResponse((r) => r.url().includes(`/api/agents/${agentId}/assets`) && r.request().method() === "POST");
    await page.getByRole("button", { name: /Process sample GLB/ }).click();
    const assetResp = await assetRespPromise;
    if (!assetResp.ok()) throw new Error(`Asset pipeline failed: HTTP ${assetResp.status()}`);
    await waitFor(async () => {
      const r = await context.request.get(`${BASE}/api/agents/${agentId}/assets-state`);
      const j = await r.json();
      return j.asset?.optimizedCid ? j : null;
    }, "processed asset CID stored", 30000);
    const assetState = await (await context.request.get(`${BASE}/api/agents/${agentId}/assets-state`)).json();
    results.asset = { ok: true, optimizedCid: assetState.asset.optimizedCid, manifestCid: assetState.asset.manifestCid ?? null };
    log("asset processed", results.asset.optimizedCid);

    // 7. Deploy to Decentraland through the deployment console UI.
    //    Reachability/auth checks hit the real Catalyst testing server
    //    (https://peer-testing.decentraland.org); publishing goes through a local
    //    gateway stub configured via DECENTRALAND_DEPLOY_API_URL.
    await page.goto(`${BASE}/metaverse/deployments`, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /Deploy agent/ }).click();
    const wd = dialog();
    await wd.getByRole("button", { name: new RegExp(AGENT_NAME) }).click();
    await wd.getByRole("button", { name: "Continue", exact: true }).click();
    await wd.getByRole("button", { name: /Decentraland/ }).click();
    await wd.getByRole("button", { name: "Continue", exact: true }).click();
    const deployBtn = wd.getByRole("button", { name: /^Deploy$/ });
    await waitFor(async () => !(await deployBtn.isDisabled()), "deploy button enabled after checks", 60000);
    const deployRespPromise = page.waitForResponse((r) => r.url().endsWith("/api/metaverse/deployments") && r.request().method() === "POST");
    await deployBtn.click();
    const deployResp = await deployRespPromise;
    const deployJson = await deployResp.json();
    if (!deployResp.ok()) throw new Error(`Deploy failed: ${deployJson.detail ?? deployJson.title ?? deployResp.status()}`);
    await wd.waitFor({ state: "hidden", timeout: 30000 });
    results.deploy = { ok: true, deploymentId: deployJson.deployment?.id, platformId: deployJson.deployment?.platformId, status: deployJson.deployment?.status, remoteDeploymentId: deployJson.adapter?.deploymentId, destinationUrl: deployJson.adapter?.destinationUrl };
    log("deployed", results.deploy.remoteDeploymentId);

    // 8. Auction acceptance through the live UI: create -> bid -> settle.
    //    Then create -> cancel (before any bid) as well.
    const getAuctionListing = async () =>
      waitFor(async () => {
        const r = await context.request.get(`${BASE}/api/marketplace/listings?seller=${ACCOUNT_0}&status=active`);
        const j = await r.json();
        return (j.listings ?? []).find((l) => l.agentId === agentId && l.type === "auction" && l.auctionId) || null;
      }, "active on-chain auction listing", 30000, 500);

    await page.goto(`${BASE}/agents/${agentId}`, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /List for sale/ }).click();
    let ad = dialog();
    await ad.locator("select").first().selectOption("auction");
    await ad.locator('input[placeholder="0.00"]').fill("0.5");
    await ad.getByRole("button", { name: /Continue to signing/ }).click();
    await confirmTxModal();
    const auctionListing = await getAuctionListing();
    results.auctionCreate = { ok: true, listingId: auctionListing.id, auctionId: auctionListing.auctionId, reserveEth: auctionListing.priceEth };
    log("auction created", auctionListing.id, "auctionId", auctionListing.auctionId);

    // Switch to devnet #1 (bidder) and bid through the marketplace trade panel.
    await switchWallet(1, "Bidder");
    await page.goto(`${BASE}/marketplace/${auctionListing.id}`, { waitUntil: "domcontentloaded" });
    const bidInput = page.locator('input[type="number"]').first();
    await bidInput.waitFor({ state: "visible" });
    await bidInput.fill("0.6");
    await page.getByRole("button", { name: /Place bid/ }).click();
    await confirmTxModal();
    const bidListing = await waitFor(async () => {
      const r = await context.request.get(`${BASE}/api/marketplace/listings?seller=${ACCOUNT_0}&status=active`);
      const j = await r.json();
      const l = (j.listings ?? []).find((x) => x.id === auctionListing.id);
      return l && (l.topOfferEth ?? 0) >= 0.6 ? l : null;
    }, "auction bid recorded on server", 30000, 500);
    results.auctionBid = { ok: true, auctionId: auctionListing.auctionId, bidder: ACCOUNT_1, amountEth: bidListing.topOfferEth };
    log("auction bid recorded", bidListing.topOfferEth);

    // Advance Anvil time past the 24h auction window, switch to seller #0 and settle via UI.
    const advance = await fetch(RPC, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "evm_increaseTime", params: [24 * 3600 + 60] }),
    });
    if (!advance.ok) throw new Error("evm_increaseTime failed");
    await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "evm_mine", params: [] }) });
    await switchWallet(0, "Seller");
    await page.goto(`${BASE}/marketplace/${auctionListing.id}`, { waitUntil: "domcontentloaded" });
    // The UI countdown reads the browser clock; accelerate it past the auction window
    // for this document so the seller-facing settle control is exercised through the UI.
    await page.evaluate(() => {
      const realNow = Date.now.bind(Date);
      Date.now = () => realNow() + 25 * 3600 * 1000;
    });
    const settleBtn = page.getByRole("button", { name: /Settle auction on-chain/ });
    await settleBtn.waitFor({ state: "visible", timeout: 30000 });
    await settleBtn.click();
    await confirmTxModal();
    await waitFor(async () => (await getAgent(agentId)).owner.toLowerCase() === ACCOUNT_1.toLowerCase(), "auction settlement ownership", 30000, 500);
    const soldRes = await context.request.get(`${BASE}/api/marketplace/listings/${auctionListing.id}`);
    const sold = (await soldRes.json()).listing;
    if (sold.status !== "sold") throw new Error(`Auction listing expected sold, got ${sold.status}`);
    results.auctionSettle = { ok: true, auctionId: auctionListing.auctionId, winner: ACCOUNT_1, status: sold.status, owner: (await getAgent(agentId)).owner };
    log("auction settled; owner now", ACCOUNT_1);

    // Winner #1 opens a second auction and cancels it through the UI before any bid.
    await switchWallet(1, "Winner");
    await page.goto(`${BASE}/agents/${agentId}`, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /List for sale/ }).click();
    ad = dialog();
    await ad.locator("select").first().selectOption("auction");
    await ad.locator('input[placeholder="0.00"]').fill("0.75");
    await ad.getByRole("button", { name: /Continue to signing/ }).click();
    await confirmTxModal();
    const cancelAuction = await waitFor(async () => {
      const r = await context.request.get(`${BASE}/api/marketplace/listings?seller=${ACCOUNT_1}&status=active`);
      const j = await r.json();
      return (j.listings ?? []).find((l) => l.agentId === agentId && l.type === "auction" && l.auctionId) || null;
    }, "second auction listing for cancellation", 30000, 500);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /Cancel listing/ }).click();
    await confirmTxModal();
    const cancelled = await waitFor(async () => {
      const r = await context.request.get(`${BASE}/api/marketplace/listings/${cancelAuction.id}`);
      const j = await r.json();
      return j.listing?.status === "cancelled" ? j.listing : null;
    }, "auction cancellation persisted", 30000, 500);
    results.auctionCancel = { ok: true, listingId: cancelAuction.id, auctionId: cancelAuction.auctionId, status: cancelled.status };
    log("auction cancelled", cancelAuction.id);

    results.consoleErrors = consoleErrors;
    results.pageErrors = pageErrors;
    console.log(JSON.stringify({ ok: true, results }, null, 2));
    if (pageErrors.length > 0) throw new Error(`Page errors: ${pageErrors.join(" | ")}`);
  } catch (e) {
    failed = true;
    console.error("E2E FAILED:", e instanceof Error ? e.stack : e);
    try {
      const pages = browser?.contexts()?.[0]?.pages() ?? [];
      if (pages[0]) {
        await pages[0].screenshot({ path: path.join(os.tmpdir(), "e2e-failure.png"), fullPage: true });
        console.error("screenshot:", path.join(os.tmpdir(), "e2e-failure.png"), "url:", pages[0].url());
        console.error("body text:", (await pages[0].locator("body").innerText()).slice(0, 2500));
      }
    } catch { /* ignore */ }
    if (serverLog.length) console.error("--- server log tail ---\n" + serverLog.join("").slice(-4000));
  } finally {
    try { await browser?.close(); } catch { /* ignore */ }
    try { app.kill(); } catch { /* ignore */ }
    try { anvil.kill(); } catch { /* ignore */ }
    await new Promise((r) => { try { stub.close(r); stub.closeAllConnections?.(); } catch { r(undefined); } });
    if (!failed) {
      try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch { /* ignore */ }
    } else {
      console.error("dataDir kept for debugging:", dataDir);
    }
  }
  process.exit(failed ? 1 : 0);
}

main();
