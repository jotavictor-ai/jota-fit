import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { SW_NAVIGATE_DENYLIST } from './src/lib/pwa-routes.js'

// `npm run test:rules` roda dentro do emulador, que exporta FIRESTORE_EMULATOR_HOST.
const onEmulator = Boolean(process.env.FIRESTORE_EMULATOR_HOST)

const BLACK = '#0c0c0e'

// Versão no Perfil: a do package.json, o commit e o dia do build (para saber se o deploy novo chegou no aparelho).
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))
function gitShort() {
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  } catch {
    return ''
  }
}

export default defineConfig({
  define: {
    'import.meta.env.VITE_APP_VERSION': JSON.stringify(pkg.version),
    'import.meta.env.VITE_APP_BUILD': JSON.stringify(gitShort()),
    'import.meta.env.VITE_APP_BUILT_AT': JSON.stringify(new Date().toLocaleDateString('en-CA', { timeZone: 'America/Fortaleza' })),
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'Jota Fit',
        short_name: 'Jota Fit',
        description: 'Treino, calistenia, dieta e evolução num app só.',
        lang: 'pt-BR',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        theme_color: BLACK,
        background_color: BLACK,
        icons: [
          { src: '/icons/pwa-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Hoje', url: '/' },
          { name: 'Treino', url: '/treino' },
          { name: 'Skills', url: '/skills' },
        ],
      },
      workbox: {
        // A primeira aba também usa o precache assim que o SW termina de instalar.
        clientsClaim: true,
        // Catálogo de exercícios no precache: a biblioteca abre sem internet.
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}', 'catalog/*.json'],
        globIgnores: ['media/**', 'calistenia/**'],
        runtimeCaching: [{
          urlPattern: ({ sameOrigin, url }) => sameOrigin && /^\/media\/skills\/[\w-]+\.(?:jpe?g|webp|png)$/i.test(url.pathname),
          handler: 'CacheFirst',
          options: {
            cacheName: 'jotafit-skill-posters',
            cacheableResponse: { statuses: [200] },
            expiration: { maxEntries: 26, maxAgeSeconds: 30 * 24 * 60 * 60 },
          },
        }],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        navigateFallback: '/index.html',
        // /__/auth/handler e /__/auth/iframe: login do Google no próprio domínio. Nunca servir o app ali
        // (conferido no build por scripts/check-build.mjs).
        navigateFallbackDenylist: SW_NAVIGATE_DENYLIST,
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      // A distribuição moderna do mesmo leitor evita baixar os auxiliares de ES5 no precache.
      '@zxing/browser': '@zxing/browser/es2015/index.js',
      '@zxing/library': '@zxing/library/es2015/index.js',
    },
  },
  build: {
    // O gate de JS percorre os imports estáticos do mesmo build servido ao usuário.
    manifest: true,
    // Firestore sozinho passa de 500 kB; em chunk próprio ele fica em cache entre deploys do app.
    chunkSizeWarningLimit: 800,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'firebase', test: /node_modules[\\/](@firebase|firebase)[\\/]/ },
            { name: 'react', test: /node_modules[\\/](react|react-dom|react-router|scheduler|@tanstack[\\/](react-query|query-core))[\\/]/ },
          ],
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.js', 'tests/**/*.test.js'],
    exclude: onEmulator ? ['node_modules/**'] : ['node_modules/**', 'tests/rules/**', 'tests/migration/**'],
    // Os arquivos de regras e da migração dividem o mesmo emulador: um de cada vez.
    fileParallelism: !onEmulator,
    testTimeout: onEmulator ? 20_000 : 5_000,
    hookTimeout: onEmulator ? 30_000 : 10_000,
  },
})
