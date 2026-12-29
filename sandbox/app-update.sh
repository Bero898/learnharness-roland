#!/usr/bin/env bash
# Pulls the latest code from your fork and reinstalls dependencies.
# Run on your computer:  ./lh update
# That stops the app first and runs this in a one-off container. Don't run it with
# "docker compose exec" while the app is running: the two installs collide.
# (First press "Sync fork" on your fork's GitHub page to bring in upstream changes.)
set -euo pipefail
cd /work/code
git pull --ff-only origin "$(git rev-parse --abbrev-ref HEAD)"
npm ci
npm run plugins:setup
echo "[app] Code and packages are up to date."
