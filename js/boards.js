// זיהוי לוחות על השרטוט: איפה הכותרת של כל לוח, ואיזה טקסט מפנה ללוח אחר.
// העברית של AutoCAD נשמרת ב-PDF בשתי צורות: הקלדה באנגלית (kuj = לוח), או קידוד DOS שבו חלק מהאותיות אבדו. אות שאבדה מסומנת כאן ב-?
const KEYS = { q: '/', w: "'", e: 'ק', r: 'ר', t: 'א', y: 'ט', u: 'ו', i: 'ן', o: 'ם', p: 'פ', a: 'ש', s: 'ד', d: 'ג', f: 'כ', g: 'ע', h: 'י', j: 'ח', k: 'ל', l: 'ך', ';': 'ף', z: 'ז', x: 'ס', c: 'ב', v: 'ה', b: 'נ', n: 'מ', m: 'צ', ',': 'ת', '.': 'ץ', '/': '.', "'": ',' };
const DOS = { '‚': 'ג', 'ƒ': 'ד', '„': 'ה', '…': 'ו', '†': 'ז', '‡': 'ח', '‰': 'י', '‹': 'כ', '‘': 'ס', '’': 'ע', '“': 'ף', '”': 'פ', '•': 'ץ', '–': 'צ', '—': 'ק' };
const flip = s => [...s].reverse().join(''), LOST = /[אבטךלםמןנרשת\s]/g, lossy = s => s.replace(LOST, '?');
export function decode(raw) {
  let s = raw.trim().replace(/%%[UuOo]/g, '');
  if (/^[\d/.]+[\s-]?BPD?$|CAVH/.test(s)) s = flip(s);
  if (/[‚ƒ„…†‡‰‹‘’“”•–—]/.test(s)) { s = s.replace(/%%(\d{3})/g, (m, n) => n >= 128 && n <= 154 ? String.fromCharCode(0x5D0 + +n - 128) : m); return { t: flip([...s].map(c => DOS[c] || (/[\x21-\x7eא-ת]/.test(c) ? c : '?')).join('')).replace(/[A-Z(]+[A-Za-z0-9()\-_]*(?:\d|[A-Z]{2})[)]?|[A-Za-z0-9()]+(?:-[A-Z0-9()a-z]+)+|\d+(?:[.\-]\d+)*/g, flip).replace(LOST, '?'), w: true }; }
  if (/[a-z,;]{3}/.test(s.replace(/mm|max|min/g, '')) && !/XY|XHX|Cu|kV|kW/.test(s)) return { t: s.replace(/[A-Z0-9]+(?:[^a-z,;\s]*[A-Z0-9]+)*/g, flip).replace(/[a-z,;.\/']/g, (c, i, a) => (c === '.' || c === '/' || c === "'") && /[A-Z0-9]/.test(a[i - 1] || '') ? c : KEYS[c] || c), w: false };
  return { t: s, w: false };
}
const V = r => r[3] - r[1] > (r[2] - r[0]) * 1.2, join = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
// שורות צמודות של אותו טקסט הופכות לתווית אחת
function labels(items) {
  const L = items.map(i => ({ ...decode(i.s), r: i.r, v: V(i.r) })).filter(i => i.t.replace(/[?\s]/g, '').length > 1 && !/XY|XHX|Cu/.test(i.t)).map(i => ({ ...i, z: i.v ? i.r[2] - i.r[0] : i.r[3] - i.r[1], p: [i] })), used = new Set(), out = [];
  const near = (a, b) => { if (a.v !== b.v || Math.max(a.z, b.z) > 2 * Math.min(a.z, b.z)) return false; const [i, j] = a.v ? [0, 1] : [1, 0], gap = Math.max(a.r[i], b.r[i]) - Math.min(a.r[i + 2], b.r[i + 2]), ov = Math.min(a.r[j + 2], b.r[j + 2]) - Math.max(a.r[j], b.r[j]); return gap < .75 * Math.max(a.z, b.z) && ov > .4 * Math.min(a.r[j + 2] - a.r[j], b.r[j + 2] - b.r[j]); };
  L.sort((a, b) => a.v - b.v || (a.v ? a.r[0] - b.r[0] : a.r[1] - b.r[1]));
  for (let n = 0; n < L.length; n++) { if (used.has(n)) continue; const g = [L[n]]; used.add(n); for (let q = 0; q < g.length; q++) for (let m = n + 1; m < L.length; m++) { if (L[m].v !== L[n].v || (L[m].v ? L[m].r[0] - g[q].r[2] : L[m].r[1] - g[q].r[3]) > 40) break; if (!used.has(m) && near(g[q], L[m])) { used.add(m); g.push(L[m]); } } out.push({ p: g, v: L[n].v, z: Math.max(...g.map(x => x.z)), r: g.map(x => x.r).reduce(join) }); }
  return out;
}
const he = t => t.replace(/בניין/g, 'בנין').replace(/חרום/g, 'חירום').replace(/ספריי?ה|סיפריה/g, 'ספריה').replace(/שרות/g, 'שירות').replace(/שתופי/g, 'שיתופי').replace(/משאבת/g, 'משאבות');
// האם הביטוי מופיע בתווית. בטקסט שאבדו ממנו אותיות משווים רק את מה שנשאר, ודורשים מספיק אותיות
const has = (l, w) => l.p.some(p => p.w ? (x => x.replace(/\?/g, '').length > 2 && ('??' + he(p.t) + '??').includes(x))(lossy(he(w))) : new RegExp('(?<![א-ת])[הולבמ]{0,2}' + he(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![א-ת])').test(he(p.t)));
const code = t => t.toUpperCase().replace(/HAVC/g, 'HVAC').replace(/[^A-Z0-9]/g, ''), LAT = /[A-Z][A-Z0-9()\-_./ ]*\d[\d.()/\-]*/g;
const codes = p => base(p).split(' / ').map(code).filter(c => c.length > 2);
const base = p => p.name.replace(/ \(.*/, '').trim(), long = t => (t.match(/\d+(?:\.\d+)*/g) || []).sort((a, b) => b.length - a.length)[0] || '';
const STOP = new Set('לוח לוחות חשמל חלוקת הזנות ראשי משני קומה קומת קומתי קומתיים בנין בניין מרתף מינוס של עם בלי שם מספר מס חיוני בלתי שדה ללא חדר תיאור או וגם לפי נמצא אזור כל לכל דיור מוגן ציבורי שמור חניון טיגארט משרדים סיעודי צפוני דרומי מרכזי חירום אזור יחידות מבנה מגדל'.split(' '));
const toks = t => [...new Set((he(t || '').match(/[א-ת"]{2,}/g) || []).map(w => w.replace(/^"|"$/g, '')).filter(w => w.length > 2 && !STOP.has(w)))];
const side = t => /ב\.\s?חיוני|בלתי חיוני/.test(t) ? 'n' : /חיוני/.test(t) ? 'v' : '';
const WING = [['N', 'צפוני'], ['S', 'דרומי'], ['C', 'מרכזי']];
// המספרים שבהם הלוח עשוי להופיע ככותרת, כולל השם שרשום בהערה או בעמודת הגיליון
function nums(p) { const o = [], add = x => x && !o.includes(x) && o.push(x), b = base(p); for (const t of [p.sheet, p.note]) for (const m of String(t || '').matchAll(/(?:שם בגיליון:|בגיליון[^.]{0,24}הוא|השם בגיליון:|כנראה|מס')\s*(?:D?PB-|מס' )?(\d+(?:\.\d+)?)(?![\d:])/g)) add(m[1]); if (!/^E\d+$/.test(b)) add(long(b.replace(/^.*-E(?=\d)/, ''))); return o; }
function heads(L, own, edge) {
  const H = new Map(), put = (p, l, q = l) => { const a = H.get(p.key) || []; if (!a.some(x => x.l === l)) a.push({ l, r: q.r, s: side(l.p.map(x => x.t.replace(/\?\?\.?חיו\?י/, 'ב.חיוני').replace(/חיו\?י/, 'חיוני')).join(' ')) }); H.set(p.key, a); };
  const T = L.filter(l => !l.v).flatMap(l => l.p.map(q => ({ l, q }))).filter(({ q }) => q.z >= 12 && q.r[0] > edge);
  for (const p of own) {
    const N = nums(p); let hit = [];
    for (const n of N) { const e = n.replace(/\./g, '\\.'), re = new RegExp(`^\\s*(?:(?:D?PB|לוח)[\\s\\-_]*|(?:.*[\\s?])?(?:מ)?[ס?]['’][\\s?]*)${e}\\*?\\s*$`); hit = T.filter(({ q }) => re.test(q.t)); if (hit.length) break; }
    // גיליון אחד לכמה קומות: PB-6N.2, DPB-4N
    if (!hit.length) for (const n of N) { hit = T.filter(({ q }) => { const m = /^\s*D?PB-(\d?)N(\.\d)?\*?\s*$/.exec(q.t); return m && new RegExp('^' + m[1] + '\\d' + (m[1] ? '' : '+') + (m[2] || '').replace('.', '\\.') + '$').test(n); }); if (hit.length) break; }
    if (!hit.length) { const w = toks((String(p.sheet).match(/לוח "(.+?)"(?= |$)/) || p.name.match(/\(([^)]*)\)/) || [])[1] || ''), W = w.length ? w : toks(p.desc), z = T.map(({ l, q }) => ({ l, q, n: W.filter(x => has(l, x)).length })).filter(x => x.n && x.l.z >= 15), m = Math.max(0, ...z.map(x => x.n)); hit = m && (m === W.length || m > 1) ? z.filter(x => x.n === m).slice(0, 3) : []; }
    if (!hit.length) { const f = /מינוס (\d)/.exec(p.feeds + ' ' + p.loc)?.[1], t = he(p.desc).replace(/^לוח(?: חשמל)? /, ''); hit = T.filter(({ q }) => q.z >= 20 && (f && new RegExp('לוח חשמל.* מרתף ' + f + '-$').test(q.t) || !toks(p.desc).length && / /.test(t) && has({ p: [q] }, t))); }
    const m = Math.max(...hit.map(h => h.q.z)); for (const h of hit) if (h.q.z > m * .6) put(p, h.l, h.q);
  }
  // כמה כותרות ללא מספר, או גיליון עם לוח יחיד
  if (own.length === 1 && !H.size) { const b = T.filter(({ q }) => has({ p: [q] }, 'לוח') || /^D?PB/.test(q.t) || /^\?*וח\?/.test(q.t)).sort((a, c) => c.q.z - a.q.z)[0]; if (b) put(own[0], b.l, b.q); }
  return H;
}
// items: טקסטים בעמוד {s, r}. own: הלוחות שבגיליון. sources: מי מזין לוח. all: כל הלוחות
export function analyze(items, file, all, sources) {
  const own = all.filter(p => p.files.includes(file.id)), L = labels(items), H = heads(L, own, file.edge || 0), links = [], ownS = new Set(own), kids = new Map(own.map(p => [p, all.filter(x => sources(x).includes(p))])), HL = [...H].flatMap(([k, a]) => a.map(h => ({ ...h, k, p: own.find(p => p.key === k) })));
  const owner = l => { const c = HL.map(h => ({ h, dy: l.r[1] - h.r[1], dx: Math.abs((l.r[0] + l.r[2]) / 2 - (h.r[0] + h.r[2]) / 2) })), up = c.filter(x => x.dy > -160), a = (up.length ? up : c).sort((x, y) => Math.round(x.dy / 250) - Math.round(y.dy / 250) || x.dx - y.dx); return a[0]?.dx < 1700 ? a[0].h : undefined; };
  const taken = new Set(HL.map(h => h.l)), add = (l, P, dir, s = '') => { if (P.length) links.push({ r: l.r, K: [...new Set(P.map(p => p.key))], dir, s }); };
  const fam = all.filter(p => own.some(o => o.bld.split(' ')[0] === p.bld.split(' ')[0] || o.scheme && o.scheme === p.scheme)), K = [...new Set([...kids.values()].flat())], sib = K.map(p => ({ p, c: code(base(p)), w: toks(base(p).replace(/[A-Z].*/, '') + ' ' + (p.name.match(/\(([^)]*)\)/) || [])[1] + ' ' + p.desc), s: side(p.from) })), df = new Map(); for (const k of sib) for (const w of k.w) df.set(w, (df.get(w) || 0) + 1);
  for (const l of L) {
    if (taken.has(l) || l.r[2] < file.edge) continue; const txt = l.p.map(q => q.t).join(' '), clean = l.p.filter(q => !q.w).map(q => q.t).join(' '), h = owner(l), wing = WING.find(([a, b]) => new RegExp(`בנין ${a}(?![A-Z])`).test(he(clean)) || has(l, 'בנין ' + b) || new RegExp('(^| )' + b + '( |$)').test(clean));
    // הזנה לשדה חיוני או בלתי חיוני של לוח ראשי
    let m = /לשדה (ב\.\s?)?חיוני.*?(\d{3})/.exec(clean); if (m) { const c = fam.filter(p => /MEP/.test(p.name) && nums(p).some(n => n.length === 3 && n.slice(1) === m[2].slice(1))); const mine = c.filter(p => ownS.has(p)); add(l, (mine.length ? mine : c).slice(0, 1), 'down', m[1] ? 'n' : 'v'); continue; }
    if (/^\s*מ(לוח|פסי)/.test(clean) && h) { const S = sources(h.p), w = toks(clean).filter(x => !/^מ(לוח|פסי)$|צבירה/.test(x)); if (!w.length || S.some(p => w.some(x => (p.name + p.desc + p.feeds).includes(x)))) add(l, S, 'up'); continue; }
    // קוד לועזי של לוח
    const C = l.p.flatMap(q => [...q.t.replace(/q/g, '/').matchAll(LAT)]).map(x => code(x[0])).filter(c => c.length > 3), cut = c => c.replace(/^D?PB|^EB|^E(?=H)/, ''), pool = [K, own.flatMap(sources), own.filter(p => p !== h?.p), fam], pick = z => { const m = Math.max(...z.map(p => toks(p.name + ' ' + p.desc).filter(w => has(l, w)).length)); return z.filter(p => toks(p.name + ' ' + p.desc).filter(w => has(l, w)).length === m); }, close = K.filter(p => codes(p).some(c => C.some(x => x.length > 7 && x.length === c.length && [...x].filter((q, i) => q !== c[i]).length === 1))); let got = false;
    if (close.length === 1 && !K.some(p => codes(p).some(c => C.includes(c)))) { add(l, close, 'down'); continue; }
    if (C.length) for (const eq of [(x, c) => x === c, (x, c) => cut(x) === cut(c) && /^D?PB/.test(x) === /^D?PB/.test(c) && cut(x).length > 1]) { for (const P of pool) { const z = P.filter(p => codes(p).some(c => C.some(x => eq(x, c)))); if (z.length && z.length < 4) { add(l, pick(z), P === pool[1] ? 'up' : 'down'); got = true; break; } } if (got) break; } if (got) continue;
    if (/JOCKEY/.test(txt)) { add(l, fam.filter(p => /JOCKEY/.test(p.name) && p.bld.split(' ')[0] === own[0]?.bld.split(' ')[0]), 'down'); continue; }
    const mine = h ? K.filter(p => sources(p).includes(h.p)) : K, sd = p => (side(p.from) || 'n') === (h?.s || 'n'), first = (...T) => T.find(x => x.length) || [];
    // פס צבירה: כל הלוחות שיושבים עליו. כשהזרם או הבניין בשרטוט לא תואמים לרשימה, הולכים לפי הלוח שממנו יוצאים
    if (has(l, 'פס צבירה') && /חיו/.test(txt)) { const n = /מס' (\d)/.exec(clean)?.[1] || /\?(\d)$/.exec(l.p.find(q => q.w)?.t || '')?.[1], a = /(\d+)A/.exec(clean)?.[1], nv = side(clean) !== 'v', B = mine.filter(p => /^פס צבירה/.test(p.from) && (side(p.from) === 'n') === nv && (!nv || !n || new RegExp('חיוני ' + n).test(p.from))); if (B.length && (n || a)) { add(l, first(B.filter(p => a && p.from.includes(a + 'A')), B), 'down'); continue; } }
    // לוח קומתי: לפי קומה, בניין ושדה
    const fl = /קומה (\d+)/.exec(clean)?.[1]; if (fl === '99' && /קומתי/.test(clean)) { const B = mine.filter(p => /מינוס 1/.test(p.feeds) && /קומתי|חניון/.test(p.desc) && sd(p)); if (B.length) { add(l, first(B.filter(p => wing && p.bld.includes(wing[1])), B), 'down'); continue; } }
    const pk = /(\d\d)-(\d)/.exec(txt); if (pk && l.p.some(q => q.w)) { const tig = /יג\?\?/.test(txt), f = { '00': 'קרקע', '01': 'קומה 1', '99': 'מינוס 1', '98': 'מינוס 2' }[pk[1]], B = f && K.filter(p => p.desc.includes(f) && (tig ? /^TIG/.test(p.name) : /חניון/.test(p.desc))); if (B?.length && (tig || /ח\?יו/.test(txt))) { add(l, first(B.filter(p => mine.includes(p)), B), 'down'); continue; } }
    if (!l.v && !/^\s*ל?לוח|וח\?/.test(txt)) continue; const isP = /לוח|וח\?/.test(txt) || l.p.some(q => q.w && /^\??וח/.test(q.t));
    if (/קו\?ה\?\d|ק\?קע/.test(txt) && has(l, 'לוח חירום קומתי')) { const f = /קו\?ה\?(\d)/.exec(txt)?.[1] || 0, B = K.filter(p => new RegExp(' ' + f + '\\.\\d').test(p.name)); if (B.length) { add(l, B, 'down'); continue; } }
    if (has(l, 'קומתיים')) { const B = mine.filter(p => /^לוח קומתי/.test(p.name) && sd(p) !== undefined); if (B.length) { add(l, B, 'down'); continue; } }
    if (isP && has(l, 'קומת גג') && !/שירות|חיו/.test(txt)) { const B = mine.filter(p => /-9\.\d$|גג/.test(p.name + p.desc) && !/^פס/.test(p.from)); if (B.length) { add(l, B, 'down'); continue; } }
    // תיאור הלוח מופיע במלואו, ואחר כך לפי המילים שמייחדות לוח אחד
    const last = /[?\s](\d)$/.exec(l.p.find(q => /וח/.test(q.t))?.t || '')?.[1], phr = p => { const e = / (\d)$/.exec(p.desc)?.[1]; if (e && last && e !== last) return 0; const t = he(p.desc).replace(/^לוח(?: חשמל)? /, '').replace(/,.*| \d.*/, ''); return t.length > 5 && t.includes(' ') && has(l, t) ? t.length : 0; }, best = (P, f) => { const z = P.map(p => [p, f(p)]).filter(x => x[1] > 0), m = Math.max(...z.map(x => x[1])); const o = z.filter(x => x[1] > m - .05).map(x => x[0]), w = o.filter(p => wing && (p.bld + p.name).includes(wing[1])); return w.length ? w : o; };
    if (isP && (l.v || !own.some(phr))) { const B = first(best(mine, phr), best(K, phr), best(fam.filter(p => !ownS.has(p)), phr)); if (B.length && B.length < 4) { add(l, B, 'down'); continue; } }
    const own1 = toks(clean), z = sib.filter(k => { const e = / (\d)$/.exec(k.p.desc)?.[1]; return !e || !last || e === last; }).map(k => { const hit = k.w.filter(w => has(l, w) && (isP || !['מ"א', 'שירות', 'שירותי', 'מעליות'].includes(w))); return { p: k.p, hit, n: hit.reduce((s, w) => s + 1 / df.get(w) + .3, 0) - .1 * (k.w.length - hit.length) + (h && sources(k.p).includes(h.p) ? .25 : 0) + (h?.s && k.s === h.s ? .1 : 0) + (wing && k.p.bld.includes(wing[1]) ? .2 : 0) }; }).filter(x => x.hit.length && x.n > .5).sort((a, b) => b.n - a.n), T = z.filter(x => x.n > z[0].n - .05);
    if (T.length && T.length < 5 && (isP || l.v)) { if (l.v || !T.every(x => ownS.has(x.p))) add(l, first(T.map(x => x.p).filter(p => wing && (p.bld + p.name).includes(wing[1])), T.map(x => x.p)), 'down'); continue; }
    if (isP && own1.length) { const B = fam.filter(p => !ownS.has(p) && (w => w.length && w.every(x => own1.includes(x)) && own1.every(x => w.includes(x)))(toks((p.name.match(/\(([^)]*)\)/) || [])[1] || p.desc))); if (B.length && B.length < 4) { add(l, B, 'down'); continue; } }
    const g = fam.filter(p => !ownS.has(p) && (/גנרטור/.test(p.desc) ? has(l, 'חלוקת הזנות גנרטור') : /^לוח קריטי/.test(p.desc) && has(l, 'לוח קריטי')) && p.bld.split(' ')[0] === own[0]?.bld.split(' ')[0]); if (g.length === 1) add(l, g, 'down');
  }
  // לוח בלי מספר בכותרת: הכותרת הפנויה הקרובה ליציאות שלו
  const free = L.filter(l => !l.v && !taken.has(l) && l.z >= 15 && l.r[0] > (file.edge || 0) && l.p.some(q => /^\??וח\?|לוח/.test(q.t)) && !links.some(k => k.r === l.r)); for (const p of own) { if (H.has(p.key)) continue; const k = links.find(k => k.dir === 'down' && k.K.length === 1 && kids.get(p).some(x => x.key === k.K[0])), c = k && free.map(l => ({ l, d: Math.abs(l.r[0] - k.r[0]) + Math.abs(l.r[1] - k.r[1]) / 4 })).sort((a, b) => a.d - b.d)[0]; if (c && c.d < 500) { free.splice(free.indexOf(c.l), 1); HL.push({ k: p.key, p, l: c.l, r: c.l.r, s: '' }); } }
  return { heads: HL.map(({ k, r, s }) => ({ k, r, s })), links, L };
}
