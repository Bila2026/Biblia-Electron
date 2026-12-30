const CACHE_NAME = "biblia-pwa-v1";
const ASSETS_ESTATICOS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./styles.css",
  "./parser.js",
  "./refParser.js",
  "./ambiente.js",
  "./app.js",
  "./icon.svg",
  "./icon-192.png",
  "./icon-512.png",
  "../biblia.json",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      for (const url of ASSETS_ESTATICOS) {
        try {
          await cache.add(url);
        } catch {
          // ignora recurso opcional ausente no cache inicial
        }
      }
    }),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      ),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;

      return fetch(event.request)
        .then((response) => {
          if (
            response &&
            response.status === 200 &&
            response.type === "basic"
          ) {
            const copia = response.clone();
            caches
              .open(CACHE_NAME)
              .then((cache) => cache.put(event.request, copia));
          }
          return response;
        })
        .catch(() => caches.match("./index.html"));
    }),
  );
});
