const CACHE = 'byggvir-v1'

self.addEventListener('install', () => self.skipWaiting())

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  )
})

const keep = async (request, response) => {
  if (response.ok && response.type === 'basic') {
    const cache = await caches.open(CACHE)
    await cache.put(request, response.clone())
  }

  return response
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/app') || url.pathname === '/mcp') return

  if (url.pathname.startsWith('/upload')) return

  if (url.pathname.startsWith('/img/') || url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(request).then((hit) => hit ?? fetch(request).then((response) => keep(request, response))),
    )

    return
  }

  if (url.pathname === '/' && url.search !== '') {
    if (request.mode === 'navigate') {
      event.respondWith(fetch(request).catch(async () => (await caches.match('/')) ?? Response.error()))
    }

    return
  }

  event.respondWith(
    fetch(request)
      .then((response) => keep(request, response))
      .catch(async () => (await caches.match(request)) ?? (await caches.match('/')) ?? Response.error()),
  )
})
