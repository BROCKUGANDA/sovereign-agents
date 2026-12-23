/**
 * Next.js instrumentation: runs once per server process before requests.
 *  - Registers OpenTelemetry (@vercel/otel)
 *  - Loads state from PostgreSQL
 *  - Ensures the smart contract suite is deployed and bootstrapped
 *  - Starts the on-chain event indexer
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  try {
    const { registerOTel } = await import("@vercel/otel");
    registerOTel({ serviceName: process.env.OTEL_SERVICE_NAME || "sovereign-agents" });
  } catch {
    /* telemetry is optional */
  }

  try {
    const { bootSovereign } = await import("@/lib/chain/init");
    const result = await bootSovereign();
    if (process.env.NODE_ENV !== "test") {
      console.log(
        `[sovereign] boot · db=${result.dbSource} · chain=${result.chain?.deployed ? "deployed" : "not-deployed"}${
          result.chain?.error ? ` (${result.chain.error})` : ""
        }${result.bootstrap ? ` · bootstrap minted=${result.bootstrap.minted} orders=${result.bootstrap.orders}` : ""}${
          result.multichain && result.multichain.length
            ? ` · multichain=${result.multichain.map((m) => `${m.key}:${m.status}`).join(",")}`
            : ""
        }`
      );
    }
  } catch (e) {
    console.error("[sovereign] boot failed:", e instanceof Error ? e.message : e);
  }
}
