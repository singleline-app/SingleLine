// הנתונים: בסיס (מהאקסל ומהתיקייה) + פריטים (items) שמעליו: עריכות, תוספות, מחיקות, סימונים ורשימות.
// טעינה חוזרת של התיקייה מחליפה רק את הבסיס, ולכן שום עריכה לא הולכת לאיבוד.
import * as db from './db.js';
import { index } from './search.js';
export const D = { base: null, panels: [], notes: [], files: [], idx: [], meta: null, trash: [], ok: false };
export const items = new Map();
export const me = { id: 'local', name: '', level: 9, notes: true }; // level: 1 צפייה, 2 סימון, 3 עריכה, 9 מנהל
export const people = new Map(); // user_id -> {name, role}
const subs = new Set(); export const onChange = f => subs.add(f);
const emit = k => subs.forEach(f => f(k));
let pushHook = () => {}; export const setPush = f => { pushHook = f; };
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const can = l => me.level >= l;
export const nameOf = id => id === me.id || id === 'local' ? 'אני' : people.get(id)?.name || 'משתמש שהוסר';

// הגדרות משותפות לכולם (צבעי הזנה). רק המנהל משנה, והן עולות לענן כשורה אחת קטנה
export const conf = { v: null };
export async function setConf(v) { conf.v = v; await db.put('kv', 'conf', v); emit('data'); if (v.dirty) pushHook(); }
export async function load() {
  conf.v = await db.get('kv', 'conf').catch(() => null) || null;
  for (const it of await db.all('items')) items.set(it.id, it);
  D.base = await db.get('kv', 'data').catch(() => null); build();
}
const keyOf = p => p.key || p.bld + '|' + p.name;
export function build() {
  const b = D.base || { panels: [], notes: [], files: [], meta: null }, kinds = { panel: [], note: [], file: [] }; D.trash = [];
  for (const it of items.values()) if (kinds[it.kind]) { if (it.deleted && !it.data?.wipe) { if (it.data) kinds[it.kind].push(it); } else if (!it.deleted) kinds[it.kind].push(it); }
  const merge = (list, kind, idf) => {
    const m = new Map(), n = new Map(); for (const x of list) { let k = idf(x); if (n.has(k)) { const c = n.get(k) + 1; n.set(k, c); k += '#' + c; } else n.set(k, 1); m.set(k, { ...x, key: k }); }
    for (const x of m.values()) x.bk = x.key;
    // לוח שנוסף או ששמו שונה באפליקציה, ואחר כך נכנס לאקסל: מתחברים לשורה שלו במקום להכפיל
    const alias = it => { const f = it.data.f || {}; if (kind === 'note') return it.data.add && f.n != null ? String(f.n) : ''; if (kind !== 'panel' || !f.name) return ''; return (f.bld ?? it.data.key.split('|')[0]) + '|' + f.name; };
    const used = new Set(kinds[kind].filter(i => !i.data.add && m.has(i.data.key)).map(i => i.data.key));
    for (const it of kinds[kind]) {
      const k = it.data.key; let bk = m.has(k) ? k : '', base = m.get(k); if (!base && !it.deleted) { const a = alias(it); if (a && m.has(a) && !used.has(a)) { bk = a; base = m.get(a); used.add(a); } }
      if (!base && (!it.data.add || it.data.ab)) continue;
      const v = { ...(base || {}), ...it.data.f, key: k, bk: base?.bk || '', it, added: !!it.data.add && !base };
      if (it.deleted) { D.trash.push({ kind, it, v }); m.delete(k); } else if (bk && bk !== k) { const e = [...m].map(x => x[0] === bk ? [k, v] : x); m.clear(); e.forEach(x => m.set(...x)); } else m.set(k, v);
    }
    return [...m.values()];
  };
  D.panels = merge(b.panels, 'panel', keyOf); D.notes = me.notes ? merge(b.notes, 'note', x => String(x.n)) : []; D.files = merge(b.files, 'file', x => x.id).map(f => ({ ...f, id: f.key }));
  for (const p of D.panels) { p.notes = Array.isArray(p.notes) ? p.notes : (String(p.notes || '').match(/\d+/g) || []).map(Number); p.files ||= []; for (const k of ['name', 'desc', 'bld', 'type', 'feeds', 'loc', 'from', 'fromLoc', 'brk', 'main', 'cable', 'kind', 'sheet', 'plan', 'cell', 'note', 'state']) p[k] ??= ''; }
  D.panelBy = new Map(D.panels.map(p => [p.key, p])); D.fileBy = new Map(D.files.map(f => [f.id, f])); D.noteBy = new Map(D.notes.map(n => [n.n, n]));
  D.idx = D.panels.map(p => index(p, p.files.map(id => { const f = D.fileBy.get(id); return f ? f.title + ' ' + (f.panels || '') : ''; }).join(' ')));
  D.meta = b.meta; D.ok = !!(D.panels.length || D.files.length);
}
const same = (a, b) => JSON.stringify(typeof a === 'string' ? a.trim() : a ?? '') === JSON.stringify(typeof b === 'string' ? b.trim() : b ?? '');
// שדות שהאקסל כבר מעודכן בהם יורדים משכבת העריכות. מכאן והלאה שינוי באקסל שוב קובע
export async function absorb() {
  const b = D.base, out = []; if (!b) return; const row = { panel: new Map(), note: new Map(), file: new Map() }; { const n = new Map(); for (const p of b.panels) { let k = keyOf(p); const c = (n.get(k) || 0) + 1; n.set(k, c); if (c > 1) k += '#' + c; row.panel.set(k, p); } } for (const x of b.notes) row.note.set(String(x.n), x); for (const x of b.files) row.file.set(x.id, x);
  for (const [kind, L] of [['panel', D.panels], ['note', D.notes], ['file', D.files]]) for (const v of L) {
    const it = v.it, x = it && v.bk && row[kind].get(v.bk); if (!x) continue; const moved = v.bk !== it.data.key, f = {}; for (const [k, y] of Object.entries(it.data.f || {})) if (!same(y, x[k]) || (moved && ['name', 'bld', 'n'].includes(k))) f[k] = y;
    if (Object.keys(f).length === Object.keys(it.data.f || {}).length && (!it.data.add || it.data.ab)) continue; const left = Object.keys(f).filter(k => !(moved && ['name', 'bld', 'n'].includes(k))).length;
    out.push(!left && !moved ? { ...it, deleted: true, data: { ...it.data, wipe: true } } : { ...it, data: { ...it.data, f, ...(it.data.add ? { ab: true } : {}) } });
  }
  if (out.length) await save(out, '', { hist: false }); return out.length;
}
export async function setBase(b) { D.base = b; await db.put('kv', 'data', b); build(); emit('data'); }

const undo = [], redo = [];
export const canUndo = () => undo.length, canRedo = () => redo.length;
// שמירת פריטים. label: מה יוצג ב"בטל"
export async function save(list, label = '', { silent, hist = true } = {}) {
  if (!list.length) return; const before = [];
  for (const n of list) {
    const o = items.get(n.id); before.push([n.id, o ? structuredClone(o) : null]);
    const it = { shared: o?.shared || false, owner: o?.owner || me.id, rev: o?.rev || 0, ...n, dirty: Date.now() + Math.random(), at: Date.now() }; items.set(it.id, it);
  }
  if (hist) { undo.push({ label, before, after: list.map(n => [n.id, structuredClone(items.get(n.id))]) }); if (undo.length > 100) undo.shift(); redo.length = 0; }
  await db.putMany('items', list.map(n => [n.id, items.get(n.id)]));
  const data = list.some(n => n.kind !== 'mark'); if (data) build(); if (!silent) emit(data ? 'data' : 'marks'); pushHook();
}
async function apply(L) {
  const out = L.map(([id, v]) => { const c = items.get(id); return v ? { ...v, rev: c?.rev || 0 } : { ...c, deleted: true, data: { ...c.data, wipe: true } }; });
  await save(out, '', { hist: false });
}
export async function doUndo() { const u = undo.pop(); if (!u) return ''; await apply(u.before); redo.push(u); return u.label || 'הפעולה'; }
export async function doRedo() { const u = redo.pop(); if (!u) return ''; await apply(u.after); undo.push(u); return u.label || 'הפעולה'; }

const PFX = { panel: 'p:', note: 'n:', file: 'f:' };
// עריכה: שומרים רק את השדות שהשתנו
export const patch = (kind, v, f) => ({ id: v.it?.id || PFX[kind] + v.key, kind, deleted: false, data: { ...(v.it?.data || { key: v.key }), f: { ...(v.it?.data.f || {}), ...f } } });
export const create = (kind, f) => { const key = '+' + uid(); return { id: PFX[kind] + key, kind, deleted: false, data: { key, add: true, f } }; };
export const remove = (kind, v) => ({ ...patch(kind, v, {}), deleted: true, data: { ...patch(kind, v, {}).data, who: me.id } });
export const restore = t => ({ ...t.it, deleted: false });

export const marksOf = (file, page) => [...items.values()].filter(i => i.kind === 'mark' && !i.deleted && i.data.file === file && (page == null || i.data.page === page)).sort((a, b) => (a.data.z || 0) - (b.data.z || 0));
export const lists = () => [...items.values()].filter(i => i.kind === 'list' && !i.deleted).sort((a, b) => a.data.name.localeCompare(b.data.name, 'he'));
// פריטים שהגיעו מהענן: לא דורסים שינוי מקומי שעוד לא עלה
export async function fromCloud(rows) {
  const put = []; let data = false, mk = false;
  for (const r of rows) { const o = items.get(r.id); if (o?.dirty || o?.rev === r.rev) continue; const it = { id: r.id, kind: r.kind, data: r.data, owner: r.owner, by: r.by, shared: r.shared, deleted: r.deleted, rev: r.rev, at: Date.parse(r.updated_at) }; items.set(it.id, it); put.push([it.id, it]); if (it.kind === 'mark') mk = true; else data = true; }
  if (!put.length) return; await db.putMany('items', put); if (data) build(); emit(data ? 'data' : 'marks');
}
export async function drop(ids) { for (const id of ids) { items.delete(id); await db.del('items', id); } if (ids.length) { build(); emit('data'); } }
