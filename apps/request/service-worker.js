// MOC Request service worker. The build copies this file to /sw.js and fills in
// BUILD_ID and PRECACHE_ASSETS (scripts/vite-service-worker.ts).
//
// - Navigations: network first, so a new deployment is picked up, falling back to
//   the cached app shell offline or when the network takes too long. Every route
//   is the same single-page shell.
// - Hashed /assets/<name>: cache first. A name changes whenever its content does.
// - Other same-origin files (icons, illustrations): cached copy first, refreshed
//   in the background.
// - /tg (the Telegram Mini App) is left to the browser too: it has its own headers,
//   and Telegram must be able to frame it.
// - /api/* and anything cross-origin is left to the browser, never cached.
//
// The cache name carries the build, and activation removes every earlier build's
// cache. A new worker waits for open tabs to close before it takes over, so a page
// that is still open keeps the chunks it was built against.

const BUILD_ID = '__BUILD_ID__'
const PRECACHE_ASSETS = /* @precache */ []
const CACHE_PREFIX = 'moc-request-'
const CACHE_NAME = `${CACHE_PREFIX}${BUILD_ID}`
const SHELL_URL = '/'
const SHELL_FILES = [SHELL_URL, '/theme-init.js', '/manifest.webmanifest', '/favicon.svg', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/apple-touch-icon.png']
const MINI_APP = /^\/tg(?:\/|$)/
const HASHED_ASSET = /^\/assets\/[^/]+$/
const NAVIGATION_TIMEOUT_MS = 4000

self.addEventListener('install', (event) => {
  const requests = [new Request(SHELL_URL, { cache: 'reload' }), ...SHELL_FILES.slice(1), ...PRECACHE_ASSETS]
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(requests)))
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys()
    await Promise.all(names.filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME).map((name) => caches.delete(name)))
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/') || MINI_APP.test(url.pathname)) return

  if (request.mode === 'navigate') event.respondWith(respondToNavigation(request))
  else if (HASHED_ASSET.test(url.pathname)) event.respondWith(respondFromCacheFirst(request))
  else event.respondWith(respondFromCacheThenRefresh(event, request))
})

async function respondToNavigation(request) {
  const cache = await caches.open(CACHE_NAME)
  try {
    const response = await fetch(request, { signal: AbortSignal.timeout(NAVIGATION_TIMEOUT_MS) })
    if (response.ok && response.type === 'basic') await cache.put(SHELL_URL, response.clone())
    return response
  } catch {
    return (await cache.match(SHELL_URL)) ?? Response.error()
  }
}

async function respondFromCacheFirst(request) {
  const cache = await caches.open(CACHE_NAME)
  const cached = await cache.match(request)
  if (cached) return cached
  const response = await fetch(request)
  if (response.ok) await cache.put(request, response.clone())
  return response
}

async function respondFromCacheThenRefresh(event, request) {
  const cache = await caches.open(CACHE_NAME)
  const cached = await cache.match(request)
  const refresh = fetch(request)
    .then(async (response) => {
      if (response.ok) await cache.put(request, response.clone())
      return response
    })
    .catch(() => undefined)
  if (cached) {
    event.waitUntil(refresh)
    return cached
  }
  return (await refresh) ?? Response.error()
}
