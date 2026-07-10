#!/usr/bin/env bash
set -eo pipefail

# ==== Config (adjust paths if your layout changes) ====
BACKEND_DIR="./backend"
FRONTEND_DIR="./frontend"
COMPOSE_FILE="./docker-compose-local.yml"

BACKEND_PID=""
FRONTEND_PID=""

detect_container_runtime() {
  local runtime

  if [ -n "${CONTAINER_RUNTIME:-}" ]; then
    case "$CONTAINER_RUNTIME" in
      docker|podman) runtime="$CONTAINER_RUNTIME" ;;
      *)
        echo "Invalid CONTAINER_RUNTIME=$CONTAINER_RUNTIME (use docker or podman)" >&2
        exit 1
        ;;
    esac
    if ! command -v "$runtime" >/dev/null 2>&1; then
      echo "CONTAINER_RUNTIME=$runtime but '$runtime' was not found in PATH" >&2
      exit 1
    fi
    if ! "$runtime" compose version >/dev/null 2>&1; then
      echo "'$runtime compose' is not available" >&2
      exit 1
    fi
    echo "$runtime"
    return
  fi

  if command -v docker >/dev/null 2>&1 && docker compose version >/dev/null 2>&1; then
    echo docker
    return
  fi
  if command -v podman >/dev/null 2>&1 && podman compose version >/dev/null 2>&1; then
    echo podman
    return
  fi

  echo "Neither 'docker compose' nor 'podman compose' is available." >&2
  echo "Install Docker or Podman, or set CONTAINER_RUNTIME=docker|podman" >&2
  exit 1
}

CONTAINER_RUNTIME="$(detect_container_runtime)"
compose() {
  "$CONTAINER_RUNTIME" compose "$@"
}

cleanup() {
  echo ""
  echo "==> Stopping local services..."
  [ -n "$BACKEND_PID" ] && kill "$BACKEND_PID" 2>/dev/null || true
  [ -n "$FRONTEND_PID" ] && kill "$FRONTEND_PID" 2>/dev/null || true
  echo "==> Stopping LiveKit container..."
  compose -f "$COMPOSE_FILE" down
  echo "==> All stopped"
}
trap cleanup EXIT INT TERM

echo "==> Using container runtime: $CONTAINER_RUNTIME"
echo "==> [1/4] Starting LiveKit ($CONTAINER_RUNTIME, --dev single-node mode)"
compose -f "$COMPOSE_FILE" up -d

echo "==> [2/4] Waiting for LiveKit..."
for i in $(seq 1 15); do
  if curl -sf -o /dev/null "http://127.0.0.1:7880"; then
    echo "  ✓ LiveKit ready (ws://localhost:7880, devkey/secret)"
    break
  fi
  if [ "$i" -eq 15 ]; then
    echo "  ✗ LiveKit did not start within 15s; check: $CONTAINER_RUNTIME compose -f $COMPOSE_FILE logs -f"
    exit 1
  fi
  sleep 1
done

echo "==> [3/4] Starting backend (uvicorn --reload)"
(
  cd "$BACKEND_DIR"
  .venv/bin/uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
) &
BACKEND_PID=$!

echo "==> [4/4] Starting frontend (npm run dev)"
(
  cd "$FRONTEND_DIR"
  npm run dev
) &
FRONTEND_PID=$!

echo ""
echo "✅ All services started. Press Ctrl+C to stop everything (including LiveKit)."
echo "   - Backend:  http://localhost:8000"
echo "   - Frontend: http://localhost:5173"
echo "   - LiveKit:  ws://localhost:7880 (devkey / secret)"
echo ""

wait
