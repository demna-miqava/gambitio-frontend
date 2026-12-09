/*
 * Gambitio's service worker:
 * 1. Handles push notifications ({ title, body, url, tag }) and notification clicks.
 * 2. Caches static assets, Stockfish WASM, sounds, and app shell pages so solo
 *    modes (Table Mode, Bots, Endgame Lab, Coordinates, Board Editor) keep
 *    working when offline. Never caches /api/* requests.
 *
 * Tested in src/features/push/sw.test.ts (keep all `caches`/`fetch` access
 * inside event handlers so the unit-test harness can evaluate this file with
 * only `self` and `navigator`).
 */

const CACHE_PREFIX = "gambitio-offline-";
const CACHE_NAME = `${CACHE_PREFIX}v1`;
const PRECACHE_URLS = [
  "/manifest.webmanifest",
  "/theme-init.js",
  "/logo-mark.svg",
  "/logo-mark.png",
  "/favicon.png",
  "/sounds/move.mp3",
  "/sounds/capture.mp3",
  "/sounds/game-end.mp3",
];

function isCacheableAsset(pathname) {
  return (
    pathname.startsWith("/assets/") ||
    pathname.startsWith("/stockfish-") ||
    pathname.startsWith("/fonts/") ||
    pathname.startsWith("/sounds/") ||
    pathname === "/manifest.webmanifest" ||
    pathname === "/theme-init.js" ||
    /\.(?:png|svg|ico|woff2?|wasm)$/i.test(pathname)
  );
}

/**
 * Files named after their content (Vite's hashed bundles, the versioned
 * Stockfish build): a cached copy is never out of date. Everything else
 * cacheable keeps its name when it changes (theme-init.js, the manifest,
 * icons, sounds, fonts), so a cached copy is served at once and replaced in
 * the background for next time.
 */
function isImmutableAsset(pathname) {
  return pathname.startsWith("/assets/") || pathname.startsWith("/stockfish-");
}

self.addEventListener("install", (event) => {
  self.skipWaiting();
  if (typeof caches === "undefined") return;
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => Promise.allSettled(PRECACHE_URLS.map((url) => cache.add(url))))
      .catch(() => {})
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      if (typeof caches !== "undefined") {
        const keys = await caches.keys().catch(() => []);
        await Promise.all(
          keys
            .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        );
      }
      // Opening the app with this worker stopped, the browser fetches the page
      // while the worker starts instead of waiting for it (see "navigate" below)
      const preload = self.registration && self.registration.navigationPreload;
      if (preload) await preload.enable().catch(() => {});
      await self.clients.claim();
    })()
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || typeof caches === "undefined") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Never cache API calls or the service worker script itself
  if (url.pathname.startsWith("/api/") || url.pathname === "/sw.js") return;

  // Navigation requests: network-first, falling back to cached page or index.html when offline
  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        try {
          // The browser's own fetch of the page when it made one (navigation
          // preload, turned on in "activate"); failing, it fails as fetch does
          const response = (await event.preloadResponse) || (await fetch(request));
          if (response.ok && (response.headers.get("content-type") || "").includes("text/html")) {
            cache.put(request, response.clone()).catch(() => {});
            if (url.pathname === "/" || url.pathname === "/index.html") {
              cache.put("/index.html", response.clone()).catch(() => {});
            }
          }
          return response;
        } catch {
          const cached =
            (await cache.match(request)) ||
            (await cache.match("/index.html")) ||
            (await cache.match("/"));
          if (cached) return cached;
          return new Response("Offline — please reconnect to load Gambitio.", {
            status: 503,
            headers: { "content-type": "text/plain; charset=utf-8" },
          });
        }
      })()
    );
    return;
  }

  // Hashed bundles and the Stockfish build: cache-first. Other static files:
  // the cached copy now, a fresh one fetched for next time
  if (isCacheableAsset(url.pathname)) {
    const immutable = isImmutableAsset(url.pathname);
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const cached = await cache.match(request);
        if (cached && immutable) return cached;
        const fresh = fetch(request).then((response) => {
          if (response.ok) {
            event.waitUntil(cache.put(request, response.clone()).catch(() => {}));
          }
          return response;
        });
        if (!cached) return fresh;
        // Offline or failing, the cached copy simply stays
        event.waitUntil(fresh.catch(() => {}));
        return cached;
      })()
    );
  }
});

/**
 * A path inside the app. Anything else (another site, a scheme) becomes the
 * home page. Browsers read "\" as "/", so "/\example.org" would open that
 * other site: backslashes and control characters are refused, and the
 * result must resolve to this origin.
 *
 * Same rules as getSafeRedirect in src/routes/redirect.ts, which the app
 * applies again before following the click (PushSync): keep the two in step.
 * This file is served from public/ as is, not bundled, so it can't import it.
 * Tested in src/features/push/sw.test.ts.
 */
function appPath(value) {
  if (typeof value !== "string" || !value.startsWith("/")) return "/home";
  if (/[\\\u0000-\u001f\u007f]/.test(value) || value.startsWith("//")) return "/home";
  try {
    const url = new URL(value, self.location.origin);
    if (url.origin !== self.location.origin) return "/home";
    return url.pathname + url.search + url.hash;
  } catch {
    return "/home";
  }
}

// Safari takes notification permission away from a site whose pushes show
// nothing, so there every push is shown. Chrome and Firefox allow staying
// silent while the site is on screen.
const mustAlwaysShow = /Safari/.test(navigator.userAgent) && !/Chrome|Chromium|Android/.test(navigator.userAgent);

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    // Not ours, or damaged: fall through to the generic notification
  }
  const title = typeof data.title === "string" && data.title ? data.title.slice(0, 80) : "Gambitio";
  // A later notification with the same tag replaces the earlier one (and
  // alerts again); "renotify" is only allowed together with a tag
  const tag = typeof data.tag === "string" && data.tag ? data.tag.slice(0, 64) : undefined;
  const options = {
    body: typeof data.body === "string" ? data.body.slice(0, 200) : "",
    ...(tag && { tag, renotify: true }),
    icon: "/logo-mark.png",
    badge: "/favicon.png",
    data: { url: appPath(data.url), tag: tag || "" },
  };

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      // Someone looking at the app already sees it there (a toast, a badge)
      if (!mustAlwaysShow && windows.some((client) => client.focused)) return;
      await self.registration.showNotification(title, options);
    })()
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const { url, tag } = event.notification.data || {};
  const path = appPath(url);

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const open = windows.find((client) => new URL(client.url).origin === self.location.origin);
      if (open) {
        // The app decides whether to go there (it won't pull a player out of a game)
        await open.focus();
        open.postMessage({ type: "gambitio:notification-click", url: path, tag: tag || "" });
        return;
      }
      await self.clients.openWindow(path);
    })()
  );
});
