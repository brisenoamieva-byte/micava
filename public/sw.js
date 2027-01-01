/* Cavatale — service worker: install, offline fallback, local notifications.
 *
 * What it stores, on purpose:
 * - /offline (static) and its files, so there is always something to show.
 * - /cava, the empty app shell. Bottles are loaded by the client, not in the HTML.
 * - /_next/static files, which are public and never change under the same name.
 * No other page is stored: URLs can carry sign-in codes and pages can be personal.
 */
const VERSION = "v8";
const SHELL = `cavatale-shell-${VERSION}`;
const STATIC = `cavatale-static-${VERSION}`;
const OFFLINE_URL = "/offline";
const APP_SHELL = "/cava";
const MAX_STATIC = 160;
const PRECACHE = [
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/apple-touch-icon.png",
  "/brand/cavatale-mark.png",
];

/** A page without its scripts breaks when it opens, so they are kept together. */
async function storeAssets(cache, html) {
  const urls = new Set(html.match(/\/_next\/static\/[^"'\\\s)]+\.(?:css|js)/g) || []);
  await Promise.all(
    [...urls].map(async (url) => {
      if (!(await caches.match(url))) await cache.add(url);
    })
  );
}

async function precache() {
  const shell = await caches.open(SHELL);
  await shell.addAll(PRECACHE);

  const res = await fetch(OFFLINE_URL, { cache: "reload" });
  if (!res.ok) throw new Error("offline page unavailable");
  const html = await res.clone().text();
  await shell.put(OFFLINE_URL, res);

  // In the shell cache, which is never trimmed.
  await storeAssets(shell, html);
}

self.addEventListener("install", (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== SHELL && k !== STATIC).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

/** Scripts first: the shell is only replaced once it can really open offline. */
async function storeAppShell(res) {
  const html = await res.clone().text();
  await storeAssets(await caches.open(STATIC), html);
  await (await caches.open(SHELL)).put(APP_SHELL, res);
}

async function handleNavigation(event, url) {
  const req = event.request;
  const isApp = url.pathname === APP_SHELL;
  try {
    const res = await fetch(req);
    // A redirected answer is the login page, not the app.
    if (isApp && res.ok && !res.redirected && res.type === "basic") {
      event.waitUntil(storeAppShell(res.clone()).catch(() => {}));
    }
    return res;
  } catch {
    const shell = await caches.open(SHELL);
    const hit = (isApp && (await shell.match(APP_SHELL))) || (await shell.match(OFFLINE_URL));
    return hit || Response.error();
  }
}

async function handleStatic(req) {
  const hit = await caches.match(req);
  if (hit) return hit;
  const cache = await caches.open(STATIC);
  const res = await fetch(req);
  if (res.ok) {
    const copy = res.clone();
    void cache
      .put(req, copy)
      .then(() => cache.keys())
      .then((keys) =>
        Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_STATIC)).map((k) => cache.delete(k)))
      )
      .catch(() => {});
  }
  return res;
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === "navigate") {
    event.respondWith(handleNavigation(event, url));
    return;
  }
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(handleStatic(req));
  }
});

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = {};
  }
  const title = payload.title || "Cavatale";
  const url =
    typeof payload.url === "string" && payload.url.startsWith("/")
      ? payload.url
      : "/cava?mode=stats&focus=open-tonight";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: payload.body || "",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: "cavatale-drink-window",
      data: { url },
    })
  );
});

self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil(
    (async () => {
      const previous = event.oldSubscription;
      const key = previous && previous.options && previous.options.applicationServerKey;
      if (!key) return;
      const next = await self.registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: key,
      });
      const json = next.toJSON();
      await fetch("/api/push/subscribe", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpoint: json.endpoint,
          keys: json.keys,
          locale: "en",
        }),
      });
      if (previous && previous.endpoint && previous.endpoint !== json.endpoint) {
        await fetch("/api/push/subscribe", {
          method: "DELETE",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: previous.endpoint }),
        });
      }
    })()
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target =
    (event.notification.data && event.notification.data.url) || "/cava?mode=stats";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ("focus" in client) {
          if ("navigate" in client && typeof client.navigate === "function") {
            return client.navigate(target).then(() => client.focus());
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(target);
    })
  );
});
