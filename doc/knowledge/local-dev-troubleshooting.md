# Local Dev Troubleshooting

## Backend fails to start (ModuleNotFoundError: livekit)

**Symptom:** All API calls return 502. Vite logs show `ECONNREFUSED` on port 8000. Running uvicorn manually shows `ModuleNotFoundError: No module named 'livekit'`.

**Cause:** The backend venv exists but `livekit-api` (and its dependencies) were not installed in it. `start-local.sh` calls `.venv/bin/uvicorn` so it uses the venv, but the venv was incomplete.

**Fix:**
```bash
cd backend
.venv/bin/pip install -r requirements.txt
```

---

## Meeting room: "could not establish pc connection"

**Symptom:** Joining a meeting room shows "could not establish pc connection". No error on the backend. Signaling (WebSocket) succeeds but WebRTC media never connects.

**Cause:** LiveKit runs in Docker and advertises its container-internal IP (e.g. `172.17.0.x`) as the ICE candidate address. On macOS, Docker containers are not directly reachable from the host at their internal IP, so the browser's UDP media packets never arrive.

**Fix:** Add `--node-ip 127.0.0.1` to the LiveKit command in `docker-compose-local.yml`:

```yaml
command: --dev --bind 0.0.0.0 --node-ip 127.0.0.1
```

This makes LiveKit advertise `127.0.0.1:7882` in ICE candidates. Docker's port mapping (`7882:7882/udp`) then routes traffic correctly into the container.

Restart `./start-local.sh` after making this change.