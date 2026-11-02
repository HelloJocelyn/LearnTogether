# Deploying to Vultr

Native setup, no Docker: nginx serves the built frontend and proxies `/api/` to a systemd-managed uvicorn backend on `127.0.0.1:8000`. After the one-time server setup below, every release is `./deploy.sh` from your laptop (or `/deploy` in Claude Code).

## What `deploy.sh` does

1. `git push` (requires a clean working tree on `main`)
2. Builds the frontend locally (`npm run build:lite`, or `build:full` via `DEPLOY_BUILD`)
3. SSH to the server and run `infra/deploy-vultr.sh`: `git pull`, `pip install`, restart the backend, health check, reload nginx
4. `rsync` the built `frontend/dist/` into the nginx web root

The server needs no Node, only Git, Python 3, and nginx.

## One-time local setup

Create `.deploy.env` in the repo root (gitignored):

```bash
DEPLOY_HOST=root@YOUR_VULTR_IP       # or an alias from ~/.ssh/config
# DEPLOY_REPO_DIR=/opt/learntogether
# DEPLOY_WEB_ROOT=/var/www/benkyo.online
# DEPLOY_BUILD=build:full            # default is build:lite
```

You need working SSH key login to the server and `rsync` on both machines.

## One-time server setup

Run on the server (adjust paths if you change `DEPLOY_REPO_DIR`).

1. **Packages and code**

   ```bash
   sudo apt update && sudo apt install -y git python3 python3-venv rsync nginx
   sudo git clone https://github.com/HelloJocelyn/LearnTogether.git /opt/learntogether
   ```

2. **Backend environment**

   ```bash
   cd /opt/learntogether/backend
   python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
   cp .env.example .env && nano .env
   ```

   Set at least `CHECKIN_TZ`, `APP_ENV=production`, and for practice-photo uploads `UPLOAD_API_TOKEN` and `OPENAI_API_KEY` (see `doc/practice-photo-shortcut.md`). If you already have a running instance, copy its `.env` and `app.db` here so existing data carries over (`DATABASE_URL` defaults to `backend/app.db`).

3. **systemd service**

   ```bash
   sudo cp /opt/learntogether/infra/learntogether-backend.service /etc/systemd/system/
   sudo systemctl daemon-reload
   sudo systemctl enable --now learntogether-backend
   curl http://127.0.0.1:8000/api/health
   ```

   If you currently start the backend by hand, stop that process first so port 8000 is free.

4. **nginx**: compare `infra/nginx/bekyou.online` with your live config and merge in the differences:
   - `location /api/` must use `proxy_pass http://127.0.0.1:8000;` with **no trailing slash**
   - `client_max_body_size 20m;` and `proxy_read_timeout 180s;` in `/api/` (photo uploads and AI analysis)
   - `location /` should fall back to `/index.html` for the single-page app

   Then `sudo nginx -t && sudo systemctl reload nginx`.

5. **Passwordless sudo** for the deploy user is needed for `systemctl restart` and `nginx -t`. Logging in as `root` avoids this.

6. **Web root writable by the SSH user**, e.g. `sudo mkdir -p /var/www/benkyo.online` (owned by root is fine when deploying as root).

## In-app meetings

LiveKit is not installed on the server, so `/meeting` will not connect until you run a LiveKit server on `127.0.0.1:7880` (the `/livekit/` nginx block is ready for it) and set `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `LIVEKIT_PUBLIC_URL` in `backend/.env`. The frontend must also be built with `VITE_LIVEKIT_USE_PROXY=true`. Everything else works without it.

## Troubleshooting

| Symptom | Check |
|---------|-------|
| Backend check fails | `journalctl -u learntogether-backend -n 50` |
| `/api/...` returns 404 via the site | nginx `proxy_pass` has a trailing slash |
| Photo upload returns 413 | `client_max_body_size` missing in nginx |
| Page refresh on `/statistics` gives 404 | nginx `try_files` lacks the `/index.html` fallback |
| `git pull` fails on server | Local edits on the server; `git status` in `/opt/learntogether` |
