#!/usr/bin/env bash
set -euo pipefail

# One-command deploy to the Vultr server (native: nginx + systemd, no Docker):
#   1. push local commits
#   2. build the frontend locally
#   3. on the server: git pull, update backend deps, restart backend (infra/deploy-vultr.sh)
#   4. rsync the built frontend into the nginx web root
#
# Config (env vars, or a gitignored .deploy.env next to this script):
#   DEPLOY_HOST      required, SSH target, e.g. root@203.0.113.5 or an alias from ~/.ssh/config
#   DEPLOY_REPO_DIR  optional, repo path on the server (default /opt/learntogether)
#   DEPLOY_WEB_ROOT  optional, nginx root on the server (default /var/www/benkyo.online);
#                    the SSH user must be able to write to it
#   DEPLOY_BRANCH    optional, branch the server tracks (default main)
#   DEPLOY_BUILD     optional, frontend build script: build:lite (default) or build:full

cd "$(dirname "$0")"

if [ -f .deploy.env ]; then
  # shellcheck disable=SC1091
  . ./.deploy.env
fi

DEPLOY_HOST="${DEPLOY_HOST:-}"
DEPLOY_REPO_DIR="${DEPLOY_REPO_DIR:-/opt/learntogether}"
DEPLOY_WEB_ROOT="${DEPLOY_WEB_ROOT:-/var/www/benkyo.online}"
DEPLOY_BRANCH="${DEPLOY_BRANCH:-main}"
DEPLOY_BUILD="${DEPLOY_BUILD:-build:lite}"

if [ -z "$DEPLOY_HOST" ]; then
  echo "DEPLOY_HOST is not set. Export it or create .deploy.env, e.g.:" >&2
  echo "  echo 'DEPLOY_HOST=root@203.0.113.5' > .deploy.env" >&2
  exit 1
fi

branch="$(git rev-parse --abbrev-ref HEAD)"
if [ "$branch" != "$DEPLOY_BRANCH" ]; then
  echo "On branch '$branch' but the server deploys '$DEPLOY_BRANCH'. Switch branches or set DEPLOY_BRANCH." >&2
  exit 1
fi

if [ -n "$(git status --porcelain)" ]; then
  echo "Working tree has uncommitted changes; commit them first (the server only sees pushed commits):" >&2
  git status --short >&2
  exit 1
fi

echo "==> [1/4] Pushing $branch"
git push origin "$branch"

echo "==> [2/4] Building frontend ($DEPLOY_BUILD)"
(
  cd frontend
  npm ci
  npm run "$DEPLOY_BUILD"
)

echo "==> [3/4] Updating backend on $DEPLOY_HOST"
ssh "$DEPLOY_HOST" "REPO_DIR='$DEPLOY_REPO_DIR' bash '$DEPLOY_REPO_DIR/infra/deploy-vultr.sh'"

echo "==> [4/4] Syncing frontend to $DEPLOY_HOST:$DEPLOY_WEB_ROOT"
rsync -az --delete frontend/dist/ "$DEPLOY_HOST:$DEPLOY_WEB_ROOT/"

echo "✅ Deployed"
