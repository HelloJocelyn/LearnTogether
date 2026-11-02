Stop all local LearnTogether services (LiveKit, backend, frontend).

Steps:
1. If a background `./start-local.sh` task from this session is still running, stop it with TaskStop. Its trap stops uvicorn, vite, and runs `compose down` for LiveKit.
2. Wait a couple of seconds, then check whether anything is still listening: `lsof -ti :8000 :5173` and `docker compose -f docker-compose-local.yml ps` (or `podman compose` if that is the runtime in use).
3. If leftovers remain (e.g. the script was started outside this session), stop them: `kill` the PIDs on ports 8000 and 5173, then run `docker compose -f docker-compose-local.yml down` from the repo root.
4. Re-check the ports and report which services are stopped.
