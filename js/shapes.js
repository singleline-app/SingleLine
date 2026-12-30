// יישור קו חופשי: מזהה קו ישר, מסלול עם פניות, עיגול, מלבן או מצולע. s = פיקסלים במסך ליחידת דף
const D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const off = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], q = dx * dx + dy * dy; if (!q) return D(p, a); const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / q)); return D(p, [a[0] + t * dx, a[1] + t * dy]); };
// האינדקסים של הפינות (Ramer–Douglas–Peucker)
function corners(P, a, b, eps, out) { let mx = 0, k = -1; for (let i = a + 1; i < b; i++) { const d = off(P[i], P[a], P[b]); if (d > mx) { mx = d; k = i; } } if (k < 0 || mx <= eps) return out.push(b); corners(P, a, k, eps, out); corners(P, k, b, eps, out); }
const angle = (a, b, c) => { const u = [a[0] - b[0], a[1] - b[1]], v = [c[0] - b[0], c[1] - b[1]]; return Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1]) / (Math.hypot(...u) * Math.hypot(...v) || 1)))) * 180 / Math.PI; };
export function recognize(P, s = 1) {
  let len = 0; for (let i = 1; i < P.length; i++) len += D(P[i - 1], P[i]); if (P.length < 4 || len * s < 24) return null;
  const xs = P.map(p => p[0]), ys = P.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), w = x1 - x0, h = y1 - y0, dg = Math.hypot(w, h) || 1, A = P[0], Z = P.at(-1), box = [[x0, y0], [x1, y1]];
  if (!(D(A, Z) < Math.max(.2 * len, .12 * dg) && len > 1.44 * dg && w > 0 && h > 0)) return open(P, s, len, dg);
  if (P.reduce((t, p) => t + Math.abs(Math.hypot((p[0] - (x0 + x1) / 2) / (w / 2), (p[1] - (y0 + y1) / 2) / (h / 2)) - 1), 0) / P.length < .1) return { t: 'ellipse', p: box };
  // צורה סגורה: מפצלים בנקודה הרחוקה מההתחלה, כדי שמקום ההתחלה לא ייחשב פינה
  const eps = Math.max(.045 * dg, 6 / s); let far = 0; P.forEach((p, i) => { if (D(p, A) > D(P[far], A)) far = i; }); const I = [0]; corners(P, 0, far, eps, I); corners(P, far, P.length - 1, eps, I);
  let C = I.map(i => P[i]); if (C.length > 2 && D(C[0], C.at(-1)) < Math.max(eps * 2, .2 * len)) C.pop(); for (let k = 0; C.length > 3 && k < C.length;) { const n = C.length; if (angle(C[(k + n - 1) % n], C[k], C[(k + 1) % n]) > 158) { C.splice(k, 1); k = 0; } else k++; }
  const n = C.length; if (n < 3 || n > 8) return null;
  if (n === 4 && C.every((c, i) => { const q = C[(i + 1) % 4], g = Math.abs(Math.atan2(q[1] - c[1], q[0] - c[0]) * 180 / Math.PI) % 90; return Math.abs(angle(C[(i + 3) % 4], c, q) - 90) < 22 && (g < 14 || g > 76); })) return { t: 'rect', p: box };
  return { t: 'poly', p: C, cl: 1 };
}
function open(P, s, len, dg) {
  const I = [0], eps = Math.max(.035 * dg, 7 / s), min = Math.max(14 / s, .05 * len); corners(P, 0, P.length - 1, eps, I);
  for (let go = true; go && I.length > 2;) { go = false; for (let k = 1; k < I.length - 1; k++) if (angle(P[I[k - 1]], P[I[k]], P[I[k + 1]]) > 158) { I.splice(k, 1); go = true; break; } if (!go && D(P[I[0]], P[I[1]]) < min) { I.splice(1, 1); go = true; } if (!go && I.length > 2 && D(P[I.at(-2)], P[I.at(-1)]) < min) { I.splice(-2, 1); go = true; } }
  if (I.length <= 2) return { t: 'line', p: [P[0], P.at(-1)] };
  // קו ישר לכל קטע לפי כל הנקודות שלו, והפינות הן החיתוך בין הקווים
  const L = I.slice(1).map((b, k) => { const a = I[k], m = Math.floor((b - a) * .15), g = P.slice(a + m, b - m + 1), q = g.length > 1 ? g : [P[a], P[b]], c = [0, 1].map(i => q.reduce((t, p) => t + p[i], 0) / q.length); let xx = 0, yy = 0, xy = 0; for (const p of q) { const u = p[0] - c[0], v = p[1] - c[1]; xx += u * u; yy += v * v; xy += u * v; } const g2 = .5 * Math.atan2(2 * xy, xx - yy); return { c, u: [Math.cos(g2), Math.sin(g2)] }; });
  const on = (l, p) => { const t = (p[0] - l.c[0]) * l.u[0] + (p[1] - l.c[1]) * l.u[1]; return [l.c[0] + l.u[0] * t, l.c[1] + l.u[1] * t]; }, out = [on(L[0], P[0])];
  for (let k = 0; k < L.length - 1; k++) { const a = L[k], b = L[k + 1], c = P[I[k + 1]], d = a.u[0] * b.u[1] - a.u[1] * b.u[0], t = ((b.c[0] - a.c[0]) * b.u[1] - (b.c[1] - a.c[1]) * b.u[0]) / d, x = [a.c[0] + a.u[0] * t, a.c[1] + a.u[1] * t]; out.push(Math.abs(d) > .12 && D(x, c) < eps * 4 ? x : c); }
  return { t: 'poly', p: [...out, on(L.at(-1), P.at(-1))] };
}
// הצמדה ל-0/45/90 מעלות. tol = עד כמה מעלות, 45 = תמיד
export function snap(a, b, tol = 5) { const L = D(a, b), g = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI, n = Math.round(g / 45) * 45; return !L || Math.abs(g - n) > tol ? b : [a[0] + L * Math.cos(n * Math.PI / 180), a[1] + L * Math.sin(n * Math.PI / 180)]; }
