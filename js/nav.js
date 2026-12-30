// "אחורה" של הטלפון והדפדפן: כל פעולה היא צעד אחד. שכבה (חלון, כלי, סינון) מוסיפה רשומה להיסטוריה, ו"אחורה" סוגר רק אותה.
let n = 0, at = history.state?.l, wait = 0, skip = 0, queue = []; const L = [];
const write = s => { if (skip) { queue.push(s); return; } if (wait) { clearTimeout(wait); wait = 0; history.replaceState(s, ''); } else history.pushState(s, ''); at = s?.l; };
const back = k => { skip++; history.go(-k); };
export const push = s => write(s);
export const replace = s => { history.replaceState(s, ''); at = s?.l; };
// פותח שכבה. מחזיר פונקציה לסגירה מהקוד. close נקרא רק כשהמשתמש לחץ "אחורה"
export function layer(close) {
  const id = Date.now().toString(36) + ++n; write({ ...(queue.at(-1) || history.state), l: id }); L.push({ id, close });
  const off = () => {
    const i = L.findIndex(x => x.id === id); if (i < 0) return; L.splice(i, 1); const q = queue.findIndex(s => s.l === id); if (q >= 0) { queue.splice(q, 1); return; }
    // ההסרה מחכה רגע: אם נפתחת מיד שכבה אחרת, היא תופסת את המקום
    if (at === id && !wait) wait = setTimeout(() => { wait = 0; if (at === id) back(1); }, 60);
  };
  off.id = id; return off;
}
// שכבה שתלויה במצב: נפתחת כשהמצב נדלק ונסגרת כשהוא נכבה
const W = new Map();
export function watch(key, on, close) { const r = W.get(key); if (on && !r) W.set(key, layer(() => { W.delete(key); close(); })); else if (!on && r) { W.delete(key); r(); } }
// יציאה ממסך שלם, גם כשיש מעליו שכבה פתוחה
export function up() {
  const k = at ? 2 : 1; if (wait) { clearTimeout(wait); wait = 0; } const t = L.at(-1); if (at && t?.id === at) { L.pop(); for (const [a, r] of W) if (r.id === t.id) W.delete(a); } at = undefined; history.go(-k);
}
export function init(apply) {
  addEventListener('popstate', e => {
    const was = at, s = e.state; at = s?.l;
    if (skip) { skip--; const Q = queue; queue = []; if (!skip) Q.forEach(write); else queue = Q; return; }
    if (wait) { clearTimeout(wait); wait = 0; }
    const top = L.at(-1); let own = false; if (was && top?.id === was && at !== was) { L.pop(); own = true; top.close(); }
    // רשומה של שכבה שכבר נסגרה: ממשיכים אחורה
    if (at && !L.some(x => x.id === at)) return history.back();
    if (!own) apply(s);
  });
}
