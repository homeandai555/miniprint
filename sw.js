// غيّر الرقم عند كل إصدار جديد.
const V = 'miniprint-6';
const FILES = ['./', 'style.css', 'manifest.webmanifest', ...['app', 'calibrate', 'exif', 'geometry', 'layout', 'looks', 'png', 'render', 'store', 'ui'].map((f) => `js/${f}.js`), 'icons/180.png', 'icons/192.png', 'icons/512.png', 'samples/beach.svg', 'samples/swing.svg', 'samples/dunes.svg'];
const FONTS = ['fonts/playpen-arabic.woff2', 'fonts/caveat-latin.woff2', ...['alexandria', 'plex-400', 'plex-500', 'plex-600', 'ruqaa'].flatMap((f) => [`fonts/${f}-arabic.woff2`, `fonts/${f}-latin.woff2`])];
self.addEventListener('install', (e) => e.waitUntil((async () => {
  const c = await caches.open(V), fresh = (u) => new Request(u, { cache: 'reload' });
  await c.addAll([...FILES, ...FONTS].map(fresh));
})()));
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('miniprint-') && k !== V) await caches.delete(k);
})()));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => (await caches.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true, cacheName: V })) || fetch(e.request))());
});
