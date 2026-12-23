#!/usr/bin/env bash
# Downloads the Anvil binary from the Foundry GitHub release (devnet chain node).
# Pinned version: Foundry v1.8.5 (same version used for local development).
set -euo pipefail

APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
BIN_DIR="${APP_DIR}/bin"
FOUNDRY_VERSION="${FOUNDRY_VERSION:-1.8.5}"
ARCHIVE="foundry_v${FOUNDRY_VERSION}_linux_amd64.tar.gz"
URL="https://github.com/foundry-rs/foundry/releases/download/v${FOUNDRY_VERSION}/${ARCHIVE}"

mkdir -p "$BIN_DIR"
if [ -x "$BIN_DIR/anvil" ]; then
  echo "[download-anvil] anvil already present at $BIN_DIR/anvil"
  exit 0
fi

TMP="$(mktemp -d)"
echo "[download-anvil] downloading $URL"
curl -fsSL --retry 3 --retry-delay 2 -o "$TMP/$ARCHIVE" "$URL"
tar -xzf "$TMP/$ARCHIVE" -C "$TMP" anvil
mv "$TMP/anvil" "$BIN_DIR/anvil"
chmod +x "$BIN_DIR/anvil"
rm -rf "$TMP"
echo "[download-anvil] anvil v${FOUNDRY_VERSION} installed at $BIN_DIR/anvil"
