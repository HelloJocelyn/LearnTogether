#!/usr/bin/env bash
set -euo pipefail

# Runs ON the Vultr server (called by ../deploy.sh over SSH). Native deploy, no Docker:
# pull latest code, update the backend venv, restart the systemd service.
# The frontend is built locally and synced by deploy.sh, so the server needs no Node.
#
# Overridable via env: REPO_DIR, SERVICE

REPO_DIR="${REPO_DIR:-/opt/learntogether}"
SERVICE="${SERVICE:-learntogether-backend}"
BACKEND_DIR="$REPO_DIR/backend"

echo "==> [1/4] Pulling latest code"
cd "$REPO_DIR"
git pull --ff-only

echo "==> [2/4] Updating backend dependencies"
cd "$BACKEND_DIR"
if [ ! -x .venv/bin/pip ]; then
  python3 -m venv .venv
fi
.venv/bin/pip install -q -r requirements.txt

echo "==> [3/4] Restarting $SERVICE"
sudo systemctl restart "$SERVICE"
sleep 3

echo "==> [4/4] Checking backend and nginx"
FAILED=0
if systemctl is-active --quiet "$SERVICE"; then
  echo "  ✓ $SERVICE is running"
else
  echo "  ✗ $SERVICE is not running; see: journalctl -u $SERVICE -n 50"
  FAILED=1
fi

if curl -sf -o /dev/null --max-time 5 http://127.0.0.1:8000/api/health; then
  echo "  ✓ backend /api/health OK"
else
  echo "  ✗ backend /api/health did not respond"
  FAILED=1
fi

if sudo nginx -t 2>/dev/null; then
  sudo systemctl reload nginx
  echo "  ✓ nginx config valid, reloaded"
else
  echo "  ✗ nginx config invalid; run: sudo nginx -t"
  FAILED=1
fi

if [ "$FAILED" -ne 0 ]; then
  echo "⚠️  Some checks failed (see ✗ above)"
  exit 1
fi
echo "✅ Backend deployed"
