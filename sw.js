// קליפת האפליקציה נשמרת לעבודה בלי אינטרנט. נתונים וקבצים נשמרים ב-IndexedDB ולא כאן.
// כל השמות מתחילים ב-singleline, ומוחקים רק אותם: אפליקציות אחרות באותו אתר לא נפגעות.
const C = 'singleline-3.6.4';
const A = ['./', 'index.html', 'manifest.json', 'css/app.css', 'icons/icon-192.png', 'icons/icon-512.png', 'lib/pdf.min.mjs', 'lib/pdf.worker.min.mjs', 'lib/supabase.js', 'lib/pdf-lib.min.js', 'lib/fonts/plex-hebrew-400.woff2', 'lib/fonts/plex-hebrew-600.woff2', 'lib/fonts/plex-latin-400.woff2', 'lib/fonts/plex-latin-600.woff2', ...['app', 'boards', 'cloud', 'db', 'exporter', 'filter', 'importer', 'kinds', 'lists', 'marks', 'nav', 'pages', 'search', 'shapes', 'store', 'team', 'update', 'util', 'version', 'viewer', 'xlsx'].map(f => `js/${f}.js`)];
const fill = () => caches.open(C).then(c => c.addAll(A.map(u => new Request(u, { cache: 'reload' }))));
// גרסה חדשה מחכה עד שהמשתמש לוחץ "עדכן", כדי לא להחליף קבצים באמצע עבודה
// הדף שביקש עדכון אמור להתרענן לבד. אם אחרי רגע הוא עדיין פתוח בגרסה הישנה, מרעננים אותו מכאן
const swap = async id => { await self.skipWaiting(); await new Promise(r => setTimeout(r, 1500)); const c = id && await self.clients.get(id); await c?.navigate?.(c.url).catch(() => {}); };
self.addEventListener('install', e => e.waitUntil(fill()));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => /^(singleline-|panels-|ptk-cache-)/.test(x) && x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
// אפליקציה אחרת באותו אתר עלולה למחוק את המטמון שלנו. בכל פתיחה בודקים, ומשלימים אם חסר
self.addEventListener('message', e => { if (e.data === 'update') e.waitUntil(swap(e.source?.id)); if (e.data === 'heal') e.waitUntil(caches.open(C).then(async c => { if (!await c.match('index.html')) await fill(); }).catch(() => {})); });
self.addEventListener('fetch', e => { const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.endsWith('/news.json')) return; e.respondWith(caches.open(C).then(async c => (await c.match(e.request, { ignoreSearch: true })) || (e.request.mode === 'navigate' && await c.match('index.html')) || fetch(e.request))); });
