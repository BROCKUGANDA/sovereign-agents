# Staging environment

Sovereign Agents supports an isolated staging profile that mirrors production
topology: Next.js + a local Anvil devnet, its own PostgreSQL database, its own
Key Value (Redis) instance and its own wallet/session secrets.

## Blueprint

- `render.staging.yaml` (repository root) defines `sovereign-agents-staging` with
  `sovereign-agents-staging-db` and `sovereign-agents-staging-kv`, `STAGING=true`,
  `CHAIN_NAME=Sovereign Staging Devnet`, `autoDeploy: false` and Decentraland
  endpoints pointing at `https://peer-testing.decentraland.org`.
- Production remains `render.yaml` / `sovereign-agents`.

Apply the staging blueprint on Render (the Render dashboard "New > Blueprint" or
the Render CLI):

```bash
render blueprints validate render.staging.yaml
render blueprints apply render.staging.yaml
```

Set the secret env vars on the staging service before the first deploy:
`DEPLOYER_PRIVATE_KEY`, `GENESIS_VOUCHER_PRIVATE_KEY`, `SOVEREIGN_ADMIN_ADDRESS`
and optionally `EVALUATOR_PRIVATE_KEY_PEM`, `PLATFORM_LLM_API_KEY`,
`DECENTRALAND_DEPLOY_API_URL`. The staging service starts with `autoDeploy: false`
so staging releases are promoted explicitly.

## Local staging profile

To run a staging-like local instance against a throwaway data directory:

```bash
cd sovereign-agents
STAGING=true SOVEREIGN_DATA_DIR=.data-staging CHAIN_NAME="Sovereign Staging Devnet" \
  npx next dev -p 3005
```

The hostname in `NEXT_PUBLIC_SITE_URL` is not required for local checks; the
staging smoke script takes the URL as an argument:

```bash
node scripts/staging-smoke.mjs http://127.0.0.1:3005
STAGING_URL=https://sovereign-agents-staging.onrender.com node scripts/staging-smoke.mjs
```

The script verifies `/api/health` (Postgres/Redis), `/api/chain` (V2 identity),
real Decentraland Catalyst reachability via `/api/metaverse/adapters`, bundles,
equipment market, reputation, OTLP collector status and key rendered routes.

## Notes

- Staging and production data are never shared: separate Render Postgres and Key
  Value resources and separate `SOVEREIGN_DATA_DIR` values.
- Decentraland publishing still needs a real `DECENTRALAND_DEPLOY_API_URL` gateway
  and signer with LAND/NAME or third-party authorization; without it, deployment
  responds with an explicit configuration error after confirming Catalyst health.
- Live hosted staging creation is an operator action (billing applies). The
  blueprint and smoke script are committed; production deployment is managed on
  the `sovereign-agents` service.
