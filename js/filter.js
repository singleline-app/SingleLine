// סינון בבחירה מרובה. בתוך אותו סינון מספיקה התאמה אחת (דרומי או צפוני), ובין סינונים שונים צריך את כולם (דרומי, וגם קומה 3).
import { $, esc, ic, dialog } from './util.js';
import { D } from './store.js';
import { floorsOf } from './search.js';
export const inBld = (p, b) => p.bld === b || (b === 'דיור מוגן' && p.bld.startsWith(b));
// בניינים וקומות של גיליון או הערה: מה שרשום אצלם, ומה שרשום בלוחות שמקושרים אליהם
const memo = new WeakMap();
export function place(o, kind) {
  let r = memo.get(o); if (r) return r; const L = D.idx.filter(x => kind === 'file' ? x.p.files.includes(o.id) : x.p.notes.includes(o.n)), t = String(o.bld || ''), parts = t.split(/[,;/+]| ו(?=[א-ת]{4})/).map(s => s.trim()).filter(s => s.length > 2), fl = String(o.floor || '');
  const bld = new Set(L.map(x => x.p.bld)); for (const b of new Set(D.panels.map(p => p.bld).filter(Boolean))) if (t.includes(b) || parts.some(s => b.includes(s))) bld.add(b);
  const own = fl ? floorsOf(/קומ|מרתף|מינוס|גג|קרקע/.test(fl) ? fl.replace(/^(גג|קרקע)/, 'קומת $1') : 'קומה ' + fl) : new Set(); r = { bld, fl: own.size ? own : new Set(L.flatMap(x => [...x.floors])), n: L.length }; memo.set(o, r); return r;
}
// opts: [ערך, שם, כמות]. מחזיר רשימה, או null בביטול
export const pick = (title, opts, val) => dialog(title, `<div class="mf">${opts.map(([v, l, n]) => `<label><input type="checkbox" value="${esc(v)}" ${val.includes(v) ? 'checked' : ''}><span>${esc(l)}</span><small>${n}</small></label>`).join('') || '<p class="hint">אין מה לסנן כאן.</p>'}</div>`, {
  foot: '<button class="pri" data-ok>הצג</button><button data-none>נקה בחירה</button>', init(d, close) { $('[data-ok]', d).onclick = () => close([...d.querySelectorAll('.mf input:checked')].map(i => i.value)); $('[data-none]', d).onclick = () => d.querySelectorAll('.mf input').forEach(i => { i.checked = false; }); }
});
export const button = (k, l, v) => `<button class="fb ${v.length ? 'on' : ''}" data-a="flt" data-x="${k}" aria-label="סינון לפי ${l}${v.length ? ', נבחרו ' + v.length : ''}"><span>${l}</span>${v.length ? `<b>${v.length}</b>` : ic('down')}</button>`;
