/* The service worker: keeps the site's own files in the browser, so that
 * the tools open without a connection once the site has been visited.
 *
 * The build puts two lines in front of this file (vite.config.ts): BUILD,
 * the commit the site is built from, and FILES, every file of that build.
 * A new build is therefore a new worker with a new cache, and the old cache
 * is deleted when the new worker takes over.
 *
 * A page is always asked from the network first, so a new version reaches
 * a visitor with the next page they open; the kept copy is used only when
 * the network gives no answer. The other files carry a hash of their
 * content in their names and never change, so the kept copy is used first.
 *
 * The worker touches nothing but GET requests for this site's own files.
 * Requests to other addresses (the tools marked "Asks a server") pass by
 * untouched. Nothing a visitor enters is ever stored: only FILES are. The
 * worker has a policy of its own (nginx/site.conf) that lets it fetch from
 * this site and from nowhere else. */

/* global BUILD, FILES */

const CACHE = `tools-${BUILD}`
/** Every page is the same file; the app picks what to show from the address. */
const PAGE = '/'
/** How long a page is waited for before the kept copy is shown. */
const PAGE_WAIT_MS = 3000

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      // The page is asked from the server, never from the browser's ordinary
      // cache: an older page there would name files this build does not have.
      .then((cache) => cache.addAll(FILES.map((path) => (path === PAGE ? new Request(path, { cache: 'reload' }) : path))))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (request.mode === 'navigate') event.respondWith(page(request))
  else if (FILES.includes(url.pathname) || url.pathname.startsWith('/assets/')) event.respondWith(file(request))
})

// A notification of the timer (the Clock) that was shown through this
// worker, as a phone's browser requires: a tap closes it and brings the
// tab with the timer to the front.
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(
    self.clients
      .matchAll({ type: 'window' })
      .then((tabs) => tabs.find((tab) => new URL(tab.url).pathname.replace(/\/+$/, '') === '/clock')?.focus()),
  )
})

async function page(request) {
  const fresh = fetch(request)
  const kept = await caches.match(PAGE, { cacheName: CACHE, ignoreVary: true })
  if (!kept) return fresh
  let timer
  const late = new Promise((resolve) => {
    timer = setTimeout(() => resolve(kept), PAGE_WAIT_MS)
  })
  try {
    return await Promise.race([fresh, late])
  } catch {
    return kept
  } finally {
    clearTimeout(timer)
  }
}

async function file(request) {
  // A file is known by its address alone. Without ignoreVary, a server that
  // answers with a Vary header makes the kept copy miss for a request whose
  // headers differ from those of the request that stored it.
  const kept = await caches.match(request, { ignoreVary: true })
  if (kept) return kept
  const fresh = await fetch(request)
  if (fresh.ok && new URL(request.url).pathname.startsWith('/assets/')) {
    const cache = await caches.open(CACHE)
    await cache.put(request, fresh.clone())
  }
  return fresh
}
