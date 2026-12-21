#!/usr/bin/env bash
# Starts LearnHarness inside the app container.
# First start: clones your (public) fork without any credentials, installs
# dependencies, then serves the app. Later starts skip straight to serving.
set -euo pipefail

CODE=/work/code

if [ ! -d "$CODE/.git" ]; then
  echo "[app] Cloning $FORK_URL ..."
  git clone "$FORK_URL" "$CODE"
  git -C "$CODE" remote add upstream "$UPSTREAM_URL"
fi

cd "$CODE"

if [ ! -d node_modules ] || [ package-lock.json -nt node_modules/.package-lock.json ]; then
  echo "[app] Installing dependencies (first run takes a few minutes) ..."
  npm ci
  npm run plugins:setup
fi

mkdir -p "$LH_DATA_DIR" "$(dirname "$LH_AUTH_FILE")"
[ -f "$LH_AUTH_FILE" ] || { echo '{}' > "$LH_AUTH_FILE"; chmod 600 "$LH_AUTH_FILE"; }

echo "[app] Starting LearnHarness. Open http://localhost:${LH_PORT:-3000} on your computer."
# The later -H flag overrides the script's "-H localhost" so Docker can
# forward the port. compose.yml still only publishes it on 127.0.0.1.
exec npm run dev -- -H 0.0.0.0 --port 3000
