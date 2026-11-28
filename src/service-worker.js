/* global VERSION, FILES */
const PREFIX = "skillproof-shell-";
const CACHE = PREFIX + VERSION;
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) =>
        cache.addAll(
          FILES.map((file) => new URL(file, self.registration.scope).href),
        ),
      ),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith(PREFIX) && key !== CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  const root = new URL("./", self.registration.scope).pathname;
  if (
    request.mode === "navigate" &&
    (url.pathname === root || url.pathname === root + "index.html")
  ) {
    event.respondWith(
      caches
        .open(CACHE)
        .then(
          async (cache) =>
            (await cache.match(
              new URL("index.html", self.registration.scope).href,
            )) || fetch(request),
        ),
    );
    return;
  }
  const asset = FILES.some(
    (file) => new URL(file, self.registration.scope).pathname === url.pathname,
  );
  if (!asset) return;
  // Match the canonical build URL. Module requests can carry Origin headers
  // that differ from the installation request under a server's Vary: Origin.
  event.respondWith(
    caches
      .open(CACHE)
      .then(
        async (cache) =>
          (await cache.match(url.href, { ignoreSearch: true })) ||
          fetch(request),
      ),
  );
});
