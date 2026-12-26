// Only cache this museum's published files. Other Pages projects may share the origin.
const home = self.registration.scope
const cacheName = 'prompt-museum:' + home
const cover = home + 'covers.webp'

async function load(request, key) {
  const response = await fetch(request)
  const type = key === home ? 'text/html' : 'image/webp'
  if (response.status === 200 && !response.redirected &&
      response.headers.get('Content-Type')?.startsWith(type)) {
    // Wait for the whole file, so a stalled download can also fall back to the saved copy.
    const cache = await caches.open(cacheName).catch(() => null)
    if (cache) await cache.put(key, response.clone()).catch(() => {})
  }
  return response
}

self.addEventListener('install', event => {
  // Reuse the browser's first page load. The illustration stays on demand.
  event.waitUntil(load(new Request(home, { cache: 'force-cache' }), home)
    .catch(() => {}).then(() => self.skipWaiting()))
})

self.addEventListener('activate', event => event.waitUntil(self.clients.claim()))

self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET' || request.headers.has('Range')) return
  const url = new URL(request.url)
  url.hash = ''
  const isPage = request.mode === 'navigate' && (url.href === home || url.href === home + 'index.html')
  if (!isPage && url.href !== cover) return

  const key = isPage ? home : cover
  const fresh = load(request, key)
  // When the saved page wins the race, finish the update for the next visit.
  event.waitUntil(fresh.catch(() => {}))
  event.respondWith((async () => {
    const saved = await caches.match(key, { cacheName }).catch(() => null)
    if (!saved) return fresh
    return Promise.race([
      fresh.then(response => response.ok ? response : saved, () => saved),
      new Promise(resolve => setTimeout(() => resolve(saved), 2000)),
    ])
  })())
})
