const cacheName = "yssh-shell-vol2-01";
const files = [
  "./",
  "index.html",
  "icon.svg",
  "icon-180.png", "icon-192.png", "icon-512.png",
  "hills.svg",
  "app.webmanifest",
  "style.css",
  "app.mjs",
  "core.mjs",
  "forms.mjs",
  "audit.mjs",
  "device.mjs",
  "volume.mjs",
  "verbs.mjs",
].map((f) => new URL(f, self.registration.scope).href);
self.addEventListener("install", (event) =>
  event.waitUntil(
    (async () => {
      const c = await caches.open(cacheName);
      const responses = await Promise.all(
        files.map(async (url) => {
          const r = await fetch(url, { cache: "reload", redirect: "error" });
          if (
            !r.ok ||
            (!url.endsWith("/") &&
              !url.endsWith("html") &&
              r.headers.get("content-type")?.includes("text/html"))
          )
            throw Error("invalid shell");
          return r;
        }),
      );
      await Promise.all(files.map((url, i) => c.put(url, responses[i])));
    })(),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith("yssh-shell-") && name !== cacheName)
          await caches.delete(name);
      await clients.claim();
    })(),
  ),
);
self.addEventListener("message", (e) =>
  e.waitUntil(
    (async () => {
      const c = await caches.open(cacheName);
      e.ports[0]?.postMessage(
        (await Promise.all(files.map((f) => c.match(f)))).every(Boolean),
      );
    })(),
  ),
);
self.addEventListener("fetch", (e) => {
  if (e.request.method === "GET" && files.includes(e.request.url))
    e.respondWith(
      caches
        .open(cacheName)
        .then(async (c) => (await c.match(e.request)) || fetch(e.request)),
    );
});
