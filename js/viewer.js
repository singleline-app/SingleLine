import * as pdfjs from '../lib/pdf.min.mjs';
import { $, esc, ic, toast, snack, menu, form, saveFile, safeName, when } from './util.js';
import { fetchFile } from './cloud.js';
import * as S from './store.js';
import * as M from './marks.js';
import * as PG from './pages.js';
import { recognize, snap } from './shapes.js';
import { analyze, decode } from './boards.js';
import * as nav from './nav.js';
import { pdfLib, send } from './exporter.js';
pdfjs.GlobalWorkerOptions.workerSrc = new URL('../lib/pdf.worker.min.mjs', import.meta.url).href;
const V = { doc: null, page: null, tok: 0, sel: new Set(), tool: '', pg: 1 };
const norm = t => String(t).toLowerCase().replace(/[\s_"']/g, '');
const LG = (k, d) => { try { return JSON.parse(localStorage.getItem('singleline.' + k)) ?? d; } catch { return d; } }, LP = (k, v) => localStorage.setItem('singleline.' + k, JSON.stringify(v));
// העדפות תצוגה במכשיר הזה: מי מוסתר, אילו סימונים מוסתרים, והסגנון האחרון
const hideWho = new Set(LG('hw', [])), hideOne = new Set(LG('ho', [])), style = LG('st', { c: '#d32020', w: 3, fs: 20, o: 1, fl: false, share: false });
// קבוצות מוסתרות, הקבוצה שמסמנים בה בכל גיליון, סיבוב התצוגה, והגדרות הכלים. הכול במכשיר בלבד
const hideGrp = new Set(LG('hg', [])), curG = LG('cg', {}), views = LG('rv', {}), opt = { lp: true, sh: true, ...LG('op', {}) }; let byGrp = LG('by', false);
const gk = d => d.file + '|' + (d.g || ''), endsOf = t => (([a, b]) => ({ ...(a && { ls: a }), ...(b && { le: b }) }))(M.hasEnds(t) && style.e?.[t] || []), txt = () => ({ ...(style.b === 0 && { b: 0 }), ...(style.i && { i: 1 }), ...(style.u && { u: 1 }), ...(style.al && { al: style.al }) });
const IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
let clip = [], showAll = true;
const mine = i => i.owner === S.me.id || i.owner === 'local', editable = i => S.can(2) && (mine(i) || S.can(9));
const pageMarks = () => V.file ? S.marksOf(V.file.id, V.pg) : [];
const visible = i => showAll && !hideWho.has(mine(i) ? 'me' : i.owner) && !hideOne.has(i.id) && !hideGrp.has(gk(i.data));

// ---------- לוחות לחיצים על השרטוט ----------
let boardsOf = () => ({ list: [], own: [], all: [], sources: () => [] }), openBoard = () => {}; const seen = new Map(), blo = { on: true, c: '#1f6fd0', ...LG('bl', {}) };
export const setBoards = (f, g) => { boardsOf = f; openBoard = g; };
export const current = () => V.file?.id;
export const view = () => V.file && V.vp && V.k ? { pg: V.pg, k: V.k, x: V.x, y: V.y, m: V.marked } : null;
const leave = () => { const v = view(); if (v) seen.set(V.file.id, v); };
const rx = t => t.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[\s\-_]+/g, '[\\s\\-_]*');
// שם מלא של לוח בכל מקום בטקסט. מספר לבד: רק עם נקודה (61.4) ורק כשהוא כל הטקסט, או אחרי המילה "לוח". כך מספר מעגל או חתך כבל לא נחשבים ללוח
function finder(b, own) {
  const R = b.codes.filter(c => c.length > 2 && !own.includes(c)).map(c => /^[a-z][\w.\-\s]*\d[\w.\-]*$/i.test(c) ? new RegExp('(?<![a-z0-9.]|[a-z0-9]-)' + rx(c) + '(?![a-z0-9]|[.\\-][a-z0-9])') : /[א-ת]{2}/.test(c) && c.length > 4 ? new RegExp('(?<![א-ת])[למ]?-?' + rx(c) + '(?![א-ת\\d])') : null).filter(Boolean), n = b.num;
  if (n && !own.includes(n)) { R.push(new RegExp('לוח\\s*(?:מס[\'׳.]?\\s*)?' + rx(n) + '(?![\\d]|\\.\\d)')); if (n.includes('.') && !['1.5', '2.5'].includes(n)) R.push(new RegExp('^\\s*(?:[למ]\\s*-?\\s*)?' + rx(n) + '\\s*$')); } return R;
}
const cross = (a, b) => Math.min(a[2], b[2]) > Math.max(a[0], b[0]) && Math.min(a[3], b[3]) > Math.max(a[1], b[1]);
function links() {
  const e = $('#viewer .bl'); if (!e) return; e.innerHTML = ''; V.bl = []; V.heads = []; const { list, own, all, sources } = V.boards = boardsOf(V.file), b = $('#viewer [data-a="boards"]'), ed = S.can(3); if (b) b.hidden = !list.length && !ed; if (!V.items) return;
  const at = [], tags = []; if (list.length || own.length) {
    const A = V.file.kind === 'scheme' ? { heads: [], links: [] } : analyze(V.items, { ...V.file, edge: V.vp.width > 1500 ? V.vp.width * .095 : 0 }, all, sources); V.heads = A.heads; for (const l of A.links) at.push({ r: l.r, K: l.K, s: l.s });
    const F = list.map(x => [x.key, finder(x, own)]); for (const i of V.items) { const t = (i.d ??= decode(i.s).t.toLowerCase()), K = F.filter(([, R]) => R.some(r => r.test(t))).map(x => x[0]); if (!K.length || at.some(o => cross(o.r, i.r)) || A.heads.some(h => cross(h.r, i.r))) continue; at.push({ r: i.r, K }); }
    // תגית ליד הכותרת של כל לוח: מי מזין אותו, ואת מי הוא מזין
    const G = new Map(); for (const h of A.heads) { const k = h.r.join(), g = G.get(k) || { r: h.r, P: [] }; if (!g.P.includes(h.k)) g.P.push(h.k); G.set(k, g); } for (const g of G.values()) { const P = all.filter(p => g.P.includes(p.key)), up = [...new Set(P.flatMap(sources))], dn = all.filter(p => sources(p).some(x => P.includes(x))); if (up.length || dn.length) tags.push({ r: g.r, up, dn }); }
    // לוח שהכותרת שלו לא נמצאה: התגית בראש הגיליון, עם שם הלוח
    if (V.file.kind !== 'scheme' && V.pg === 1) { for (const p of all) if (p.files.includes(V.file.id) && !A.heads.some(h => h.k === p.key)) { const up = sources(p), dn = all.filter(x => sources(x).includes(p)); if (up.length || dn.length) tags.push({ r: [V.vp.width / 2, V.vp.height * .07, V.vp.width / 2, V.vp.height * .07 + 26], up, dn, nm: p.name.replace(/ \(ללא מספר\)/, '') + ' ' }); } }
  }
  // תיקונים ידניים: קישור שנוסף, הוחלף או הוסר בעמוד הזה
  const fix = V.file.links?.[V.pg] || []; V.bl = at.filter(l => !fix.some(f => cross(f.r, l.r))).concat(fix.filter(f => f.K.length && f.K.some(k => S.D.panelBy.has(k))).map(f => ({ r: f.r, K: f.K, fix: 1 })));
  e.style.setProperty('--bl', blo.c); e.hidden = !blo.on && !V.fix; for (const { r } of V.bl) { const x = document.createElement('i'); x.style.cssText = `left:${r[0] - 2}px;top:${r[1] - 2}px;width:${r[2] - r[0] + 4}px;height:${r[3] - r[1] + 4}px`; e.append(x); }
  if (!blo.on || V.fix) return; const put = [], nm = (L, w) => L.length === 1 ? L[0].name.replace(/ \(.*/, '') : `${L.length} לוחות`;
  for (const t of tags.sort((a, b) => a.r[1] - b.r[1])) { const z = Math.min(20, Math.max(11, (t.r[3] - t.r[1]) * .62)); let y = t.r[3] + 11; for (const [L, c, w] of [[t.up, '▲', 'מוזן מ: '], [t.dn, '▼', 'מזין: ']]) { if (!L.length) continue; const x = document.createElement('b'); x.dir = 'rtl'; x.textContent = c + ' ' + (t.nm || '') + w + nm(L); x.style.fontSize = z + 'px'; e.append(x); const wd = x.offsetWidth, h = x.offsetHeight, l = Math.min(Math.max(0, (t.r[0] + t.r[2]) / 2 - wd / 2), V.vp.width - wd); while (put.some(q => cross(q, [l, y, l + wd, y + h]))) y += h + 1; const r = [l, y, l + wd, y + h]; x.style.left = l + 'px'; x.style.top = y + 'px'; put.push(r); V.bl.push({ r, K: L.map(p => p.key), tag: 1 }); y += h + 2; } }
}
const boardAt = (p, t) => { let o = null, d = t / V.k; for (const l of V.bl || []) { const q = Math.hypot(Math.max(l.r[0] - p[0], 0, p[0] - l.r[2]), Math.max(l.r[1] - p[1], 0, p[1] - l.r[3])); if (q <= d) { d = q; o = l; } } return o; };
// קופצים לכותרת של הלוח בגיליון הפתוח ומסמנים אותה. מחזיר false אם היא לא נמצאה
export function goBoard(k, s = '', step = true) {
  const H = (V.heads || []).filter(h => h.k === k), h = H.find(x => s && x.s === s) || H.find(x => s === 'v' ? x.s : x.s !== 'v') || H[0]; if (!h) return false; const r = rect(), was = { x: V.x, y: V.y, k: V.k, f: V.file.id };
  if (step) nav.watch('jump', true, () => { if (V.file?.id === was.f && V.vp) { flash(); V.x = was.x; V.y = was.y; V.k = was.k; put(); } });
  const b = viewBox(h.r); V.k = Math.min(1.2, Math.max(V.min, r.width / Math.max(700, (b[2] - b[0]) * 5))); V.x = r.width / 2 - (b[0] + b[2]) / 2 * V.k; V.y = r.height * .3 - (b[1] + b[3]) / 2 * V.k; put(); flash(h.r); return true;
}
function flash(r) { const m = $('#viewer .marks'); m.querySelectorAll('.nt').forEach(x => x.remove()); if (!r) return; const e = document.createElement('i'); e.className = 'on nt'; e.style.cssText = `left:${r[0] - 6}px;top:${r[1] - 6}px;width:${r[2] - r[0] + 12}px;height:${r[3] - r[1] + 12}px`; m.append(e); }
export const showFind = q => { $('#viewer .vfind input').value = q; search(q, true); };
async function boardMenu(K, s) {
  const L = K ? K.map(k => S.D.panelBy.get(k)).filter(Boolean) : V.boards.list, mk = V.marked, my = V.tok; if (K && L.length === 1) return openBoard(L[0].key, mk, s); const DIR = { up: 'מזין את הלוח הזה', down: 'מוזן מהלוח הזה', in: 'מופיע בסכמה' };
  const a = await menu(K ? 'איזה לוח לפתוח?' : 'לוחות מזינים ומוזנים', [...L.map((b, i) => [i + '', { up: 'up', down: 'down' }[b.dir] || 'panel', esc(b.name), esc([DIR[b.dir], b.desc, b.bld].filter(Boolean).join(' · '))]), !K && ['o', 'gear', 'סימון הלוחות על השרטוט', blo.on ? 'מוצג' : 'מוסתר'], !K && S.can(3) && ['f', 'edit', 'תיקון קישורים', 'הוספה, החלפה או הסרה של קישור על השרטוט']]); if (!a || my !== V.tok) return; if (a === 'f') { setTool(''); V.fix = true; tools(); links(); return; } if (a !== 'o') return openBoard(L[+a].key, mk, s);
  const o = await form('סימון הלוחות על השרטוט', [['on', 'סימון הלוחות שאפשר ללחוץ עליהם', { opts: [['1', 'מוצג'], ['', 'מוסתר']], hint: 'גם כשהסימון מוסתר, הלחיצה על שם הלוח עובדת.' }], ['c', 'צבע הסימון', { type: 'color' }]], { on: blo.on ? '1' : '', c: blo.c }); if (o) { blo.on = !!o.on; blo.c = o.c; LP('bl', blo); links(); }
}
// מצב תיקון: לחיצה על קישור מחליפה או מסירה אותו, ולחיצה על טקסט אחר מוסיפה קישור. נשמר על הגיליון ומשותף לכולם
async function fixAt(p) {
  const l = boardAt(p, 6), t = l || V.items?.map(i => ({ r: i.r, d: Math.hypot(Math.max(i.r[0] - p[0], 0, p[0] - i.r[2]), Math.max(i.r[1] - p[1], 0, p[1] - i.r[3])) })).filter(i => i.d < 14 / V.k).sort((a, b) => a.d - b.d)[0], r = (t?.r || [p[0] - 30, p[1] - 10, p[0] + 30, p[1] + 10]).map(v => Math.round(v)), id = V.file.id, pg = V.pg;
  const nm = x => x.name + ' · ' + x.bld, all = V.boards.all, o = await form(l ? 'החלפת קישור' : 'קישור חדש ללוח', [['b', 'הלוח שייפתח בלחיצה', { list: all.map(nm), hint: l ? 'כדי להסיר את הקישור, השאר ריק.' : 'מתחילים להקליד שם או מספר, ובוחרים מהרשימה.' }]], { b: l ? nm(S.D.panelBy.get(l.K[0]) || { name: '', bld: '' }) : '' }, { check: v => { if (v.b ? !all.some(x => nm(x) === v.b) : !l) throw new Error('בחר לוח מהרשימה.'); } }); if (!o) return;
  const f = S.D.fileBy.get(id), k = all.find(x => nm(x) === o.b)?.key, L = (f.links?.[pg] || []).filter(x => !cross(x.r, r)); L.push({ r, K: k ? [k] : [] }); await S.save([S.patch('file', f, { links: { ...(f.links || {}), [pg]: L } })], 'תיקון קישור'); toast(k ? 'הקישור נשמר' : 'הקישור הוסר');
}
export async function open(file, { marked = false, find = '', page = 1, mark = '', note = '', back = false, board = '', field = '' } = {}) {
  leave(); const was = back && (back.k ? back : seen.get(file.id)); if (was) { page = was.pg; marked = was.m; }
  if (V.poly) finish(); V.baseTask?.cancel(); const my = ++V.tok, box = $('#viewer'), same = V.file?.id === file.id && !box.hidden; V.file = file; V.marked = marked && !!file.marked || !file.clean; V.find = find; V.pg = page; V.sel.clear(); if (!same) V.tool = ''; V.pick = null; V.fix = false; V.bl = V.items = V.vp = V.page = V.blob = null; V.k = 0; V.pv = false; if (!same) { V.fs = false; box.classList.remove('fs', 'ft'); } free();
  box.hidden = false; document.body.classList.add('lock'); const both = file.clean && file.marked;
  box.innerHTML = `<div class="vbar"><button class="ib" data-a="close" aria-label="חזרה">${ic('back')}</button><div class="vt"><b>${esc(file.title)}</b><span dir="ltr">${esc(file.code)}</span></div>
   ${both ? `<div class="seg"><button data-a="clean" class="${V.marked ? '' : 'on'}">נקי</button><button data-a="marked" class="${V.marked ? 'on' : ''}">עם הערות</button></div>` : ''}
   <button class="ib" data-a="boards" aria-label="לוחות מזינים ומוזנים" title="לוחות מזינים ומוזנים" hidden>${ic('panel')}</button><button class="ib" data-a="layers" aria-label="סימונים: מי רואים" title="סימונים">${ic('layers')}</button><button class="ib" data-a="share" aria-label="שליחה, הדפסה והורדה" title="שליחה, הדפסה והורדה">${ic('share')}</button></div>
   ${S.can(2) ? `<div class="vtools" role="toolbar" aria-label="כלי סימון"><button data-t="" title="הזזה ובחירה">${ic('hand')}</button>${M.TOOLS.map(t => `<button data-t="${t[0]}" title="${t[2]}" aria-label="${t[2]}">${ic(t[1])}</button>`).join('')}<i></i><button data-a="undo" title="ביטול (Ctrl+Z)" aria-label="ביטול">${ic('undo')}</button><button data-a="redo" title="החזרה (Ctrl+Y)" aria-label="החזרה">${ic('redo')}</button><button data-a="opts" title="הגדרות סימון" aria-label="הגדרות סימון">${ic('gear')}</button>${V.marked && S.can(3) ? `<button data-a="pick" title="הסרת סימונים שכבר קיימים בקובץ">${ic('trash')}<span>סימון קיים</span></button>` : ''}</div>` : ''}
   <div class="fsb"><button class="ib" data-a="full" aria-label="יציאה ממסך מלא" title="יציאה ממסך מלא">${ic('unfull')}</button>${S.can(2) ? `<button class="ib" data-a="fst" aria-label="כלי סימון" title="כלי סימון">${ic('edit')}</button>` : ''}</div>
   <div class="stage"><div class="world"><canvas class="base"></canvas></div><canvas class="hi"></canvas><div class="bl"></div><div class="marks"></div><svg class="mk"></svg></div><div class="vprop" hidden></div><aside class="vlay" hidden></aside>
   <div class="vfind">${ic('search')}<input type="search" placeholder="${small() ? 'חיפוש' : 'חיפוש בתוך הגיליון'}" value="${esc(find)}" dir="auto" aria-label="חיפוש בתוך הגיליון"><span class="cnt"></span><button class="ib" data-a="prev" aria-label="הקודם">${ic('up')}</button><button class="ib" data-a="next" aria-label="הבא">${ic('down')}</button><i></i><span class="pgs"></span><button class="ib" data-a="turn" aria-label="סיבוב התצוגה" title="סיבוב התצוגה">${ic('turn')}</button><button class="ib" data-a="full" aria-label="מסך מלא" title="מסך מלא">${ic('full')}</button><button class="ib" data-a="out" aria-label="הקטן">${ic('minus')}</button><button class="ib" data-a="in" aria-label="הגדל">${ic('plus')}</button><button class="ib" data-a="fit" aria-label="התאם למסך">${ic('fit')}</button></div>`;
  wire(box); tools(); links(); msg('טוען…'); let foc = !mark && !was; const go = () => { if (foc) return; foc = true; if (mark) return focus(mark); V.k = was.k; V.x = was.x; V.y = was.y; put(); };
  try {
    const key = V.key = V.marked ? file.marked : file.clean, hid = file.hide?.[key], job = fetchFile(key, V.marked ? 'marked' : 'clean'); job.catch(() => {}); V.pk = p => [key, ...(hid || []), p].join('|');
    await early(my); if (my !== V.tok) return; if (V.pv) go(); let blob = await job; if (my !== V.tok) return;
    if (hid?.length) blob = await strip(blob, hid); if (my !== V.tok) return; V.blob = blob;
    const doc = await pdfjs.getDocument({ data: await blob.arrayBuffer(), isEvalSupported: false }).promise; if (my !== V.tok) { doc.destroy(); return; }
    V.doc?.destroy(); V.doc = doc; await show(my, go); if (my !== V.tok) return; await texts(my); if (my !== V.tok) return; const found = note && locate(note) || board && !was && goBoard(board, field, false); if (find && !(board && found)) search(find, !mark && !found && !was, found); if (note && !found) toast(V.hits?.length ? 'המקום המדויק של ההערה לא אותר. מוצג הלוח.' : 'המקום המדויק של ההערה לא אותר בגיליון.', 5000);
  } catch (e) { if (my === V.tok) msg(e.message || 'פתיחת הקובץ נכשלה'); }
}
// המקום של הערה ליועץ בשרטוט "עם הערות", לפי המספר שלה בהערות שבקובץ
function locate(no) {
  const n = String(no).match(/\d+/)?.[0]; if (!n || !V.annots) return false; const re = new RegExp('(^|[^\\d.])' + n + '(?![\\d.]*\\d)'), L = V.annots.filter(a => re.test(a.t) && a.r[2] > a.r[0]).sort((a, b) => a.t.length - b.t.length), r = L[0]?.r || V.items?.find(i => i.t === 'הערה' + n)?.r; if (!r) return false;
  const p = 30; zoomTo([r[0] - p, r[1] - p, r[2] + p, r[3] + p], .4); const e = document.createElement('i'); e.className = 'on nt'; e.style.cssText = `left:${r[0] - 4}px;top:${r[1] - 4}px;width:${r[2] - r[0] + 8}px;height:${r[3] - r[1] + 8}px`; $('#viewer .marks').append(e); return true;
}
// הודעה באמצע המסך, או כתווית קטנה כשהגיליון כבר מוצג
function msg(t) { $('#viewer .vmsg')?.remove(); if (!t) return; const e = document.createElement('div'); e.className = 'vmsg' + (V.vp ? ' mini' : ''); e.textContent = t; $('#viewer .stage')?.append(e); }
// התמונה השמורה של העמוד מוצגת מיד, עוד לפני שהקובץ נטען
async function early(my) {
  const o = await PG.get(V.pk(V.pg)); if (!o || my !== V.tok) return; let b; try { b = await createImageBitmap(o.b); } catch { return; } if (my !== V.tok) return b.close();
  const c = $('#viewer .base'); V.vp = { width: o.w, height: o.h }; c.width = b.width; c.height = b.height; c.getContext('2d', { alpha: false }).drawImage(b, 0, 0); b.close(); V.pv = true; size(); fit(); draw(); msg('טוען…');
}
const viewKey = () => V.file.id + '|' + V.pg, turned = () => views[viewKey()] || 0;
function size() { V.rot = turned(); for (const q of ['.base', '.world', '.mk']) { const e = $('#viewer ' + q); e.style.width = V.vp.width + 'px'; e.style.height = V.vp.height + 'px'; } $('#viewer .mk').setAttribute('viewBox', `0 0 ${V.vp.width} ${V.vp.height}`); }
// משחררים את זיכרון הציור מיד. באייפון הוא לא משתחרר לבד בזמן
const free = () => document.querySelectorAll('#viewer canvas').forEach(c => { c.width = c.height = 0; });
async function show(my, then) { const page = await V.doc.getPage(Math.min(V.pg, V.doc.numPages)); if (my !== V.tok) return; const old = V.vp; V.vp = page.getViewport({ scale: 1 }); V.page = page; const n = V.doc.numPages; $('#viewer .pgs').innerHTML = n > 1 ? `<button class="ib" data-a="pgup" aria-label="עמוד קודם">${ic('back')}</button>${V.pg}/${n}<button class="ib flip" data-a="pgdn" aria-label="עמוד הבא">${ic('back')}</button>` : ''; if (V.pv && Math.abs(old.width - V.vp.width) + Math.abs(old.height - V.vp.height) > 2) V.pv = false; if (!V.pv) { size(); fit(); draw(); then?.(); msg('טוען…'); await base(my); } if (my !== V.tok) return; msg(''); sharp(); }
async function goPage(p) { if (!V.doc || p < 1 || p > V.doc.numPages) return; if (V.poly) finish(); V.baseTask?.cancel(); V.hiTask?.cancel(); const my = ++V.tok; V.page?.cleanup(); V.page = V.items = null; links(); V.pv = false; V.pg = p; V.sel.clear(); $('#viewer .hi').style.visibility = 'hidden'; await early(my); if (my !== V.tok) return; await show(my); if (my !== V.tok) return; await texts(my); if (my !== V.tok) return; const q = $('.vfind input', $('#viewer')).value; search(q, !!q); }
// הסרת הערות PDF קיימות, על עותק בזיכרון בלבד. הקובץ המקורי לא משתנה
async function strip(blob, ids) { const { PDFDocument } = await pdfLib(), d = await PDFDocument.load(await blob.arrayBuffer(), { updateMetadata: false }), set = new Set(ids); for (const p of d.getPages()) { const a = p.node.Annots(); if (a) for (let i = a.size() - 1; i >= 0; i--) if (set.has(a.get(i)?.objectNumber + 'R')) a.remove(i); } return new Blob([await d.save({ updateFieldAppearances: false })], { type: 'application/pdf' }); }
export function close() {
  leave(); if (V.poly) finish(); nav.watch('jump', false); nav.watch('mark', false);
  V.tok++; clearTimeout(V.t); V.hiTask?.cancel(); V.baseTask?.cancel(); V.fs = false; free(); V.doc?.destroy(); V.doc = V.page = V.items = V.file = V.vp = null; V.sel.clear(); const b = $('#viewer'); b.hidden = true; b.innerHTML = ''; b.classList.remove('fs', 'ft'); V.blob = null; document.body.classList.remove('lock');
}
export const isOpen = () => !$('#viewer').hidden;
const small = () => Math.min(screen.width, screen.height) < 700;
async function base(my) {
  const c = $('#viewer .base'), s = (small() ? 2000 : IOS ? 2600 : 3200) / Math.max(V.vp.width, V.vp.height), vp = V.page.getViewport({ scale: s }), k = V.pk(V.pg), { width: w, height: h } = V.vp;
  c.width = vp.width; c.height = vp.height; V.busy = my;
  try { V.baseTask = V.page.render({ canvasContext: c.getContext('2d', { alpha: false }), viewport: vp }); await V.baseTask.promise; } catch (e) { if (my === V.tok) throw e; return; } finally { if (V.busy === my) V.busy = 0; }
  if (my !== V.tok) return; c.toBlob(b => b && (b.type === 'image/webp' ? PG.put(k, b, w, h) : my === V.tok && c.toBlob(j => j && PG.put(k, j, w, h), 'image/jpeg', .85)), 'image/webp', .8);
}
const rect = () => $('#viewer .stage').getBoundingClientRect();
// סיבוב התצוגה (V.rot). V.x,V.y הם הפינה השמאלית העליונה של הגיליון כפי שרואים אותו. הסימונים נשמרים תמיד לפי הדף הלא מסובב
const dims = () => V.rot % 180 ? [V.vp.height, V.vp.width] : [V.vp.width, V.vp.height];
const toPage = ([a, b]) => { const { width: W, height: H } = V.vp; return V.rot === 90 ? [b, H - a] : V.rot === 180 ? [W - a, H - b] : V.rot === 270 ? [W - b, a] : [a, b]; };
const toView = ([x, y]) => { const { width: W, height: H } = V.vp; return V.rot === 90 ? [H - y, x] : V.rot === 180 ? [W - x, H - y] : V.rot === 270 ? [y, W - x] : [x, y]; };
const viewBox = ([a, b, c, d]) => { const p = toView([a, b]), q = toView([c, d]); return [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])]; };
const origin = () => { const o = toView([0, 0]); return [V.x + o[0] * V.k, V.y + o[1] * V.k]; };
function put() {
  const r = rect(), [w, h] = dims(), W = w * V.k, H = h * V.k, pad = 60; V.rw = r.width; V.rh = r.height;
  V.x = Math.min(r.width - pad, Math.max(pad - W, V.x)); V.y = Math.min(r.height - pad, Math.max(pad - H, V.y));
  const o = origin(); for (const q of ['.marks', '.bl', '.world', '.mk']) $('#viewer ' + q).style.transform = `translate(${o[0]}px,${o[1]}px) rotate(${V.rot}deg) scale(${V.k})`; $('#viewer .hi').style.visibility = 'hidden';
  $('#viewer .mk').style.setProperty('--px', 1 / V.k); V.hiTask?.cancel(); clearTimeout(V.t); V.t = setTimeout(sharp, 160); if (V.sel.size && V.hk !== V.k) grips();
}
function fit() { const r = rect(), [w, h] = dims(); V.fk = V.k = Math.min(r.width / w, r.height / h) * .98; V.min = V.k * .7; V.x = (r.width - w * V.k) / 2; V.y = (r.height - h * V.k) / 2; put(); }
// אחרי שינוי בגודל המסך: נשארים באותו מקום, או מתאימים מחדש אם ראו את כל הגיליון
function reflow() { if (!V.vp || !V.k) return; const r = rect(); if (V.k === V.fk) return fit(); V.x += (r.width - V.rw) / 2; V.y += (r.height - V.rh) / 2; put(); }
function full(on, tl = false) { V.fs = on; const b = $('#viewer'); b.classList.toggle('fs', on); b.classList.toggle('ft', on && tl); if (on && !tl && V.tool) setTool(''); layered(); reflow(); }
function turnView() { if (!V.vp) return; const k = viewKey(), v = (V.rot + 90) % 360; if (v) views[k] = v; else delete views[k]; LP('rv', views); V.rot = v; fit(); draw(); }
function zoom(f, cx, cy) { const k = Math.min(16, Math.max(V.min, V.k * f)); V.x = cx - (cx - V.x) * k / V.k; V.y = cy - (cy - V.y) * k / V.k; V.k = k; put(); }
function zoomTo(b, fill = .5) { const r = rect(), [x0, y0, x1, y1] = viewBox(b); V.k = Math.min(6, Math.max(V.min, Math.min(r.width * fill / Math.max(x1 - x0, 1), r.height * fill / Math.max(y1 - y0, 1)))); V.x = r.width / 2 - (x0 + x1) / 2 * V.k; V.y = r.height / 2 - (y0 + y1) / 2 * V.k; put(); }
// ציור חד של החלק שרואים בלבד
async function sharp() {
  if (!V.page || V.busy === V.tok || document.hidden) return; const c = $('#viewer .hi'), r = rect(), d = Math.min(devicePixelRatio || 1, 2, IOS ? 24 / V.k : 9), [w, h] = dims(), my = V.tok, off = document.createElement('canvas');
  off.width = r.width * d; off.height = r.height * d; const vp = V.page.getViewport({ scale: V.k * d, rotation: (V.page.rotate + V.rot) % 360, offsetX: V.x * d, offsetY: V.y * d });
  const g = off.getContext('2d', { alpha: false }); g.fillStyle = '#e4e8ee'; g.fillRect(0, 0, off.width, off.height);
  try { V.hiTask = V.page.render({ canvasContext: g, viewport: vp, background: 'rgba(0,0,0,0)' }); g.fillStyle = '#fff'; g.fillRect(V.x * d, V.y * d, w * V.k * d, h * V.k * d); await V.hiTask.promise; } catch { off.width = off.height = 0; return; }
  if (my !== V.tok) return; c.width = off.width; c.height = off.height; c.style.width = r.width + 'px'; c.style.height = r.height + 'px'; c.getContext('2d').drawImage(off, 0, 0); off.width = off.height = 0; c.style.visibility = 'visible';
}
// טקסט של AutoCAD שמור כהערות נסתרות, בנוסף לטקסט הרגיל
async function texts(my) {
  const out = [], box = r => { const [a, b, c, d] = V.vp.convertToViewportRectangle(r); return [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)]; };
  const an = await V.page.getAnnotations(); if (my !== V.tok) return; V.links = an.filter(a => a.subtype === 'Link' && Array.isArray(a.dest)).map(a => ({ r: box(a.rect), d: a.dest })); V.annots = an.filter(a => a.titleObj?.str !== 'AutoCAD SHX Text' && !['Popup', 'Link', 'Widget'].includes(a.subtype) && !a.hidden).map(a => ({ id: a.id, r: box(a.rect), t: [a.contentsObj?.str, ...(a.textContent || [])].filter(Boolean).join(' ') }));
  for (const a of an) if (a.titleObj?.str === 'AutoCAD SHX Text' && a.contentsObj?.str) out.push({ s: a.contentsObj.str, t: norm(a.contentsObj.str), r: box(a.rect) });
  for (const i of (await V.page.getTextContent()).items) if (i.str?.trim()) { const [x, y] = [i.transform[4], i.transform[5]]; out.push({ s: i.str, t: norm(i.str), r: box([x, y, x + (i.transform[1] ? -i.height : i.width), y + (i.transform[1] ? i.width : i.height)]) }); }
  if (my === V.tok) { V.items = out; links(); }
}
function search(q, go, keep) {
  const t = norm(q), m = $('#viewer .marks'), c = $('#viewer .cnt'); keep || (m.innerHTML = ''); V.hits = []; V.at = 0; if (!t || !V.items) { c.textContent = ''; return; }
  const num = /^\d+(\.\d+)*$/.test(t), re = num && new RegExp('(^|[^\\d.])' + t.replace(/\./g, '\\.') + '(?![\\d.]*\\d)');
  let h = V.items.filter(i => num ? re.test(i.t) : i.t.includes(t));
  // כותרות לוח לפני מספרי מעגלים, גדול לפני קטן
  const rank = i => (num && !new RegExp('^(?:[a-z]*-?)?' + t.replace(/\./g, '\\.') + '$').test(i.t) ? 1 : 0), size = i => Math.min(i.r[2] - i.r[0], i.r[3] - i.r[1]);
  const seen = new Set(); h = h.filter(i => { const k = i.r.map(v => Math.round(v / 4)).join(); return !seen.has(k) && seen.add(k); }).sort((a, b) => rank(a) - rank(b) || size(b) - size(a)).slice(0, 200);
  V.hits = h; for (const i of h) { const e = document.createElement('i'), p = 5; e.style.cssText = `left:${i.r[0] - p}px;top:${i.r[1] - p}px;width:${i.r[2] - i.r[0] + 2 * p}px;height:${i.r[3] - i.r[1] + 2 * p}px`; m.append(e); }
  if (h.length && go) jump(0); else c.textContent = h.length ? h.length + '' : 'לא נמצא';
}
function jump(i) {
  const n = V.hits?.length; if (!n) return; V.at = (i + n) % n; const h = viewBox(V.hits[V.at].r), r = rect(); V.k = Math.max(V.k, Math.min(r.width / 900, 1.3), .55);
  V.x = r.width / 2 - (h[0] + h[2]) / 2 * V.k; V.y = r.height / 2 - (h[1] + h[3]) / 2 * V.k; put();
  [...$('#viewer .marks').children].forEach((e, k) => e.classList.toggle('on', k === V.at)); $('#viewer .cnt').textContent = `${V.at + 1}/${n}`;
}

// ---------- סימונים ----------
const ids = () => [...V.sel].filter(i => { const x = S.items.get(i); return x && !x.deleted && editable(x); });
function draw() {
  if (!V.vp) return; const L = pageMarks().filter(visible); for (const i of V.sel) if (!L.some(x => x.id === i)) V.sel.delete(i); if (!V.drag) layered();
  $('#viewer .mk').innerHTML = `<g id="mkall"><g class="all">${L.map(i => M.svg(i.id, V.drag?.map?.get(i.id) || i.data, V.sel.has(i.id) ? 'sel' : '')).join('')}</g><g class="tmp"></g></g><g class="hd"></g>`; draft(); grips(); props(); if (!$('#viewer .vlay').hidden) layers();
}
function grips() { const g = $('#viewer .mk .hd'); if (!g) return; V.hk = V.k; let h = ''; for (const id of V.sel) { const i = S.items.get(id); if (!i) continue; const m = V.drag?.map?.get(id) || i.data, [a, b, c, d] = M.bbox(m), p = 5 / V.k, o = M.mid(m), one = V.sel.size === 1 && editable(i), R = matchMedia('(pointer:coarse)').matches ? 13 : 8; h += `<rect class="box" x="${a - p}" y="${b - p}" width="${c - a + 2 * p}" height="${d - b + 2 * p}" ${m.r ? `transform="rotate(${m.r} ${o[0]} ${o[1]})"` : ''}/>`; if (one) { const [s, e] = M.spin(m, V.k); h += `<path class="box" d="M${s}L${e}"/><circle class="rh" data-h="r" cx="${e[0]}" cy="${e[1]}" r="${R / V.k}"/>`; } if (one) h += M.handles(m).map((q, n) => `<circle data-h="${n}" cx="${q[0]}" cy="${q[1]}" r="${R / V.k}"/>`).join(''); } g.innerHTML = h; }
// "אחורה" בזמן סימון: קודם יוצאים מהכלי, מהבחירה או מהרשימה, ורק אחר כך מהשרטוט
const layered = () => nav.watch('mark', !!(V.fs || V.tool || V.pick || V.fix || V.sel.size || !$('#viewer .vlay')?.hidden), () => { const e = $('#viewer .vlay'); if (V.fs && !V.tool && !V.pick && !V.fix && !V.sel.size && e?.hidden) return full(false); if (e) e.hidden = true; V.sel.clear(); setTool(''); });
function tools() { layered(); document.querySelectorAll('#viewer [data-t]').forEach(b => { const on = b.dataset.t === V.tool; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); const s = $('#viewer .stage'); s.style.cursor = V.pick ? 'pointer' : V.tool ? V.tool === 'erase' ? 'cell' : 'crosshair' : 'grab'; $('#viewer').classList.toggle('drawing', !!V.tool); props(); }
function setTool(t) { if (V.poly) finish(); V.tool = t; V.pick = null; if (V.fix) { V.fix = false; links(); } if (t) V.sel.clear(); $('#viewer .marks').querySelectorAll('.an').forEach(e => e.remove()); tools(); draw(); }
function props() {
  const e = $('#viewer .vprop'); if (!e) return; const L = [...V.sel].map(i => S.items.get(i)).filter(Boolean), one = L[0]; if (V.pick) return; if (V.fix) { e.hidden = false; e.innerHTML = '<b>לחץ על קישור כדי להחליף או להסיר, או על שם של לוח כדי לקשר אותו</b><button data-a="fixno" class="pri">סיום</button>'; return; }
  if (!L.length && (!V.tool || V.tool === 'erase')) { e.hidden = true; return; } e.hidden = false;
  const m = one ? one.data : { t: V.tool, ...style, ...endsOf(V.tool) }, txt = m.t === 'text', ed = !one || L.every(editable), z = one ? (txt ? m.fs : m.w) * V.k : txt ? style.fs : style.w * (m.t === 'hl' ? 5 : 1), who = one ? `<small>${esc(S.nameOf(one.owner))} · ${when(one.at)}</small>` : '';
  e.innerHTML = `${V.tool === 'poly' && !one ? V.poly?.length ? `<button data-a="pend" class="pri" ${V.poly.length > 1 ? '' : 'disabled'}>סיים קו</button>${V.poly.length > 2 ? '<button data-a="pcl">סגור צורה</button>' : ''}<button data-a="pback">מחק נקודה</button>` : '<small>לחץ על כל נקודה בקו. לסיום: לחיצה נוספת על הנקודה האחרונה.</small>' : ''}${ed ? `<div class="cols">${M.COLORS.map(c => `<button data-c="${c}" style="--c:${c}" class="${m.c === c ? 'on' : ''}" aria-label="צבע"></button>`).join('')}<label class="cust" title="צבע אחר" style="--c:${m.c}"><input type="color" value="${m.c}" data-in="c"></label></div>
  <label>${txt ? 'גודל' : 'עובי'}<input type="range" data-in="z" min="${txt ? 8 : 1}" max="${txt ? 90 : 40}" value="${Math.round(z)}"></label><label>שקיפות<input type="range" data-in="o" min="10" max="100" value="${Math.round((m.o ?? 1) * 100)}"></label>${['rect', 'ellipse', 'cloud', 'text'].includes(m.t) || m.cl ? `<button data-a="fill" class="${m.fl ? 'on' : ''}">${txt ? 'רקע לבן' : 'מילוי'}</button>` : ''}${txt ? `<button data-a="fb" class="${m.b === 0 ? '' : 'on'}" title="מודגש" aria-label="מודגש"><b>B</b></button><button data-a="fi" class="${m.i ? 'on' : ''}" title="נטוי" aria-label="נטוי"><i>I</i></button><button data-a="fu" class="${m.u ? 'on' : ''}" title="קו תחתון" aria-label="קו תחתון"><u>U</u></button>${pickBox('al', 'יישור', [['r', 'ימין'], ['c', 'מרכז'], ['l', 'שמאל']], m.al || 'c')}` : ''}${M.hasEnds(m.t) && !m.cl ? pickBox('ls', 'התחלה', M.ENDS, m.ls || '') + pickBox('le', 'סוף', M.ENDS, m.le || '') : ''}
  ${L.length === 1 ? `<span class="ang"><button data-a="rl" title="15 מעלות שמאלה" aria-label="סיבוב שמאלה">${ic('turnl')}</button><input type="number" data-in="ang" value="${Math.round(shownAngle(m))}" aria-label="זווית במעלות">°<button data-a="rr" title="15 מעלות ימינה" aria-label="סיבוב ימינה">${ic('turn')}</button></span>` : ''}${pickBox('g', one ? 'קבוצה' : 'מסמן בקבוצה', [['', 'ללא'], ...groups().map(g => [g, g]), ['+', 'קבוצה חדשה…']], (one ? m.g : curG[V.file.id]) || '')}
  <button data-a="vis" class="${(one ? one.shared : style.share) ? 'on' : ''}" title="מי רואה את הסימון">${ic((one ? one.shared : style.share) ? 'users' : 'lock')}${(one ? one.shared : style.share) ? 'גלוי לכולם' : 'פרטי'}</button>` : ''}
  ${one ? `${txt && ed ? `<button data-a="etext">${ic('edit')}ערוך טקסט</button>` : ''}<button data-a="copy">${ic('copy')}העתק</button>${ed ? `<button data-a="dup">${ic('plus')}שכפל</button><button data-a="del" class="dng">${ic('trash')}מחק</button>` : ''}` : ''}${clip.length ? '<button data-a="paste">הדבק</button>' : ''}${who}`;
}
const pickBox = (k, l, O, v) => `<label>${l}<select data-in="${k}">${O.map(([a, b]) => `<option value="${esc(a)}" ${a === v ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select></label>`;
const shownAngle = m => { const a = (M.angle(m) + V.rot + 720) % 360; return a > 180 ? a - 360 : a; };
// ---------- קו נקודות ----------
const mkPoly = (p, cl) => ({ t: 'poly', p, c: style.c, w: style.w / V.k, o: style.o, ...(cl ? { cl: 1, fl: style.fl } : endsOf('poly')) });
function draft() { const t = $('#viewer .mk .tmp'); if (!t || !V.poly) return; const p = V.pp ? [...V.poly, V.pp] : V.poly; t.innerHTML = (p.length > 1 ? M.svg('tmp', mkPoly(p)) : '') + V.poly.map(q => `<circle cx="${q[0]}" cy="${q[1]}" r="${4 / V.k}"/>`).join(''); }
function addPt(p, touch) {
  const L = V.poly ||= [], near = q => q && Math.hypot(q[0] - p[0], q[1] - p[1]) * V.k < (touch ? 16 : 9); V.pp = null; if (near(L.at(-1))) return L.length > 1 ? finish() : draft();
  if (L.length > 2 && near(L[0])) return finish(true); L.push(p); draft(); props();
}
function finish(cl) { const L = V.poly; V.poly = V.pp = null; if (!L || L.length < 2 || !V.vp) return; V.sel = new Set(add([mkPoly(L, cl)], 'קו נקודות')); V.tool = ''; V.dbl = Date.now(); tools(); draw(); }
const dropPt = () => { V.poly.pop(); V.pp = null; if (!V.poly.length) V.poly = null; const t = $('#viewer .mk .tmp'); if (t) t.innerHTML = ''; draft(); props(); };
// ---------- קבוצות: השם נשמר על הסימון עצמו ----------
const groups = () => [...new Set([...S.marksOf(V.file.id).map(i => i.data.g), curG[V.file.id]].filter(Boolean))].sort((a, b) => a.localeCompare(b, 'he', { numeric: true }));
const setCur = g => { if (g) curG[V.file.id] = g; else delete curG[V.file.id]; LP('cg', curG); if (g && hideGrp.delete(V.file.id + '|' + g)) LP('hg', [...hideGrp]); };
const askGroup = async (v = '') => (await form(v ? 'שינוי שם או איחוד קבוצות' : 'קבוצה חדשה', [['n', 'שם הקבוצה', { req: 1, list: groups().filter(g => g !== v), hint: v ? 'שם של קבוצה קיימת מאחד את שתיהן.' : 'למשל: לוחות, שקעים, לבדיקה' }]], { n: v }, { ok: v ? 'שמור' : 'צור' }))?.n.slice(0, 60) || '';
const withG = (d, g) => { const { g: _, ...o } = d; return g ? { ...o, g } : o; };
async function groupMenu(g) {
  const all = S.marksOf(V.file.id).filter(i => (i.data.g || '') === g), L = all.filter(editable), ed = S.can(2), key = V.file.id + '|' + g, other = L.length < all.length ? ' הסימונים של אחרים לא משתנים.' : '';
  const a = await menu(g || 'ללא קבוצה', [['only', 'eye', 'הצג רק את הקבוצה הזו', ''], ed && ['cur', 'pen', 'סמן מעכשיו כאן', ''], L.length && ['sel', 'group', 'בחר את כל הסימונים', 'להזזה, צבע או העתקה יחד'], L.length && g && ['ren', 'edit', 'שנה שם או אחד עם קבוצה', ''], L.length && ['on', 'users', 'גלוי לכולם', ''], L.length && ['off', 'lock', 'פרטי', ''], g && ed && ['free', 'x', 'פרק את הקבוצה', 'הסימונים נשארים'], L.length && ['del', 'trash', 'מחק את הסימונים שבקבוצה', '', 'dng']]); if (!a) return;
  if (a === 'only') { for (const x of ['', ...groups()]) hideGrp.add(V.file.id + '|' + x); hideGrp.delete(key); showAll = true; LP('hg', [...hideGrp]); draw(); } else if (a === 'cur') { setCur(g); draw(); toast(g ? 'סימונים חדשים ייכנסו לקבוצה ' + g : 'סימונים חדשים יהיו בלי קבוצה'); }
  else if (a === 'sel') { const P = L.filter(i => i.data.page === V.pg); if (!P.length) return toast('אין סימונים מהקבוצה בעמוד הזה'); hideGrp.delete(key); LP('hg', [...hideGrp]); $('#viewer .vlay').hidden = true; setTool(''); V.sel = new Set(P.map(i => i.id)); draw(); }
  else if (a === 'on' || a === 'off') { await S.save(L.map(i => ({ ...i, shared: a === 'on' })), 'שינוי הרשאת צפייה'); toast((a === 'on' ? 'הקבוצה גלויה לכולם.' : 'הקבוצה פרטית.') + other); }
  else if (a === 'ren' || a === 'free') { const v = a === 'ren' ? await askGroup(g) : ''; if (a === 'ren' && (!v || v === g)) return; if (curG[V.file.id] === g) setCur(v); await S.save(L.map(i => ({ ...i, data: withG(i.data, v) })), 'שינוי קבוצה'); draw(); if (other) toast(other.trim()); }
  else if (a === 'del') { if (curG[V.file.id] === g) setCur(''); erase(L.map(i => i.id)); }
}
// ---------- זכוכית מגדלת: מעל האצבע, עם הסימונים ----------
function loupe(e) {
  const s = $('#viewer .stage'); let L = $('.loupe', s); if (!e) { if (L) L.hidden = true; return; } const Z = 128, F = 2.2;
  if (!L) { L = document.createElement('div'); L.className = 'loupe'; L.innerHTML = `<canvas width="${Z * 2}" height="${Z * 2}"></canvas><svg viewBox="0 0 ${Z} ${Z}"><g><use href="#mkall"/></g><path d="M64 8v48M64 72v48M8 64h48M72 64h48" stroke="#fff" stroke-width="3.6"/><path d="M64 8v48M64 72v48M8 64h48M72 64h48" stroke="#d81b60" stroke-width="1.4"/><circle cx="64" cy="64" r="1.8" fill="#d81b60"/></svg>`; s.append(L); }
  const r = rect(), x = e.clientX - r.left, y = e.clientY - r.top, o = origin(), up = y - Z - 44 > 4; L.hidden = false; L.style.left = Math.min(r.width - Z - 8, Math.max(4, up ? x - Z / 2 : x < r.width / 2 ? x + 56 : x - Z - 56)) + 'px'; L.style.top = (up ? y - Z - 44 : Math.min(r.height - Z - 8, Math.max(4, y - Z / 2))) + 'px';
  const g = $('canvas', L).getContext('2d', { alpha: false }), hi = $('.hi', s); g.setTransform(2, 0, 0, 2, 0, 0); g.fillStyle = '#e4e8ee'; g.fillRect(0, 0, Z, Z); g.translate(Z / 2, Z / 2); g.scale(F, F); g.translate(-x, -y);
  if (hi.width && hi.style.visibility === 'visible') g.drawImage(hi, 0, 0, V.rw, V.rh); else { g.translate(...o); g.rotate(V.rot * Math.PI / 180); g.scale(V.k, V.k); g.drawImage($('.base', s), 0, 0, V.vp.width, V.vp.height); }
  $('g', L).setAttribute('transform', `translate(${Z / 2} ${Z / 2}) scale(${F}) translate(${-x} ${-y}) translate(${o[0]} ${o[1]}) rotate(${V.rot}) scale(${V.k})`);
}
const upd = (L, f, label = 'שינוי סימון') => S.save(L.map(i => ({ ...S.items.get(i), data: f(S.items.get(i).data) })), label);
const add = (L, label = 'סימון', g = curG[V.file.id]) => { showAll = true; if (hideWho.delete('me')) LP('hw', [...hideWho]); if (g && hideGrp.delete(V.file.id + '|' + g) || !g && hideGrp.delete(V.file.id + '|')) LP('hg', [...hideGrp]); const o = L.map((m, i) => ({ id: 'm:' + S.uid() + i, kind: 'mark', shared: style.share, owner: S.me.id, deleted: false, data: { ...(g ? { g } : {}), ...m, file: V.file.id, page: V.pg, z: Date.now() + i } })); S.save(o, label); return o.map(x => x.id); };
const erase = L => { if (!L.length) return; S.save(L.map(i => ({ ...S.items.get(i), deleted: true })), 'מחיקה'); V.sel.clear(); draw(); snack(L.length > 1 ? `${L.length} סימונים נמחקו` : 'הסימון נמחק', 'בטל', () => S.doUndo()); };
function copySel() { clip = [...V.sel].map(i => structuredClone(S.items.get(i).data)); if (clip.length) toast(clip.length > 1 ? `${clip.length} סימונים הועתקו. אפשר להדביק גם בגיליון אחר.` : 'הסימון הועתק. אפשר להדביק גם בגיליון אחר.'); props(); }
function paste(L = clip) { if (!L.length || !S.can(2)) return; const d = L[0].file === V.file.id && L[0].page === V.pg ? 14 / V.k : 0; const n = add(L.map(m => M.move(m, d, d)), 'הדבקה'); clip = clip.map(m => m.file === V.file.id ? M.move(m, d, d) : m); setTool(''); V.sel = new Set(n); draw(); }
function focus(id) { const i = S.items.get(id); if (!i) return; hideOne.delete(id); hideGrp.delete(gk(i.data)); hideWho.delete(mine(i) ? 'me' : i.owner); showAll = true; V.sel = new Set([id]); zoomTo(M.obox(i.data), .4); draw(); }
async function askText(v = '') { const o = await form(v ? 'עריכת טקסט' : 'טקסט על השרטוט', [['tx', 'הטקסט', { type: 'area', req: 1, rows: 3 }]], { tx: v }, { ok: v ? 'שמור' : 'הוסף', init: d => setTimeout(() => $('textarea', d).focus(), 50) }); return o?.tx || ''; }
function layers() {
  const e = $('#viewer .vlay'), all = S.marksOf(V.file.id), by = new Map(), G = byGrp, cg = curG[V.file.id] || ''; if (G) for (const g of [...groups(), '']) by.set(g, []); else by.set('me', []); for (const i of all) { const k = G ? i.data.g || '' : mine(i) ? 'me' : i.owner; by.has(k) ? by.get(k).push(i) : by.set(k, [i]); }
  const eye = (on, a, l) => `<button class="ib" ${a} aria-pressed="${on}" aria-label="${on ? 'הסתר' : 'הצג'} ${l}" title="${on ? 'הסתר' : 'הצג'}">${ic(on ? 'eye' : 'eyeoff')}</button>`;
  e.innerHTML = `<header><h2>סימונים בגיליון (${all.length})</h2><button class="ib" data-a="layers" aria-label="סגור">${ic('x')}</button></header><div class="lrow"><b>כל הסימונים</b>${eye(showAll, 'data-a="showall"', 'הכול')}</div><div class="lby"><button data-by="" class="${G ? '' : 'on'}">לפי אנשים</button><button data-by="1" class="${G ? 'on' : ''}">לפי קבוצות</button>${G && S.can(2) ? `<button data-a="gnew">${ic('plus')}קבוצה</button>` : ''}</div>${[...by].map(([k, L]) => `<details ${V.shut?.has(k) ? '' : 'open'} data-k="${esc(k)}"><summary class="lrow"><b>${G ? esc(k || 'ללא קבוצה') : k === 'me' ? 'הסימונים שלי' : esc(S.nameOf(k))}</b>${G && k === cg && S.can(2) ? '<small class="now">מסמנים כאן</small>' : ''}<small>${L.length}</small>${G ? eye(!hideGrp.has(V.file.id + '|' + k), `data-gv="${esc(k)}"`, 'את הקבוצה') + `<button class="ib" data-gm="${esc(k)}" aria-label="פעולות בקבוצה" title="פעולות בקבוצה">${ic('more')}</button>` : eye(!hideWho.has(k), `data-w="${k}"`, 'את הסימונים')}</summary>${L.map(i => `<div class="lit ${V.sel.has(i.id) ? 'on' : ''}"><i style="background:${i.data.c}"></i><button data-j="${i.id}">${M.T_HE[i.data.t]}${i.data.t === 'text' ? ': ' + esc(i.data.tx.slice(0, 40)) : ''}<small>${when(i.at)}${i.data.page > 1 ? ' · עמוד ' + i.data.page : ''}${G ? ' · ' + esc(S.nameOf(i.owner)) : i.data.g ? ' · ' + esc(i.data.g) : ''}${i.shared ? ' · גלוי לכולם' : ''}</small></button>${eye(!hideOne.has(i.id), `data-o="${i.id}"`, 'את הסימון')}</div>`).join('') || '<p class="hint">אין סימונים.</p>'}</details>`).join('')}
  ${S.can(2) && all.some(editable) ? `<div class="ac"><button data-a="shall">הפוך את שלי לגלויים לכולם</button><button data-a="prall">הפוך את שלי לפרטיים</button><button data-a="delall" class="dng">מחק את שלי בעמוד</button></div>` : ''}${V.marked && V.file.hide?.[V.key]?.length ? `<p class="hint">${V.file.hide[V.key].length} סימונים קיימים בקובץ הוסרו מהתצוגה.</p>${S.can(3) ? '<button data-a="unhide">החזר אותם</button>' : ''}` : ''}`;
}
async function output(withMarks) {
  const L = S.marksOf(V.file.id).filter(visible), name = safeName(`${V.file.code} ${V.file.title}${V.marked ? ' - הערות' : ''}${withMarks && L.length ? ' - עם סימונים' : ''}`) + '.pdf'; if (!withMarks || !L.length) return new File([V.blob], name, { type: 'application/pdf' });
  const P = await pdfLib(), d = await P.PDFDocument.load(await V.blob.arrayBuffer(), { updateMetadata: false }), pages = d.getPages();
  for (let n = 1; n <= pages.length; n++) { const m = L.filter(i => i.data.page === n).map(i => i.data); if (!m.length) continue; const vp = (await V.doc.getPage(n)).getViewport({ scale: 1 }); const page = pages[n - 1]; await M.toPdf(P, d, page, (x, y) => vp.convertToPdfPoint(x, y), m); }
  return new File([await d.save({ updateFieldAppearances: false })], name, { type: 'application/pdf' });
}
async function share() {
  if (!V.blob) return toast('הגיליון עדיין נטען'); const n = S.marksOf(V.file.id).filter(visible).length, q = n ? ' עם הסימונים' : '';
  const a = await menu('מה לעשות עם הגיליון?', [['send', 'mail', 'שלח' + q, 'מייל, Outlook או וואטסאפ', 'pri'], ['dl', 'dl', 'הורד' + q, 'קובץ PDF'], n && ['send0', 'share', 'שלח בלי הסימונים', 'הקובץ המקורי'], matchMedia('(pointer:fine)').matches && ['print', 'print', 'הדפס' + q, '']]); if (!a) return;
  try { toast('מכין קובץ…', 9000); const f = await output(a !== 'send0'); $('#toast').classList.remove('on'); if (a === 'dl') saveFile(f); else if (a === 'print') { const i = document.createElement('iframe'); i.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0'; i.src = URL.createObjectURL(f); i.onload = () => { i.contentWindow.focus(); i.contentWindow.print(); setTimeout(() => i.remove(), 6e5); }; document.body.append(i); } else send([f], { subject: `${V.file.title}`, text: `מצורף: ${V.file.title}` }); } catch (e) { toast('יצירת הקובץ נכשלה: ' + e.message, 6000); }
}
// הסרת סימונים שכבר קיימים בקובץ "עם הערות"
function pickMode() {
  if (!V.annots?.length) return toast('אין בקובץ סימונים להסרה'); V.tool = ''; V.sel.clear(); V.pick = new Set(); tools(); draw(); const m = $('#viewer .marks'), e = $('#viewer .vprop');
  V.annots.forEach(a => { const i = document.createElement('b'); i.className = 'an'; i.dataset.an = a.id; i.style.cssText = `left:${a.r[0]}px;top:${a.r[1]}px;width:${Math.max(6, a.r[2] - a.r[0])}px;height:${Math.max(6, a.r[3] - a.r[1])}px;z-index:${1e6 - Math.round((a.r[2] - a.r[0]) * (a.r[3] - a.r[1]) / 100)}`; m.append(i); }); e.hidden = false; pickBar();
}
const pickBar = () => { $('#viewer .vprop').innerHTML = `<b>לחץ על הסימונים שברצונך להסיר</b><button data-a="pickok" class="dng" ${V.pick.size ? '' : 'disabled'}>הסר ${V.pick.size || ''}</button><button data-a="pickno">ביטול</button><small>הקובץ המקורי לא משתנה, ואפשר להחזיר.</small>`; };
async function hideAnnots(L) { const f = S.D.fileBy.get(V.file.id); await S.save([S.patch('file', f, { hide: { ...(f.hide || {}), [V.key]: L } })], 'הסרת סימונים קיימים'); open(S.D.fileBy.get(f.id), { marked: true, page: V.pg }); }

function act(a, el) {
  const r = rect(), L = ids(), fmt = (k, on, off) => { const v = L.length ? S.items.get(L[0]).data[k] : style[k], n = v === on ? off : on; style[k] = n; LP('st', style); if (L.length) upd(L, d => d.t === 'text' ? M.keep(d, { ...d, [k]: n }) : d); props(); };
  switch (a) {
    case 'full': return full(!V.fs); case 'fst': return full(true, !$('#viewer').classList.contains('ft')); case 'turn': return turnView();
    case 'fb': return fmt('b', 0, 1); case 'fi': return fmt('i', 1, 0); case 'fu': return fmt('u', 1, 0); case 'rl': case 'rr': return upd(L, d => M.turn(d, a === 'rr' ? 15 : -15), 'סיבוב');
    case 'pend': return finish(); case 'pcl': return finish(true); case 'pback': return dropPt(); case 'gnew': return askGroup().then(g => { if (g) { setCur(g); draw(); toast('סימונים חדשים ייכנסו לקבוצה ' + g); } });
    case 'opts': return form('הגדרות סימון', [['lp', 'זכוכית מגדלת בזמן סימון במגע', { opts: [['1', 'מופעלת'], ['', 'כבויה']] }], ['sh', 'יישור צורות בעט ובמרקר', { opts: [['1', 'מופעל'], ['', 'כבוי']], hint: 'מחזיקים רגע בסוף הציור, והקו הופך לקו ישר, למסלול או לצורה.' }]], { lp: opt.lp ? '1' : '', sh: opt.sh ? '1' : '' }).then(o => { if (o) { opt.lp = !!o.lp; opt.sh = !!o.sh; LP('op', opt); } });
    case 'boards': return boardMenu(); case 'fixno': return setTool(''); case 'close': return nav.up(); case 'clean': case 'marked': if ((a === 'marked') !== V.marked) open(V.file, { marked: a === 'marked', find: $('.vfind input', $('#viewer')).value, page: V.pg }); return; case 'share': return share();
    case 'layers': { const e = $('#viewer .vlay'); e.hidden = !e.hidden; if (!e.hidden) layers(); return layered(); }
    case 'undo': return V.poly ? dropPt() : S.canUndo() ? S.doUndo() : toast('אין מה לבטל'); case 'redo': return S.canRedo() ? S.doRedo() : toast('אין מה להחזיר');
    case 'fill': if (L.length) { const v = !S.items.get(L[0]).data.fl; upd(L, d => ({ ...d, fl: v })); style.fl = v; } else style.fl = !style.fl; LP('st', style); return props();
    case 'vis': { const v = L.length ? !S.items.get(L[0]).shared : !style.share; if (L.length) S.save(L.map(i => ({ ...S.items.get(i), shared: v })), 'שינוי הרשאת צפייה'); style.share = v; LP('st', style); toast(v ? 'כל העובדים יראו את הסימון' : 'רק אתה והמנהל תראו את הסימון'); return props(); }
    case 'etext': return askText(S.items.get(L[0]).data.tx).then(t => t && upd(L.slice(0, 1), d => ({ ...d, tx: t }))); case 'copy': return copySel(); case 'paste': return paste(); case 'dup': { const t = clip; paste([...V.sel].map(i => structuredClone(S.items.get(i).data))); clip = t; return; } case 'del': return erase(L);
    case 'showall': showAll = !showAll; return draw(); case 'shall': case 'prall': { const m = S.marksOf(V.file.id).filter(mine); return m.length && S.save(m.map(i => ({ ...i, shared: a === 'shall' })), 'שינוי הרשאת צפייה').then(() => toast(a === 'shall' ? 'הסימונים שלך בגיליון גלויים לכולם' : 'הסימונים שלך בגיליון פרטיים')); } case 'delall': return erase(pageMarks().filter(i => mine(i) && visible(i)).map(i => i.id));
    case 'pick': return V.pick ? act('pickno') : pickMode(); case 'pickno': V.pick = null; return setTool(''); case 'pickok': return hideAnnots([...(V.file.hide?.[V.key] || []), ...V.pick]); case 'unhide': return hideAnnots([]);
  }
  if (!V.k) return; if (a === 'next') jump(V.at + 1); else if (a === 'prev') jump(V.at - 1); else if (a === 'in') zoom(1.5, r.width / 2, r.height / 2); else if (a === 'out') zoom(1 / 1.5, r.width / 2, r.height / 2); else if (a === 'fit') fit(); else if (a === 'pgup') goPage(V.pg - 1); else if (a === 'pgdn') goPage(V.pg + 1);
}
function wire(box) {
  const s = $('.stage', box), pts = new Map(); let last = null, tap = 0, cur = null, moved = 0;
  const P = e => { const r = rect(); return toPage([(e.clientX - r.left - V.x) / V.k, (e.clientY - r.top - V.y) / V.k]); };
  const mid = () => { const p = [...pts.values()], r = rect(); return p.length > 1 ? { x: (p[0].x + p[1].x) / 2 - r.left, y: (p[0].y + p[1].y) / 2 - r.top, d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) } : { x: p[0].x - r.left, y: p[0].y - r.top, d: 0 }; };
  // החזקה בסוף ציור חופשי: יישור לקו או לצורה
  const arm = e => { clearTimeout(cur.h); if (!opt.sh || cur.sn || M.isTwo(cur.m.t)) return; const c = cur; c.at = [e.clientX, e.clientY]; c.h = setTimeout(() => { if (cur !== c) return; const o = recognize(c.m.p, V.k), hl = V.tool === 'hl'; if (!o || hl && !['line', 'poly'].includes(o.t)) return; c.sn = o; c.m = { ...c.m, t: hl ? 'hl' : o.t, p: hl && o.cl ? [...o.p, o.p[0]] : o.p, ...(o.cl && !hl ? { cl: 1 } : {}) }; navigator.vibrate?.(12); $('.mk .tmp', box).innerHTML = M.svg('tmp', c.m); }, 650); };
  const stop = () => { clearTimeout(cur?.h); loupe(); cur = null; V.pp = null; V.drag = null; const t = $('.mk .tmp', box); if (t) t.innerHTML = ''; };
  const wipe = e => { const id = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-m]')?.dataset.m, i = id && S.items.get(id); if (i && editable(i) && !cur.ids.has(id)) { cur.ids.add(id); $(`.mk [data-m="${CSS.escape(id)}"]`, box)?.classList.add('gone'); } };
  s.onpointerdown = e => {
    if (!V.vp || !V.k) return; const el = e.target; try { s.setPointerCapture(e.pointerId); } catch { /* מצביע מדומה */ } pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); last = mid(); moved = 0; if (pts.size > 1) { if (cur?.k === 'move' || cur?.k === 'size') V.drag = null; stop(); draw(); return; }
    if (e.button === 1 || V.space) return; const p = P(e);
    if (V.pick) { cur = { k: 'pick', id: el.dataset?.an, el }; return; }
    if (V.tool === 'erase') { cur = { k: 'erase', ids: new Set() }; wipe(e); return; }
    if (V.tool === 'poly') { cur = { k: 'pt' }; V.pp = p; draft(); if (e.pointerType === 'touch' && opt.lp) loupe(e); return; }
    if (V.tool === 'text') { cur = { k: 'text', p }; return; }
    if (V.tool) { const hl = V.tool === 'hl'; cur = { k: 'new', m: { t: V.tool, p: M.isTwo(V.tool) ? [p, p] : [p], c: style.c, w: style.w * (hl ? 5 : 1) / V.k, o: hl ? Math.min(style.o, .4) : style.o, fl: style.fl && ['rect', 'ellipse', 'cloud'].includes(V.tool), ...endsOf(V.tool) } }; if (!M.isTwo(V.tool)) arm(e); return; }
    const h = el.dataset?.h; if (h === 'r' && V.sel.size === 1) { const id = [...V.sel][0], c = M.mid(S.items.get(id).data); cur = { k: 'rot', id, c, a: Math.atan2(p[1] - c[1], p[0] - c[0]) }; return; }
    if (h != null && V.sel.size === 1) { cur = { k: 'size', h: +h, id: [...V.sel][0] }; return; }
    const id = el.closest?.('[data-m]')?.dataset.m; if (id) { const add = e.shiftKey || e.ctrlKey; cur = { k: 'move', id, p, add, was: V.sel.has(id) }; if (!cur.was && !add && e.pointerType === 'mouse') { V.sel = new Set([id]); draw(); } }
  };
  s.onpointermove = e => { drag(e); if (opt.lp && e.pointerType === 'touch' && pts.size === 1 && cur && (['new', 'size', 'rot', 'pt'].includes(cur.k) || cur.k === 'move' && V.drag)) loupe(e); };
  const drag = e => {
    if (!pts.has(e.pointerId)) { s.classList.toggle('onb', e.pointerType === 'mouse' && !V.tool && !V.pick && !!V.k && !!boardAt(P(e), 3)); if (V.poly && e.pointerType === 'mouse' && V.k) { V.pp = e.shiftKey ? snap(V.poly.at(-1), P(e), 45) : P(e); draft(); } return; } const o = pts.get(e.pointerId); moved += Math.hypot(e.clientX - o.x, e.clientY - o.y); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); const m = mid(), p = P(e);
    if (pts.size === 1 && cur) {
      if (cur.k === 'erase') return wipe(e);
      if (cur.k === 'pt') { V.pp = e.shiftKey && V.poly ? snap(V.poly.at(-1), p, 45) : p; return draft(); }
      if (cur.k === 'rot') { const d = S.items.get(cur.id).data, a = M.angle(d); let g = a + (Math.atan2(p[1] - cur.c[1], p[0] - cur.c[0]) - cur.a) * 180 / Math.PI; const n = Math.round(g / 45) * 45; if (e.shiftKey) g = Math.round(g / 15) * 15; else if (Math.abs(g - n) < 3) g = n; V.drag = { map: new Map([[cur.id, M.turn(d, g - a)]]) }; return draw(); }
      if (cur.k === 'new') { const q = cur.m; if (cur.sn) { if (!cur.sn.cl && (cur.sn.t === 'line' || cur.sn.t === 'poly')) q.p = [...q.p.slice(0, -1), snap(q.p.at(-2), p)]; } else if (M.isTwo(q.t)) { let [x, y] = p; const a = q.p[0]; if (e.shiftKey) { const dx = x - a[0], dy = y - a[1]; if (q.t === 'line' || q.t === 'arrow') { const g = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * Math.PI / 4, L = Math.hypot(dx, dy); x = a[0] + L * Math.cos(g); y = a[1] + L * Math.sin(g); } else { const L = Math.max(Math.abs(dx), Math.abs(dy)); x = a[0] + Math.sign(dx) * L; y = a[1] + Math.sign(dy) * L; } } q.p = [a, [x, y]]; } else for (const c of e.getCoalescedEvents?.() || [e]) q.p.push(P(c)); if (cur.at && Math.hypot(e.clientX - cur.at[0], e.clientY - cur.at[1]) > 4) arm(e); $('.mk .tmp', box).innerHTML = M.svg('tmp', q); return; }
      if (cur.k === 'size') { V.drag = { map: new Map([[cur.id, M.resize(S.items.get(cur.id).data, cur.h, ...p)]]) }; return draw(); }
      if (cur.k === 'move' && V.sel.has(cur.id) && editable(S.items.get(cur.id)) && moved > 4) { V.drag = { map: new Map(ids().map(i => [i, M.move(S.items.get(i).data, p[0] - cur.p[0], p[1] - cur.p[1])])) }; return draw(); }
      if (cur.k === 'text') { if (moved < 8) return; cur = null; }
    }
    V.x += m.x - last.x; V.y += m.y - last.y; if (m.d && last.d) zoom(m.d / last.d, m.x, m.y); else put(); last = m;
  };
  s.onpointerup = s.onpointercancel = e => {
    if (!pts.has(e.pointerId)) return; const c = cur, p = P(e), one = pts.size === 1; pts.delete(e.pointerId); last = pts.size ? mid() : null; if (!one) return; const drag = V.drag?.map; stop(); if (e.type === 'pointercancel') return draw();
    if (c?.k === 'pick') { if (moved < 8 && c.id) { V.pick.has(c.id) ? V.pick.delete(c.id) : V.pick.add(c.id); c.el.classList.toggle('on', V.pick.has(c.id)); pickBar(); } return; }
    if (c?.k === 'erase') return erase([...c.ids]);
    if (c?.k === 'pt') return addPt(e.shiftKey && V.poly ? snap(V.poly.at(-1), p, 45) : p, e.pointerType === 'touch');
    if (c?.k === 'new') { const q = c.m; if (V.rot && q.t === 'check') { const o = M.mid(q), b = viewBox([...q.p[0], ...q.p[1]]), w = (b[2] - b[0]) / 2, h = (b[3] - b[1]) / 2; q.p = [[o[0] - w, o[1] - h], [o[0] + w, o[1] + h]]; q.r = -V.rot; } if (c.sn) { /* כבר מיושר */ } else if (M.isTwo(q.t)) { const d = Math.hypot(q.p[1][0] - q.p[0][0], q.p[1][1] - q.p[0][1]) * V.k; if (d < 5) { if (q.t !== 'check' && q.t !== 'cross') return; const z = 14 / V.k; q.p = [[q.p[0][0] - z, q.p[0][1] - z], [q.p[0][0] + z, q.p[0][1] + z]]; } } else q.p = M.simplify(q.p, .6 / V.k); const n = add([q], M.T_HE[q.t]); if (!['pen', 'hl', 'check', 'cross'].includes(V.tool)) { V.tool = ''; V.sel = new Set(n); tools(); } return draw(); }
    if (c?.k === 'text' && moved < 8) { const k = V.k; return askText().then(tx => { if (!tx) return; const m = { t: 'text', tx, c: style.c, fs: style.fs / k, w: 1, o: style.o, fl: style.fl, p: [c.p], ...txt(), ...(V.rot && { r: -V.rot }) }, b = M.textBox(m); m.p = [[c.p[0] - b.w / 2, c.p[1] - b.h / 2]]; const n = add([m], 'טקסט'); V.tool = ''; V.sel = new Set(n); tools(); draw(); }); }
    if (drag) { S.save([...drag].map(([i, d]) => ({ ...S.items.get(i), data: d })), c.k === 'size' ? 'שינוי גודל' : c.k === 'rot' ? 'סיבוב' : 'הזזה'); return draw(); }
    if (moved > 8) return;
    if (c?.k === 'move') { if (c.add) { c.was ? V.sel.delete(c.id) : V.sel.add(c.id); } else V.sel = new Set([c.id]); return draw(); }
    if (V.sel.size) { V.sel.clear(); return draw(); }
    if (V.fix) { setTimeout(() => fixAt(p), e.pointerType === 'mouse' ? 0 : 120); return; }
    const bd = boardAt(p, e.pointerType === 'touch' ? 9 : 3), l = V.links?.find(q => p[0] >= q.r[0] && p[0] <= q.r[2] && p[1] >= q.r[1] && p[1] <= q.r[3]); if (bd && !(l && V.file.kind === 'scheme')) { const my = V.tok; setTimeout(() => my === V.tok && boardMenu(bd.K, bd.s), e.pointerType === 'mouse' ? 0 : 120); return; } if (l) { const d = l.d, t = d[1]?.name, B = t === 'FitR' ? V.vp.convertToViewportRectangle(d.slice(2, 6)) : t === 'XYZ' ? (([x, y]) => [x, y, x + 500, y + 300])(V.vp.convertToViewportPoint(d[2] || 0, d[3] || 0)) : null; if (B) zoomTo([Math.min(B[0], B[2]), Math.min(B[1], B[3]), Math.max(B[0], B[2]), Math.max(B[1], B[3])], .9); }
  };
  s.ondblclick = e => { if (Date.now() - (V.dbl || 0) < 500) return; const id = e.target.closest?.('[data-m]')?.dataset.m, i = id && S.items.get(id); if (i?.data.t === 'text' && editable(i)) { V.sel = new Set([id]); return act('etext'); } if (V.tool || V.pick) return; const r = rect(); zoom(2.2, e.clientX - r.left, e.clientY - r.top); };
  s.addEventListener('wheel', e => { e.preventDefault(); if (!V.k) return; const r = rect(); zoom(Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0016)), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  s.onmousedown = e => { if (e.button === 1) e.preventDefault(); };
  const inp = $('.vfind input', box); inp.oninput = () => { clearTimeout(tap); tap = setTimeout(() => search(inp.value, true), 250); }; inp.onkeydown = e => { if (e.key === 'Enter') jump(V.at + (e.shiftKey ? -1 : 1)); };
  const setSel = async (k, v, L) => {
    if (k === 'g') { if (v === '+') { v = await askGroup(); if (!v) return props(); } if (L.length) { await upd(L, d => withG(d, v), 'שינוי קבוצה'); if (hideGrp.has(V.file.id + '|' + v)) { hideGrp.delete(V.file.id + '|' + v); LP('hg', [...hideGrp]); } } else setCur(v); return draw(); }
    if (k === 'ang') return L.length && upd(L, d => M.turn(d, (+v || 0) - shownAngle(d)), 'סיבוב'); if (k === 'al') style.al = v; else { const t = L.length ? S.items.get(L[0]).data.t : V.tool, e = [...(style.e?.[t] || ['', ''])]; e[k === 'le' ? 1 : 0] = v; style.e = { ...style.e, [t]: e }; } LP('st', style);
    if (L.length) upd(L, d => k === 'al' ? d.t === 'text' ? { ...d, al: v } : d : M.hasEnds(d.t) ? { ...d, [k]: v } : d); else { props(); draft(); }
  };
  box.addEventListener('toggle', e => { const k = e.target.dataset?.k; if (k != null) { V.shut ||= new Set(); e.target.open ? V.shut.delete(k) : V.shut.add(k); } }, true);
  const pr = $('.vprop', box), setIn = (k, v, done) => { const L = ids(); if (['g', 'al', 'ls', 'le', 'ang'].includes(k)) return done && setSel(k, v, L); if (k === 'c') style.c = v; if (k === 'o') style.o = v / 100; const txt = L.length ? S.items.get(L[0]).data.t === 'text' : V.tool === 'text'; if (k === 'z' && !L.length) txt ? style.fs = +v : style.w = +v / (V.tool === 'hl' ? 5 : 1); LP('st', style); if (!L.length) return done && props(); const f = d => k === 'c' ? { ...d, c: v } : k === 'o' ? { ...d, o: v / 100 } : d.t === 'text' ? M.keep(d, { ...d, fs: v / V.k }) : { ...d, w: v / V.k }; if (done) { V.drag = null; upd(L, f); } else { V.drag = { map: new Map(L.map(i => [i, f(S.items.get(i).data)])) }; $('.mk .all', box).innerHTML = pageMarks().filter(visible).map(i => M.svg(i.id, V.drag.map.get(i.id) || i.data, V.sel.has(i.id) ? 'sel' : '')).join(''); grips(); } };
  pr.oninput = e => e.target.dataset.in && setIn(e.target.dataset.in, e.target.value); pr.onchange = e => e.target.dataset.in && setIn(e.target.dataset.in, e.target.value, true);
  box.onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.t != null) return setTool(V.tool === d.t ? '' : d.t); if (d.c) return setIn('c', d.c, true); if (d.j) { const i = S.items.get(d.j); if (i.data.page !== V.pg) return goPage(i.data.page).then(() => focus(d.j)); return focus(d.j); }
    if (d.by != null) { byGrp = !!d.by; LP('by', byGrp); return layers(); } if (d.gm != null) { e.preventDefault(); return groupMenu(d.gm); } if (d.gv != null) { e.preventDefault(); const k = V.file.id + '|' + d.gv; hideGrp.has(k) ? hideGrp.delete(k) : hideGrp.add(k); LP('hg', [...hideGrp]); return draw(); }
    if (d.w || d.o) { e.preventDefault(); const st = d.w ? hideWho : hideOne, k = d.w || d.o; st.has(k) ? st.delete(k) : st.add(k); LP('hw', [...hideWho]); LP('ho', [...hideOne]); return draw(); } if (d.a) act(d.a, b);
  };
}
S.onChange(k => { if (!isOpen() || !V.vp) return; if (k === 'data') { const f = S.D.fileBy.get(V.file.id); if (f) V.file = f; links(); } draw(); });
// בזמן קו נקודות: Enter מסיים, Backspace או Ctrl+Z מוחק נקודה, Esc מבטל
addEventListener('keydown', e => { if (!V.poly || !isOpen() || document.querySelector('dialog[open]') || /INPUT|SELECT/.test(e.target.tagName)) return; const f = e.key === 'Enter' ? () => finish() : e.key === 'Backspace' || (e.ctrlKey || e.metaKey) && e.code === 'KeyZ' ? dropPt : e.key === 'Escape' ? () => { V.poly = V.pp = null; draw(); } : 0; if (f) { e.preventDefault(); e.stopImmediatePropagation(); f(); } }, true);
// ברקע משחררים את הציור החד, כדי שהטלפון לא יסגור את האפליקציה
document.addEventListener('visibilitychange', () => { if (!isOpen() || !V.vp) return; if (document.hidden) { const c = $('#viewer .hi'); V.hiTask?.cancel(); c.style.visibility = 'hidden'; c.width = c.height = 0; } else sharp(); });
addEventListener('keyup', e => { if (e.code === 'Space') V.space = false; });
addEventListener('keydown', e => {
  if (!isOpen() || document.querySelector('dialog[open]')) return; const inF = /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && e.target.type !== 'range', c = e.ctrlKey || e.metaKey, k = e.code;
  if (c && k === 'KeyF') { e.preventDefault(); return $('#viewer .vfind input').focus(); } if (inF) { if (e.key === 'Escape') e.target.blur(); return; }
  const go = f => { e.preventDefault(); f(); };
  if (e.key === 'Escape') { if (V.pick) act('pickno'); else if (V.tool || V.fix) setTool(''); else if (V.sel.size) { V.sel.clear(); draw(); } else if (V.fs) full(false); else nav.up(); } else if (k === 'Space') go(() => { V.space = true; });
  else if (!S.can(2) || !V.vp) return; else if (c && k === 'KeyC') V.sel.size && go(copySel); else if (c && k === 'KeyX') V.sel.size && go(() => { copySel(); erase(ids()); }); else if (c && k === 'KeyV') clip.length && go(() => paste()); else if (c && k === 'KeyD') V.sel.size && go(() => act('dup')); else if (c && k === 'KeyA') go(() => { V.sel = new Set(pageMarks().filter(i => visible(i) && editable(i)).map(i => i.id)); draw(); });
  else if (e.key === 'Delete' || e.key === 'Backspace') go(() => erase(ids())); else if (e.key.startsWith('Arrow') && V.sel.size) go(() => { const s = (e.shiftKey ? 10 : 2) / V.k, d = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[e.key]; const L = ids(), o = toPage([0, 0]), t = toPage(d); L.length && upd(L, m => M.move(m, t[0] - o[0], t[1] - o[1]), 'הזזה'); });
});
addEventListener('resize', () => { if (isOpen()) reflow(); });
