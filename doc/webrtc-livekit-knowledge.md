# WebRTC & LiveKit knowledge

Notes on real-time video concepts used in LearnTogether (in-app meetings via LiveKit SFU).

## SFU — Selective Forwarding Unit

An **SFU** is a server that sits in the middle of a group call. Each participant uploads **one** audio/video stream to the server; the server **selectively forwards** streams to other participants.

```
Alice ──upload──► SFU ──forward──► Bob, Carol
Bob   ──upload──► SFU ──forward──► Alice, Carol
Carol ──upload──► SFU ──forward──► Alice, Bob
```

| Model | How it works | Trade-off |
|-------|----------------|-----------|
| **Mesh (P2P)** | Every participant connects directly to every other participant | Upload/download grows quickly (N people → each sends N−1 streams) |
| **SFU** | Everyone sends one stream to the server; server forwards to others | Server does more work; clients stay lightweight |
| **MCU** | Server mixes all streams into one combined video | Heavy server CPU; less layout flexibility |

LearnTogether uses **LiveKit as an SFU** (`frontend/src/webrtc/livekitMeeting.ts`, `backend/app/meeting_live.py`). Legacy mesh code in `frontend/src/webrtc/meetingMesh.ts` is not used.

---

## Codec

A **codec** **co**mpresses and **dec**ompresses audio or video so it can be sent over the network.

Raw video is very large; codecs shrink it to a practical bitrate. The receiver decodes packets back into playable media.

| Type | Common examples | Role |
|------|-----------------|------|
| Video | VP8, VP9, H.264, AV1 | Compress video frames |
| Audio | Opus | Compress microphone audio |

Typical path:

```
Camera/mic → encode (codec) → network packets → decode (codec) → screen/speakers
```

Codecs are designed to tolerate **some packet loss**: a missing piece may cause a slightly blurry frame or a short audio glitch rather than a full freeze. That pairs well with UDP (see below).

---

## Jitter buffer

**Jitter** is uneven packet arrival time — bursts and gaps on the network.

A **jitter buffer** is a small queue on the **receiver** that:

1. Holds incoming packets briefly
2. Reorders them if needed
3. Plays audio/video at a **steady** rate

```
Network:       [pkt1] .... [pkt2][pkt3] ........ [pkt4]
                    ↓
Jitter buffer:  smooth timing
                    ↓
Playback:       continuous stream
```

| Buffer size | Effect |
|-------------|--------|
| Too small | Stutter, gaps, choppy audio |
| Too large | Smooth playback, but **higher latency** |

Live calls tune the buffer for low latency while still absorbing normal network jitter.

---

## ICE — Interactive Connectivity Establishment

**ICE** is how two endpoints (browser and LiveKit) **discover a working network path** for media.

Many devices sit behind NAT, Wi‑Fi, VPN, or firewalls. ICE tries several candidate paths and picks one that works.

Rough flow:

1. **Gather candidates** — possible addresses (local IP, public IP via STUN, relay via TURN)
2. **Exchange candidates** — over signaling (WebSocket to LiveKit on port **7880**)
3. **Connectivity checks** — test candidate pairs
4. **Send media** — over the winning UDP path (or TCP fallback)

In LearnTogether local dev:

- Signaling: `ws://localhost:7880` (Vite proxies `/livekit` → `7880`)
- Media: UDP **7882** in `--dev` mode (see [Local vs production ports](#local-vs-production-ports))

---

## Why LiveKit uses UDP

LiveKit carries **real-time** audio/video (WebRTC). Media typically runs over **UDP**, not TCP.

| | UDP | TCP |
|---|-----|-----|
| Delivery | No guaranteed order or retransmission | Retransmits lost packets |
| Latency | Lower | Higher when packets drop |
| Best for | Live media where timeliness beats perfect delivery | File transfer, web pages, APIs |

For video calls, a lost frame is often useless by the time TCP would re-send it. WebRTC media uses **RTP/RTCP** over UDP.

LiveKit also exposes **TCP 7881** as a fallback when UDP is blocked. Signaling stays on **TCP/WebSocket 7880**.

---

## Local vs production ports

| Setup | UDP ports | Why |
|-------|-----------|-----|
| **Local `--dev`** (`docker-compose-local.yml`) | Single port **7882** | Dev mode uses UDP mux; enough for localhost and few participants |
| **Production** (`docker-compose.yml` + `livekit.yaml`) | Range e.g. **50000–50100** | More concurrent WebRTC flows; ICE may bind multiple ports |

The old local compose mapping of `50000–50100` was copied from production patterns. That range often conflicts with OS ephemeral ports and apps such as Microsoft Teams (e.g. **:50085**). Local dev should use **7882** with `--dev`.

---

## To learn next

Topics worth reading after the basics above.

### STUN and TURN

Both help ICE find usable paths when direct UDP is hard (NAT, strict firewalls).

| | STUN | TURN |
|---|------|------|
| **Purpose** | Discover your **public** IP/port (“what address do others see?”) | **Relay** traffic when direct peer↔server UDP fails |
| **Role in ICE** | Supplies **server-reflexive** candidates | Supplies **relay** candidates |
| **Cost / ops** | Lightweight; public STUN servers exist (browsers use them by default) | Heavier; you run a TURN server and pay bandwidth |
| **When needed** | Almost always for NAT traversal | Corporate networks, symmetric NAT, UDP blocked |

Typical ICE candidate types:

- **Host** — local interface address
- **Server reflexive (srflx)** — public address learned via STUN
- **Relay (relay)** — address on a TURN server

Local `--dev` on one machine often works **without TURN**. Production on the public internet usually needs TURN configured for reliable connectivity.

**Suggested reading:** LiveKit docs on [deploying behind NAT](https://docs.livekit.io/home/self-hosting/ports-firewall/) and TURN setup.

### Why simulcast needs more ports

**Simulcast** means the sender publishes the **same video at multiple quality layers** (e.g. high / medium / low resolution) at the same time. The SFU picks the best layer per subscriber based on bandwidth and CPU.

Why that increases port pressure in production:

| Factor | Effect |
|--------|--------|
| **Multiple layers per participant** | More parallel RTP streams per publisher |
| **Many subscribers** | SFU forwards many downstream flows |
| **ICE per flow** | Each connection path may use ports from the configured **RTC port range** |
| **No UDP mux** | Production configs often use `port_range_start` / `port_range_end` instead of a single mux port |

LiveKit’s sample config uses a wide range (e.g. 50000–60000). Guidance: range size should be at least on the order of **vCPU count** when not using a single `udp_port` mux.

**Alternative:** `udp_port` (or a small mux range) sends all UDP through one port — simpler firewall and Docker mapping, common in `--dev`, less typical at large production scale.

**Suggested reading:** WebRTC simulcast overview; LiveKit `config-sample.yaml` `rtc` section (`port_range_start`, `port_range_end`, `udp_port`).

---

## Quick reference (LearnTogether)

| Piece | In this project |
|-------|-----------------|
| SFU | LiveKit (`livekit/livekit-server`) |
| Client SDK | `livekit-client` in `frontend/src/webrtc/livekitMeeting.ts` |
| Join token API | `POST /api/meetings/join` in `backend/app/meeting_live.py` |
| Local start script | `start-local.sh` (Docker or Podman) |
| Local compose | `docker-compose-local.yml` |
