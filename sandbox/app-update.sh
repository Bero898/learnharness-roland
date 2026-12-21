#!/usr/bin/env bash
# Pulls the latest code from your fork and reinstalls dependencies.
# Run on your computer:  docker compose exec app update-app && docker compose restart app
# (First press "Sync fork" on your fork's GitHub page to bring in upstream changes.)
set -euo pipefail
cd /work/code
git pull --ff-only origin "$(git rev-parse --abbrev-ref HEAD)"
npm ci
npm run plugins:setup
echo "[app] Updated. Now run: docker compose restart app"
