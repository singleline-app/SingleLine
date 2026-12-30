// חיפוש חופשי בעברית. מבין מספר, חלק משם, קומה, בניין, מצב, שאלות ("האם יש", "איפה", "מי מזין") וכמה לוחות בבת אחת.
const FIN = { 'ם': 'מ', 'ן': 'נ', 'ץ': 'צ', 'ף': 'פ', 'ך': 'כ' };
const clean = t => String(t ?? '').toLowerCase().replace(/[\u0591-\u05C7]/g, '').replace(/[׳'"״`’”“]/g, '');
export const norm = t => clean(t).replace(/[םןץףך]/g, c => FIN[c]).replace(/י{2,}/g, 'י').replace(/ו{2,}/g, 'ו');
const flat = t => norm(t).replace(/[\s\-_/()+,:]+/g, '');
export const words = t => (norm(t).replace(/([a-zא-ת])(\d)/g, '$1 $2').replace(/(\d)([a-zא-ת])/g, '$1 $2').match(/\d+(?:\.\d+)*|\p{L}+/gu) || []);
export const nums = t => String(t ?? '').match(/\d+(?:\.\d+)*/g) || [];
export const mainNumber = name => nums(name).sort((a, b) => b.length - a.length)[0] || '';
const isNum = t => /^\d+(\.\d+)*$/.test(t), isHe = t => /^[א-ת]+$/.test(t);
function stem(w) {
  if (!isHe(w)) return w; let s = w;
  if (s.length > 5) s = s.replace(/(ימ|ות)$/, ''); else if (s.length === 5) s = s.replace(/(ימ|ות)$/, '');
  if (s.length > 3) s = s.replace(/ה$/, '').replace(/ית$/, 'י'); return s;
}
// "במספרה", "והמספרה" -> "מספרה"
const bare = w => { const o = [w]; if (isHe(w)) for (let s = w, i = 0; i < 3 && s.length > 3 && /^[והבלמשכ]/.test(s); i++) { s = s.slice(1); o.push(s); } return o; };
function lev1(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false; let i = 0; while (i < a.length && a[i] === b[i]) i++;
  const x = a.slice(i), y = b.slice(i); return x.slice(1) === y || x === y.slice(1) || x.slice(1) === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}
// ביטויים שאנשים אומרים, והשם שמופיע ברשימה
const PHRASE = [[/אול(?:ם|מות)\s+(?:ה)?(?:כנסים|אירועים|הרצאות|מופעים)/g, 'אולם'], [/בית\s+תפילה/g, 'בית כנסת'], [/(?:ג'ים|ג׳ים|גים|מכון כושר|אולם כושר)(?=\s|$)/g, 'חדר כושר'], [/מיזוג(?:\s+האוויר|\s+אוויר|\s+אויר)?|מזגנים|מזגן/g, 'מא'], [/עמדות?\s+טעינה|רכב(?:ים)?\s+חשמלי(?:ים)?/g, 'טעינת מכוניות'], [/בית\s+קפה/g, 'קפיטריה'], [/שחרור\s+עשן/g, 'שחרור_עשן'], [/בית\s+כנסת/g, 'בית_כנסת'], [/חדר\s+כושר/g, 'חדר_כושר']];
const SYN = [['אולמ', 'כנסימ', 'אירועימ', 'הרצאות'], ['ספריה', 'ספרי', 'סיפריה'], ['מספרה', 'ספר', 'ברבר', 'מספרת'], ['מרפאה', 'רופא', 'מרפאת'], ['מכבסה', 'כביסה'], ['קפיטריה', 'מזנונ', 'מטבחונ'], ['ריקוד', 'מחול'], ['ברידג', 'קלפימ'], ['גנרטור', 'דיזל'], ['מפוחימ', 'מפוח', 'מאוררימ', 'מאורר', 'אורור'], ['מעליות', 'מעלית'], ['בזק', 'תקשורת'], ['שנאי', 'שנאימ', 'טרפו', 'טרנספורמטור'], ['סאונה', 'ספא'], ['דירתי', 'דירה', 'דירות'], ['חירומ', 'חרומ'], ['משאבות', 'משאבה', 'משאבת'], ['ראשי', 'ראשימ', 'ראשית'], ['מסחר', 'חנות', 'חנויות'], ['גג', 'גגות'], ['מא', 'hvac', 'יטא', 'vrf'], ['מחסנימ', 'מחסנ'], ['אחיות', 'אשפוז']];
const synMap = new Map(); for (const g of SYN) for (const w of g) synMap.set(norm(w), g.map(norm));
const FILL = new Set('לוח לוחות הלוח הלוחות מספר מס של את עמ על אל לי לנו יש איפה היכנ האמ איזה אילו אלו מה מהו מי כל רק גמ או אני אתה רוצה צריכ מחפש חפש תחפש חפשי מצא תמצא תביא הבא תנ תנ הבא להביא תראה הראה הצג תציג רשימת רשימה בבקשה כמה נמצא נמצאימ נמצאת הוא היא המ קיימ קיימימ שיש בנינ הבנינ בבנינ מבנה במבנה קומה קומת קומות בקומה בקומת בקומות חשמל החשמל כבל מפסק שנמצא שנמצאימ ששיכ שיכ השיכימ ששיכימ לגבי בשמ שמ the panel find show me is where'.split(' ').map(norm));

const ORD = { ראשונה: '1', אחת: '1', שניה: '2', שנייה: '2', שתיים: '2', שלישית: '3', שלוש: '3', רביעית: '4', ארבע: '4', חמישית: '5', חמש: '5', שישית: '6', שש: '6', שביעית: '7', שבע: '7', שמינית: '8', שמונה: '8', תשיעית: '9', תשע: '9' };
const FL = '(?:קרקע|גג|עליונה|[abאב](?![a-zא-ת])|-?\\d{1,2}(?![\\d.])|' + Object.keys(ORD).join('|') + ')';
const code = x => x === 'קרקע' ? '0' : x === 'גג' || x === 'עליונה' ? 'R' : x === 'א' ? 'A' : x === 'ב' ? 'B' : ORD[x] || (x === 'a' || x === 'b' ? x.toUpperCase() : x);
export const FLOORS = ['-2', '-1', '0', 'A', 'B', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'R'];
export const floorName = c => c === '0' ? 'קומת קרקע' : c === 'R' ? 'קומת גג' : c[0] === '-' ? 'מרתף מינוס ' + c[1] : 'קומה ' + c;
const FR = new RegExp(`(?:^|[^א-ת])[ובלמהש]{0,2}(?:קומה|קומת|קומות)\\s+(${FL}(?:\\s*(?:,|עד|ו-?|-)?\\s*(?:(?:ו)?מרתף מינוס \\d|${FL}))*)`, 'g');
const BR = /(?:מרתף\s*)?(?:מינוס\s*|(?<=^|[\s,(])-)(\d)(?![\d.])/g;
// כל הקומות שמוזכרות בטקסט, כולל טווח "1 עד 6"
export function floorsOf(t, cut) {
  let s = clean(t); const out = new Set();
  s = s.replace(BR, (m, d) => { if (+d > 2) return m; out.add('-' + d); return ' ' + (cut ? '' : ',') + ' '; });
  s = s.replace(FR, (m, list) => {
    const parts = list.match(new RegExp(`עד|${FL}`, 'g')) || []; let prev = null, range = false;
    for (const p of parts) { if (p === 'עד') { range = true; continue; } const c = code(p); if (range && prev !== null) { const a = prev === '0' ? 0 : +prev, b = +c; for (let i = a; i <= b && i < 20; i++) out.add(String(i)); } out.add(c); prev = c; range = false; }
    return ' ';
  });
  if (cut && /(^|\s)[בלה]{0,2}מרתף(?=\s|$)/.test(s) && ![...out].some(c => c[0] === '-')) { out.add('-1'); out.add('-2'); }
  if (cut) s = s.replace(/(^|\s)[בלה]{0,2}(מרתף|מרתפים)(?=\s|$)/g, ' ');
  return cut ? { floors: out, rest: s } : out;
}
const BLD = [['דרומי', 'דרומי|הדרומי|דרום'], ['צפוני', 'צפוני|הצפוני|צפון'], ['מרכזי', 'מרכזי|המרכזי|מרכז(?!\\s+יצירה)'], ['סיעודי', 'סיעודי|הסיעודי'], ['טיגארט', 'טיגארט|הטיגארט|טיגרט|טיגארד|טיגרד'], ['פיתוח שטח', 'פיתוח שטח']];
const W = { name: 10, desc: 9, files: 6, type: 4, bld: 5, loc: 5, feeds: 5, from: 1.5, rest: 1 };
export const FIELD_HE = { name: 'שם', desc: 'תיאור', files: 'גיליון הלוח', type: 'סוג', bld: 'בניין', loc: 'מיקום', feeds: 'מה הוא מזין', from: 'מוזן מ', rest: 'פרטים' };

function expand(name) { const m = /(\d+)(\.\d+)?\s*עד\s*(?:[A-Z\-]*)(\d+)(\.\d+)?/.exec(name); if (!m || +m[3] - +m[1] > 60) return []; const o = []; for (let i = +m[1]; i <= +m[3]; i++) o.push(i + (m[2] || '')); return o; }
export function index(p, fileText = '') {
  const f = { name: p.name.replace(/\(?ללא מספר\)?|מס'/g, ' '), desc: p.desc, files: [p.sheet, fileText].join(' '), type: p.type, bld: p.bld, loc: p.loc, feeds: p.feeds, from: p.from, rest: [p.fromLoc, p.plan, p.cable, p.brk, p.main, p.kind, p.cell, p.note, p.state, ...Object.values(p.extra || {})].join(' ') };
  const w = {}; for (const k in f) { w[k] = words(f[k].replace(/בית\s+כנסת|בית הכנסת/g, '$& בית_כנסת').replace(/חדר\s+(ה)?כושר/g, '$& חדר_כושר').replace(/שחרור עשן/g, '$& שחרור_עשן')); w[k].push(...(f[k].match(/בית\s+ה?כנסת/) ? ['ביתכנסת'] : []), ...(f[k].match(/חדר\s+ה?כושר/) ? ['חדרכושר'] : []), ...(f[k].match(/שחרור עשן/) ? ['שחרורעשנ'] : [])); }
  w.name.push(...expand(p.name)); if (/מ"א|מ״א|יט"א/.test(p.desc + p.name)) w.desc.push('מא');
  return { p, w, fl: flat(p.name), rf: flat([p.from, p.sheet, fileText, p.cable, p.brk, p.main, p.plan, p.cell, p.note, ...Object.values(p.extra || {})].join('|')), floors: new Set([...floorsOf(p.loc), ...floorsOf(p.feeds), ...floorsOf(p.name)]) };
}
function wordScore(fw, q) {
  if (fw === q) return 1;
  if (isNum(q)) return isNum(fw) ? (fw.startsWith(q + '.') ? .85 : q.length > 1 && fw.startsWith(q) ? .3 : 0) : 0;
  if (isNum(fw)) return 0; const a = stem(fw), b = stem(q);
  if (a === b) return .9; if (q.length > 1 && fw.startsWith(q)) return .75; if (b.length > 2 && a.startsWith(b)) return .7;
  if (q.length > 2 && fw.includes(q)) return .5; if (b.length > 3 && a.length > 3 && lev1(a, b)) return .35; return 0;
}
function tokScore(x, tok) {
  if (tok.flat && x.fl.includes(tok.flat)) return { s: x.fl === tok.flat ? 14 : 9, f: 'name' };
  let best = 0, bf = '', fz = false;
  for (const k in x.w) for (const fw of x.w[k]) for (const [q, m] of tok.alt) { const v = wordScore(fw, q); if (!v || (m === .8 && v < .9) || (m < 1 && v < .75) || (v === .3 && (k === 'rest' || k === 'from'))) continue; if (v < .4 && !isNum(q) && k !== 'name' && k !== 'desc') continue; const s = v * m * W[k]; if (s > best) { best = s; bf = k; fz = v < .4; } }
  if (best < 1.7 && tok.flat?.length > 2 && x.rf.includes(tok.flat)) return { s: 1.7, f: 'rest' };
  return { s: best, f: bf, fz };
}
function token(w) {
  const alt = new Map(), add = (q, m) => { if (q && (alt.get(q) || 0) < m) alt.set(q, m); };
  if (isNum(w)) add(w, 1); else for (const [i, b] of bare(w).entries()) { add(b, i ? .92 : 1); for (const s of synMap.get(b) || synMap.get(stem(b)) || []) add(s, .8); }
  return { w, alt: [...alt] };
}
// מקלדת באנגלית במקום עברית: "kuj" -> "לוח"
const KB = Object.fromEntries([...'qwertyuiopasdfghjkl;zxcvbnm,.'].map((c, i) => [c, [...`/'קראטוןםפשדגכעיחלךףזסבהנמצתץ`][i]]));
const swapKb = s => [...s.toLowerCase()].map(c => KB[c] ?? c).join('');

function parse(q) {
  let s = ' ' + clean(q).replace(/[?!]/g, ' ') + ' '; const o = { ask: '', state: '', kind: '', bld: '', floors: new Set() };
  if (/(מאיפה|מהיכן|ממה|מאיזה לוח|מי מזין|מה מזין את|איזה לוח מזין|מקור ההזנה)/.test(s) && !/מוזנים מ/.test(s)) o.ask = 'src'; else if (/(מוזנים|מוזנות|ניזונים)|(מוזן מ)|(מה|אילו|איזה)\s.*\sמזין\s|מזין\s*$/.test(s)) o.ask = 'kids';
  else if (/(^|\s)(איפה|היכן)\s/.test(s)) o.ask = 'where'; else if (/(^|\s)כמה\s/.test(s)) o.ask = 'count'; else if (/(^|\s)(האם|יש)\s/.test(s)) o.ask = 'exists';
  s = s.replace(/מאיפה|מהיכן|מאיזה לוח|מי מזין|ממה|מזינים|מזין|מוזנים|מוזנות|מוזן|ניזונים|מקבלים?|ניזון|מקור ההזנה/g, ' ');
  const st = (re, v) => { if (re.test(s)) { o.state = v; s = s.replace(re, ' '); } };
  st(/(בלי|ללא|אין להם|אין לו|שאין להם|חסרי?)\s+(גיליון|גליון|גיליונות|שרטוט|סכמה)/, 'miss'); st(/(^|\s)ה?(חסרים|חסרות)(?=\s)/, 'miss'); st(/(בלי|ללא)\s+מיקום/, 'loc'); st(/(עם|יש)\s+(גיליון|גליון)/, 'has'); st(/(עם\s+)?(הערות\s+|הערה\s+)?(דחופות|דחופים|דחופה|דחוף)/, 'urg'); st(/(^|\s)ה?מועדפים(?=\s)/, 'fav');
  if (/(בלתי|לא|ב\.)\s*חיוני(ים|ות|ת)?/.test(s)) { o.kind = 'בלתי חיוני'; s = s.replace(/(בלתי|לא|ב\.)\s*חיוני(ים|ות|ת)?/, ' '); } else if (/(^|\s)ה?חיוני(ים|ות|ת)?(?=\s)/.test(s)) { o.kind = 'חיוני'; s = s.replace(/(^|\s)ה?חיוני(ים|ות|ת)?(?=\s)/, ' '); }
  for (const [r, t] of PHRASE) s = s.replace(r, t);
  const F = floorsOf(s, true); o.floors = F.floors; s = F.rest;
  if (/(^|\s)[בלה]{0,2}קרקע(?=\s)/.test(s)) { o.floors.add('0'); s = s.replace(/(^|\s)[בלה]{0,2}קרקע(?=\s)/, ' '); }
  for (const [b, re] of BLD) { const r = new RegExp(`(^|\\s)(?:ב?ב(?:ניין|נין|יניין)\\s+)?[בלמ]?(?:${re})(?=\\s)`); if (r.test(s)) { o.bld = b; s = s.replace(r, ' '); break; } }
  const m = /(^|\s)(?:ב?בניין|ב?בנין|ב?מבנה)\s+[בה]?(משרדים|חניון|חניונים|דיור מוגן)(?=\s)|(^|\s)ב(משרדים|חניון)(?=\s)/.exec(s); if (m && !o.bld) { o.bld = (m[2] || m[4]).replace('חניונים', 'חניון'); s = s.replace(m[0], ' '); }
  s = s.replace(/_/g, '');
  const toks = []; for (let raw of s.trim().split(/\s+/)) { raw = raw.replace(/^[בלמהוש]{1,2}-?(?=[a-z\d])/, '');
    const ws = words(raw).filter(w => !FILL.has(w)); if (!ws.length) continue;
    if (/^(?=.*[a-z])(?=.*\d)[a-z0-9.\-/()]+$/.test(raw)) { const t = token(flat(raw)); t.flat = flat(raw); t.raw = raw.toUpperCase(); t.parts = ws.map(token); toks.push(t); } else for (const w of ws) if (w.length > 1 || isNum(w) || /[a-z]/.test(w)) toks.push(token(w));
  }
  o.toks = toks; return o;
}
const passBld = (p, b) => !b || p.bld.includes(b) || new RegExp('בניין ' + b).test(p.feeds + ' ' + p.name) || (p.name + p.desc).includes(b);
const passFloor = (x, f) => !f.size || [...f].some(c => x.floors.has(c));
const passKind = (p, k) => !k || (k === 'חיוני' ? /(^|\+ )חיוני/.test(p.kind) : p.kind.includes(k));
const cmp = (a, b) => b.s - a.s || a.x.p.name.localeCompare(b.x.p.name, 'he', { numeric: true });
function match(pool, toks) {
  const hits = [], more = [];
  for (const x of pool) {
    let s = 0, lo = 99, fz = false; const why = new Set(), by = [], sc = [];
    for (const t of toks) { let r = tokScore(x, t); if (!r.s && t.parts) { const ps = t.parts.map(q => tokScore(x, q)); if (ps.every(q => q.s >= 2)) r = { s: Math.min(...ps.map(q => q.s)) * .8, f: ps[ps.length - 1].f, fz: true }; } if (!r.s) { lo = 0; break; } s += r.s; lo = Math.min(lo, r.s); why.add(r.f); by.push(r.f); sc.push(r.s); fz ||= r.fz; }
    if (lo) (lo >= 1.6 ? hits : more).push({ s, x, fz, by, sc, why: [...why] });
  }
  // התאמה חזקה בשם או בתיאור: אזכורים אגביים עוברים ל"מוזכר גם ב"
  hits.sort(cmp); const top = hits[0]; if (top && !top.fz) { const num = toks.some(t => isNum(t.w)); for (let i = hits.length - 1; i > 0; i--) { const h = hits[i]; if (h.fz || (!num && h.s < top.s * .62 && !h.why.some(f => f === 'name' || f === 'desc' || f === 'bld'))) more.push(...hits.splice(i, 1)); } }
  // חיפוש מספר שנמצא בשם של לוח: לוחות שהמספר רק מוזכר אצלם (למשל בשם של גיליון משותף) עוברים ל"מוזכר גם ב"
  const nt = toks.map((t, i) => isNum(t.w) || t.flat ? i : -1).filter(i => i >= 0), at = h => nt.every(i => ['name', 'desc'].includes(h.by[i]));
  if (nt.length && hits.some(h => nt.every(i => h.by[i] === 'name' && h.sc[i] >= 8))) for (let i = hits.length - 1; i >= 0; i--) if (!at(hits[i])) more.push(...hits.splice(i, 1));
  return { hits, more: more.sort(cmp) };
}
const show = w => w.replace('ביתכנסת', 'בית כנסת').replace('חדרכושר', 'חדר כושר').replace('שחרורעשנ', 'שחרור עשן').replace(/[מנצפכ]$/, c => ({ מ: 'ם', נ: 'ן', צ: 'ץ', פ: 'ף', כ: 'ך' }[c]));
const label = (o, toks) => toks.map(t => show(t.w)).join(' ');
// flt: סינון נוסף מהמסך. state(p, מצב) בודק מצב לוח
export function find(idx, q, flt = () => true, state = () => true) {
  if (/^[a-z;,.\/' ]{3,}$/i.test(q.trim())) { const r = find1(idx, q, flt, state); if (r.groups.length || r.more.length) return r; const k = find1(idx, swapKb(q), flt, state); if (k.groups.length) { k.swapped = swapKb(q); return k; } return r; }
  return find1(idx, q, flt, state);
}
function find1(idx, q, flt, state) {
  const all = idx.filter(x => flt(x)), res = { groups: [], more: [], miss: [], near: [], ask: '', used: null };
  if (!q.trim()) { res.groups.push({ t: '', hits: all.map(x => ({ x, why: [] })) }); return res; }
  const segs = q.split(/[,،;\n]+|\sאו\s/).filter(s => s.trim()).map(s => ({ q: s, o: parse(s) })); if (!segs.length) return res;
  const uniq = k => { const v = [...new Set(segs.map(s => s.o[k]).filter(Boolean))]; return v.length === 1 ? v[0] : ''; }, fs = segs.map(s => s.o.floors).filter(f => f.size), seen = new Set(), msn = new Set();
  res.ask = segs.map(s => s.o.ask).find(Boolean) || ''; res.used = segs[0].o;
  for (const sg of segs) {
    const o = sg.o; o.bld ||= uniq('bld'); o.kind ||= uniq('kind'); o.state ||= uniq('state'); if (!o.floors.size && fs.length === 1) o.floors = fs[0];
    const pool = all.filter(x => passBld(x.p, o.bld) && passFloor(x, o.floors) && passKind(x.p, o.kind) && (!o.state || state(x.p, o.state)));
    const put = (t, r) => { const h = r.hits.filter(a => !seen.has(a.x)); h.forEach(a => seen.add(a.x)); if (h.length) res.groups.push({ t, hits: h }); r.more.forEach(a => msn.add(a)); };
    const filt = [o.bld && 'בניין ' + o.bld, ...[...o.floors].map(floorName), o.kind].filter(Boolean).join(', ');
    if (!o.toks.length) { if (filt || o.state) put(filt, { hits: pool.map(x => ({ x, s: 0, why: [] })), more: [] }); continue; }
    if (o.ask === 'kids') { const cs = o.toks.map(t => t.flat || flat(t.w)), h = all.filter(x => { const fr = flat(x.p.from.replace(/\([^)]*\)/g, '')); return cs.every(c => new RegExp('(^|[^\\d.])' + c.replace(/\./g, '\\.') + '(?![\\d.])').test(fr)); }); if (h.length) { put('מוזנים מ-' + o.toks.map(t => t.raw || show(t.w)).join(' '), { hits: h.map(x => ({ x, s: 0, why: [] })), more: [] }); continue; } }
    const r = match(pool, o.toks); if (r.hits.length) { put(segs.length > 1 ? label(o, o.toks) : '', r); continue; }
    // כמה לוחות בלי פסיקים: "אולם בית כנסת מספרה"
    let i = 0, any = false; const T = o.toks, gs = [], ms = [];
    while (i < T.length) { let j = T.length, h = null; for (; j > i; j--) { const m = match(pool, T.slice(i, j)); if (m.hits.length && m.hits[0].s / (j - i) >= 3) { const top = m.hits[0].s; m.hits = m.hits.filter(a => a.s >= top * .55); h = m; break; } } if (h) { gs.push([label(o, T.slice(i, j)), h]); any = true; i = j; } else { ms.push(show(T[i].w)); i++; } }
    if (any && (T.length > 1)) { gs.forEach(g => put(g[0], g[1])); if (ms.length) res.miss.push(...ms); r.more.forEach(a => msn.add(a)); }
    else if (r.more.length) r.more.forEach(a => msn.add(a));
    else { res.miss.push(label(o, T)); if (pool.length < all.length) { const w = match(all, T); if (w.hits.length) { res.wide = w.hits.slice(0, 12); } } if (!res.wide) res.near.push(...near(idx, T)); }
  }
  res.more = [...msn].filter(a => !seen.has(a.x)); return res;
}
const grams = s => { const t = ' ' + s + ' ', o = new Set(); for (let i = 0; i < t.length - 1; i++) o.add(t.slice(i, i + 2)); return o; };
function near(idx, toks) {
  const out = new Map(); for (const x of idx) for (const t of toks) for (const w of [...x.w.name, ...x.w.desc]) { if (isNum(w) || isNum(t.w) || w.length < 3) continue; const a = grams(w), b = grams(t.w); let n = 0; for (const g of a) if (b.has(g)) n++; const s = 2 * n / (a.size + b.size); if (s >= .45 && s > (out.get(x.p.desc) || 0)) out.set(x.p.desc, s); }
  return [...out].sort((a, b) => b[1] - a[1]).slice(0, 5).map(a => a[0]);
}
export const textMatch = (hay, q) => { const h = flat(hay), hw = words(hay); return q.trim().split(/\s+/).every(t => h.includes(flat(t)) || words(t).filter(w => !FILL.has(w)).every(w => hw.some(x => wordScore(x, w) >= .5) || bare(w).some(b => h.includes(b)))); };
