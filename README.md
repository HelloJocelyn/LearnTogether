# LearnTogether Monorepo (Vite + FastAPI + SQLite)

Personal workstation development on `codex/personal-workstation` is covered in
the [product design](doc/workstation-product-design.md) and
[technical architecture and local setup](doc/workstation-technical-architecture.md).
Use the [project portfolio](doc/workstation-projects.md) to track all four repositories.
The original shared study room release is tagged `v1.0.0`; its setup follows below.

Monorepo with:

- `frontend/`: Vite + React (TypeScript), built and served by Nginx
- `backend/`: FastAPI + SQLite (SQLAlchemy), served by Uvicorn
- `docker-compose.yml`: run everything with Docker

## Product editions (lite vs full)

This project is split into **two publishable editions**. The intended model is **two builds, two deploys**: separate artifacts (and typically separate images or hosts) per edition, not one install that toggles features at runtime.

### LearnTogether Lite (current)

**Lite is the edition this repository implements today.** It includes everything currently documented and shipped here, for example:

- Check-ins, check-in window configuration, session classification (normal / late / leave / outside)
- Home (QR to `/join`, in-app **LiveKit SFU** meeting flow, optional Zoom manual join, daily hero image when configured, encourage copy)
- Members and badges
- Statistics
- Settings (check-in window, Zoom, optional daily hero API key, statistics options)
- Attendance import
- Progressive Web App (manifest + service worker) as configured in the frontend
- Deploy paths in this README (Docker, EC2 scripts)

### LearnTogether Full

**Full** builds add features on top of Lite. Implemented so far:

- **Learning goals** (`/learning-goals`): goal name, progress (derived from units when a positive total is set), optional **total / complete units**, optional **start date** and **deadline**, and a **behind-schedule** flag when “today” (in `CHECKIN_TZ`) would require more completed units on a linear plan than you have recorded (`GET/POST/PATCH/DELETE /api/learning-goals`). The backend requires `APP_EDITION=full`; the UI must be a **full** build (`VITE_EDITION=full`).

Still planned for Full:

- User **login** and authenticated sessions
- **Notifications** (e.g. push or email)
- Other full-only features as designed

#### How to build and run Full

- **Frontend** (from `frontend/`): `npm run build:full` or `npm run dev:full`. Files `frontend/.env.full`, `frontend/.env.lite`, `frontend/.env.development`, and `frontend/.env.lan` set `VITE_EDITION`. The default **`npm run build`** and Docker frontend build use **Lite** (`build:lite`).
- **Backend:** set `APP_EDITION=full` (see `backend/.env.example`). Learning goal APIs return **403** when the server is Lite.
- **Docker:** Compose uses `APP_EDITION` (default `lite`) and `BUILD_MODE` for the frontend image (default `lite`). Example full stack:

  ```bash
  APP_EDITION=full BUILD_MODE=full docker compose up --build
  ```

## Quickstart (Docker)

```bash
docker compose up --build
```

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:8000`
- API health: `http://localhost:8000/api/health`
- LiveKit SFU (in-app meetings): WebSocket on `localhost:7880` (proxied at `/livekit` when using the frontend container or Vite dev)

The frontend proxies `/api` to the backend via Nginx, so the UI calls the backend using a relative `/api/...` URL (no CORS setup needed).

## Deploy on one EC2 instance (without Docker)

This repo includes a native deployment script for running frontend + backend on the same EC2 host:

```bash
bash deploy-ec2.sh
```

What it does:

- Installs required packages (`python3`, `pip`, `node`, `npm`, `nginx`, `git`)
- Creates `.env.ec2` on first run (default `CHECKIN_TZ=Asia/Tokyo`)
- Pulls latest `main`
- Creates backend virtualenv and installs Python dependencies
- Runs SQLite schema migration via [`scripts/db-migrate.sh`](scripts/db-migrate.sh) (backs up `backend/app.db` first)
- Builds frontend static files
- Configures `systemd` backend service and Nginx reverse proxy (`/api` -> backend)

To run the same migration on another machine (or locally), use `bash scripts/db-migrate.sh` from the repo root after `backend/.venv` exists; see comments in that file for `APP_ENV` / `CHECKIN_CONFIG_FILE` overrides.

After deploy:

- Website: `http://<EC2_PUBLIC_IP>:80`
- API health: `http://<EC2_PUBLIC_IP>:80/api/health`

Notes:

- Open inbound security-group rules for the frontend port (default TCP 80)
- Backend is bound to `127.0.0.1:8000` and is proxied by Nginx at `/api`
- Amazon Linux is supported explicitly; script installs Node.js 20+ automatically

### Update after code changes (EC2)

After the first deployment, use this one-command update script:

```bash
bash update-ec2.sh
```

It will pull latest code, refresh backend dependencies, run `scripts/db-migrate.sh`, rebuild frontend, and restart services.

## QR join + in-app meeting

- Home page shows a QR code that points to `/join`
- `/join` asks for a nickname, saves it via `POST /api/checkins`, then opens the in-app meeting at `/meeting`
- After a real check-in (`normal` or `late`), Home and Join call `POST /api/meetings/join` and navigate to `/meeting` with a LiveKit room token
- **Optional Zoom**: Settings and `ZoomManualJoin` still support external Zoom (meeting ID / passcode / join URL via env or check-in window config). Zoom uses Zoom’s own infrastructure; it is separate from the in-app SFU path

### In-app meetings (LiveKit SFU)

Built-in video meetings use an **SFU (Selective Forwarding Unit)** via [LiveKit](https://livekit.io/), not peer-to-peer mesh WebRTC.

| Piece | Role |
|-------|------|
| **LiveKit server** | SFU media server (`livekit/livekit-server` in Docker). Each participant uploads one audio/video stream; the server selectively forwards streams to other participants. |
| **Backend** (`backend/app/meeting_live.py`) | Issues JWT access tokens and tracks daily room metadata (`daily-{YYYY-MM-DD}` in `CHECKIN_TZ`). First joiner of the day is marked `is_host`. |
| **Frontend** (`frontend/src/webrtc/livekitMeeting.ts`, `/meeting`) | Connects with `livekit-client` to the SFU using `livekit_url` + `token` from the join API. |

**Why SFU (not mesh)?** In a mesh topology each client connects to every other client (N×(N−1) links). An SFU scales better: each client sends one upstream to the server and receives downstreams from the server.

**Not used:** `frontend/src/webrtc/meetingMesh.ts` is legacy mesh/signaling code and is not wired into the app.

**Docker:** `docker compose up --build` starts LiveKit alongside backend and frontend. Nginx proxies `/livekit/` to the LiveKit container (see `frontend/nginx.conf`).

**Local dev without full Docker stack:** start only LiveKit while backend/frontend run on the host (see [Local dev](#local-dev-without-docker) below).

## Check-in time window (real check-ins)

Backend classifies each check-in into:
- `normal`: between `normal_start` and `normal_end` (start inclusive, end exclusive)
- `late`: between `normal_end` and `late_end` (inclusive)
- `leave`: explicit leave application from UI
- `outside`: outside configured windows

`normal` and `late` are treated as real check-ins.

- **This project default**: timezone `Asia/Tokyo`, normal `04:30`-`05:30`, late until `08:00`
- **Override timezone**: set `CHECKIN_TZ` (IANA name), e.g. `Asia/Tokyo`, `America/Los_Angeles`
- **Environment-based defaults**:
  - local: `backend/config/checkin_window.local.json` (near 24h)
  - production: `backend/config/checkin_window.production.json` (`04:30` - `08:00`)
- **Window config file (explicit override)**: set `CHECKIN_CONFIG_FILE` to point to a JSON file
  - `normal_start` (format `HH:MM`, 24-hour)
  - `normal_end` (format `HH:MM`, 24-hour)
  - `late_end` (format `HH:MM`, 24-hour)
- **Environment selector**: set `APP_ENV` to `local` or `production` (default: `local`)

### Daily hero image (OpenAI, optional)

If `OPENAI_API_KEY` is set, the backend generates one calm study-themed wide illustration per calendar day (using `CHECKIN_TZ`), caches the PNG under `backend/data/daily_hero/`, and the Home page shows it instead of the cat. Without the key, the cat image remains.

Optional: `OPENAI_IMAGE_MODEL` (e.g. `gpt-image-1` or `dall-e-3`), `OPENAI_CHAT_MODEL` (default `gpt-4o-mini`), `DAILY_HERO_DIR` (override storage path).

Example:

```bash
export CHECKIN_TZ=Asia/Tokyo
export APP_ENV=local
export CHECKIN_CONFIG_FILE=./config/checkin_window.local.json
```

`backend/config/checkin_window.local.json`:

```json
{
  "normal_start": "00:10",
  "normal_end": "05:30",
  "late_end": "23:30"
}
```

Configure optional Zoom manual join (frontend build-time or server check-in window config):

```bash
cd frontend
echo 'VITE_ZOOM_MEETING_URL=https://zoom.us/j/your_meeting_id' > .env.local
```

In-app SFU meetings do **not** use this URL; they require LiveKit env vars (below).

## Local dev (without Docker)

### Backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # optional; edit .env for OPENAI_API_KEY, CHECKIN_TZ, etc.
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

The backend loads environment variables from `backend/.env` (see `backend/.env.example`). `backend/.env` is gitignored.

**In-app meetings (LiveKit SFU)** need a running LiveKit server and these variables in `backend/.env` (included in `.env.example` for local dev):

| Variable | Local dev value |
|----------|-----------------|
| `LIVEKIT_API_KEY` | `devkey` |
| `LIVEKIT_API_SECRET` | `secret` |
| `LIVEKIT_PUBLIC_URL` | `ws://localhost:7880` |

From the repo root, start only LiveKit while you run the backend/frontend on the host:

```bash
docker compose up livekit -d
```

Restart `uvicorn` after changing `.env`.

The LiveKit container must listen on `0.0.0.0` (see `docker compose` `command: --dev --bind 0.0.0.0`); the default dev bind of `127.0.0.1` breaks Docker port forwarding and shows **Failed to fetch** in the browser.

During `npm run dev`, the Vite server proxies `/livekit` → `localhost:7880`, so the meeting page uses the same host as the UI (works with HTTPS tunnels and `npm run dev:lan`). Optional overrides: `VITE_LIVEKIT_URL` or `VITE_LIVEKIT_USE_PROXY=true` on production builds behind Nginx.

### Frontend

```bash
cd frontend
npm install
npm run dev
```

For **Full** UI (learning goals nav and `/learning-goals`), run `npm run dev:full` and set `APP_EDITION=full` in `backend/.env`.

If you run locally (without the Nginx proxy), set `VITE_API_BASE_URL=http://localhost:8000` to avoid calling the relative `/api`.

#### Progressive Web App (PWA)

The frontend uses [`vite-plugin-pwa`](https://vite-pwa-org.netlify.app/) with a web app manifest (`manifest.webmanifest`), service worker, and PNG icons (`public/pwa-192.png`, `public/pwa-512.png`). In development, `devOptions.enabled` is on so you can test install and offline caching on **desktop Chrome** at `http://localhost:5173` (use the browser’s install / app menu when it appears).

**Commands**

| Command | Use case |
|--------|----------|
| `npm run dev` | Default dev server; good for **localhost** PWA testing. |
| `npm run dev:lan` | `vite --host 0.0.0.0 --mode lan`: listen on all interfaces so you can open **`http://<your-PC-LAN-IP>:5173`** from another device on the same Wi‑Fi (use the PC’s LAN IPv4 from `ipconfig` on Windows; on WSL use the **host** IP, not the `172.x` address inside Linux). |

HTTPS for the Vite dev server is **disabled** for now (plain HTTP only). **PWA install / service workers on a phone** usually need **HTTPS** or **localhost**; over `http://<LAN-IP>` the browser may not treat the page as a secure context, so test PWA install on **desktop** with `npm run dev`, or use **`npm run build`** + **`npm run preview`** behind HTTPS, or your deployed **Nginx** site.

**Production-style check**

```bash
cd frontend
npm run build
npm run preview -- --host 0.0.0.0
```

Then open the printed URL. Deployed sites behind **Nginx with HTTPS** behave like normal PWAs for end users.

