#!/usr/bin/env bash
# Backs up the LearnHarness data folder to your private GitHub repo.
#
#   lh-sync ensure    set up (or repair) the link to the repo if needed
#   lh-sync restore   first-time setup: connect the data folder to the repo
#                     and pull down anything already in it
#   lh-sync now       commit and push right away
#   lh-sync loop      push every SYNC_MINUTES (default 10), plus once on stop
#
# Git's own files live in /gitdir, which the app container cannot see, so a
# compromised package in the app cannot plant git hooks or config that would
# run here (where the token is).
set -euo pipefail

: "${GITHUB_USER:?set GITHUB_USER in .env}"
: "${GITHUB_TOKEN:?set GITHUB_TOKEN in .env}"
DATA_REPO="${DATA_REPO:-learnharness-data}"
BRANCH="${DATA_BRANCH:-main}"
REMOTE="${DATA_REMOTE:-https://github.com/${GITHUB_USER}/${DATA_REPO}.git}"
export GIT_DIR="${GIT_DIR:-/gitdir/data.git}"
export GIT_WORK_TREE="${GIT_WORK_TREE:-/work/data}"

git config --global user.name  "${GIT_NAME:-$GITHUB_USER}"
git config --global user.email "${GIT_EMAIL:-${GITHUB_USER}@users.noreply.github.com}"
git config --global core.hooksPath /dev/null
# The token is read from the environment at push time, never written to disk.
git config --global credential.helper \
  '!f() { echo username=x-access-token; echo "password=${GITHUB_TOKEN}"; }; f'

write_gitignore() {
  [ -f "$GIT_WORK_TREE/.gitignore" ] && return
  cat > "$GIT_WORK_TREE/.gitignore" <<'EOF'
# Raw debug captures can hold private provider traffic: keep them local.
debug/
# Temp files from in-progress writes.
*.tmp
*.tmp-*
# Never commit credentials, even if one lands here by mistake.
auth.json
*credentials.json*
.env
.env.*
EOF
}

# Folders that must stay out of the backup. Added to an existing .gitignore too,
# because write_gitignore only creates the file when there is none.
IGNORED_PATHS=(
  "core-plugin-data/*/cache/"      # can be rebuilt
  "core-plugin-data/*/local/"      # original imports and very large files
  "core-plugin-data/*/protected/"  # homework solutions and hidden tests
  "dictation/models/"              # about 670 MB, over GitHub's file size limit
)

add_ignored_paths() {
  local file="$GIT_WORK_TREE/.gitignore" path missing=()
  for path in "${IGNORED_PATHS[@]}"; do
    grep -qxF -- "$path" "$file" || missing+=("$path")
  done
  [ "${#missing[@]}" -gt 0 ] || return 0
  # The leading newline also covers a file that doesn't end in one.
  { printf '\n# Large, rebuildable or private plugin files: kept on this machine only.\n'
    printf '%s\n' "${missing[@]}"; } >> "$file"
}

restore() {
  if [ ! -d "$GIT_DIR" ]; then
    # GitHub only accepts SHA-1 repositories; newer git may default to SHA-256.
    git init -q -b "$BRANCH" --object-format=sha1
    git remote add origin "$REMOTE"
  fi
  git fetch -q origin || { echo "[sync] Could not reach $REMOTE (check the repo name and token)."; return 1; }
  if git rev-parse -q --verify "origin/$BRANCH" >/dev/null; then
    git checkout -q -f -B "$BRANCH" "origin/$BRANCH"
    echo "[sync] Restored your learning data from $REMOTE"
  else
    echo "[sync] $REMOTE is empty (or $BRANCH does not exist yet); starting fresh."
  fi
  write_gitignore
  sync_now
}

# Make sure the local history exists and is in a format GitHub accepts.
ensure() {
  if [ -d "$GIT_DIR" ] && [ "$(git rev-parse --show-object-format 2>/dev/null)" != sha1 ]; then
    echo "[sync] Local history uses a format GitHub rejects; recreating it (your files are untouched)."
    rm -rf "$GIT_DIR"
  fi
  [ -d "$GIT_DIR" ] || restore
}

sync_now() {
  [ -d "$GIT_DIR" ] || { echo "[sync] Run 'lh-sync restore' first."; return 1; }
  write_gitignore
  add_ignored_paths
  git add -A
  if git diff --cached --quiet; then
    echo "[sync] $(date -u +%FT%TZ) nothing new"
  else
    git commit -q -m "Learning sync $(date -u +%FT%TZ)"
    echo "[sync] $(date -u +%FT%TZ) committed"
  fi
  if git rev-parse -q --verify HEAD >/dev/null; then
    local err
    if err=$(git push -q origin "$BRANCH" 2>&1); then
      echo "[sync] pushed to $REMOTE"
    else
      printf '%s\n' "$err" >&2
      case "$err" in
        *"hash algorithm"*)
          echo "[sync] HINT: your GitHub repo and this backup use different hash formats." >&2
          echo "[sync] GitHub now lets you create SHA-256 repos; this backup uses SHA-1." >&2
          echo "[sync] Fix: recreate $DATA_REPO on GitHub as SHA-1 (see README, 'Troubleshooting')." >&2 ;;
      esac
      return 1
    fi
  fi
}

loop() {
  ensure
  trap 'echo "[sync] stopping, final sync"; sync_now || true; exit 0' TERM INT
  while true; do
    sync_now || echo "[sync] push failed; will retry next round"
    sleep "$(( ${SYNC_MINUTES:-10} * 60 ))" &
    wait $!
  done
}

case "${1:-now}" in
  restore) restore ;;
  ensure)  ensure ;;
  now)     sync_now ;;
  loop)    loop ;;
  *) echo "usage: lh-sync restore|now|loop"; exit 2 ;;
esac
