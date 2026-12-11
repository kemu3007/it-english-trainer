// オフライン用の Service Worker。
// 教材やコードを変えたら CACHE_VERSION を上げる（古いキャッシュは activate で消える）。
const CACHE_VERSION = "v2";
const CACHE_NAME = `it-english-${CACHE_VERSION}`;
const ASSETS = [
  "./",
  "index.html",
  "styles.css",
  "data.js",
  "quiz.js",
  "app.js",
  "manifest.webmanifest",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-512.png",
  "icons/apple-touch-icon.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("it-english-") && k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// 同じオリジンの GET だけを扱う。ネットワークを優先し、失敗したらキャッシュを返す。
// こうすると、オンライン時は常に最新の教材が届き、オフライン時も使える。
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match("index.html")))
  );
});
