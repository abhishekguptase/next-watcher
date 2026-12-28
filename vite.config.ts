import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'Next Watcher', short_name: 'Next Watcher', description: 'Everything you watch and read, in one library.',
        theme_color: '#2457d6', background_color: '#2457d6', display: 'standalone',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        navigateFallbackDenylist: [/\.apk$/],
        // The usual font is there offline from the start; the others are kept once chosen.
        globPatterns: ['**/*.{js,css,html}', '**/inter-latin*.woff2', 'icon.svg'],
        runtimeCaching: [{ urlPattern: /\.woff2$/, handler: 'CacheFirst', options: { cacheName: 'fonts', expiration: { maxEntries: 20 } } }, {
          urlPattern: /^https:\/\/(image\.tmdb\.org|static\.tvmaze\.com|s4\.anilist\.co)\//,
          handler: 'CacheFirst',
          options: {
            cacheName: 'posters-2', cacheableResponse: { statuses: [200] },
            expiration: { maxEntries: 400, maxAgeSeconds: 60 * 86400, purgeOnQuotaError: true },
          },
        }],
      },
    }),
  ],
  test: { projects: [
    { extends: true, test: { name: 'web', include: ['tests/**/*.test.ts'] } },
    // The shared library code again, on the mobile app's storage.
    { extends: true, test: { name: 'mobile', include: ['tests/sync.test.ts', 'tests/library.test.ts'] },
      resolve: { alias: [{ find: /^(\.\.\/src\/lib|\.|\.\.)\/db$/, replacement: fileURLToPath(new URL('tests/mobile-db.ts', import.meta.url)) }] } },
  ] },
})
