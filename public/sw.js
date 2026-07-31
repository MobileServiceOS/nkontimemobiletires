// N & K On Time — Service Worker
// ════════════════════════════════════════════════════════════════════
// Ported from Mobile Service OS.
//
// Caching strategy (deploy-safe + offline-loadable):
//   - HTML navigations      → NETWORK-FIRST, caching each success. Offline
//     serves the cached shell so the app actually LOADS with no signal.
//     The cached shell points at hashed bundles that are ALSO cached on
//     first request, so the matched pair is always co-resident. Worst
//     case after a deploy: an offline operator runs the previous version;
//     the next online load refreshes both halves together, so there is no
//     "stale shell pointing at deleted bundles" trap.
//   - Hashed JS / CSS       → cache-first. The content hash IS the
//     version, so cached bytes can never be stale for that filename. A
//     background refetch runs as a belt-and-braces.
//   - Icons / manifest      → cache-first (stable filenames).
//   - Firebase / Google     → network-first, never serve stale auth.
//   - Font CDNs             → stale-while-revalidate.
//
// CRITICAL: the activate handler deletes every cache whose name does not
// start with the current VERSION. That is the ONLY mechanism that evicts
// a poisoned cache from a previously-broken deploy — which is why
// __BUILD_ID__ is stamped at build time (see the plugin in
// vite.config.ts). A static VERSION means the browser never sees sw.js
// change, never activates a new worker, and stale caches live forever.
//
// N&K-SPECIFIC: this app is served from a GitHub Pages PROJECT subpath
// (/nkontimemobiletires/), not a domain root. Every path below is
// therefore resolved RELATIVE to the worker's own location rather than
// hard-coded to '/', which would cache and serve the wrong document.
// ════════════════════════════════════════════════════════════════════

const VERSION = 'nk-v1-__BUILD_ID__';
const SHELL_CACHE = `${VERSION}-shell`;
const RUNTIME_CACHE = `${VERSION}-runtime`;

/** The app's base path, derived from where this worker was served. */
const SCOPE_URL = new URL('./', self.location).href;

// Stable, non-hashed assets only. NEVER pre-cache index.html or hashed
// JS — those change every deploy.
const SHELL_ASSETS = [
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    Promise.all([
      caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL_ASSETS).catch(() => {})),
      // Pre-fetch the shell at install so the offline path works even if
      // the tab is closed before the first navigation completes. Soft-
      // fails: a failed prefetch must not block install, and the
      // navigation handler caches on first success anyway.
      caches.open(RUNTIME_CACHE).then((cache) =>
        fetch(SCOPE_URL, { cache: 'no-cache' })
          .then((res) => {
            if (res && res.status === 200 && res.type === 'basic') {
              return cache.put(SCOPE_URL, res);
            }
            return undefined;
          })
          .catch(() => {}),
      ),
    ])
      // Activate immediately rather than waiting for every tab to close.
      // With the VERSION stamp and the activate-purge, this guarantees a
      // poisoned cache is evicted on the very next load.
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(
        names.filter((n) => !n.startsWith(VERSION)).map((n) => caches.delete(n)),
      ))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

/** Vite emits content-hashed JS/CSS under /assets/. */
function isHashedAsset(url) {
  return url.pathname.includes('/assets/')
    || url.pathname.endsWith('.js')
    || url.pathname.endsWith('.css')
    || url.pathname.endsWith('.mjs');
}

// respondWith() requires a real Response. caches.match() resolves to
// undefined on a miss, so a bare `.catch(() => caches.match(req))` can
// resolve the outer promise to undefined and surface as a TypeError.
// These two helpers guarantee a Response on every fallback path.
function offlineResponse() {
  return new Response('', { status: 504, statusText: 'Service Worker Offline' });
}

function safeCacheMatch(req) {
  return caches.match(req).then((r) => r || offlineResponse());
}

const OFFLINE_HTML = '<!doctype html><meta charset="utf-8">'
  + '<meta name="viewport" content="width=device-width,initial-scale=1">'
  + '<title>Offline — N &amp; K On Time</title>'
  + '<body style="font-family:system-ui,sans-serif;padding:32px;text-align:center;'
  + 'background:#0a0a0f;color:#f0f0fa">'
  + '<h2>You’re offline</h2>'
  + '<p style="color:#8888a8">Open the app once with a connection so it can install. '
  + 'After that it works without signal.</p>'
  + '<button onclick="location.reload()" '
  + 'style="margin-top:12px;padding:12px 24px;border-radius:10px;border:none;'
  + 'background:#4f8ef7;color:#fff;font-size:15px;font-weight:700">Retry</button></body>';

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }

  // ── Firebase / Google: never serve stale auth or data ─────────────
  const isFirebase = url.hostname.includes('firebaseio.com')
    || url.hostname.includes('googleapis.com')
    || url.hostname.includes('firebaseapp.com')
    || url.hostname.includes('firebasestorage.app')
    || url.hostname.includes('cloudfunctions.net')
    || url.hostname.includes('identitytoolkit')
    || url.hostname.includes('securetoken')
    || url.hostname.includes('gstatic.com');

  if (isFirebase) {
    event.respondWith(fetch(req).catch(() => safeCacheMatch(req)));
    return;
  }

  // ── Font CDNs: stale-while-revalidate ─────────────────────────────
  const isCDN = url.hostname.includes('fonts.googleapis.com')
    || url.hostname.includes('fonts.gstatic.com')
    || url.hostname.includes('cdnjs.cloudflare.com')
    || url.hostname.includes('jsdelivr.net')
    || url.hostname.includes('unpkg.com');

  if (isCDN) {
    event.respondWith(
      caches.open(RUNTIME_CACHE).then((cache) => cache.match(req).then((cached) => {
        const fetching = fetch(req)
          .then((res) => {
            if (res && res.status === 200) cache.put(req, res.clone());
            return res;
          })
          .catch(() => cached || offlineResponse());
        return cached || fetching;
      })),
    );
    return;
  }

  // ── Same-origin HTML navigation: network-first, cache the shell ───
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            const clone = res.clone();
            caches.open(RUNTIME_CACHE).then((cache) => cache.put(SCOPE_URL, clone));
          }
          return res;
        })
        .catch(() => caches.match(SCOPE_URL).then((cached) => cached || new Response(
          OFFLINE_HTML,
          { status: 200, headers: { 'Content-Type': 'text/html' } },
        ))),
    );
    return;
  }

  if (url.origin !== self.location.origin) return;

  // ── Hashed JS / CSS: cache-first, refresh in the background ───────
  // The hash in the filename is the version, so cached bytes are
  // immutable for that name. Serving from cache saves a round trip on a
  // warm launch — the difference between the app opening instantly at a
  // roadside job and waiting on a cellular handshake.
  if (isHashedAsset(url)) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) {
          fetch(req)
            .then((res) => {
              if (res && res.status === 200) {
                caches.open(RUNTIME_CACHE).then((cache) => cache.put(req, res.clone()));
              }
            })
            .catch(() => {});
          return cached;
        }
        return fetch(req)
          .then((res) => {
            if (res && res.status === 200) {
              const clone = res.clone();
              caches.open(RUNTIME_CACHE).then((cache) => cache.put(req, clone));
            }
            return res;
          })
          .catch(() => safeCacheMatch(req));
      }),
    );
    return;
  }

  // ── Other same-origin static assets: cache-first ──────────────────
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) {
        fetch(req)
          .then((res) => {
            if (res && res.status === 200) {
              caches.open(RUNTIME_CACHE).then((cache) => cache.put(req, res.clone()));
            }
          })
          .catch(() => {});
        return cached;
      }
      return fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const clone = res.clone();
            caches.open(RUNTIME_CACHE).then((cache) => cache.put(req, clone));
          }
          return res;
        })
        .catch(() => safeCacheMatch(req));
    }),
  );
});
