# LearnTogether — Product Overview

LearnTogether is a lightweight web app for a study group. Members scan a QR code, check in for the day's session, join a shared video meeting, and see how consistently the group shows up. Organizers manage the roster, attendance history, and the rules that decide what counts as an on-time check-in.

The UI is available in **English, Chinese, and Japanese**, and is installable as a **Progressive Web App** (manifest + service worker).

## Editions

| Edition | Description |
|---------|-------------|
| **Lite** (default) | Everything in this document except where marked *Full only*. |
| **Full** | Lite plus Learning Goals. Login and notifications are planned. |

Editions are separate builds: the frontend is built with `VITE_EDITION=lite|full` and the backend runs with `APP_EDITION=lite|full`. Full-only APIs return `403` on a Lite server.

## Core Features

### 1. QR-based join
- The Home page shows a QR code pointing to `/join`.
- The Join page is a minimal flow: enter a nickname, check in, and (if the check-in counts as real) go straight into the meeting.

### 2. Check-in with time windows
- One check-in per member per local calendar day. Repeat attempts return the earliest record.
- Each check-in is classified by the current local time:

| Status | Meaning | Counts as attendance |
|--------|---------|----------------------|
| `normal` | Within the on-time window | Yes |
| `late` | After the on-time window, before the late cutoff | Yes |
| `leave` | Member explicitly requested leave | No |
| `outside` | Outside all configured windows | No |

- Window boundaries (`normal_start < normal_end < late_end`) and the timezone (`CHECKIN_TZ`, e.g. `Asia/Tokyo`) are configurable. Different configs exist for local and production environments.
- **Scheduled leave:** a member can file leave for a date range in advance.

### 3. In-app video meetings
- Built on **LiveKit** (SFU): each participant uploads one stream and the server forwards it to the others, so meetings scale better than peer-to-peer.
- One room per day (`daily-YYYY-MM-DD`). The first person to join becomes the host.
- Entry is offered after a real check-in, from Home or the Join page.
- **Zoom fallback:** optionally show a manual Zoom join (meeting ID, passcode, link) configured in Settings or environment variables.

### 4. Member roster
- Add members with a three-part name: `nickname role goal`.
- Names are unique among active members.
- Removing a member is a soft delete (they are deactivated, history is kept).
- Home includes a member picker and in-place registration.

### 5. Statistics
- Weekly, monthly, and yearly views of attendance as a matrix of members × days.
- Organizers can correct an individual cell (set a member's status for a day).
- A configurable **weekly no-check-in threshold** highlights members who missed too many days in a week.
- Yearly view includes badge counts per month.

### 6. Achievement badges
- Award a titled badge to a member with an earned date and an optional certificate image.
- Browse badges by date range, view or replace the certificate, and delete badges.

### 7. Attendance import
- Bring in attendance recorded elsewhere via **CSV upload** or **image upload (OCR)**.
- Imported lines (`attended`, `not_attended`, `unknown`) land in a draft that can be edited row by row before confirming.
- Note: OCR is currently a **mock** that uses filename heuristics, not real image recognition. CSV import is real.

### 8. Daily hero image
- When an OpenAI API key is configured, the app generates one themed image with short copy per local day and shows it on Home.
- Without a key, Home shows a static fallback image.
- The key can be set in Settings.

### 9. Settings
- Check-in window (start, end, late cutoff), saved to the server's config file.
- Zoom join hints.
- Daily hero OpenAI key.
- Statistics options (weekly no-check-in threshold).

### 10. Learning goals (*Full only*)
- Track personal goals with a name, optional total and completed units, optional start date and deadline.
- Progress is derived from units when a total is set.
- A **behind-schedule** flag appears when completed units are below what a linear plan would require by today.
- In-app banner and browser notification remind users of goals that are behind schedule, rechecked on focus and every six hours.

## Pages

| Route | Purpose |
|-------|---------|
| `/` | Home: check-in, member picker, QR, daily hero, join meeting, recent check-ins |
| `/join` | QR landing page: quick check-in and meeting entry |
| `/meeting` | In-app video meeting |
| `/statistics` | Attendance matrix and analytics |
| `/members` | Roster and badges |
| `/settings` | Configuration |
| `/attendance/import` | CSV / image attendance import |
| `/learning-goals` | Learning goals (Full only) |

## Deployment

- **Local dev:** `./start-local.sh` (or `/start` in Claude Code) runs LiveKit in a container plus the backend (port 8000) and frontend (port 5173) on the host.
- **Docker:** `docker compose up --build` runs LiveKit, backend, and an Nginx-served frontend that proxies `/api` and `/livekit`.
- **Data:** SQLite, stored on a named volume under Docker.

## Current Limitations

- Attendance image OCR is mocked.
- Meeting host and room state are held in memory and reset when the backend restarts.
- No user login yet: members are identified by nickname.
- Notifications beyond the in-browser goal reminder are not implemented.
