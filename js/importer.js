// בונה את נתוני האפליקציה מתוך התיקייה "חשמל - מסודר"
import { readSheet, serialToISO } from './xlsx.js';
import * as db from './db.js';
const LISTS = { panels: ['איתור לוחות.xlsx', 'איתור לוחות'], notes: ['הערות ליועץ.xlsx', 'הערות ליועץ'], inv: ['רשימת מצאי.xlsx', 'רשימת מצאי'] };
const DIRS = /^(01 סכמות|02 לוחות)/;
const XL = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const MARK = ' - הערות';
const s = v => String(v ?? '').trim();
const date = v => typeof v === 'number' && v > 20000 ? serialToISO(v) : '';
export const hasPicker = () => 'showDirectoryPicker' in window;

async function walk(dir, path, out) {
  for await (const [name, h] of dir.entries()) {
    if (h.kind === 'directory') { if (!name.startsWith('03 ') && !name.startsWith('.')) await walk(h, [...path, name], out); }
    else out.push({ path: [...path, name], file: () => h.getFile() });
  }
  return out;
}
export const fromHandle = h => walk(h, [h.name], []);
export const fromInput = list => [...list].map(f => ({ path: f.webkitRelativePath.split('/'), file: async () => f }));

const sha = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join('');
const squash = t => t.replace(/ רשום 3-8/g, '').replace(/\s+/g, ' ').trim();

const KNOWN = () => new Set(COLS.map(c => squash(c[1])));
export async function build(entries, progress = () => {}) {
  const src = {}, keep = {};
  for (const [k, [fn, sheet]] of Object.entries(LISTS)) {
    const e = entries.find(x => x.path.at(-1) === fn && !x.path.at(-1).startsWith('~$'));
    if (!e) throw new Error(`לא נמצא הקובץ "${fn}". יש לבחור את התיקייה "חשמל - מסודר".`);
    progress('קורא ' + fn); const f = await e.file(); src[k] = (await readSheet(f, sheet)).rows;
    if (k !== 'inv') { const b = await f.arrayBuffer(); keep[k] = await sha(b); await db.put('files', keep[k], new Blob([b], { type: XL })); }
  }
  const inv = new Map(src.inv.map(r => [s(r['שם חדש']).replace(/\.pdf$/i, ''), r]));
  const pdfs = entries.filter(e => /\.pdf$/i.test(e.path.at(-1)) && e.path.some(p => DIRS.test(p)) && !e.path.includes('גרסה ישנה'));
  const files = new Map(), have = new Set(await db.keys('files')); let n = 0;
  for (const e of pdfs) {
    progress(`קורא קבצים ${++n} מתוך ${pdfs.length}`);
    const f = await e.file(), full = e.path.at(-1).replace(/\.pdf$/i, ''), marked = full.endsWith(MARK), stem = marked ? full.slice(0, -MARK.length) : full;
    const buf = await f.arrayBuffer(), key = await sha(buf);
    if (!have.has(key)) { await db.put('files', key, new Blob([buf], { type: 'application/pdf' })); have.add(key); }
    const id = squash(stem), o = files.get(id) || {}; o[marked ? 'marked' : 'clean'] = key; if (!marked || !o.stem) o.stem = stem;
    const i = e.path.findIndex(p => DIRS.test(p)); o.kind = e.path[i].startsWith('01') ? 'scheme' : 'panel'; o.folder = e.path.slice(i, -1).join(' / ');
    files.set(id, o);
  }
  const fl = [...files.entries()].map(([id, o]) => {
    const parts = o.stem.split('__'), r = inv.get(o.stem) || {};
    return { id, code: parts[0], title: parts.at(-1), kind: o.kind, folder: o.folder, clean: o.clean || null, marked: o.marked || null,
      sheet: s(r['מספר גיליון']), rev: s(r['מהדורה']), date: date(r['תאריך מהדורה']), change: date(r['תאריך שינוי אחרון']), status: s(r['סטטוס']), bld: s(r['בניינים']), floor: s(r['קומה']), panels: s(r['לוחות שבפנים']), note: s(r['הערה']) };
  }).sort((a, b) => a.folder.localeCompare(b.folder, 'he') || a.title.localeCompare(b.title, 'he', { numeric: true }));
  const sheets = fl.filter(f => f.kind === 'panel').sort((a, b) => b.code.length - a.code.length);
  const SCH = [[/^דיור/, 'E-AL-S02'], [/^משרדים/, 'E-OB-S02'], [/^סיעודי/, 'E-NB-S02'], [/^(חניון|טיגארט)/, 'E-TP-S02']];
  const known = KNOWN(), panels = src.panels.map(r => {
    const extra = {}; for (const k in r) if (k && !known.has(squash(k)) && s(r[k])) extra[k] = s(r[k]);
    const g = s(r['גיליון הלוח']), bld = s(r['בניין']), hit = [], sc = SCH.find(x => x[0].test(bld));
    if (g && !g.startsWith('לא')) { let t = g; for (const f of sheets) if (t.includes(f.code)) { hit.push(f.id); t = t.replaceAll(f.code, '#'); } }
    const cell = s(r['משבצת בסכמה הראשית']), sch = sc && !/^לא/.test(cell) && fl.find(f => f.kind === 'scheme' && f.code.startsWith(sc[1]));
    return { name: s(r['שם הלוח']), bld, type: s(r['סוג לוח']), desc: s(r['תיאור']), feeds: s(r['איזה בניין וקומה הוא מזין']), loc: s(r['היכן הוא נמצא פיזית']),
      from: s(r['מאיזה לוח הוא מוזן']), fromLoc: s(r['היכן נמצא הלוח המזין']), other: s(r['מזין בקומה או בבניין אחר']), brk: s(r['מפסק (ביציאה מהלוח המזין)']), main: s(r['מפסק ראשי בלוח (לפי הסכמה)']),
      cable: s(r['כבל']), kind: s(r['סוג הזנה']), sheet: g, files: hit, plan: s(r['תוכנית הקומה שבה הוא מופיע']), cell, scheme: sch ? sch.id : null, note: s(r['הערה']),
      notes: (s(r['הערות ליועץ, מספר']).match(/\d+/g) || []).map(Number), state: s(r['מצב הלוח']), ...(Object.keys(extra).length ? { extra } : {}) };
  });
  const notes = src.notes.map(r => ({ n: +r['מספר'], type: s(r['סוג']), bld: s(r['בניין']), floor: s(r['קומה']), panel: s(r['לוח']), files: s(r['קובץ בזיו']), at: s(r['מיקום']), mark: s(r['מספר ההערה בשרטוט']), text: s(r['מה הבעיה']), ask: s(r['מה מבקשים מהיועץ']), status: s(r['סטטוס']), urg: s(r['דחיפות']) || 'רגיל' }));
  return { panels, notes, files: fl, meta: { at: new Date().toISOString(), panels: panels.length, notes: notes.length, files: fl.length, src: keep } };
}

export const COLS = [['bld', 'בניין', 16], ['name', 'שם הלוח', 24], ['type', 'סוג לוח', 10], ['desc', 'תיאור', 26], ['feeds', 'איזה בניין וקומה הוא מזין', 24], ['loc', 'היכן הוא נמצא פיזית', 34], ['from', 'מאיזה לוח הוא מוזן', 26], ['fromLoc', 'היכן נמצא הלוח המזין', 28], ['other', 'מזין בקומה או בבניין אחר', 14], ['brk', 'מפסק (ביציאה מהלוח המזין)', 16], ['main', 'מפסק ראשי בלוח (לפי הסכמה)', 16], ['cable', 'כבל', 18], ['kind', 'סוג הזנה', 12], ['sheet', 'גיליון הלוח', 32], ['plan', 'תוכנית הקומה שבה הוא מופיע', 26], ['cell', 'משבצת בסכמה הראשית', 12], ['note', 'הערה', 40], ['notes', 'הערות ליועץ, מספר', 14], ['state', 'מצב הלוח', 20]];
// ייבוא לוחות מאקסל כלשהו, או מטבלה שהודבקה. מזהים את העמודות לפי הכותרות
const H = new Map(COLS.flatMap(([k, t]) => [[squash(t), k]])); for (const [t, k] of [['שם לוח', 'name'], ['לוח', 'name'], ['שם', 'name'], ['מיקום', 'loc'], ['נמצא ב', 'loc'], ['מוזן מ', 'from'], ['מזין את', 'feeds'], ['מפסק', 'brk'], ['מפסק ראשי', 'main'], ['סוג', 'type'], ['גיליון', 'sheet'], ['מצב', 'state'], ['הערות ליועץ', 'notes']]) H.set(t, k);
export function toPanels(head, rows) {
  const map = head.map(h => H.get(squash(s(h)))); if (!map.includes('name')) return null;
  return rows.map(r => { const o = {}; map.forEach((k, i) => { if (!k) { const t = s(head[i]); if (t && s(r[i])) (o.extra ||= {})[t] = s(r[i]); } else if (k === 'notes') o.notes = (s(r[i]).match(/\d+/g) || []).map(Number); else o[k] = s(r[i]); }); return o; }).filter(o => o.name);
}
export async function panelsFromXlsx(file) { for (const h of ['איתור לוחות', null]) { const r = await readSheet(file, h, 'שם').catch(() => null); if (r) { const p = toPanels(r.head, r.raw); if (p) return p; } } throw new Error('לא נמצאה בקובץ עמודה בשם "שם הלוח".'); }
export async function addPdf(file) { const buf = await file.arrayBuffer(); if (new TextDecoder().decode(buf.slice(0, 1024)).indexOf('%PDF') < 0) throw new Error(file.name + ' אינו קובץ PDF'); const key = await sha(buf); await db.put('files', key, new Blob([buf], { type: 'application/pdf' })); return key; }
