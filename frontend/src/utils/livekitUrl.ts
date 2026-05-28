/**
 * URL the browser uses to reach LiveKit signaling.
 * In dev (and Docker nginx builds with VITE_LIVEKIT_USE_PROXY), use same-origin /livekit
 * so HTTPS tunnels, LAN hostnames, and mixed-content rules work.
 */
export function resolveLivekitConnectUrl(urlFromApi: string): string {
  const override = (import.meta.env.VITE_LIVEKIT_URL as string | undefined)?.trim()
  if (override) return override

  const useProxy =
    import.meta.env.DEV || import.meta.env.VITE_LIVEKIT_USE_PROXY === 'true'
  if (useProxy) {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    return `${proto}//${window.location.host}/livekit`
  }

  return urlFromApi
}
