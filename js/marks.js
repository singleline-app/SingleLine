// גאומטריה של סימונים: אותו מקור לציור על המסך (SVG) ול-PDF. הקואורדינטות ביחידות הדף, כפי שהוא מוצג.
import { esc } from './util.js';
export const TOOLS = [['pen', 'pen', 'עט'], ['hl', 'hl', 'מרקר'], ['line', 'line', 'קו'], ['arrow', 'arrow', 'חץ'], ['rect', 'rect', 'מלבן'], ['ellipse', 'ellipse', 'עיגול'], ['cloud', 'cloud', 'ענן'], ['text', 'text', 'טקסט'], ['check', 'check', 'וי'], ['cross', 'cross', 'איקס'], ['erase', 'erase', 'מחק']];
export const T_HE = Object.fromEntries(TOOLS.map(t => [t[0], t[2]]));
export const COLORS = ['#d32020', '#e67700', '#f2c200', '#1f8a43', '#1f5fbf', '#7b35c1', '#111827', '#ffffff'];
const two = new Set(['line', 'arrow', 'rect', 'ellipse', 'cloud', 'check', 'cross']);
export const isTwo = t => two.has(t);
const cv = document.createElement('canvas').getContext('2d'), FONT = 'Arial, "Segoe UI", sans-serif';
export function textBox(m) { cv.font = `600 100px ${FONT}`; const L = String(m.tx).split('\n'), w = Math.max(...L.map(l => cv.measureText(l || ' ').width)) * m.fs / 100; return { L, w: w + m.fs * .5, h: L.length * m.fs * 1.25 + m.fs * .3 }; }
export function bbox(m) {
  if (m.t === 'text') { const b = textBox(m), [x, y] = m.p[0]; return [x, y, x + b.w, y + b.h]; }
  const xs = m.p.map(a => a[0]), ys = m.p.map(a => a[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}
// מחזיר מסלולים: {p: נקודות, z: סגור, f: מילוי בצבע הקו}
export function paths(m) {
  const [a, b] = [m.p[0], m.p[m.p.length - 1]], [x0, y0, x1, y1] = m.t === 'text' ? [0, 0, 0, 0] : bbox(m), w = x1 - x0, h = y1 - y0;
  switch (m.t) {
    case 'arrow': { const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, s = Math.min(L * .6, m.w * 5 + L * .04), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], c = [b[0] - u[0] * s, b[1] - u[1] * s]; return [{ p: [a, [b[0] - u[0] * s * .8, b[1] - u[1] * s * .8]] }, { p: [b, [c[0] - u[1] * s * .42, c[1] + u[0] * s * .42], [c[0] + u[1] * s * .42, c[1] - u[0] * s * .42]], z: 1, f: 1 }]; }
    case 'rect': return [{ p: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], z: 1 }];
    case 'ellipse': return [{ p: Array.from({ length: 60 }, (_, i) => [x0 + w / 2 * (1 + Math.cos(i * Math.PI / 30)), y0 + h / 2 * (1 + Math.sin(i * Math.PI / 30))]), z: 1 }];
    case 'cloud': { const r = Math.max(Math.min(w, h) / 5, (w + h) / 40, .5), o = [], side = (x, y, X, Y) => { const L = Math.hypot(X - x, Y - y), n = Math.max(1, Math.round(L / (r * 1.7))), dx = (X - x) / n, dy = (Y - y) / n, R = Math.hypot(dx, dy) / 2, g = Math.atan2(dy, dx); for (let i = 0; i < n; i++) for (let k = 0; k < 9; k++) { const t = g + Math.PI + k * Math.PI / 9; o.push([x + dx * (i + .5) + R * Math.cos(t), y + dy * (i + .5) + R * Math.sin(t)]); } }; side(x0, y0, x1, y0); side(x1, y0, x1, y1); side(x1, y1, x0, y1); side(x0, y1, x0, y0); return [{ p: o, z: 1 }]; }
    case 'check': return [{ p: [[x0, y0 + h * .55], [x0 + w * .36, y1], [x1, y0]] }];
    case 'cross': return [{ p: [[x0, y0], [x1, y1]] }, { p: [[x1, y0], [x0, y1]] }];
    case 'text': return [];
    default: return [{ p: m.p.length < 2 ? [m.p[0], [m.p[0][0] + .01, m.p[0][1]]] : m.p }];
  }
}
const n = v => +v.toFixed(2);
const heb = t => /[א-ת]/.test(t);
export function svg(id, m, cls = '') {
  let h = ''; if (m.t === 'text') {
    const b = textBox(m), [x, y] = m.p[0]; h = `<rect x="${n(x)}" y="${n(y)}" width="${n(b.w)}" height="${n(b.h)}" rx="${n(m.fs * .15)}" fill="${m.fl ? '#fff' : 'transparent'}" ${m.fl ? `stroke="${m.c}" stroke-width="${n(m.fs * .07)}"` : ''}/>` + `<text font-size="${n(m.fs)}" font-weight="600" fill="${m.c}" text-anchor="middle" direction="${heb(m.tx) ? 'rtl' : 'ltr'}">${b.L.map((l, i) => `<tspan x="${n(x + b.w / 2)}" y="${n(y + m.fs * (1.08 + i * 1.25))}">${esc(l)}</tspan>`).join('')}</text>`;
  } else for (const s of paths(m)) { const d = 'M' + s.p.map(a => n(a[0]) + ' ' + n(a[1])).join('L') + (s.z ? 'Z' : ''); h += `<path d="${d}" fill="${s.f ? m.c : m.fl && s.z ? m.c + '33' : 'none'}" stroke="${m.c}" stroke-width="${n(s.f ? m.w * .3 : m.w)}"/><path class="hit" d="${d}" fill="${s.z ? 'transparent' : 'none'}"/>`; }
  return `<g data-m="${id}" class="${m.t} ${cls}" opacity="${m.o ?? 1}">${h}</g>`;
}
export const move = (m, dx, dy) => ({ ...m, p: m.p.map(a => [a[0] + dx, a[1] + dy]) });
export function handles(m) { if (m.t === 'line' || m.t === 'arrow') return [m.p[0], m.p[1]]; const [x0, y0, x1, y1] = bbox(m); return m.t === 'text' ? [[x1, y1]] : [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]; }
export function resize(m, i, x, y) {
  if (m.t === 'line' || m.t === 'arrow') { const p = m.p.map(a => [...a]); p[i] = [x, y]; return { ...m, p }; }
  const [x0, y0, x1, y1] = bbox(m); if (m.t === 'text') return { ...m, fs: Math.max(m.fs * .1, m.fs * Math.max(.1, (y - y0) / (y1 - y0))) };
  const ox = i === 0 || i === 3 ? x1 : x0, oy = i < 2 ? y1 : y0, sx = (x - ox) / ((i === 0 || i === 3 ? x0 : x1) - ox || 1), sy = (y - oy) / ((i < 2 ? y0 : y1) - oy || 1); return { ...m, p: m.p.map(a => [ox + (a[0] - ox) * sx, oy + (a[1] - oy) * sy]) };
}
// דילול נקודות של עט
export function simplify(p, e) { if (p.length < 3) return p; const keep = new Uint8Array(p.length); keep[0] = keep[p.length - 1] = 1; const st = [[0, p.length - 1]]; while (st.length) { const [a, b] = st.pop(); let mx = 0, k = 0; const dx = p[b][0] - p[a][0], dy = p[b][1] - p[a][1], L = Math.hypot(dx, dy); for (let i = a + 1; i < b; i++) { const d = L ? Math.abs(dy * (p[i][0] - p[a][0]) - dx * (p[i][1] - p[a][1])) / L : Math.hypot(p[i][0] - p[a][0], p[i][1] - p[a][1]); if (d > mx) { mx = d; k = i; } } if (mx > e) { keep[k] = 1; st.push([a, k], [k, b]); } } return p.filter((_, i) => keep[i]).map(a => [n(a[0]), n(a[1])]); }
// ציור הסימונים לתוך PDF, כקווים חדים. conv ממיר נקודת תצוגה לנקודת PDF
export async function toPdf(L, doc, page, conv, marks) {
  const { rgb, PDFName, setStrokingColor, setFillingColor, setLineWidth, setLineCap, setLineJoin, moveTo, lineTo, closePath, stroke, fill, fillAndStroke, pushGraphicsState, popGraphicsState, setGraphicsState, concatTransformationMatrix, drawObject } = L;
  const col = c => rgb(...[1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255)), gs = (o, f = o) => setGraphicsState(page.node.newExtGState('Gm', doc.context.obj({ Type: 'ExtGState', CA: o, ca: f }))), k = (() => { const a = conv(0, 0), b = conv(1, 0); return Math.hypot(a[0] - b[0], a[1] - b[1]); })();
  for (const m of marks) {
    const op = m.o ?? 1; if (m.t === 'text') {
      const b = textBox(m), s = Math.min(6, 3000 / Math.max(b.w, b.h)), c = document.createElement('canvas'), q = Math.max(s, 60 / m.fs); c.width = Math.ceil(b.w * q); c.height = Math.ceil(b.h * q); const g = c.getContext('2d'); if (m.fl) { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.strokeStyle = m.c; g.lineWidth = m.fs * .14 * q; g.strokeRect(0, 0, c.width, c.height); }
      g.fillStyle = m.c; g.textAlign = 'center'; g.direction = heb(m.tx) ? 'rtl' : 'ltr'; g.font = `600 ${m.fs * q}px ${FONT}`; b.L.forEach((l, i) => g.fillText(l, c.width / 2, m.fs * (1.08 + i * 1.25) * q));
      const im = await doc.embedPng(c.toDataURL('image/png')), [x, y] = m.p[0], o = conv(x, y + b.h), u = conv(x + b.w, y + b.h), v = conv(x, y), key = page.node.newXObject('Im', im.ref);
      page.pushOperators(pushGraphicsState(), gs(op), concatTransformationMatrix(u[0] - o[0], u[1] - o[1], v[0] - o[0], v[1] - o[1], o[0], o[1]), drawObject(key), popGraphicsState()); continue;
    }
    for (const s of paths(m)) { const P = s.p.map(a => conv(a[0], a[1])), body = [moveTo(...P[0]), ...P.slice(1).map(a => lineTo(...a)), ...(s.z ? [closePath()] : [])]; page.pushOperators(pushGraphicsState(), gs(op, s.f ? op : op * .2), setStrokingColor(col(m.c)), setFillingColor(col(m.c)), setLineWidth((s.f ? m.w * .3 : m.w) * k), setLineCap(m.t === 'hl' ? 0 : 1), setLineJoin(1), ...body, s.f || (m.fl && s.z) ? fillAndStroke() : stroke(), popGraphicsState()); }
  }
}
