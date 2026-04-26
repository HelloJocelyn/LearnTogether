import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'

import { joinMeeting, meetingWebSocketUrl } from '../api'
import { createMeshMeetingSession } from '../webrtc/meetingMesh'
import { useI18n } from '../i18n'
import { randomId } from '../utils/randomId'

type MeetingLocationState = {
  clientId?: string
  room_id?: string
  is_host?: boolean
  ice_servers?: RTCIceServer[]
  displayName?: string
}

type LegacyNavigator = Navigator & {
  getUserMedia?: (
    constraints: MediaStreamConstraints,
    success: (stream: MediaStream) => void,
    failure: (error: unknown) => void,
  ) => void
  webkitGetUserMedia?: (
    constraints: MediaStreamConstraints,
    success: (stream: MediaStream) => void,
    failure: (error: unknown) => void,
  ) => void
}

async function getUserMediaCompat(constraints: MediaStreamConstraints): Promise<MediaStream> {
  if (navigator.mediaDevices?.getUserMedia) {
    return navigator.mediaDevices.getUserMedia(constraints)
  }
  const n = navigator as LegacyNavigator
  const legacy = n.getUserMedia ?? n.webkitGetUserMedia
  if (!legacy) {
    throw new Error(
      'Camera/microphone API is unavailable on this browser. On iPhone, open the HTTPS site in Safari and allow camera + microphone permissions.',
    )
  }
  return new Promise<MediaStream>((resolve, reject) => {
    legacy.call(n, constraints, resolve, reject)
  })
}

export default function WebRTCMeeting() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const location = useLocation()
  const state = (location.state ?? null) as MeetingLocationState | null

  const [clientId] = useState(() => state?.clientId ?? randomId())
  const displayName = useMemo(() => {
    const q = new URLSearchParams(location.search).get('displayName')?.trim()
    return (state?.displayName ?? q ?? '').trim()
  }, [location.search, state?.displayName])

  const localVideoRef = useRef<HTMLVideoElement | null>(null)
  const remoteWrapRef = useRef<HTMLDivElement | null>(null)
  const localStreamRef = useRef<MediaStream | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [mediaWarning, setMediaWarning] = useState<string | null>(null)
  const [logLines, setLogLines] = useState<string[]>([])
  const [isHost, setIsHost] = useState(false)
  const [isMuted, setIsMuted] = useState(false)
  const [blurLocal, setBlurLocal] = useState(false)
  const [hasLocalStream, setHasLocalStream] = useState(false)
  const [status, setStatus] = useState<'idle' | 'connecting' | 'live' | 'ended'>('idle')

  const remoteTilesRef = useRef(
    new Map<string, { wrap: HTMLDivElement; video: HTMLVideoElement; label: HTMLDivElement }>(),
  )
  const peerNamesRef = useRef(new Map<string, string>())

  useEffect(() => {
    let mesh: { close: () => void } | null = null
    let stream: MediaStream | null = null
    let cancelled = false

    async function run() {
      setError(null)
      setMediaWarning(null)
      setIsMuted(false)
      setHasLocalStream(false)
      setStatus('connecting')
      try {
        let roomId = state?.room_id
        let iceServers = state?.ice_servers
        let host = state?.is_host ?? false
        if (!roomId || !iceServers) {
          const j = await joinMeeting(clientId, displayName || undefined)
          if (cancelled) return
          roomId = j.room_id
          iceServers = j.ice_servers
          host = j.is_host
        }
        if (cancelled) return
        setIsHost(Boolean(host))

        try {
          stream = await getUserMediaCompat({ video: true, audio: true })
          if (cancelled) {
            for (const tr of stream.getTracks()) tr.stop()
            return
          }
          localStreamRef.current = stream
          setHasLocalStream(true)
          if (localVideoRef.current) {
            localVideoRef.current.srcObject = stream
            await localVideoRef.current.play().catch(() => {})
          }
        } catch (captureErr: unknown) {
          stream = null
          const msg =
            captureErr instanceof Error
              ? captureErr.message
              : 'Camera/microphone unavailable. Joined in receive-only mode.'
          setMediaWarning(msg)
          if (localVideoRef.current) {
            localVideoRef.current.srcObject = null
          }
          setHasLocalStream(false)
        }

        const wsUrl = meetingWebSocketUrl(roomId, clientId)
        mesh = createMeshMeetingSession(wsUrl, clientId, iceServers, stream, {
          onRemoteStream: (peerId, remoteStream) => {
            if (cancelled) return
            const wrap = remoteWrapRef.current
            if (!wrap) return
            let tile = remoteTilesRef.current.get(peerId)
            if (!tile) {
              const tileWrap = document.createElement('div')
              tileWrap.className = 'meetingRemoteTile'
              const vid = document.createElement('video')
              vid.autoplay = true
              vid.playsInline = true
              vid.className = 'meetingRemoteVideo'
              vid.dataset.peer = peerId
              const label = document.createElement('div')
              label.className = 'meetingTileTopLabel'
              label.textContent = peerNamesRef.current.get(peerId) || peerId
              const topbar = document.createElement('div')
              topbar.className = 'meetingTileTopbar'
              topbar.appendChild(label)
              tileWrap.appendChild(topbar)
              tileWrap.appendChild(vid)
              wrap.appendChild(tileWrap)
              tile = { wrap: tileWrap, video: vid, label }
              remoteTilesRef.current.set(peerId, tile)
            }
            tile.video.srcObject = remoteStream
          },
          onRemoteGone: (peerId) => {
            const tile = remoteTilesRef.current.get(peerId)
            if (tile) {
              tile.wrap.remove()
              remoteTilesRef.current.delete(peerId)
            }
          },
          onPeerName: (peerId, name) => {
            peerNamesRef.current.set(peerId, name)
            const tile = remoteTilesRef.current.get(peerId)
            if (tile) {
              tile.label.textContent = name
            }
          },
          onLog: (msg) => {
            if (!cancelled) setLogLines((prev) => [...prev.slice(-40), msg])
          },
        })
        if (cancelled) {
          mesh.close()
          mesh = null
          return
        }
        setStatus('live')
      } catch (e: unknown) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : String(e))
          setStatus('ended')
        }
      }
    }

    void run()
    return () => {
      cancelled = true
      mesh?.close()
      for (const tile of remoteTilesRef.current.values()) {
        tile.wrap.remove()
      }
      remoteTilesRef.current.clear()
      if (stream) {
        for (const tr of stream.getTracks()) tr.stop()
      }
      localStreamRef.current = null
      setHasLocalStream(false)
      if (localVideoRef.current) localVideoRef.current.srcObject = null
    }
  }, [clientId, displayName, state?.ice_servers, state?.is_host, state?.room_id])

  function toggleMute() {
    const s = localStreamRef.current
    if (!s) return
    const next = !isMuted
    for (const tr of s.getAudioTracks()) tr.enabled = !next
    setIsMuted(next)
  }

  return (
    <div className="page">
      <header className="header">
        <div className="titleRow">
          <h1 className="title">{t('meeting.title')}</h1>
        </div>
        <div className="muted">
          <Link to="/">{t('common.back')}</Link>
        </div>
      </header>

      <main className="main meetingMain">
        {isHost ? <p className="muted meetingHostBanner">{t('meeting.hostBanner')}</p> : null}
        {error ? <p className="error">{error}</p> : null}
        {mediaWarning ? <p className="muted">{mediaWarning}</p> : null}
        {status === 'connecting' ? <p className="muted">{t('meeting.connecting')}</p> : null}

        <div className="meetingVideoLayout">
          <div className="meetingLocalWrap">
            <div className="meetingTileTopbar">
              <div className="meetingTileTopLabel">
                {displayName ? `${displayName} (${t('meeting.you')})` : t('meeting.you')}
              </div>
              <div className="meetingTileTopActions">
                <button
                  type="button"
                  className={`secondary meetingControlBtn${isMuted ? ' isActive' : ''}`}
                  onClick={toggleMute}
                  disabled={!hasLocalStream}
                >
                  {isMuted ? t('meeting.unmute') : t('meeting.mute')}
                </button>
                <button
                  type="button"
                  className={`secondary meetingControlBtn${blurLocal ? ' isActive' : ''}`}
                  onClick={() => setBlurLocal((b) => !b)}
                  disabled={!hasLocalStream}
                >
                  {blurLocal ? t('meeting.blurOff') : t('meeting.blurOn')}
                </button>
              </div>
            </div>
            <video
              ref={localVideoRef}
              className={`meetingLocalVideo${blurLocal ? ' meetingLocalVideoBlur' : ''}`}
              muted
              playsInline
              autoPlay
            />
          </div>
          <div ref={remoteWrapRef} className="meetingRemoteGrid" />
        </div>

        <p className="muted meetingHint">{t('meeting.meshHint')}</p>

        <button type="button" className="secondary meetingLeaveBtn" onClick={() => navigate('/')}>
          {t('meeting.leave')}
        </button>

        {logLines.length > 0 ? (
          <details className="meetingLog" style={{ marginTop: 16 }}>
            <summary className="muted">{t('meeting.debugLog')}</summary>
            <pre className="meetingLogPre">{logLines.join('\n')}</pre>
          </details>
        ) : null}
      </main>
    </div>
  )
}
