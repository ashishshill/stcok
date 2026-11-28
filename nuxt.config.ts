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
    externals: { external: ['node:sqlite'] }
  }
})
