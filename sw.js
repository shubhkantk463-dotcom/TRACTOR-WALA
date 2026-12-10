/* =============================================================
   TRACTOR WALA — service worker (ऑफ़लाइन-फ़र्स्ट)
   ------------------------------------------------------------
   • पेज/JS  → पहले इंटरनेट (नया build तुरंत), नहीं मिला तो कैश
   • आइकन/CSS → पहले कैश (तेज़)
   • नया build आते ही पुराना कैश अपने आप हट जाता है
   ============================================================= */
const VERSION = 'tw-shell-v1';
const CORE = [
  './',
  './index.html',
  './config.js',
  './manifest.webmanifest',
  './assets/icon.svg',
  './assets/tractor-logo.svg'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(VERSION)
      .then((c) => Promise.all(CORE.map((u) => c.add(u).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const isPage = req.mode === 'navigate' || /\.html($|\?)/.test(url.pathname) || /\.js($|\?)/.test(url.pathname);

  if (isPage) {
    /* नेटवर्क पहले — ताकि नया build तुरंत दिखे; ऑफ़लाइन में कैश से */
    e.respondWith(
      fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {});
        return res;
      }).catch(() => caches.match(req).then((m) => m || caches.match('./index.html')))
    );
    return;
  }

  /* बाकी — कैश पहले */
  e.respondWith(
    caches.match(req).then((m) => m || fetch(req).then((res) => {
      const copy = res.clone();
      caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {});
      return res;
    }).catch(() => m))
  );
});
