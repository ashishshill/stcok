// Minimal service worker so the app is installable (PWA). Network first; nothing sensitive is cached.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', e => { if (e.request.method === 'GET' && !e.request.url.includes('/api/')) e.respondWith(fetch(e.request).catch(() => caches.match(e.request))) })
