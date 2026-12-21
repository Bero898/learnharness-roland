# LearnHarness sandbox image.
# The app's own code is NOT copied in here: the "app" container clones your
# fork at first start, so nothing from the repo ever runs on your computer.
ARG NODE_VERSION=26
FROM node:${NODE_VERSION}-bookworm

# The full bookworm image already has git, curl, python3, make and g++.
# Chromium: the app test-runs every interactive demo it builds in a headless
# browser and refuses to deliver a demo when none is found. Installed here (not
# with "docker exec") so it survives rebuilds.
RUN apt-get update \
 && apt-get install -y --no-install-recommends chromium fonts-noto-color-emoji \
 && rm -rf /var/lib/apt/lists/*

# HOME is a saved volume, so anything installed under it (e.g. Claude Code in
# ~/.local/bin) survives "docker compose up --force-recreate".
ENV HOME=/home/node \
    NPM_CONFIG_PREFIX=/home/node/.npm-global \
    PATH=/home/node/.local/bin:/home/node/.npm-global/bin:$PATH \
    CHROME_PATH=/usr/bin/chromium \
    ELECTRON_SKIP_BINARY_DOWNLOAD=1 \
    NEXT_TELEMETRY_DISABLED=1

COPY --chmod=755 app-entrypoint.sh  /usr/local/bin/app-entrypoint
COPY --chmod=755 app-update.sh      /usr/local/bin/update-app
COPY --chmod=755 sync.sh            /usr/local/bin/lh-sync

# Mount points owned by the unprivileged "node" user, so new named volumes
# start out writable by it.
# USER node below means "docker compose exec" runs as node, never as root,
# so nothing ends up root-owned.
RUN mkdir -p /work/code /work/data /work/secrets /gitdir \
 && chown -R node:node /work /gitdir /home/node

USER node
WORKDIR /work
