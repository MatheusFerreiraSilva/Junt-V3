const CACHE_VERSION = 'junto-v1.0.2';
const MAX_DYNAMIC_ASSET_ENTRIES = 60;
const SHELL_ASSETS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icon.svg',
];

const BYPASS_HOSTS = [
  'firestore.googleapis.com',
  'identitytoolkit.googleapis.com',
  'securetoken.googleapis.com',
  'firebaseio.com',
  'generativelanguage.googleapis.com',
];

function shouldBypassRequest(request, url) {
  if (request.method !== 'GET') return true;
  if (request.headers.has('Authorization')) return true;
  if (url.origin !== self.location.origin) return true;
  const host = url.hostname.toLowerCase();
  return BYPASS_HOSTS.some((blocked) => host === blocked || host.endsWith(`.${blocked}`));
}

async function trimAssetCache(cache) {
  const keys = await cache.keys();
  const assetKeys = keys.filter((req) => {
    try {
      const p = new URL(req.url).pathname;
      return p.startsWith('/assets/');
    } catch {
      return false;
    }
  });
  if (assetKeys.length <= MAX_DYNAMIC_ASSET_ENTRIES) return;
  const overflow = assetKeys.length - MAX_DYNAMIC_ASSET_ENTRIES;
  await Promise.all(assetKeys.slice(0, overflow).map((req) => cache.delete(req)));
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then(async (cache) => {
      await Promise.allSettled(SHELL_ASSETS.map((asset) => cache.add(asset)));
    }),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_VERSION)
            .map((legacyKey) => caches.delete(legacyKey)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;
  if (data.type === 'SKIP_WAITING') {
    void self.skipWaiting();
    return;
  }
  if (data.type === 'GET_CACHE_STATUS' && event.ports && event.ports[0]) {
    void caches
      .open(CACHE_VERSION)
      .then((cache) => cache.keys())
      .then((keys) => {
        event.ports[0].postMessage({
          version: CACHE_VERSION,
          entriesCount: keys.length,
        });
      })
      .catch(() => {
        event.ports[0].postMessage({
          version: CACHE_VERSION,
          entriesCount: 0,
        });
      });
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Nunca intercepta/cacheia Firestore, Auth, Gemini, headers Authorization ou não-GET
  if (shouldBypassRequest(request, url)) {
    return;
  }

  // Navegações HTML: Network-First com fallback para shell em cache
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            void caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match('/index.html');
          return cached || Response.error();
        }),
    );
    return;
  }

  // Chunks com hash do Vite (/assets/*.js, /assets/*.css): Cache-First com gravação e poda segura
  if (
    url.pathname.startsWith('/assets/') &&
    (url.pathname.endsWith('.js') || url.pathname.endsWith('.css'))
  ) {
    event.respondWith(
      caches.match(request).then((cachedResponse) => {
        if (cachedResponse) return cachedResponse;
        return fetch(request).then((networkResponse) => {
          if (networkResponse && networkResponse.ok && networkResponse.type === 'basic') {
            const copy = networkResponse.clone();
            void caches.open(CACHE_VERSION).then(async (cache) => {
              await cache.put(request, copy);
              await trimAssetCache(cache);
            });
          }
          return networkResponse;
        });
      }),
    );
    return;
  }

  // Demais assets estáticos de mesma origem: Stale-While-Revalidate
  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      const networkFetch = fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.ok && networkResponse.type === 'basic') {
            const copy = networkResponse.clone();
            void caches
              .open(CACHE_VERSION)
              .then((cache) => cache.put(request, copy));
          }
          return networkResponse;
        })
        .catch(() => cachedResponse);

      return cachedResponse || networkFetch;
    }),
  );
});
