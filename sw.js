// קליפת האפליקציה נשמרת לעבודה בלי אינטרנט. נתונים וקבצים נשמרים ב-IndexedDB ולא כאן.
const C = 'panels-2.0.0';
const A = ['./', 'index.html', 'manifest.json', 'css/app.css', 'icons/icon-192.png', 'icons/icon-512.png', 'lib/pdf.min.mjs', 'lib/pdf.worker.min.mjs', 'lib/supabase.js', ...['app', 'cloud', 'db', 'importer', 'search', 'util', 'version', 'viewer', 'xlsx'].map(f => `js/${f}.js`)];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(A.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => /^(panels-|ptk-cache-)/.test(x) && x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => { const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return; e.respondWith(caches.open(C).then(async c => (await c.match(e.request, { ignoreSearch: true })) || (e.request.mode === 'navigate' && await c.match('index.html')) || fetch(e.request))); });
