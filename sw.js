// Precache each complete release. Never remove caches belonging to another game.
const slug = 'tiny-tracks';
const prefix = 'shelf-pwa-' + slug + '-';
const name = prefix + '76a2641cc0c075b2-identity-1';
const url = file => new URL(file, self.registration.scope).href;
const entry = url('index.html');
const files = ['manifest.webmanifest','icon-192.png','icon-512.png','icon-maskable-512.png','apple-touch-icon.png'].map(url);

async function download() {
  const response = await fetch(entry,{cache:'no-cache',redirect:'error'});
  if (response.status !== 200 || response.type !== 'basic' ||
      !response.headers.get('Content-Type')?.includes('text/html')) throw Error('Game unavailable');
  // A truncated download or a Wi-Fi sign-in page must not displace a working game.
  const html = await response.clone().text();
  if (!html.includes('<meta name="game-id" content="'+slug+'">') ||
      !html.trimEnd().endsWith('<!-- ready:'+slug+' -->')) throw Error('Incomplete game');
  return response;
}
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(name);
    const game = await download();
    await cache.addAll(files.map(f=>new Request(f,{cache:'reload',redirect:'error'})));
    await cache.put(entry,game);
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) {
      if (k.startsWith(prefix) && k !== name) await caches.delete(k);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const addr = new URL(req.url);
  addr.search = addr.hash = '';
  if (files.includes(addr.href)) {
    event.respondWith(caches.open(name).then(async c=>(await c.match(addr.href)) || fetch(req)));
    return;
  }
  if (req.mode !== 'navigate' || (addr.href !== entry && addr.href !== url('./'))) return;
  const cache = caches.open(name);
  const net = download().catch(()=>null);
  event.waitUntil(net.then(async response => {
    if (response) await (await cache).put(entry, response.clone());
  }).catch(()=>{}));
  event.respondWith((async () => {
    const fresh = await Promise.race([net,new Promise(done=>setTimeout(()=>done(null),4500))]);
    if (fresh) return fresh;
    const saved = await (await cache).match(entry);
    return saved || await net || Response.error();
  })());
});
