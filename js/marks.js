// גאומטריה של סימונים: אותו מקור לציור על המסך (SVG) ול-PDF. הקואורדינטות ביחידות הדף, כפי שהוא מוצג.
import { esc } from './util.js';
export const TOOLS = [['pen', 'pen', 'עט'], ['hl', 'hl', 'מרקר'], ['line', 'line', 'קו'], ['arrow', 'arrow', 'חץ'], ['poly', 'poly', 'קו נקודות'], ['rect', 'rect', 'מלבן'], ['ellipse', 'ellipse', 'עיגול'], ['cloud', 'cloud', 'ענן'], ['text', 'text', 'טקסט'], ['check', 'check', 'וי'], ['cross', 'cross', 'איקס'], ['erase', 'erase', 'מחק']];
export const T_HE = Object.fromEntries(TOOLS.map(t => [t[0], t[2]]));
export const COLORS = ['#d32020', '#e67700', '#f2c200', '#1f8a43', '#1f5fbf', '#7b35c1', '#111827', '#ffffff'];
const two = new Set(['line', 'arrow', 'rect', 'ellipse', 'cloud', 'check', 'cross']);
export const isTwo = t => two.has(t);
// קצוות לקו. ls = התחלה, le = סוף
export const ENDS = [['', 'ללא'], ['arrow', 'חץ פתוח'], ['arrowc', 'חץ מלא'], ['circle', 'עיגול'], ['square', 'ריבוע'], ['diamond', 'מעוין'], ['bar', 'קו ניצב'], ['slash', 'קו נטוי']];
export const hasEnds = t => t === 'line' || t === 'poly' || t === 'pen';
// סיבוב: לצורות ולטקסט נשמרת זווית (r) סביב המרכז. בקווים ובעט הנקודות עצמן מסתובבות
const BOX = new Set(['rect', 'ellipse', 'cloud', 'check', 'cross', 'text']), norm = a => { a = ((a % 360) + 360) % 360; return +(a > 180 ? a - 360 : a).toFixed(2); };
export const rot = (p, c, g) => { if (!g) return p; const r = g * Math.PI / 180, a = Math.cos(r), b = Math.sin(r), x = p[0] - c[0], y = p[1] - c[1]; return [c[0] + x * a - y * b, c[1] + x * b + y * a]; };
export const mid = m => { const [a, b, c, d] = bbox(m); return [(a + c) / 2, (b + d) / 2]; };
export const corners = m => { const [a, b, c, d] = bbox(m), o = mid(m); return [[a, b], [c, b], [c, d], [a, d]].map(p => rot(p, o, m.r)); };
export const obox = m => { const c = corners(m), x = c.map(p => p[0]), y = c.map(p => p[1]); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]; };
export const angle = m => { if (BOX.has(m.t)) return m.r || 0; const a = m.p[0], b = m.p.at(-1); return norm(Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI); };
export const turn = (m, g) => { const c = mid(m); return BOX.has(m.t) ? { ...m, r: norm((m.r || 0) + g) } : { ...m, p: m.p.map(p => rot(p, c, g).map(n)) }; };
// ידית הסיבוב: [בסיס, ראש]. k = פיקסלים ליחידת דף
export function spin(m, k) {
  if (m.t === 'line' || m.t === 'arrow') { const [a, b] = m.p, c = mid(m), L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; let x = (a[1] - b[1]) / L, y = (b[0] - a[0]) / L; if (y > 0) { x = -x; y = -y; } return [c, [c[0] + x * 38 / k, c[1] + y * 38 / k]]; }
  const [a, b, c] = bbox(m), o = mid(m), x = (a + c) / 2; return [rot([x, b - 5 / k], o, m.r), rot([x, b - 38 / k], o, m.r)];
}
const cv = document.createElement('canvas').getContext('2d'), FONT = 'Arial, "Segoe UI", sans-serif';
// עיצוב טקסט: b (מודגש, ברירת המחדל), i נטוי, u קו תחתון, al יישור: r / l / c
const font = (m, s) => `${m.i ? 'italic ' : ''}${m.b === 0 ? 400 : 600} ${s}px ${FONT}`;
export function textBox(m) { cv.font = font(m, 100); const L = String(m.tx).split('\n'), w = Math.max(...L.map(l => cv.measureText(l || ' ').width)) * m.fs / 100; return { L, w: w + m.fs * .5, h: L.length * m.fs * 1.25 + m.fs * .3 }; }
export function bbox(m) {
  if (m.t === 'text') { const b = textBox(m), [x, y] = m.p[0]; return [x, y, x + b.w, y + b.h]; }
  const xs = m.p.map(a => a[0]), ys = m.p.map(a => a[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}
// שינוי בטקסט משאיר את הפינה העליונה במקומה, גם כשהוא מסובב
export function keep(o, m) { if (m.t !== 'text' || !m.r) return m; const A = corners(o)[0], b = textBox(m), c = rot([A[0] + b.w / 2, A[1] + b.h / 2], A, m.r); return { ...m, p: [[c[0] - b.w / 2, c[1] - b.h / 2]] }; }
function ends(m, p) {
  let len = 0; for (let i = 1; i < p.length; i++) len += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); if (!len) return [{ p }]; const s = Math.min(m.w * 5, len * .45), els = [];
  const end = (kind, q) => {
    const T = q.at(-1), min = m.t === 'pen' ? s * 1.2 : 0; let F = null; for (let i = q.length - 2; i >= 0; i--) { const d = Math.hypot(q[i][0] - T[0], q[i][1] - T[1]); if (d) F = q[i]; if (d && d >= min) break; } if (!F) return q;
    const L = Math.hypot(T[0] - F[0], T[1] - F[1]), u = (T[0] - F[0]) / L, v = (T[1] - F[1]) / L, P = (a, b) => [T[0] + u * s * a - v * s * b, T[1] + v * s * a + u * s * b], fill = p => els.push({ p, z: 1, f: 1 });
    if (kind === 'arrow') els.push({ p: [P(-1, .5), T, P(-1, -.5)] }); else if (kind === 'circle') fill(Array.from({ length: 24 }, (_, i) => P(.36 * Math.cos(i * Math.PI / 12), .36 * Math.sin(i * Math.PI / 12)))); else if (kind === 'square') fill([P(.34, .34), P(.34, -.34), P(-.34, -.34), P(-.34, .34)]); else if (kind === 'diamond') fill([P(.5, 0), P(0, .34), P(-.5, 0), P(0, -.34)]); else if (kind === 'bar') els.push({ p: [P(0, .6), P(0, -.6)] }); else if (kind === 'slash') els.push({ p: [P(.35, .6), P(-.35, -.6)] });
    if (kind !== 'arrowc') return q; fill([T, P(-1, .5), P(-1, -.5)]);
    // הקו מתקצר כדי שלא יבלוט מתוך החץ
    let t = s * .8; for (let i = q.length - 1; i > 0; i--) { const a = q[i - 1], b = q[i], l = Math.hypot(a[0] - b[0], a[1] - b[1]); if (l >= t) return [...q.slice(0, i), [b[0] + (a[0] - b[0]) * t / l, b[1] + (a[1] - b[1]) * t / l]]; t -= l; } return [q[0], q[0]];
  };
  const o = m.ls ? end(m.ls, [...p].reverse()).reverse() : p, e = m.le ? end(m.le, o) : o; return [{ p: e }, ...els];
}
// מחזיר מסלולים: {p: נקודות, z: סגור, f: מילוי בצבע הקו}
export function paths(m) { let L = shape(m); if (hasEnds(m.t) && !m.cl && (m.ls || m.le)) L = ends(m, L[0].p); if (!m.r) return L; const c = mid(m); return L.map(s => ({ ...s, p: s.p.map(p => rot(p, c, m.r)) })); }
function shape(m) {
  const [a, b] = [m.p[0], m.p[m.p.length - 1]], [x0, y0, x1, y1] = m.t === 'text' ? [0, 0, 0, 0] : bbox(m), w = x1 - x0, h = y1 - y0;
  switch (m.t) {
    case 'arrow': { const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, s = Math.min(L * .6, m.w * 5 + L * .04), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], c = [b[0] - u[0] * s, b[1] - u[1] * s]; return [{ p: [a, [b[0] - u[0] * s * .8, b[1] - u[1] * s * .8]] }, { p: [b, [c[0] - u[1] * s * .42, c[1] + u[0] * s * .42], [c[0] + u[1] * s * .42, c[1] - u[0] * s * .42]], z: 1, f: 1 }]; }
    case 'rect': return [{ p: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], z: 1 }];
    case 'ellipse': return [{ p: Array.from({ length: 60 }, (_, i) => [x0 + w / 2 * (1 + Math.cos(i * Math.PI / 30)), y0 + h / 2 * (1 + Math.sin(i * Math.PI / 30))]), z: 1 }];
    case 'cloud': { const r = Math.max(Math.min(w, h) / 5, (w + h) / 40, .5), o = [], side = (x, y, X, Y) => { const L = Math.hypot(X - x, Y - y), n = Math.max(1, Math.round(L / (r * 1.7))), dx = (X - x) / n, dy = (Y - y) / n, R = Math.hypot(dx, dy) / 2, g = Math.atan2(dy, dx); for (let i = 0; i < n; i++) for (let k = 0; k < 9; k++) { const t = g + Math.PI + k * Math.PI / 9; o.push([x + dx * (i + .5) + R * Math.cos(t), y + dy * (i + .5) + R * Math.sin(t)]); } }; side(x0, y0, x1, y0); side(x1, y0, x1, y1); side(x1, y1, x0, y1); side(x0, y1, x0, y0); return [{ p: o, z: 1 }]; }
    case 'check': return [{ p: [[x0, y0 + h * .55], [x0 + w * .36, y1], [x1, y0]] }];
    case 'cross': return [{ p: [[x0, y0], [x1, y1]] }, { p: [[x1, y0], [x0, y1]] }];
    case 'text': return [];
    case 'poly': return [{ p: m.p, z: m.cl }];
    default: return [{ p: m.p.length < 2 ? [m.p[0], [m.p[0][0] + .01, m.p[0][1]]] : m.p }];
  }
}
const n = v => +v.toFixed(2);
const heb = t => /[א-ת]/.test(t), tx = (m, b) => m.al === 'r' ? b.w - m.fs * .25 : m.al === 'l' ? m.fs * .25 : b.w / 2;
export function svg(id, m, cls = '') {
  let h = '', tr = ''; if (m.t === 'text') {
    const b = textBox(m), [x, y] = m.p[0], R = heb(m.tx), an = !m.al || m.al === 'c' ? 'middle' : (m.al === 'r') === R ? 'start' : 'end'; if (m.r) tr = ` transform="rotate(${m.r} ${n(x + b.w / 2)} ${n(y + b.h / 2)})"`; h = `<rect x="${n(x)}" y="${n(y)}" width="${n(b.w)}" height="${n(b.h)}" rx="${n(m.fs * .15)}" fill="${m.fl ? '#fff' : 'transparent'}" ${m.fl ? `stroke="${m.c}" stroke-width="${n(m.fs * .07)}"` : ''}/>` + `<text font-size="${n(m.fs)}" font-weight="${m.b === 0 ? 400 : 600}"${m.i ? ' font-style="italic"' : ''}${m.u ? ' text-decoration="underline"' : ''} fill="${m.c}" text-anchor="${an}" direction="${R ? 'rtl' : 'ltr'}">${b.L.map((l, i) => `<tspan x="${n(x + tx(m, b))}" y="${n(y + m.fs * (1.08 + i * 1.25))}">${esc(l)}</tspan>`).join('')}</text>`;
  } else for (const s of paths(m)) { const d = 'M' + s.p.map(a => n(a[0]) + ' ' + n(a[1])).join('L') + (s.z ? 'Z' : ''); h += `<path d="${d}" fill="${s.f ? m.c : m.fl && s.z ? m.c + '33' : 'none'}" stroke="${m.c}" stroke-width="${n(s.f ? m.w * .3 : m.w)}"/><path class="hit" d="${d}" fill="${s.z ? 'transparent' : 'none'}"/>`; }
  return `<g data-m="${id}" class="${m.t} ${cls}" opacity="${m.o ?? 1}"${tr}>${h}</g>`;
}
export const move = (m, dx, dy) => ({ ...m, p: m.p.map(a => [a[0] + dx, a[1] + dy]) });
export function handles(m) { if (m.t === 'line' || m.t === 'arrow') return [m.p[0], m.p[1]]; if (m.t === 'poly') return m.p; const c = corners(m); return m.t === 'text' ? [c[2]] : c; }
export function resize(m, i, x, y) {
  if (m.t === 'line' || m.t === 'arrow' || m.t === 'poly') { const p = m.p.map(a => [...a]); p[i] = [x, y]; return { ...m, p }; }
  const [x0, y0, x1, y1] = bbox(m); if (m.t === 'text') { const A = corners(m)[0], q = rot([x, y], A, -(m.r || 0)); return keep(m, { ...m, fs: m.fs * Math.max(.1, (q[1] - A[1]) / (y1 - y0)) }); }
  // הפינה הנגדית נשארת במקום, גם בצורה מסובבת
  const F = corners(m)[(i + 2) % 4], C = [(F[0] + x) / 2, (F[1] + y) / 2], a = rot(F, C, -(m.r || 0)), b = rot([x, y], C, -(m.r || 0)), ox = i === 0 || i === 3 ? x1 : x0, oy = i < 2 ? y1 : y0, sx = (b[0] - a[0]) / ((i === 0 || i === 3 ? x0 : x1) - ox || 1), sy = (b[1] - a[1]) / ((i < 2 ? y0 : y1) - oy || 1); return { ...m, p: m.p.map(q => [a[0] + (q[0] - ox) * sx, a[1] + (q[1] - oy) * sy]) };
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
      g.fillStyle = m.c; g.textAlign = m.al === 'r' ? 'right' : m.al === 'l' ? 'left' : 'center'; g.direction = heb(m.tx) ? 'rtl' : 'ltr'; g.font = font(m, m.fs * q); b.L.forEach((l, i) => { const X = tx(m, b) * q, Y = m.fs * (1.08 + i * 1.25) * q; g.fillText(l, X, Y); if (m.u && l) { const w = g.measureText(l).width; g.fillRect(m.al === 'r' ? X - w : m.al === 'l' ? X : X - w / 2, Y + m.fs * .1 * q, w, m.fs * .07 * q); } });
      const im = await doc.embedPng(c.toDataURL('image/png')), [x, y] = m.p[0], [v, , u, o] = corners(m).map(p => conv(...p)), key = page.node.newXObject('Im', im.ref);
      page.pushOperators(pushGraphicsState(), gs(op), concatTransformationMatrix(u[0] - o[0], u[1] - o[1], v[0] - o[0], v[1] - o[1], o[0], o[1]), drawObject(key), popGraphicsState()); continue;
    }
    for (const s of paths(m)) { const P = s.p.map(a => conv(a[0], a[1])), body = [moveTo(...P[0]), ...P.slice(1).map(a => lineTo(...a)), ...(s.z ? [closePath()] : [])]; page.pushOperators(pushGraphicsState(), gs(op, s.f ? op : op * .2), setStrokingColor(col(m.c)), setFillingColor(col(m.c)), setLineWidth((s.f ? m.w * .3 : m.w) * k), setLineCap(m.t === 'hl' ? 0 : 1), setLineJoin(1), ...body, s.f || (m.fl && s.z) ? fillAndStroke() : stroke(), popGraphicsState()); }
  }
}
