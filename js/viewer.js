import * as pdfjs from '../lib/pdf.min.mjs';
import { $, esc, ic, toast, snack, menu, form, saveFile, safeName, when } from './util.js';
import { fetchFile } from './cloud.js';
import * as S from './store.js';
import * as M from './marks.js';
import * as nav from './nav.js';
import { pdfLib, send } from './exporter.js';
pdfjs.GlobalWorkerOptions.workerSrc = new URL('../lib/pdf.worker.min.mjs', import.meta.url).href;
const V = { doc: null, page: null, tok: 0, sel: new Set(), tool: '', pg: 1 };
const norm = t => String(t).toLowerCase().replace(/[\s_"']/g, '');
const LG = (k, d) => { try { return JSON.parse(localStorage.getItem('singleline.' + k)) ?? d; } catch { return d; } }, LP = (k, v) => localStorage.setItem('singleline.' + k, JSON.stringify(v));
// העדפות תצוגה במכשיר הזה: מי מוסתר, אילו סימונים מוסתרים, והסגנון האחרון
const hideWho = new Set(LG('hw', [])), hideOne = new Set(LG('ho', [])), style = LG('st', { c: '#d32020', w: 3, fs: 20, o: 1, fl: false, share: false });
let clip = [], showAll = true;
const mine = i => i.owner === S.me.id || i.owner === 'local', editable = i => S.can(2) && (mine(i) || S.can(9));
const pageMarks = () => V.file ? S.marksOf(V.file.id, V.pg) : [];
const visible = i => showAll && !hideWho.has(mine(i) ? 'me' : i.owner) && !hideOne.has(i.id);

export async function open(file, { marked = false, find = '', page = 1, mark = '', note = '' } = {}) {
  const my = ++V.tok, box = $('#viewer'), same = V.file?.id === file.id && !box.hidden; V.file = file; V.marked = marked && !!file.marked || !file.clean; V.find = find; V.pg = page; V.sel.clear(); if (!same) V.tool = ''; V.pick = null; V.items = null; V.vp = null;
  box.hidden = false; document.body.classList.add('lock'); const both = file.clean && file.marked;
  box.innerHTML = `<div class="vbar"><button class="ib" data-a="close" aria-label="חזרה">${ic('back')}</button><div class="vt"><b>${esc(file.title)}</b><span dir="ltr">${esc(file.code)}</span></div>
   ${both ? `<div class="seg"><button data-a="clean" class="${V.marked ? '' : 'on'}">נקי</button><button data-a="marked" class="${V.marked ? 'on' : ''}">עם הערות</button></div>` : ''}
   <button class="ib" data-a="layers" aria-label="סימונים: מי רואים" title="סימונים">${ic('layers')}</button><button class="ib" data-a="share" aria-label="שליחה, הדפסה והורדה" title="שליחה, הדפסה והורדה">${ic('share')}</button></div>
   ${S.can(2) ? `<div class="vtools" role="toolbar" aria-label="כלי סימון"><button data-t="" title="הזזה ובחירה">${ic('hand')}</button>${M.TOOLS.map(t => `<button data-t="${t[0]}" title="${t[2]}" aria-label="${t[2]}">${ic(t[1])}</button>`).join('')}<i></i><button data-a="undo" title="ביטול (Ctrl+Z)" aria-label="ביטול">${ic('undo')}</button><button data-a="redo" title="החזרה (Ctrl+Y)" aria-label="החזרה">${ic('redo')}</button>${V.marked && S.can(3) ? `<button data-a="pick" title="הסרת סימונים שכבר קיימים בקובץ">${ic('trash')}<span>סימון קיים</span></button>` : ''}</div>` : ''}
   <div class="stage"><div class="world"><canvas class="base"></canvas></div><canvas class="hi"></canvas><div class="marks"></div><svg class="mk"></svg><div class="vmsg">טוען…</div></div><div class="vprop" hidden></div><aside class="vlay" hidden></aside>
   <div class="vfind">${ic('search')}<input type="search" placeholder="חיפוש בתוך הגיליון" value="${esc(find)}" dir="auto" aria-label="חיפוש בתוך הגיליון"><span class="cnt"></span><button class="ib" data-a="prev" aria-label="הקודם">${ic('up')}</button><button class="ib" data-a="next" aria-label="הבא">${ic('down')}</button><i></i><span class="pgs"></span><button class="ib" data-a="out" aria-label="הקטן">${ic('minus')}</button><button class="ib" data-a="in" aria-label="הגדל">${ic('plus')}</button><button class="ib" data-a="fit" aria-label="התאם למסך">${ic('fit')}</button></div>`;
  wire(box); tools();
  try {
    const key = V.key = V.marked ? file.marked : file.clean; let blob = await fetchFile(key, V.marked ? 'marked' : 'clean'); if (my !== V.tok) return;
    const hid = file.hide?.[key]; if (hid?.length) blob = await strip(blob, hid); if (my !== V.tok) return; V.blob = blob;
    const doc = await pdfjs.getDocument({ data: await blob.arrayBuffer(), isEvalSupported: false }).promise; if (my !== V.tok) { doc.destroy(); return; }
    V.doc?.destroy(); V.doc = doc; await show(my); if (my !== V.tok) return; $('.vmsg', box)?.remove(); fit(); draw(); if (mark) focus(mark); await texts(my); if (my !== V.tok) return; const found = note && locate(note); if (find) search(find, !mark && !found, found); if (note && !found) toast(V.hits?.length ? 'המקום המדויק של ההערה לא אותר. מוצג הלוח.' : 'המקום המדויק של ההערה לא אותר בגיליון.', 5000);
  } catch (e) { if (my === V.tok) { const m = $('.vmsg', box); if (m) m.textContent = e.message || 'פתיחת הקובץ נכשלה'; else toast(e.message); } }
}
// המקום של הערה ליועץ בשרטוט "עם הערות", לפי המספר שלה בהערות שבקובץ
function locate(no) {
  const n = String(no).match(/\d+/)?.[0]; if (!n || !V.annots) return false; const re = new RegExp('(^|[^\\d.])' + n + '(?![\\d.]*\\d)'), L = V.annots.filter(a => re.test(a.t) && a.r[2] > a.r[0]).sort((a, b) => a.t.length - b.t.length), r = L[0]?.r || V.items?.find(i => i.t === 'הערה' + n)?.r; if (!r) return false;
  const p = 30; zoomTo([r[0] - p, r[1] - p, r[2] + p, r[3] + p], .4); const e = document.createElement('i'); e.className = 'on nt'; e.style.cssText = `left:${r[0] - 4}px;top:${r[1] - 4}px;width:${r[2] - r[0] + 8}px;height:${r[3] - r[1] + 8}px`; $('#viewer .marks').append(e); return true;
}
async function show(my) { const page = V.page = await V.doc.getPage(Math.min(V.pg, V.doc.numPages)); V.vp = page.getViewport({ scale: 1 }); const n = V.doc.numPages; $('#viewer .pgs').innerHTML = n > 1 ? `<button class="ib" data-a="pgup" aria-label="עמוד קודם">${ic('back')}</button>${V.pg}/${n}<button class="ib flip" data-a="pgdn" aria-label="עמוד הבא">${ic('back')}</button>` : ''; await base(my); }
async function goPage(p) { if (p < 1 || p > V.doc.numPages) return; const my = V.tok; V.pg = p; V.sel.clear(); await show(my); fit(); draw(); await texts(my); const q = $('.vfind input', $('#viewer')).value; search(q, !!q); }
// הסרת הערות PDF קיימות, על עותק בזיכרון בלבד. הקובץ המקורי לא משתנה
async function strip(blob, ids) { const { PDFDocument } = await pdfLib(), d = await PDFDocument.load(await blob.arrayBuffer(), { updateMetadata: false }), set = new Set(ids); for (const p of d.getPages()) { const a = p.node.Annots(); if (a) for (let i = a.size() - 1; i >= 0; i--) if (set.has(a.get(i)?.objectNumber + 'R')) a.remove(i); } return new Blob([await d.save({ updateFieldAppearances: false })], { type: 'application/pdf' }); }
export function close() {
  nav.watch('mark', false);
  V.tok++; V.hiTask?.cancel(); V.doc?.destroy(); V.doc = V.page = V.items = V.file = V.vp = null; V.sel.clear(); const b = $('#viewer'); b.hidden = true; b.innerHTML = ''; document.body.classList.remove('lock');
}
export const isOpen = () => !$('#viewer').hidden;
const small = () => Math.min(screen.width, screen.height) < 700;
async function base(my) {
  const c = $('#viewer .base'), s = (small() ? 2000 : 3200) / Math.max(V.vp.width, V.vp.height), vp = V.page.getViewport({ scale: s });
  c.width = vp.width; c.height = vp.height; for (const e of [c, $('#viewer .world'), $('#viewer .mk')]) { e.style.width = V.vp.width + 'px'; e.style.height = V.vp.height + 'px'; }
  $('#viewer .mk').setAttribute('viewBox', `0 0 ${V.vp.width} ${V.vp.height}`);
  await V.page.render({ canvasContext: c.getContext('2d', { alpha: false }), viewport: vp }).promise; if (my !== V.tok) return;
}
const rect = () => $('#viewer .stage').getBoundingClientRect();
function put() {
  const r = rect(), W = V.vp.width * V.k, H = V.vp.height * V.k, pad = 60;
  V.x = Math.min(r.width - pad, Math.max(pad - W, V.x)); V.y = Math.min(r.height - pad, Math.max(pad - H, V.y));
  for (const q of ['.marks', '.world', '.mk']) $('#viewer ' + q).style.transform = `translate(${V.x}px,${V.y}px) scale(${V.k})`; $('#viewer .hi').style.visibility = 'hidden';
  $('#viewer .mk').style.setProperty('--px', 1 / V.k); V.hiTask?.cancel(); clearTimeout(V.t); V.t = setTimeout(sharp, 160); if (V.sel.size && V.hk !== V.k) grips();
}
function fit() { const r = rect(); V.k = Math.min(r.width / V.vp.width, r.height / V.vp.height) * .98; V.min = V.k * .7; V.x = (r.width - V.vp.width * V.k) / 2; V.y = (r.height - V.vp.height * V.k) / 2; put(); }
function zoom(f, cx, cy) { const k = Math.min(16, Math.max(V.min, V.k * f)); V.x = cx - (cx - V.x) * k / V.k; V.y = cy - (cy - V.y) * k / V.k; V.k = k; put(); }
function zoomTo([x0, y0, x1, y1], fill = .5) { const r = rect(); V.k = Math.min(6, Math.max(V.min, Math.min(r.width * fill / Math.max(x1 - x0, 1), r.height * fill / Math.max(y1 - y0, 1)))); V.x = r.width / 2 - (x0 + x1) / 2 * V.k; V.y = r.height / 2 - (y0 + y1) / 2 * V.k; put(); }
// ציור חד של החלק שרואים בלבד
async function sharp() {
  if (!V.page) return; const c = $('#viewer .hi'), r = rect(), d = Math.min(devicePixelRatio || 1, 2), my = V.tok, off = document.createElement('canvas');
  off.width = r.width * d; off.height = r.height * d; const vp = V.page.getViewport({ scale: V.k * d, offsetX: V.x * d, offsetY: V.y * d });
  const g = off.getContext('2d', { alpha: false }); g.fillStyle = '#e4e8ee'; g.fillRect(0, 0, off.width, off.height);
  try { V.hiTask = V.page.render({ canvasContext: g, viewport: vp, background: 'rgba(0,0,0,0)' }); g.fillStyle = '#fff'; g.fillRect(V.x * d, V.y * d, V.vp.width * V.k * d, V.vp.height * V.k * d); await V.hiTask.promise; } catch { return; }
  if (my !== V.tok) return; c.width = off.width; c.height = off.height; c.style.width = r.width + 'px'; c.style.height = r.height + 'px'; c.getContext('2d').drawImage(off, 0, 0); c.style.visibility = 'visible';
}
// טקסט של AutoCAD שמור כהערות נסתרות, בנוסף לטקסט הרגיל
async function texts(my) {
  const out = [], box = r => { const [a, b, c, d] = V.vp.convertToViewportRectangle(r); return [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)]; };
  const an = await V.page.getAnnotations(); if (my !== V.tok) return; V.links = an.filter(a => a.subtype === 'Link' && Array.isArray(a.dest)).map(a => ({ r: box(a.rect), d: a.dest })); V.annots = an.filter(a => a.titleObj?.str !== 'AutoCAD SHX Text' && !['Popup', 'Link', 'Widget'].includes(a.subtype) && !a.hidden).map(a => ({ id: a.id, r: box(a.rect), t: [a.contentsObj?.str, ...(a.textContent || [])].filter(Boolean).join(' ') }));
  for (const a of an) if (a.titleObj?.str === 'AutoCAD SHX Text' && a.contentsObj?.str) out.push({ t: norm(a.contentsObj.str), r: box(a.rect) });
  for (const i of (await V.page.getTextContent()).items) if (i.str?.trim()) { const [x, y] = [i.transform[4], i.transform[5]]; out.push({ t: norm(i.str), r: box([x, y, x + (i.transform[1] ? -i.height : i.width), y + (i.transform[1] ? i.width : i.height)]) }); }
  if (my === V.tok) V.items = out;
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
  const n = V.hits?.length; if (!n) return; V.at = (i + n) % n; const h = V.hits[V.at].r, r = rect(); V.k = Math.max(V.k, Math.min(r.width / 900, 1.3), .55);
  V.x = r.width / 2 - (h[0] + h[2]) / 2 * V.k; V.y = r.height / 2 - (h[1] + h[3]) / 2 * V.k; put();
  [...$('#viewer .marks').children].forEach((e, k) => e.classList.toggle('on', k === V.at)); $('#viewer .cnt').textContent = `${V.at + 1}/${n}`;
}

// ---------- סימונים ----------
const ids = () => [...V.sel].filter(i => { const x = S.items.get(i); return x && !x.deleted && editable(x); });
function draw() {
  if (!V.vp) return; const L = pageMarks().filter(visible); for (const i of V.sel) if (!L.some(x => x.id === i)) V.sel.delete(i); if (!V.drag) layered();
  $('#viewer .mk').innerHTML = `<g class="all">${L.map(i => M.svg(i.id, V.drag?.map?.get(i.id) || i.data, V.sel.has(i.id) ? 'sel' : '')).join('')}</g><g class="tmp"></g><g class="hd"></g>`; grips(); props(); if (!$('#viewer .vlay').hidden) layers();
}
function grips() { const g = $('#viewer .mk .hd'); if (!g) return; V.hk = V.k; let h = ''; for (const id of V.sel) { const i = S.items.get(id); if (!i) continue; const m = V.drag?.map?.get(id) || i.data, [a, b, c, d] = M.bbox(m), p = 5 / V.k; h += `<rect class="box" x="${a - p}" y="${b - p}" width="${c - a + 2 * p}" height="${d - b + 2 * p}"/>`; if (V.sel.size === 1 && editable(i)) h += M.handles(m).map((q, n) => `<circle data-h="${n}" cx="${q[0]}" cy="${q[1]}" r="${(matchMedia('(pointer:coarse)').matches ? 13 : 8) / V.k}"/>`).join(''); } g.innerHTML = h; }
// "אחורה" בזמן סימון: קודם יוצאים מהכלי, מהבחירה או מהרשימה, ורק אחר כך מהשרטוט
const layered = () => nav.watch('mark', !!(V.tool || V.pick || V.sel.size || !$('#viewer .vlay')?.hidden), () => { const e = $('#viewer .vlay'); if (e) e.hidden = true; V.sel.clear(); setTool(''); });
function tools() { layered(); document.querySelectorAll('#viewer [data-t]').forEach(b => { const on = b.dataset.t === V.tool; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); const s = $('#viewer .stage'); s.style.cursor = V.pick ? 'pointer' : V.tool ? V.tool === 'erase' ? 'cell' : 'crosshair' : 'grab'; $('#viewer').classList.toggle('drawing', !!V.tool); props(); }
function setTool(t) { V.tool = t; V.pick = null; if (t) V.sel.clear(); $('#viewer .marks').querySelectorAll('.an').forEach(e => e.remove()); tools(); draw(); }
function props() {
  const e = $('#viewer .vprop'); if (!e) return; const L = [...V.sel].map(i => S.items.get(i)).filter(Boolean), one = L[0]; if (V.pick) return;
  if (!L.length && (!V.tool || V.tool === 'erase')) { e.hidden = true; return; } e.hidden = false;
  const m = one ? one.data : { t: V.tool, ...style }, txt = m.t === 'text', ed = !one || L.every(editable), z = one ? (txt ? m.fs : m.w) * V.k : txt ? style.fs : style.w * (m.t === 'hl' ? 5 : 1), who = one ? `<small>${esc(S.nameOf(one.owner))} · ${when(one.at)}</small>` : '';
  e.innerHTML = `${ed ? `<div class="cols">${M.COLORS.map(c => `<button data-c="${c}" style="--c:${c}" class="${m.c === c ? 'on' : ''}" aria-label="צבע"></button>`).join('')}<label class="cust" title="צבע אחר" style="--c:${m.c}"><input type="color" value="${m.c}" data-in="c"></label></div>
  <label>${txt ? 'גודל' : 'עובי'}<input type="range" data-in="z" min="${txt ? 8 : 1}" max="${txt ? 90 : 40}" value="${Math.round(z)}"></label><label>שקיפות<input type="range" data-in="o" min="10" max="100" value="${Math.round((m.o ?? 1) * 100)}"></label>${['rect', 'ellipse', 'cloud', 'text'].includes(m.t) ? `<button data-a="fill" class="${m.fl ? 'on' : ''}">${txt ? 'רקע לבן' : 'מילוי'}</button>` : ''}
  <button data-a="vis" class="${(one ? one.shared : style.share) ? 'on' : ''}" title="מי רואה את הסימון">${ic((one ? one.shared : style.share) ? 'users' : 'lock')}${(one ? one.shared : style.share) ? 'גלוי לכולם' : 'פרטי'}</button>` : ''}
  ${one ? `${txt && ed ? `<button data-a="etext">${ic('edit')}ערוך טקסט</button>` : ''}<button data-a="copy">${ic('copy')}העתק</button>${ed ? `<button data-a="dup">${ic('plus')}שכפל</button><button data-a="del" class="dng">${ic('trash')}מחק</button>` : ''}` : ''}${clip.length ? '<button data-a="paste">הדבק</button>' : ''}${who}`;
}
const upd = (L, f, label = 'שינוי סימון') => S.save(L.map(i => ({ ...S.items.get(i), data: f(S.items.get(i).data) })), label);
const add = (L, label = 'סימון') => { const o = L.map((m, i) => ({ id: 'm:' + S.uid() + i, kind: 'mark', shared: style.share, owner: S.me.id, deleted: false, data: { ...m, file: V.file.id, page: V.pg, z: Date.now() + i } })); S.save(o, label); return o.map(x => x.id); };
const erase = L => { if (!L.length) return; S.save(L.map(i => ({ ...S.items.get(i), deleted: true })), 'מחיקה'); V.sel.clear(); draw(); snack(L.length > 1 ? `${L.length} סימונים נמחקו` : 'הסימון נמחק', 'בטל', () => S.doUndo()); };
function copySel() { clip = [...V.sel].map(i => structuredClone(S.items.get(i).data)); if (clip.length) toast(clip.length > 1 ? `${clip.length} סימונים הועתקו. אפשר להדביק גם בגיליון אחר.` : 'הסימון הועתק. אפשר להדביק גם בגיליון אחר.'); props(); }
function paste(L = clip) { if (!L.length || !S.can(2)) return; const d = L[0].file === V.file.id && L[0].page === V.pg ? 14 / V.k : 0; const n = add(L.map(m => M.move(m, d, d)), 'הדבקה'); clip = clip.map(m => m.file === V.file.id ? M.move(m, d, d) : m); setTool(''); V.sel = new Set(n); draw(); }
function focus(id) { const i = S.items.get(id); if (!i) return; hideOne.delete(id); hideWho.delete(mine(i) ? 'me' : i.owner); showAll = true; V.sel = new Set([id]); zoomTo(M.bbox(i.data), .4); draw(); }
async function askText(v = '') { const o = await form(v ? 'עריכת טקסט' : 'טקסט על השרטוט', [['tx', 'הטקסט', { type: 'area', req: 1, rows: 3 }]], { tx: v }, { ok: v ? 'שמור' : 'הוסף', init: d => setTimeout(() => $('textarea', d).focus(), 50) }); return o?.tx || ''; }
function layers() {
  const e = $('#viewer .vlay'), all = S.marksOf(V.file.id), by = new Map(); for (const i of all) { const k = mine(i) ? 'me' : i.owner; by.has(k) ? by.get(k).push(i) : by.set(k, [i]); } if (!by.has('me')) by.set('me', []);
  const eye = (on, a, l) => `<button class="ib" ${a} aria-pressed="${on}" aria-label="${on ? 'הסתר' : 'הצג'} ${l}" title="${on ? 'הסתר' : 'הצג'}">${ic(on ? 'eye' : 'eyeoff')}</button>`;
  e.innerHTML = `<header><h2>סימונים בגיליון (${all.length})</h2><button class="ib" data-a="layers" aria-label="סגור">${ic('x')}</button></header><div class="lrow"><b>כל הסימונים</b>${eye(showAll, 'data-a="showall"', 'הכול')}</div>${[...by].sort((a, b) => (b[0] === 'me') - (a[0] === 'me')).map(([k, L]) => `<details open><summary class="lrow"><b>${k === 'me' ? 'הסימונים שלי' : esc(S.nameOf(k))}</b><small>${L.length}</small>${eye(!hideWho.has(k), `data-w="${k}"`, 'את הסימונים')}</summary>${L.map(i => `<div class="lit ${V.sel.has(i.id) ? 'on' : ''}"><i style="background:${i.data.c}"></i><button data-j="${i.id}">${M.T_HE[i.data.t]}${i.data.t === 'text' ? ': ' + esc(i.data.tx.slice(0, 40)) : ''}<small>${when(i.at)}${i.data.page > 1 ? ' · עמוד ' + i.data.page : ''}${i.shared ? ' · גלוי לכולם' : ''}</small></button>${eye(!hideOne.has(i.id), `data-o="${i.id}"`, 'את הסימון')}</div>`).join('') || '<p class="hint">אין סימונים.</p>'}</details>`).join('')}
  ${S.can(2) && all.some(editable) ? `<div class="ac"><button data-a="shall">הפוך את שלי לגלויים לכולם</button><button data-a="prall">הפוך את שלי לפרטיים</button><button data-a="delall" class="dng">מחק את שלי בעמוד</button></div>` : ''}${V.marked && V.file.hide?.[V.key]?.length ? `<p class="hint">${V.file.hide[V.key].length} סימונים קיימים בקובץ הוסרו מהתצוגה.</p>${S.can(3) ? '<button data-a="unhide">החזר אותם</button>' : ''}` : ''}`;
}
async function output(withMarks) {
  const L = S.marksOf(V.file.id).filter(visible), name = safeName(`${V.file.code} ${V.file.title}${V.marked ? ' - הערות' : ''}${withMarks && L.length ? ' - עם סימונים' : ''}`) + '.pdf'; if (!withMarks || !L.length) return new File([V.blob], name, { type: 'application/pdf' });
  const P = await pdfLib(), d = await P.PDFDocument.load(await V.blob.arrayBuffer(), { updateMetadata: false }), pages = d.getPages();
  for (let n = 1; n <= pages.length; n++) { const m = L.filter(i => i.data.page === n).map(i => i.data); if (!m.length) continue; const vp = (await V.doc.getPage(n)).getViewport({ scale: 1 }); const page = pages[n - 1]; await M.toPdf(P, d, page, (x, y) => vp.convertToPdfPoint(x, y), m); }
  return new File([await d.save({ updateFieldAppearances: false })], name, { type: 'application/pdf' });
}
async function share() {
  if (!V.blob) return; const n = S.marksOf(V.file.id).filter(visible).length, q = n ? ' עם הסימונים' : '';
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
  const r = rect(), L = ids();
  switch (a) {
    case 'close': return nav.up(); case 'clean': case 'marked': if ((a === 'marked') !== V.marked) open(V.file, { marked: a === 'marked', find: $('.vfind input', $('#viewer')).value, page: V.pg }); return; case 'share': return share();
    case 'layers': { const e = $('#viewer .vlay'); e.hidden = !e.hidden; if (!e.hidden) layers(); return layered(); }
    case 'undo': return S.canUndo() ? S.doUndo() : toast('אין מה לבטל'); case 'redo': return S.canRedo() ? S.doRedo() : toast('אין מה להחזיר');
    case 'fill': if (L.length) { const v = !S.items.get(L[0]).data.fl; upd(L, d => ({ ...d, fl: v })); style.fl = v; } else style.fl = !style.fl; LP('st', style); return props();
    case 'vis': { const v = L.length ? !S.items.get(L[0]).shared : !style.share; if (L.length) S.save(L.map(i => ({ ...S.items.get(i), shared: v })), 'שינוי הרשאת צפייה'); style.share = v; LP('st', style); toast(v ? 'כל העובדים יראו את הסימון' : 'רק אתה והמנהל תראו את הסימון'); return props(); }
    case 'etext': return askText(S.items.get(L[0]).data.tx).then(t => t && upd(L.slice(0, 1), d => ({ ...d, tx: t }))); case 'copy': return copySel(); case 'paste': return paste(); case 'dup': { const t = clip; paste([...V.sel].map(i => structuredClone(S.items.get(i).data))); clip = t; return; } case 'del': return erase(L);
    case 'showall': showAll = !showAll; return draw(); case 'shall': case 'prall': { const m = S.marksOf(V.file.id).filter(mine); return m.length && S.save(m.map(i => ({ ...i, shared: a === 'shall' })), 'שינוי הרשאת צפייה').then(() => toast(a === 'shall' ? 'הסימונים שלך בגיליון גלויים לכולם' : 'הסימונים שלך בגיליון פרטיים')); } case 'delall': return erase(pageMarks().filter(mine).map(i => i.id));
    case 'pick': return V.pick ? act('pickno') : pickMode(); case 'pickno': V.pick = null; return setTool(''); case 'pickok': return hideAnnots([...(V.file.hide?.[V.key] || []), ...V.pick]); case 'unhide': return hideAnnots([]);
  }
  if (!V.k) return; if (a === 'next') jump(V.at + 1); else if (a === 'prev') jump(V.at - 1); else if (a === 'in') zoom(1.5, r.width / 2, r.height / 2); else if (a === 'out') zoom(1 / 1.5, r.width / 2, r.height / 2); else if (a === 'fit') fit(); else if (a === 'pgup') goPage(V.pg - 1); else if (a === 'pgdn') goPage(V.pg + 1);
}
function wire(box) {
  const s = $('.stage', box), pts = new Map(); let last = null, tap = 0, cur = null, moved = 0;
  const P = e => { const r = rect(); return [(e.clientX - r.left - V.x) / V.k, (e.clientY - r.top - V.y) / V.k]; };
  const mid = () => { const p = [...pts.values()], r = rect(); return p.length > 1 ? { x: (p[0].x + p[1].x) / 2 - r.left, y: (p[0].y + p[1].y) / 2 - r.top, d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) } : { x: p[0].x - r.left, y: p[0].y - r.top, d: 0 }; };
  const stop = () => { cur = null; V.drag = null; const t = $('.mk .tmp', box); if (t) t.innerHTML = ''; };
  const wipe = e => { const id = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-m]')?.dataset.m, i = id && S.items.get(id); if (i && editable(i) && !cur.ids.has(id)) { cur.ids.add(id); $(`.mk [data-m="${CSS.escape(id)}"]`, box)?.classList.add('gone'); } };
  s.onpointerdown = e => {
    if (!V.vp || !V.k) return; const el = e.target; try { s.setPointerCapture(e.pointerId); } catch { /* מצביע מדומה */ } pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); last = mid(); moved = 0; if (pts.size > 1) { if (cur?.k === 'move' || cur?.k === 'size') V.drag = null; stop(); draw(); return; }
    if (e.button === 1 || V.space) return; const p = P(e);
    if (V.pick) { cur = { k: 'pick', id: el.dataset?.an, el }; return; }
    if (V.tool === 'erase') { cur = { k: 'erase', ids: new Set() }; wipe(e); return; }
    if (V.tool === 'text') { cur = { k: 'text', p }; return; }
    if (V.tool) { const hl = V.tool === 'hl'; cur = { k: 'new', m: { t: V.tool, p: M.isTwo(V.tool) ? [p, p] : [p], c: style.c, w: style.w * (hl ? 5 : 1) / V.k, o: hl ? Math.min(style.o, .4) : style.o, fl: style.fl && ['rect', 'ellipse', 'cloud'].includes(V.tool) } }; return; }
    const h = el.dataset?.h; if (h != null && V.sel.size === 1) { cur = { k: 'size', h: +h, id: [...V.sel][0] }; return; }
    const id = el.closest?.('[data-m]')?.dataset.m; if (id) { const add = e.shiftKey || e.ctrlKey; cur = { k: 'move', id, p, add, was: V.sel.has(id) }; if (!cur.was && !add && e.pointerType === 'mouse') { V.sel = new Set([id]); draw(); } }
  };
  s.onpointermove = e => {
    if (!pts.has(e.pointerId)) return; const o = pts.get(e.pointerId); moved += Math.hypot(e.clientX - o.x, e.clientY - o.y); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); const m = mid(), p = P(e);
    if (pts.size === 1 && cur) {
      if (cur.k === 'erase') return wipe(e);
      if (cur.k === 'new') { const q = cur.m; if (M.isTwo(q.t)) { let [x, y] = p; const a = q.p[0]; if (e.shiftKey) { const dx = x - a[0], dy = y - a[1]; if (q.t === 'line' || q.t === 'arrow') { const g = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * Math.PI / 4, L = Math.hypot(dx, dy); x = a[0] + L * Math.cos(g); y = a[1] + L * Math.sin(g); } else { const L = Math.max(Math.abs(dx), Math.abs(dy)); x = a[0] + Math.sign(dx) * L; y = a[1] + Math.sign(dy) * L; } } q.p = [a, [x, y]]; } else for (const c of e.getCoalescedEvents?.() || [e]) q.p.push(P(c)); $('.mk .tmp', box).innerHTML = M.svg('tmp', q); return; }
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
    if (c?.k === 'new') { const q = c.m; if (M.isTwo(q.t)) { const d = Math.hypot(q.p[1][0] - q.p[0][0], q.p[1][1] - q.p[0][1]) * V.k; if (d < 5) { if (q.t !== 'check' && q.t !== 'cross') return; const z = 14 / V.k; q.p = [[q.p[0][0] - z, q.p[0][1] - z], [q.p[0][0] + z, q.p[0][1] + z]]; } } else q.p = M.simplify(q.p, .6 / V.k); const n = add([q], M.T_HE[q.t]); if (!['pen', 'hl', 'check', 'cross'].includes(q.t)) { V.tool = ''; V.sel = new Set(n); tools(); } return draw(); }
    if (c?.k === 'text' && moved < 8) { const k = V.k; return askText().then(tx => { if (!tx) return; const m = { t: 'text', tx, c: style.c, fs: style.fs / k, w: 1, o: style.o, fl: style.fl, p: [c.p] }, b = M.textBox(m); m.p = [[c.p[0] - b.w / 2, c.p[1] - b.h / 2]]; const n = add([m], 'טקסט'); V.tool = ''; V.sel = new Set(n); tools(); draw(); }); }
    if (drag) { S.save([...drag].map(([i, d]) => ({ ...S.items.get(i), data: d })), c.k === 'size' ? 'שינוי גודל' : 'הזזה'); return draw(); }
    if (moved > 8) return;
    if (c?.k === 'move') { if (c.add) { c.was ? V.sel.delete(c.id) : V.sel.add(c.id); } else V.sel = new Set([c.id]); return draw(); }
    if (V.sel.size) { V.sel.clear(); return draw(); }
    const l = V.links?.find(q => p[0] >= q.r[0] && p[0] <= q.r[2] && p[1] >= q.r[1] && p[1] <= q.r[3]); if (l) { const d = l.d, t = d[1]?.name, B = t === 'FitR' ? V.vp.convertToViewportRectangle(d.slice(2, 6)) : t === 'XYZ' ? (([x, y]) => [x, y, x + 500, y + 300])(V.vp.convertToViewportPoint(d[2] || 0, d[3] || 0)) : null; if (B) zoomTo([Math.min(B[0], B[2]), Math.min(B[1], B[3]), Math.max(B[0], B[2]), Math.max(B[1], B[3])], .9); }
  };
  s.ondblclick = e => { const id = e.target.closest?.('[data-m]')?.dataset.m, i = id && S.items.get(id); if (i?.data.t === 'text' && editable(i)) { V.sel = new Set([id]); return act('etext'); } if (V.tool || V.pick) return; const r = rect(); zoom(2.2, e.clientX - r.left, e.clientY - r.top); };
  s.addEventListener('wheel', e => { e.preventDefault(); if (!V.k) return; const r = rect(); zoom(Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0016)), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  s.onmousedown = e => { if (e.button === 1) e.preventDefault(); };
  const inp = $('.vfind input', box); inp.oninput = () => { clearTimeout(tap); tap = setTimeout(() => search(inp.value, true), 250); }; inp.onkeydown = e => { if (e.key === 'Enter') jump(V.at + (e.shiftKey ? -1 : 1)); };
  const pr = $('.vprop', box), setIn = (k, v, done) => { const L = ids(); if (k === 'c') style.c = v; if (k === 'o') style.o = v / 100; const txt = L.length ? S.items.get(L[0]).data.t === 'text' : V.tool === 'text'; if (k === 'z' && !L.length) txt ? style.fs = +v : style.w = +v / (V.tool === 'hl' ? 5 : 1); LP('st', style); if (!L.length) return done && props(); const f = d => k === 'c' ? { ...d, c: v } : k === 'o' ? { ...d, o: v / 100 } : d.t === 'text' ? { ...d, fs: v / V.k } : { ...d, w: v / V.k }; if (done) { V.drag = null; upd(L, f); } else { V.drag = { map: new Map(L.map(i => [i, f(S.items.get(i).data)])) }; $('.mk .all', box).innerHTML = pageMarks().filter(visible).map(i => M.svg(i.id, V.drag.map.get(i.id) || i.data, V.sel.has(i.id) ? 'sel' : '')).join(''); grips(); } };
  pr.oninput = e => e.target.dataset.in && setIn(e.target.dataset.in, e.target.value); pr.onchange = e => e.target.dataset.in && setIn(e.target.dataset.in, e.target.value, true);
  box.onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.t != null) return setTool(V.tool === d.t ? '' : d.t); if (d.c) return setIn('c', d.c, true); if (d.j) { const i = S.items.get(d.j); if (i.data.page !== V.pg) return goPage(i.data.page).then(() => focus(d.j)); return focus(d.j); }
    if (d.w || d.o) { e.preventDefault(); const st = d.w ? hideWho : hideOne, k = d.w || d.o; st.has(k) ? st.delete(k) : st.add(k); LP('hw', [...hideWho]); LP('ho', [...hideOne]); return draw(); } if (d.a) act(d.a, b);
  };
}
S.onChange(k => { if (!isOpen() || !V.vp) return; if (k === 'data') { const f = S.D.fileBy.get(V.file.id); if (f) V.file = f; } draw(); });
addEventListener('keyup', e => { if (e.code === 'Space') V.space = false; });
addEventListener('keydown', e => {
  if (!isOpen() || document.querySelector('dialog[open]')) return; const inF = /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && e.target.type !== 'range', c = e.ctrlKey || e.metaKey, k = e.code;
  if (c && k === 'KeyF') { e.preventDefault(); return $('#viewer .vfind input').focus(); } if (inF) { if (e.key === 'Escape') e.target.blur(); return; }
  const go = f => { e.preventDefault(); f(); };
  if (e.key === 'Escape') { if (V.pick) act('pickno'); else if (V.tool) setTool(''); else if (V.sel.size) { V.sel.clear(); draw(); } else nav.up(); } else if (k === 'Space') go(() => { V.space = true; });
  else if (!S.can(2) || !V.vp) return; else if (c && k === 'KeyC') V.sel.size && go(copySel); else if (c && k === 'KeyX') V.sel.size && go(() => { copySel(); erase(ids()); }); else if (c && k === 'KeyV') clip.length && go(() => paste()); else if (c && k === 'KeyD') V.sel.size && go(() => act('dup')); else if (c && k === 'KeyA') go(() => { V.sel = new Set(pageMarks().filter(i => visible(i) && editable(i)).map(i => i.id)); draw(); });
  else if (e.key === 'Delete' || e.key === 'Backspace') go(() => erase(ids())); else if (e.key.startsWith('Arrow') && V.sel.size) go(() => { const s = (e.shiftKey ? 10 : 2) / V.k, d = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[e.key]; const L = ids(); L.length && upd(L, m => M.move(m, ...d), 'הזזה'); });
});
addEventListener('resize', () => { if (isOpen() && V.k) put(); });
