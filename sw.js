// Ganti VERSI setiap kali ada perubahan file, supaya HP mengambil versi terbaru.
const VERSI = 'focus-v9';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'harian.js', 'quran.js', 'quran-meta.js', 'quran-text.json', 'quran-tajweed.json', 'kafein.js', 'notes.js', 'fonts/hafs.18.woff2', 'quotes.js', 'manifest.json', 'icon.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSI).then((c) => c.addAll(FILES)));
  self.skipWaiting();
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSI).map((k) => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', (e) => {
  e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request)));
});
