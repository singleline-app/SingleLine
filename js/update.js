// עדכוני גרסה. הבדיקה היא מול GitHub, ולא נוגעת ב-Supabase או במכסה שלו
import { ask, esc, toast } from './util.js';
import { VERSION } from './version.js';
let reg = null, last = 0, shown = '', busy = false, want = false, going = false, stale = false, checking = false, setting = null;
const FLAG = 'singleline.upd', sleep = ms => new Promise(r => setTimeout(r, ms));
const flag = v => { try { if (v) sessionStorage.setItem(FLAG, v); else { const o = sessionStorage.getItem(FLAG); sessionStorage.removeItem(FLAG); return o; } } catch { } };
const newer = (a, b) => { const x = String(a || '').split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
// מוכן לעדכון: גרסה חדשה ירדה ומחכה, או שהיא כבר פעילה והדף הפתוח עוד ישן
export const ready = () => !!reg?.waiting || stale;
export const news = async () => { try { const r = await Promise.race([fetch('news.json?t=' + Date.now(), { cache: 'no-store' }), sleep(8000)]); return r?.ok ? await r.json() : null; } catch { return null; } };
const idle = () => !document.querySelector('dialog[open]') && document.querySelector('#viewer').hidden && !document.activeElement?.closest?.('form');
// הגרסה ששמורה במכשיר, לעומת הגרסה של הדף הפתוח
const look = async () => { try { const m = /'([\d.]+)'/.exec(await (await fetch('js/version.js')).text()); stale = !!navigator.serviceWorker.controller && !!m && newer(m[1], VERSION); } catch { } };
// סגירת חלון מזיזה את ההיסטוריה ומבטלת רענון שקורה באותו רגע. לכן חוזרים על הרענון עד שהוא מצליח
const reload = () => { location.reload(); setInterval(() => location.reload(), 3000); };
async function apply(again) {
  if (going) return; going = true; toast('מעדכן…', 20000); flag(again ? '' : VERSION); await sleep(400);
  if (!reg?.waiting) return reload(); reg.waiting.postMessage('update'); setTimeout(reload, 5000);
}
async function offer(force) {
  if (force) want = true; if (!ready() || busy || going) return; if (!force && !idle()) return void setTimeout(offer, 20000); busy = true; const n = await news();
  if (!want && shown === (n?.v || '?')) { busy = false; return; } want = false; shown = n?.v || '?';
  const yes = await ask(`יש גרסה חדשה${n?.v && n.v !== VERSION ? ' ' + n.v : ''}`, 'עדכן עכשיו', 'pri', `${n?.t?.length ? `<p>מה חדש:</p><ul class="tips">${n.t.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}<p class="hint">העדכון לוקח כמה שניות. הנתונים, העריכות והסימונים נשארים. אפשר גם אחר כך, מתוך ההגדרות.</p>`); busy = false;
  want = false; if (yes) apply();
}
// בדיקה ידנית תמיד מסתיימת בעדכון או בהודעה ברורה
export async function check(manual) {
  if (manual) { if (going) return; if (checking) return toast('בודק…', 9000); if (ready()) return apply(); } else if (checking || Date.now() - last < 6e5) return;
  checking = true; try { await run(manual); } finally { checking = false; }
}
async function run(manual) {
  const say = (t, ms = 6000) => { if (manual) toast(t, ms); }; say('בודק…', 70000); await setup();
  if (!reg) return say('הדפדפן הזה לא תומך בעדכון מתוך האפליקציה. רענן את הדף.'); await look(); if (ready()) return offer(manual);
  last = Date.now(); const n = manual ? await news() : null; if (manual && !n) return say('אין חיבור לאינטרנט, אי אפשר לבדוק כרגע');
  for (let i = 0; i < (manual ? 2 : 1) && !reg.waiting; i++) {
    const r = await Promise.race([reg.update().then(() => 1, () => 0), sleep(15000)]); const w = reg.installing;
    if (w) { await Promise.race([new Promise(r => { w.addEventListener('statechange', () => w.state !== 'installing' && r()); if (w.state !== 'installing') r(); }), sleep(60000)]); if (w.state === 'installing') return say('הגרסה החדשה עוד יורדת. כשתסיים תופיע הודעה.'); }
    else if (r && !(n && newer(n.v, VERSION))) break;
  }
  await look(); if (ready()) { if (manual) toast('', 1); return offer(manual); }
  say(n && newer(n.v, VERSION) ? `גרסה ${n.v} קיימת, אבל ההורדה לא הצליחה. נסה שוב בעוד כמה דקות.` : `אתה הכי מעודכן כרגע (גרסה ${VERSION})`);
}
const setup = () => setting ||= (async () => {
  if (!('serviceWorker' in navigator) || !isSecureContext) return;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (going) reload(); else look().then(() => stale && offer()); }); reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => null); if (!reg) { setting = null; return; }
  reg.addEventListener('updatefound', () => { const w = reg.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(); }); });
  navigator.serviceWorker.controller?.postMessage('heal');
})();
export async function init() {
  await setup(); if (!reg) return; await look(); const from = flag();
  if (from && from === VERSION && ready()) return apply(true); if (from && newer(VERSION, from)) toast(`עודכן לגרסה ${VERSION}`, 5000);
  if (ready() && navigator.serviceWorker.controller) offer(); setInterval(() => { if (!document.hidden) check(); }, 18e5); document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
}
