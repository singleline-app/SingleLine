// עדכוני גרסה. הבדיקה היא מול GitHub, ולא נוגעת ב-Supabase או במכסה שלו
import { ask, esc, toast } from './util.js';
import { VERSION } from './version.js';
let reg = null, last = 0, shown = '', busy = false, going = false;
export const ready = () => !!reg?.waiting;
export const news = async () => { try { const r = await fetch('news.json?t=' + Date.now(), { cache: 'no-store' }); return r.ok ? await r.json() : null; } catch { return null; } };
const idle = () => !document.querySelector('dialog[open]') && document.querySelector('#viewer').hidden && !document.activeElement?.closest?.('form');
async function offer(force) {
  if (!reg?.waiting || busy || going) return; if (!force && !idle()) return void setTimeout(offer, 20000); busy = true; const n = await news();
  if (!force && shown === (n?.v || '?')) { busy = false; return; } shown = n?.v || '?';
  const yes = await ask(`יש גרסה חדשה${n?.v && n.v !== VERSION ? ' ' + n.v : ''}`, 'עדכן עכשיו', 'pri', `${n?.t?.length ? `<p>מה חדש:</p><ul class="tips">${n.t.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}<p class="hint">העדכון לוקח כמה שניות. הנתונים, העריכות והסימונים נשארים. אפשר גם אחר כך, מתוך ההגדרות.</p>`); busy = false;
  if (yes) { going = true; toast('מעדכן…', 9000); reg.waiting?.postMessage('update'); }
}
export async function check(manual) {
  if (!reg) { if (manual) toast('הדפדפן הזה לא תומך בעדכון מתוך האפליקציה. רענן את הדף.'); return; } if (reg.waiting) return offer(manual); if (!manual && Date.now() - last < 6e5) return; last = Date.now();
  if (manual) toast('בודק…', 5000); try { await reg.update(); } catch { if (manual) toast('אין חיבור לאינטרנט'); return; }
  const w = reg.installing; if (w) await new Promise(r => { w.addEventListener('statechange', () => w.state !== 'installing' && r()); setTimeout(r, 60000); });
  if (reg.waiting) return offer(manual); if (manual) toast(`זו הגרסה האחרונה (${VERSION})`);
}
export async function init() {
  if (!('serviceWorker' in navigator) || !isSecureContext) return;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (going) location.reload(); }); reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => null); if (!reg) return;
  reg.addEventListener('updatefound', () => { const w = reg.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(); }); });
  navigator.serviceWorker.controller?.postMessage('heal'); if (reg.waiting && navigator.serviceWorker.controller) offer(); setInterval(() => { if (!document.hidden) check(); }, 18e5); document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
}
