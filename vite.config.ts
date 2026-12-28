import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import type { Connect } from 'vite'
import { defineConfig } from 'vitest/config'
import { VitePWA } from 'vite-plugin-pwa'

/** The front page is index.html; every address inside the app is answered by app.html, as vercel.json has it on the web. */
const inside: Connect.NextHandleFunction = (req, _res, next) => {
  const path = req.url!.split('?')[0]
  if (path !== '/' && !/[.@]/.test(path) && req.headers.accept?.includes('text/html')) req.url = '/app.html'
  next()
}

export default defineConfig({
  build: { rollupOptions: { input: ['index.html', 'app.html'] } },
  plugins: [
    { name: 'app-addresses', configureServer: s => { s.middlewares.use(inside) }, configurePreviewServer: s => { s.middlewares.use(inside) } },
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'Next Watcher', short_name: 'Next Watcher', description: 'Everything you watch and read, in one library.',
        id: '/', start_url: '/home',
        theme_color: '#2457d6', background_color: '#2457d6', display: 'standalone',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        navigateFallback: '/app.html',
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
