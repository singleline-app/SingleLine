// חיפוש: מספיק מספר או חלק מהשם. הקידומת (E, PB, DPB, EB...) והמפרידים לא משנים.
const flat = t => String(t ?? '').toLowerCase().replace(/[׳'"״`]/g, '').replace(/[\s\-_/()+,:]+/g, '');
const nums = t => String(t ?? '').match(/\d+(?:\.\d+)*/g) || [];
export function index(p) {
  const al = (p.sheet.match(/שם בגיליון: ([^)]+)/) || [])[1] || '', al2 = (p.sheet.match(/לוח\s+([A-Z][\w.\-]+)/) || [])[1] || '';
  const rng = expand(p.name);
  return { p, name: flat(p.name), nn: [...nums(p.name), ...rng], alias: flat(al + ' ' + al2), an: nums(al + ' ' + al2),
    main: flat([p.desc, p.bld, p.type].join('|')), where: flat([p.loc, p.feeds].join('|')), rest: flat([p.from, p.sheet, p.plan, p.note, p.state, p.kind].join('|')) };
}
// "DPB-63.1 עד DPB-68.1" כולל גם את 64.1 עד 67.1, ו"1 עד 7" כולל את 3
function expand(name) {
  const m = /(\d+)(\.\d+)?\s*עד\s*(?:[A-Z\-]*)(\d+)(\.\d+)?/.exec(name); if (!m || +m[3] - +m[1] > 60) return [];
  const o = []; for (let i = +m[1]; i <= +m[3]; i++) o.push(i + (m[2] || '')); return o;
}
function score(x, tok) {
  const t = flat(tok), num = /^\d+(\.\d+)*$/.test(t); if (!t) return 0;
  if (num && x.nn.includes(t)) return 100; if (num && x.an.includes(t)) return 80;
  if (num && x.nn.some(n => n.startsWith(t))) return 70;
  if (x.name.includes(t)) return x.name === t ? 100 : 65; if (x.alias.includes(t)) return 55;
  if (x.main.includes(t)) return 40; if (x.where.includes(t)) return 30; return x.rest.includes(t) ? 8 : 0;
}
export function find(idx, q) {
  const toks = q.trim().split(/\s+/).filter(t => flat(t) && !['לוח', 'לוחות', 'מספר', 'מס'].includes(flat(t))); if (!toks.length) return { hits: idx.map(x => x.p), more: [] };
  const hits = [], more = [];
  for (const x of idx) { let s = 0, lo = 1e9, ok = true; for (const t of toks) { const v = score(x, t); if (!v) { ok = false; break; } s += v; lo = Math.min(lo, v); } if (ok) (lo > 8 ? hits : more).push([s, x.p]); }
  const srt = a => a.sort((a, b) => b[0] - a[0] || a[1].name.localeCompare(b[1].name, 'he', { numeric: true })).map(x => x[1]);
  return { hits: srt(hits), more: srt(more) };
}
export const textMatch = (hay, q) => { const h = flat(hay); return q.trim().split(/\s+/).every(t => h.includes(flat(t))); };
export const mainNumber = name => (nums(name).sort((a, b) => b.length - a.length)[0]) || '';
