import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const lanDev = mode === 'lan'

  return {
    plugins: [
      react(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['favicon.svg', 'pwa-192.png', 'pwa-512.png'],
        // Keep SW off in dev so localhost does not keep serving stale bundles after code changes.
        // Use `vite preview` after a build to test PWA install / offline.
        devOptions: {
          enabled: false,
        },
        manifest: {
          name: '自习室',
          short_name: '自习室',
          description: '个人学习与生活工作站',
          theme_color: '#f3f5fa',
          background_color: '#f3f5fa',
          display: 'standalone',
          orientation: 'portrait',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/favicon.svg',
              sizes: '64x64',
              type: 'image/svg+xml',
              purpose: 'any',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
          skipWaiting: true,
          clientsClaim: true,
        },
      }),
    ],
    server: {
      host: lanDev ? true : undefined,
      allowedHosts: ['nut-friday-modeling-fair.trycloudflare.com'],
      proxy: {
        ...(!lanDev && {
          '/api/workstation': {
            target: 'http://127.0.0.1:8001',
            changeOrigin: true,
          },
        }),
        '/api': {
          target: 'http://localhost:8000',
          changeOrigin: true,
          ws: true,
        },
        '/livekit': {
          target: 'http://127.0.0.1:7880',
          changeOrigin: true,
          ws: true,
          rewrite: (path) => path.replace(/^\/livekit/, ''),
        },
      },
    },
  }
})
