/* JK로또 서비스워커: 앱 파일은 캐시 우선, 당첨번호 데이터는 네트워크 우선 */
const VER = 'jk-lotto-v2';
const CORE = ['./', 'index.html', 'app.js', 'data/draws.js', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VER).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('jk-lotto-') && k !== VER).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const same = url.origin === self.location.origin;
  const fresh = same && (url.pathname.endsWith('/data/draws.js') || url.pathname.endsWith('/app.js') || url.pathname.endsWith('/') || url.pathname.endsWith('/index.html'));
  if (fresh) {
    e.respondWith(fetch(req).then(r => { const c = r.clone(); caches.open(VER).then(ca => ca.put(req, c)); return r; }).catch(() => caches.match(req, { ignoreSearch: true })));
    return;
  }
  const cdn = /(^|\.)(jsdelivr\.net)$/.test(url.hostname);
  if (same || cdn) {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => { if (r.ok || r.type === 'opaque') { const c = r.clone(); caches.open(VER).then(ca => ca.put(req, c)); } return r; })));
  }
});
