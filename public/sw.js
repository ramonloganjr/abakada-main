const CACHE_NAME = 'abakada-v3';
// scripts/version-sw.mjs rewrites the two values around this comment after every
// build: the cache name from the content of the build, and the JS/CSS files the
// homepage needs in order to start.
const BUILD_ASSETS = [];

// Durable bucket for user-downloaded Offline Learning Packs. Deliberately NOT
// versioned: it must survive deploys (a learner downloaded a pathway to study
// offline — rotating it on every release would silently delete their content).
// The page fills this bucket directly (src/lib/offlinePacks.js). Each pack holds
// its own HTML *and* the exact JS/CSS that HTML asks for, so it keeps working
// after later deploys.
const PACKS_CACHE = 'abakada-packs';

// Clean URL on purpose. The host redirects /offline.html and /index.html to
// their extensionless forms, and a browser refuses to use a redirected response
// to answer a navigation, so precaching the .html paths left people with the
// browser's own error screen instead of this page.
const OFFLINE_PAGE = '/offline';

// App shell assets to pre-cache on install
const APP_SHELL = [
  '/',
  OFFLINE_PAGE,
  '/assets/fonts/inter-v13-latin-regular.woff2',
  '/assets/fonts/inter-v13-latin-medium.woff2',
  '/assets/fonts/inter-v13-latin-semibold.woff2',
  '/assets/fonts/inter-v13-latin-700.woff2',
  ...BUILD_ASSETS,
];

// Wanted offline, but not worth failing the install over.
const OPTIONAL_SHELL = ['/assets/data/tools.json'];

// A redirected response cannot answer a navigation. Copying it clears the flag.
async function withoutRedirect(response) {
  if (!response.redirected) return response;
  return new Response(await response.blob(), {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });
}

async function precache(cache, url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  await cache.put(url, await withoutRedirect(response));
}

// Install: pre-cache app shell and activate immediately
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.all([
        ...APP_SHELL.map((url) => precache(cache, url)),
        ...OPTIONAL_SHELL.map((url) => precache(cache, url).catch(() => {})),
      ])
    )
  );
  self.skipWaiting();
});

// Activate: claim clients and purge stale caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          // Keep the current app-shell cache AND the durable offline-packs bucket.
          .filter((name) => name !== CACHE_NAME && name !== PACKS_CACHE)
          .map((name) => caches.delete(name))
      );
    }).then(() => self.clients.claim())
  );
});

// Fetch: route requests to the appropriate caching strategy
self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Only handle GET requests
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  const pathname = url.pathname;

  // Other sites (analytics) are not ours to cache or to answer for.
  if (url.origin !== self.location.origin) return;

  // Pack downloads must see the network as it is. Answered from here, a dropped
  // connection could be recorded as a saved file.
  if (request.headers.has('X-Abakada-Pack')) return;

  // Never intercept downloadable docs. The browser must talk directly to the
  // origin so the server's Content-Disposition header reaches it; otherwise
  // a previously cached HTML SPA fallback could be served as the PDF body.
  if (pathname.startsWith('/assets/doc/') || /\.(pdf|zip)$/i.test(pathname)) {
    return;
  }

  // Page loads get their own strategy: the only requests the offline page answers.
  if (request.mode === 'navigate') {
    event.respondWith(handleNavigation(request, pathname));
    return;
  }

  // Stale-while-revalidate for tools.json (Req 3.4, 2.5)
  if (pathname.endsWith('tools.json')) {
    event.respondWith(staleWhileRevalidate(request));
    return;
  }

  // Cache-first for pre-cached app shell and static assets (Req 2.2)
  if (
    APP_SHELL.includes(pathname) ||
    pathname.startsWith('/assets/fonts/') ||
    pathname.match(/\.(js|css)$/)
  ) {
    event.respondWith(cacheFirst(request));
    return;
  }

  // Network-first with cache fallback for everything else (Req 2.3, 2.4)
  event.respondWith(networkFirst(request));
});

// This version's cache first, then downloaded packs.
async function matchSaved(request, options) {
  return (
    (await (await caches.open(CACHE_NAME)).match(request, options)) ||
    (await (await caches.open(PACKS_CACHE)).match(request, options))
  );
}

async function handleNavigation(request, pathname) {
  const current = await caches.open(CACHE_NAME);

  // The homepage starts instantly from the precached copy; a new deploy brings a
  // new worker, which precaches the new one.
  if (pathname === '/') {
    const home = await current.match('/');
    if (home) return home;
  }

  try {
    const response = await fetch(request);
    if (response.ok) current.put(request, response.clone());
    return response;
  } catch {
    // Offline. Downloaded packs come first because they are self-contained: a
    // page merely visited since the last deploy may want program files that
    // were never saved.
    const page = pathname.replace(/\/+$/, '') || '/';
    const packs = await caches.open(PACKS_CACHE);
    const saved =
      (await packs.match(page, { ignoreSearch: true, ignoreVary: true })) ||
      (await current.match(page, { ignoreSearch: true, ignoreVary: true })) ||
      (await current.match(OFFLINE_PAGE));
    return saved || new Response('You are offline.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain' },
    });
  }
}

// Cache-first: serve from cache, fall back to network
async function cacheFirst(request) {
  const cached = await matchSaved(request);
  if (cached) return cached;

  const response = await fetch(request);
  if (response.ok) {
    const cache = await caches.open(CACHE_NAME);
    cache.put(request, response.clone());
  }
  return response;
}

// Network-first: try network, fall back to cache. When neither has the file the
// request fails, as it should: answering a data request with the offline page
// and a 200 status made missing files look like they had loaded.
async function networkFirst(request) {
  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(CACHE_NAME);
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    return (await matchSaved(request, { ignoreSearch: true })) || Response.error();
  }
}

// Background Sync: replay queued bookmark operations (Req 6.1, 6.2)
self.addEventListener('sync', (event) => {
  if (event.tag === 'abakada-bookmark-sync') {
    event.waitUntil(replayBookmarkQueue());
  }
});

function openSyncDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('abakada-sync-db', 1);
    req.onupgradeneeded = (e) => {
      e.target.result.createObjectStore('bookmark-queue', { keyPath: 'id' });
    };
    req.onsuccess = (e) => resolve(e.target.result);
    req.onerror = (e) => reject(e.target.error);
  });
}

async function replayBookmarkQueue() {
  const db = await openSyncDB();

  // Read all queued operations
  const ops = await new Promise((resolve, reject) => {
    const tx = db.transaction('bookmark-queue', 'readonly');
    const req = tx.objectStore('bookmark-queue').getAll();
    req.onsuccess = (e) => resolve(e.target.result);
    req.onerror = (e) => reject(e.target.error);
  });

  let successCount = 0;
  let failCount = 0;
  let finalBookmarks = null;

  for (const op of ops) {
    try {
      const bookmarksCache = await caches.open(CACHE_NAME);
      const cachedResponse = await bookmarksCache.match('/__bookmarks__');
      let bookmarks = [];
      if (cachedResponse) {
        bookmarks = await cachedResponse.json();
      }

      if (op.action === 'add') {
        if (!bookmarks.includes(op.toolId)) bookmarks.push(op.toolId);
      } else if (op.action === 'remove') {
        bookmarks = bookmarks.filter((id) => id !== op.toolId);
      }

      await bookmarksCache.put(
        '/__bookmarks__',
        new Response(JSON.stringify(bookmarks), {
          headers: { 'Content-Type': 'application/json' },
        })
      );

      finalBookmarks = bookmarks;
      successCount++;
    } catch (err) {
      // Leave failed op in queue — it will retry on next sync event
      console.error('[sw] Bookmark sync replay failed for op:', op.id, err?.message);
      failCount++;
      continue;
    }

    // Only delete from queue after confirmed success
    await new Promise((resolve, reject) => {
      const tx = db.transaction('bookmark-queue', 'readwrite');
      const req = tx.objectStore('bookmark-queue').delete(op.id);
      req.onsuccess = () => resolve();
      req.onerror = (e) => reject(e.target.error);
    });
  }

  // Notify all clients with the final state and a count of any failures
  const allClients = await self.clients.matchAll({ includeUncontrolled: true });
  for (const client of allClients) {
    if (finalBookmarks !== null) {
      client.postMessage({ type: 'BOOKMARK_SYNC', bookmarks: finalBookmarks });
    }
    client.postMessage({
      type: 'BOOKMARK_SYNC_RESULT',
      synced: successCount,
      failed: failCount,
    });
  }
}

// Handle SKIP_WAITING message from the app to activate new SW immediately
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting()
  }
})

// Stale-while-revalidate: serve cache immediately, refresh in background
async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);

  // Kick off background network fetch to update cache
  const networkFetch = fetch(request).then((response) => {
    if (response.ok) {
      cache.put(request, response.clone());
    }
    return response;
  }).catch(() => null);

  // Serve fresh cache first; otherwise wait for the network; and if that fails
  // too (offline after a deploy rotated this cache), fall back to any other
  // bucket — notably the durable offline-packs cache.
  return cached || (await networkFetch) || (await matchSaved(request)) || Response.error();
}
