/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_EDITION?: string
  readonly VITE_LIVEKIT_URL?: string
  readonly VITE_LIVEKIT_USE_PROXY?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
