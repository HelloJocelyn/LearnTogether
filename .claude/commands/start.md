Start all local LearnTogether services (LiveKit, backend, frontend) using `start-local.sh`.

Steps:
1. Check that `backend/.venv/bin/uvicorn` and `frontend/node_modules` exist. If not, tell the user what is missing (see README "Local dev") and stop.
2. Run `./start-local.sh` from the repo root with the Bash tool using `run_in_background: true` (it blocks until Ctrl+C).
3. Wait a few seconds, then read the background output to confirm LiveKit, backend (http://localhost:8000) and frontend (http://localhost:5173) came up. Report any errors.
4. Tell the user the URLs, and that stopping the background task (TaskStop) shuts everything down, including the LiveKit container.
