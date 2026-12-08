import { fileURLToPath } from 'node:url'

// Cloudflare Workers Builds sets WORKERS_CI; `npm run build:cf` passes the preset explicitly.
const cf = !!process.env.WORKERS_CI || /cloudflare/.test(process.env.NITRO_PRESET || '') || process.argv.some(a => /cloudflare/.test(a))

export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  ssr: false, // local single-page app, API served by Nitro
  devtools: { enabled: false },
  telemetry: false,
  css: ['~/assets/main.css'],
  app: {
    head: {
      title: 'Velora Steps BD',
      meta: [{ name: 'viewport', content: 'width=device-width, initial-scale=1' }, { name: 'theme-color', content: '#1f2937' }],
      link: [{ rel: 'manifest', href: '/manifest.webmanifest' }, { rel: 'icon', href: '/icon.svg' }]
    }
  },
  nitro: {
    experimental: { openAPI: false },
    ...(cf
      ? {
          // The whole app runs inside one SQLite-backed Durable Object (sync SQL API, one shop = one instance).
          preset: 'cloudflare-durable',
          alias: { 'node:sqlite': fileURLToPath(new URL('./server/utils/sqlite-stub.ts', import.meta.url)) },
          cloudflare: {
            deployConfig: true,
            nodeCompat: true,
            wrangler: {
              name: 'stcok',
              durable_objects: { bindings: [{ name: '$DurableObject', class_name: '$DurableObject' }] },
              migrations: [{ tag: 'v1', new_sqlite_classes: ['$DurableObject'] }]
            }
          }
        }
      : { externals: { external: ['node:sqlite'] } })
  }
})
