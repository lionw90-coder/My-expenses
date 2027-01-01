/* Self-destructing service worker.
   The old My-expenses worker (cache-first) is replaced by this one: on activate it
   wipes every cache, unregisters itself and reloads the open tabs, so phones stop
   showing the pre-Mizan version without anyone clearing site data by hand. */
self.addEventListener("install", function () { self.skipWaiting(); });

self.addEventListener("activate", function (e) {
  e.waitUntil((async function () {
    try {
      var keys = await caches.keys();
      await Promise.all(keys.map(function (k) { return caches.delete(k); }));
    } catch (_) {}
    try { await self.registration.unregister(); } catch (_) {}
    try {
      var cs = await self.clients.matchAll({ type: "window" });
      cs.forEach(function (c) { try { c.navigate(c.url); } catch (_) {} });
    } catch (_) {}
  })());
});

/* While it is still in charge, never serve a cached page. */
self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET") return;
  e.respondWith(fetch(e.request).catch(function () {
    return new Response("You are offline.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }));
});
