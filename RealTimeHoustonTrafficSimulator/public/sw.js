const CACHE = "hts-shell-global-11110-city1";
const PRECACHE = [
  "/",
  "/index.html",
  "/about.html",
  "/download.html",
  "/app.html",
  "/site/site.css",
  "/site/site.js",
  "/manifest.webmanifest",
  "/icons/icon.svg",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith('hts-shell-') && k !== CACHE).map((k) => caches.delete(k))),
    ).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  /* Never cache API proxies */
  if (url.pathname.startsWith("/api/")) return;

  // An incomplete Pages deploy could return the HTML shell for missing map
  // files. Recover even if a force-cache request finds that response again.
  if (/^\/data\/(houston\/|roads-)/.test(url.pathname)) {
    event.respondWith(fetch(req).then(res => {
      if (!res.headers.get('content-type')?.includes('text/html')) return res;
      return fetch(req, { cache: 'reload' }).then(fresh =>
        fresh.headers.get('content-type')?.includes('text/html')
          ? new Response(null, { status: 404 }) : fresh);
    }));
    return;
  }

  // Versioned city JSON uses the browser HTTP cache directly. A reload must bypass old entries.
  if (url.pathname.startsWith("/data/cities/") && url.searchParams.get("r") === "11") return;
  if (url.pathname.startsWith("/data/world/") && url.searchParams.get("r") === "2") return;
  /* App/modules/pages/styles: network-first so syntax/runtime fixes are never stuck behind stale cache */
  const isAppShell =
    url.pathname.startsWith("/src/") ||
    url.pathname.endsWith(".js") ||
    url.pathname.endsWith(".mjs") ||
    url.pathname === "/app.html" ||
    req.mode === "navigate" ||
    url.pathname.endsWith(".html") ||
    url.pathname.endsWith(".css");

  // Vite content hashes change with each revision. Avoid repeat downloads.
  if (/^\/assets\/[^/]+-[\w-]{8}\.(js|css|woff2)$/.test(url.pathname)) {
    event.respondWith(caches.open(CACHE).then(async cache=>{
      const cached=await cache.match(req);
      if(cached)return cached;
      const res=await fetch(req);
      if(res.ok)await cache.put(req,res.clone()).catch(()=>{});
      return res;
    }));
    return;
  }
  if (isAppShell) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req)),
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req)
        .then((res) => {
          if (
            res.ok &&
            (url.pathname.endsWith(".html") ||
              url.pathname.endsWith(".css") ||
              url.pathname.startsWith("/data/cities/") ||
              url.pathname.startsWith("/data/world/") ||
              url.pathname === "/")
          ) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    }),
  );
});
