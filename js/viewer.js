import * as pdfjs from '../lib/pdf.min.mjs';
import { $, esc, ic, toast } from './util.js';
import { fetchFile } from './cloud.js';
pdfjs.GlobalWorkerOptions.workerSrc = new URL('../lib/pdf.worker.min.mjs', import.meta.url).href;
const V = { doc: null, page: null, tok: 0 };
const norm = t => String(t).toLowerCase().replace(/[\s_"']/g, '');

export async function open(file, { marked = false, find = '' } = {}) {
  const my = ++V.tok, box = $('#viewer'); V.file = file; V.marked = marked && !!file.marked || !file.clean; V.find = find;
  box.hidden = false; document.body.classList.add('lock');
  box.innerHTML = `<div class="vbar"><button class="ib" data-a="close" aria-label="חזרה">${ic('back')}</button><div class="vt"><b>${esc(file.title)}</b><span dir="ltr">${esc(file.code)}</span></div>
   ${file.clean && file.marked ? `<div class="seg"><button data-a="clean" class="${V.marked ? '' : 'on'}">נקי</button><button data-a="marked" class="${V.marked ? 'on' : ''}">עם הערות</button></div>` : ''}
   <button class="ib" data-a="share" aria-label="שיתוף או הורדה">${ic('share')}</button></div>
   <div class="stage"><div class="world"><canvas class="base"></canvas></div><canvas class="hi"></canvas><div class="marks"></div><div class="vmsg">טוען…</div></div>
   <div class="vfind">${ic('search')}<input type="search" placeholder="חיפוש בתוך הגיליון" value="${esc(find)}" dir="auto"><span class="cnt"></span><button class="ib" data-a="prev" aria-label="הקודם">${ic('up')}</button><button class="ib" data-a="next" aria-label="הבא">${ic('down')}</button><i></i><button class="ib" data-a="out" aria-label="הקטן">${ic('minus')}</button><button class="ib" data-a="in" aria-label="הגדל">${ic('plus')}</button><button class="ib" data-a="fit" aria-label="התאם למסך">${ic('fit')}</button></div>`;
  wire(box);
  try {
    const blob = await fetchFile(V.marked ? file.marked : file.clean); if (my !== V.tok) return; V.blob = blob;
    const doc = await pdfjs.getDocument({ data: await blob.arrayBuffer(), isEvalSupported: false }).promise; if (my !== V.tok) { doc.destroy(); return; }
    V.doc?.destroy(); V.doc = doc; const page = V.page = await doc.getPage(1); V.vp = page.getViewport({ scale: 1 });
    await base(my); if (my !== V.tok) return; $('.vmsg', box).remove(); fit(); await texts(my); if (find && my === V.tok) search(find, true);
  } catch (e) { if (my === V.tok) { const m = $('.vmsg', box); if (m) m.textContent = e.message || 'פתיחת הקובץ נכשלה'; else toast(e.message); } }
}
export function close() {
  V.tok++; V.hiTask?.cancel(); V.doc?.destroy(); V.doc = V.page = V.items = null; const b = $('#viewer'); b.hidden = true; b.innerHTML = ''; document.body.classList.remove('lock');
}
export const isOpen = () => !$('#viewer').hidden;
const small = () => Math.min(screen.width, screen.height) < 700;
async function base(my) {
  const c = $('#viewer .base'), s = (small() ? 2000 : 3200) / Math.max(V.vp.width, V.vp.height), vp = V.page.getViewport({ scale: s });
  c.width = vp.width; c.height = vp.height; c.style.width = V.vp.width + 'px'; c.style.height = V.vp.height + 'px';
  const w = $('#viewer .world'); w.style.width = V.vp.width + 'px'; w.style.height = V.vp.height + 'px';
  await V.page.render({ canvasContext: c.getContext('2d', { alpha: false }), viewport: vp }).promise; if (my !== V.tok) return;
}
function rect() { return $('#viewer .stage').getBoundingClientRect(); }
function put() {
  const r = rect(), W = V.vp.width * V.k, H = V.vp.height * V.k, pad = 60;
  V.x = Math.min(r.width - pad, Math.max(pad - W, V.x)); V.y = Math.min(r.height - pad, Math.max(pad - H, V.y));
  $('#viewer .marks').style.transform = $('#viewer .world').style.transform = `translate(${V.x}px,${V.y}px) scale(${V.k})`; $('#viewer .hi').style.visibility = 'hidden';
  V.hiTask?.cancel(); clearTimeout(V.t); V.t = setTimeout(sharp, 160);
}
function fit() { const r = rect(); V.k = Math.min(r.width / V.vp.width, r.height / V.vp.height) * .98; V.min = V.k * .7; V.x = (r.width - V.vp.width * V.k) / 2; V.y = (r.height - V.vp.height * V.k) / 2; put(); }
function zoom(f, cx, cy) { const k = Math.min(12, Math.max(V.min, V.k * f)); V.x = cx - (cx - V.x) * k / V.k; V.y = cy - (cy - V.y) * k / V.k; V.k = k; put(); }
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
  for (const a of await V.page.getAnnotations()) if (a.titleObj?.str === 'AutoCAD SHX Text' && a.contentsObj?.str) out.push({ t: norm(a.contentsObj.str), r: box(a.rect) });
  for (const i of (await V.page.getTextContent()).items) if (i.str?.trim()) { const [x, y] = [i.transform[4], i.transform[5]]; out.push({ t: norm(i.str), r: box([x, y, x + (i.transform[1] ? -i.height : i.width), y + (i.transform[1] ? i.width : i.height)]) }); }
  if (my === V.tok) V.items = out;
}
function search(q, go) {
  const t = norm(q), m = $('#viewer .marks'), c = $('#viewer .cnt'); m.innerHTML = ''; V.hits = []; V.at = 0; if (!t || !V.items) { c.textContent = ''; return; }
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
async function share() {
  if (!V.blob) return; const f = new File([V.blob], `${V.file.code} ${V.file.title}${V.marked ? ' - הערות' : ''}.pdf`, { type: 'application/pdf' });
  if (navigator.canShare?.({ files: [f] }) && matchMedia('(pointer:coarse)').matches) { try { await navigator.share({ files: [f] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
}
function wire(box) {
  const s = $('.stage', box), pts = new Map(); let last = null, tap = 0;
  const mid = () => { const p = [...pts.values()], r = rect(); return p.length > 1 ? { x: (p[0].x + p[1].x) / 2 - r.left, y: (p[0].y + p[1].y) / 2 - r.top, d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) } : { x: p[0].x - r.left, y: p[0].y - r.top, d: 0 }; };
  s.onpointerdown = e => { if (!V.vp || !V.k) return; s.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); last = mid(); };
  s.onpointermove = e => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); const m = mid(); V.x += m.x - last.x; V.y += m.y - last.y; if (m.d && last.d) zoom(m.d / last.d, m.x, m.y); else put(); last = m; };
  s.onpointerup = s.onpointercancel = e => { pts.delete(e.pointerId); last = pts.size ? mid() : null; };
  s.ondblclick = e => { const r = rect(); zoom(2.2, e.clientX - r.left, e.clientY - r.top); };
  s.addEventListener('wheel', e => { e.preventDefault(); if (!V.k) return; const r = rect(); zoom(Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0016)), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  const inp = $('.vfind input', box); inp.oninput = () => { clearTimeout(tap); tap = setTimeout(() => search(inp.value, true), 250); }; inp.onkeydown = e => { if (e.key === 'Enter') jump(V.at + (e.shiftKey ? -1 : 1)); };
  box.onclick = e => {
    const a = e.target.closest('[data-a]')?.dataset.a, r = rect(); if (!a) return;
    if (a === 'close') history.back(); else if (a === 'clean' || a === 'marked') { if ((a === 'marked') !== V.marked) open(V.file, { marked: a === 'marked', find: inp.value }); } else if (a === 'share') share();
    else if (!V.k) return; else if (a === 'next') jump(V.at + 1); else if (a === 'prev') jump(V.at - 1); else if (a === 'in') zoom(1.5, r.width / 2, r.height / 2); else if (a === 'out') zoom(1 / 1.5, r.width / 2, r.height / 2); else if (a === 'fit') fit();
  };
}
addEventListener('resize', () => { if (isOpen() && V.k) put(); });
