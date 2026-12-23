#!/usr/bin/env bash
# Production start script for Render (or any Linux host).
#
# When CHAIN_MODE=devnet (default) it launches a local Anvil node on
# 127.0.0.1:8545 (the real EVM chain the contracts are deployed to),
# waits for RPC readiness, then starts Next.js.
#
# Anvil is expected at ./bin/anvil (downloaded during the build step, see
# scripts/download-anvil.sh). Chain state is persisted to PostgreSQL by the
# app (src/lib/chain/anvil-state.ts) and restored on boot.
set -u

APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$APP_DIR" || exit 1

CHAIN_MODE="${CHAIN_MODE:-devnet}"
ANVIL_PORT="${ANVIL_PORT:-8545}"
ANVIL_HOST="${ANVIL_HOST:-127.0.0.1}"
ANVIL_BIN="${ANVIL_BIN:-$APP_DIR/bin/anvil}"

if [ "$CHAIN_MODE" = "devnet" ]; then
  if [ ! -x "$ANVIL_BIN" ]; then
    echo "[start-prod] anvil binary not found at $ANVIL_BIN — downloading..."
    bash "$APP_DIR/scripts/download-anvil.sh" || true
  fi
  if [ -x "$ANVIL_BIN" ]; then
    if ! curl -s -m 2 -X POST -H 'Content-Type: application/json' \
      --data '{"jsonrpc":"2.0","id":1,"method":"eth_chainId","params":[]}' \
      "http://$ANVIL_HOST:$ANVIL_PORT" > /dev/null 2>&1; then
      echo "[start-prod] starting anvil on $ANVIL_HOST:$ANVIL_PORT (chain id ${CHAIN_ID:-31337})"
      "$ANVIL_BIN" --host "$ANVIL_HOST" --port "$ANVIL_PORT" --chain-id "${CHAIN_ID:-31337}" \
        --no-request-size-limit --silent > /tmp/anvil.log 2>&1 &
      ANVIL_PID=$!
      for i in $(seq 1 40); do
        if curl -s -m 2 -X POST -H 'Content-Type: application/json' \
          --data '{"jsonrpc":"2.0","id":1,"method":"eth_chainId","params":[]}' \
          "http://$ANVIL_HOST:$ANVIL_PORT" > /dev/null 2>&1; then
          echo "[start-prod] anvil ready after $i attempts"
          break
        fi
        sleep 0.5
      done
      # Forward termination signals so anvil shuts down with the web service.
      trap 'kill $ANVIL_PID 2>/dev/null' EXIT TERM INT
    else
      echo "[start-prod] anvil already running on $ANVIL_HOST:$ANVIL_PORT"
    fi
  else
    echo "[start-prod] ERROR: no anvil binary and CHAIN_MODE=devnet" >&2
  fi
fi

export RPC_URL="${RPC_URL:-http://$ANVIL_HOST:$ANVIL_PORT}"
export NEXT_PUBLIC_CHAIN_ID="${NEXT_PUBLIC_CHAIN_ID:-31337}"

echo "[start-prod] starting next on port ${PORT:-3000}"
node node_modules/next/dist/bin/next start -p "${PORT:-3000}" &
NEXT_PID=$!
trap 'kill $NEXT_PID 2>/dev/null; [ -n "${ANVIL_PID:-}" ] && kill $ANVIL_PID 2>/dev/null' EXIT TERM INT
wait $NEXT_PID
