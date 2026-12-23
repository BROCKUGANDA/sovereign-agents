/**
 * Next.js instrumentation: runs once per server process before requests.
 *  - Registers OpenTelemetry (@vercel/otel) and exports spans to the configured
 *    OTLP/HTTP collector (defaults to this app's built-in /api/otlp receiver)
 *  - Loads state from PostgreSQL
 *  - Ensures the smart contract suite is deployed and bootstrapped
 *  - Starts the on-chain event indexer
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  try {
    const { registerOTel } = await import("@vercel/otel");
    if (!process.env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT && !process.env.OTEL_EXPORTER_OTLP_ENDPOINT) {
      // Built-in collector: ship spans to this process's /api/otlp/v1/traces.
      const port = process.env.PORT || "3000";
      process.env.OTEL_EXPORTER_OTLP_ENDPOINT = `http://127.0.0.1:${port}/api/otlp`;
    }
    process.env.OTEL_EXPORTER_OTLP_PROTOCOL ??= "http/json";
    process.env.OTEL_SERVICE_NAME ??= "sovereign-agents";
    registerOTel({
      serviceName: process.env.OTEL_SERVICE_NAME,
      instrumentationConfig: {
        // Never trace the telemetry export calls themselves.
        fetch: { ignoreUrls: [/\/api\/otlp/] },
      },
    });
  } catch {
    /* telemetry is optional */
  }

  try {
    const { bootSovereign } = await import("@/lib/chain/init");
    const result = await bootSovereign();
    if (process.env.NODE_ENV !== "test") {
      console.log(
        `[sovereign] boot — db=${result.dbSource} — chain=${result.chain?.deployed ? "deployed" : "not-deployed"}${
          result.chain?.error ? ` (${result.chain.error})` : ""
        }${result.bootstrap ? ` — bootstrap minted=${result.bootstrap.minted} orders=${result.bootstrap.orders}` : ""}${
          result.multichain && result.multichain.length
            ? ` — multichain=${result.multichain.map((m) => `${m.key}:${m.status}`).join(",")}`
            : ""
        }`
      );
    }
  } catch (e) {
    console.error("[sovereign] boot failed:", e instanceof Error ? e.message : e);
  }
}
