const CACHE_NAME = "nexus-os-shell-v2";
const APP_BASE = new URL("./", self.registration.scope);
const appPath = (path) => new URL(path, APP_BASE).toString();
const APP_SHELL = [
  APP_BASE.toString(),
  appPath("index.html"),
  appPath("manifest.webmanifest"),
  appPath("assets/nexus-192.png"),
  appPath("assets/nexus-512.png")
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((response) => {
        if (response.ok && ["script", "style", "document", "image"].includes(event.request.destination)) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return response;
      }).catch(() => caches.match(appPath("index.html")));
    })
  );
});
