/* World Radio, new look: keeps the app's own files on the phone so it opens on a weak connection or none.
   Always asks the network first, so a new version arrives at once; after 4 s, or offline, it uses the stored copy.
   Streams, episodes, logos and the station directory are other sites: they are never touched. */
const CACHE = 'wr-next-4', WAIT = 4000;
const CORE = ['./', 'boot.js?v=4', 'style.css?v=4', 'icons.js?v=4', 'core.js?v=4', 'colour.js?v=4', 'player.js?v=4', 'browse.js?v=4', 'ui.js?v=4', 'manifest-signal.webmanifest', ...['signal', 'sky', 'sunrise', 'paper', 'wave', 'bars'].map((f) => `icons/${f}-180.png`), 'icons/signal-192.png', 'icons/signal-512.png',
  '../data/islamic.json', '../data/regional.json', '../data/topics.json', '../data/podcasts.json', '../data/places.json', '../islamic-extra.json',
  ...['figtree', 'nunito-sans', 'source-sans-3', 'source-serif-4'].map((f) => `fonts/${f}-latin-wght-normal.woff2`),
  ...['atlas-map', 'atlas-hills', 'atlas-plain', 'card-islamic', 'card-tech', 'warm-hero', 'pulse-globe', 'pulse-waves', 'pulse-tower'].map((f) => `art/${f}.svg`),
  ...['so', 'ke', 'tz', 'us', 'gb', 'sa'].map((f) => `flags/${f}.svg`)];
self.addEventListener('install', (e) => e.waitUntil((async () => {
  const c = await caches.open(CACHE);
  await Promise.all(CORE.map((u) => fetch(u, { cache: 'no-cache' }).then((r) => r.ok && c.put(u, r)).catch(() => {})));   // one missing file must not stop the install
  await self.skipWaiting();
})()));
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('wr-next-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
const still = (u) => /\/(fonts|flags|art|vendor|icons)\//.test(u.pathname);   // never change under the same name
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || req.headers.has('range')) return;
  const page = req.mode === 'navigate', key = page ? self.registration.scope : req;
  e.respondWith((async () => {
    const c = await caches.open(CACHE), hit = await c.match(key);
    const net = fetch(req).then((r) => { if (r.ok && r.type === 'basic') c.put(key, r.clone()); return r; });
    if (!hit) return net;
    if (still(url)) { net.catch(() => {}); return hit; }
    return Promise.race([net.then((r) => (r.ok || r.type === 'opaqueredirect' ? r : hit)).catch(() => hit), new Promise((ok) => setTimeout(() => ok(hit), WAIT))]);
  })());
});
