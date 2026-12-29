// ייצוא מלא: אותם שני קובצי אקסל שבתיקייה, עם כל מה שהשתנה באפליקציה
import { editXlsx } from './xlsx.js';
import { COLS } from './importer.js';
import * as S from './store.js';
import { fetchFile } from './cloud.js';
const XL = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', T = v => Array.isArray(v) ? v.join(', ') : String(v ?? '').trim(), sq = t => String(t ?? '').replace(/\s+/g, ' ').trim();
const N = [['n', 'מספר'], ['type', 'סוג'], ['bld', 'בניין'], ['floor', 'קומה'], ['panel', 'לוח'], ['files', 'קובץ בזיו'], ['at', 'מיקום'], ['mark', 'מספר ההערה בשרטוט'], ['text', 'מה הבעיה'], ['ask', 'מה מבקשים מהיועץ'], ['status', 'סטטוס'], ['urg', 'דחיפות']];
const MISS = [['bld', 'בניין'], ['name', 'שם הלוח'], ['desc', 'תיאור'], ['feeds', 'קומה'], ['cell', 'משבצת בסכמה'], ['from', 'מוזן מ'], ['brk', 'מפסק'], ['cable', 'כבל'], ['plan', 'תוכנית הקומה'], ['note', 'הערה'], ['notes', 'הערות ליועץ, מספר'], ['loc', 'היכן הוא נמצא פיזית']];
const NOLOC = [['bld', 'בניין'], ['name', 'שם הלוח'], ['desc', 'תיאור'], ['feeds', 'קומה או אזור שהוא מזין'], ['from', 'מוזן מ'], ['sheet', 'גיליון הלוח'], ['cell', 'משבצת בסכמה'], ['loc', 'מה רשום על המיקום'], ['note', 'הערה'], ['notes', 'הערות ליועץ, מספר']];
const isMiss = p => p.state.startsWith('לוח חסר'), isNo = p => p.state === 'לוח בלי מיקום';
function keyed(list, f) { const n = new Map(); return list.map(x => { let k = f(x); const c = (n.get(k) || 0) + 1; n.set(k, c); return [c > 1 ? k + '#' + c : k, x]; }); }
// מעדכן גיליון שהשורות שלו הן בדיוק שורות הבסיס, לפי הסדר
function main(api, base, now, cols, like) {
  const by = new Map(now.filter(v => v.bk).map(v => [v.bk, v])), ix = cols.map(c => api.head.findIndex(h => sq(h) === c[1])), diff = []; const all = [...api.rows];
  base.forEach(([k, x], i) => { const r = all[i], v = by.get(k); if (!r) return; if (!v) { api.del(r); return; } cols.forEach(([f], j) => { if (ix[j] >= 0 && T(v[f]) !== T(x[f])) r.set(ix[j], f === 'n' ? +v[f] : T(v[f])); }); diff.push([r, v, x]); });
  for (const v of now.filter(v => !v.bk)) { const r = api.add(like?.(all, v) || all.at(-1)); cols.forEach(([f], j) => { if (ix[j] >= 0) r.set(ix[j], f === 'n' ? +v[f] : T(v[f])); }); diff.push([r, v, null]); } return diff;
}
// גיליונות "לוחות חסרים" ו"לוחות בלי מיקום": מסירים מה שנסגר, מעדכנים מה שהשתנה, מוסיפים מה שחדש
function side(api, base, now, cols, test, tag, more) {
  const by = new Map(now.filter(v => v.bk).map(v => [v.bk, v])), bi = api.ix('בניין'), ni = api.ix('שם הלוח'), ix = cols.map(c => api.ix(c[1])), old = new Map(base.map(([k, x]) => [T(x.bld) + '|' + T(x.name), [k, x]])), has = new Set(), rows = [...api.rows], floor = v => T(v).replace(/^בניין \S+, /, '');
  for (const r of rows) { const e = old.get(r.get(bi) + '|' + r.get(ni)); if (!e) continue; const [k, x] = e, v = by.get(k); if (!v || (test(x) && !test(v))) { api.del(r); continue; } has.add(v.key); cols.forEach(([f], j) => { if (ix[j] >= 0 && T(v[f]) !== T(x[f])) r.set(ix[j], f === 'feeds' ? floor(v[f]) : T(v[f])); }); more?.(r, v, x); }
  const was = new Map(base); for (const v of now) if (test(v) && !has.has(v.key) && !(v.bk && test(was.get(v.bk)))) { const r = api.add(rows.at(-1)); r.set(0, tag); cols.forEach(([f], j) => { if (ix[j] >= 0) r.set(ix[j], f === 'feeds' ? floor(v[f]) : T(v[f])); }); more?.(r, v, null); }
}
export async function fullXlsx() {
  const { base, meta } = S.D, src = meta?.src || {}, out = []; if (!base || !src.panels) throw new Error('צריך לטעון פעם אחת את התיקייה "חשמל - מסודר" כדי לייצא באותו מבנה.');
  const bp = keyed(base.panels, p => p.bld + '|' + p.name), P = S.D.panels, si = COLS.findIndex(c => c[0] === 'state');
  out.push(new File([await editXlsx(await fetchFile(src.panels, 'xp'), [
    { sheet: 'איתור לוחות', run(api) {
      const st = api.ix(COLS[si][1]), don = bp.map(([, x], i) => [x, COLS.map((_, j) => api.rows[i]?.cell(j)?.getAttribute('s'))]), L = main(api, bp, P, COLS, (rows, v) => rows.find(r => r.get(st) === v.state));
      // כשהמצב השתנה, השורה מקבלת את הצבעים של שורה דומה באותו מצב
      for (const [r, v, x] of L) if (!x || v.state !== x.state) { const d = (don.find(q => q[0].state === v.state && q[0].other === v.other) || don.find(q => q[0].state === v.state))?.[1]; d?.forEach((c, j) => { if (c && r.cell(j)) r.cell(j).setAttribute('s', c); }); }
      for (const k of new Set(P.flatMap(p => Object.keys(p.extra || {})))) { const i = api.col(k); for (const [r, v] of L) if (r.get(i) !== T(v.extra?.[k])) r.set(i, T(v.extra?.[k])); }
    } },
    { sheet: 'לוחות חסרים', run(api) { const i = api.ix('גם המיקום חסר'); side(api, bp, P, MISS, isMiss, 'נוסף באפליקציה', (r, v, x) => { if (i >= 0 && (!x || x.state !== v.state)) r.set(i, v.state.includes('בלי מיקום') ? 'כן' : 'לא'); }); } },
    { sheet: 'לוחות בלי מיקום', run(api) { side(api, bp, P, NOLOC, isNo, 'סומן באפליקציה'); } },
  ])], 'איתור לוחות.xlsx', { type: XL }));
  if (S.me.notes && src.notes) out.push(new File([await editXlsx(await fetchFile(src.notes, 'xn'), [{ sheet: 'הערות ליועץ', run(api) { const L = main(api, keyed(base.notes, n => String(n.n)), S.D.notes, N, rows => rows.at(-1)), w = api.ix('מי צריך לענות'); for (const [r, , x] of L) if (!x && w >= 0) r.set(w, 'היועץ, בר עקיבא'); } }])], 'הערות ליועץ.xlsx', { type: XL }));
  return out;
}
