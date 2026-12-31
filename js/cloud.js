// סנכרון עם Supabase. entities: נתוני הבסיס. items: עריכות, סימונים ורשימות. plans: דלי פרטי של PDF.
// המפתח כאן ציבורי. ההרשאות נאכפות בשרת (RLS), לא במסך. מורידים רק מה שהשתנה, כדי לחסוך תעבורה.
import * as pages from './pages.js';
import * as db from './db.js';
import * as S from './store.js';
const CFG = 'singleline.cloud', PATH = { clean: ['v2/', '.pdf'], marked: ['n/', '.pdf'], xp: ['v2/', '.xlsx'], xn: ['n/', '.xlsx'] }, at = (k, w) => PATH[w][0] + k + PATH[w][1], LV = { admin: 9, edit: 3, mark: 2, view: 1 };
export const ROLES = { view: 'צפייה בלבד', mark: 'צפייה וסימון על תוכניות', edit: 'עריכה מלאה', admin: 'מנהל' };
export const st = { user: null, role: null, msg: 'לא מחובר', busy: false, wait: 0, down: false };
let sb = null, onStatus = () => {}, lib, timer = 0, entered = false, starting = null;
export const listen = f => { onStatus = f; };
const say = m => { st.msg = m; onStatus('status'); };
export const config = () => { try { return JSON.parse(localStorage.getItem(CFG) || '{}'); } catch { return {}; } };
export const isAdmin = () => st.role === 'admin';
const NET = /failed to fetch|network|load failed|fetch failed|paused/i;
const HE = [[/cloud-quota/, 'מכסת הענן נגמרה. השינויים שמורים במכשיר ויעלו כשהמכסה תתחדש.'], [/invalid login/i, 'האימייל או הסיסמה שגויים'], [/email exists/, 'האימייל הזה כבר קיים'], [/bad email/, 'כתובת האימייל לא תקינה'], [/password too short|at least 6|weak/i, 'הסיסמה קצרה או חלשה מדי. צריך 8 תווים לפחות.'], [/not allowed|row-level security/i, 'אין לך הרשאה לפעולה הזאת'], [/failed to fetch|network|load failed|fetch failed/i, 'אין תשובה מהענן. בדוק את החיבור לאינטרנט.'], [/same.*password|different from the old/i, 'זו הסיסמה הקיימת. בחר סיסמה אחרת.'], [/schema cache|does not exist|could not find/i, 'צריך להריץ פעם אחת את supabase.sql בענן']];
export const he = e => { const m = String(e?.message || e); return (HE.find(x => x[0].test(m)) || [0, m])[1]; };
const chk = r => { if (r.error) throw Object.assign(new Error(he(r.error)), { code: r.error.code }); return r.data; };
const load = () => window.supabase ? Promise.resolve() : (lib ||= new Promise((ok, no) => { const e = document.createElement('script'); e.src = 'lib/supabase.js'; e.onload = ok; e.onerror = () => { lib = null; no(new Error('ספריית הענן לא נטענה')); }; document.head.append(e); }));
// תקלה זמנית (מכסה 402, עומס 429, שרת מושהה או תקול) ובקשה שנתקעה נחשבות כמו "אין רשת": לא מנתקים את המשתמש ולא מוותרים על שינויים
const TEMP = s => s === 402 || s === 408 || s === 429 || s >= 500;
async function safeFetch(u, o = {}) {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), String(u).includes('/storage/') ? 180000 : 45000); o.signal?.addEventListener('abort', () => stop.abort());
  try {
    const r = await fetch(u, { ...o, signal: stop.signal }); if (TEMP(r.status)) throw new TypeError('Failed to fetch: cloud-' + (r.status === 402 ? 'quota' : r.status));
    // קוראים את כל התשובה כאן, כדי שגם תשובה שנתקעה באמצע תיעצר בזמן
    const body = await r.arrayBuffer(); return new Response([204, 205, 304].includes(r.status) ? null : body, r);
  } catch (e) { throw stop.signal.aborted ? new TypeError('Failed to fetch: cloud-timeout') : e; } finally { clearTimeout(timer); }
}
async function client() {
  const c = config(); if (!c.url || !c.key) return null; await load(); if (sb) return sb; sb = window.supabase.createClient(c.url, c.key, { auth: { storageKey: 'singleline.auth' }, db: { retry: false }, global: { fetch: safeFetch } });
  // השרת ביטל את הכניסה (עובד שהוסר או סיסמה שהוחלפה): נועלים את הנתונים עד כניסה מחדש
  sb.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_OUT' && st.role) setTimeout(async () => { if (!st.role) return; await forget(); say('צריך להיכנס שוב.'); onStatus('user'); }); }); return sb;
}
// נתונים שהגיעו מהענן מוצגים רק למי שמחובר. בלי רשת, מי שכבר נכנס ממשיך לעבוד כרגיל
export const locked = () => !!S.D.base?.cloud && !st.role;
export async function restoreMe() { const m = await db.get('kv', 'me').catch(() => null); if (m && config().url) { Object.assign(S.me, m); st.role = m.role; } else if (locked()) S.me.level = 0; return m; }
const jwtRole = k => { try { return JSON.parse(atob(k.split('.')[1])).role; } catch { return ''; } };
export function setConfig(url, key) {
  url = url.trim().replace(/\/+$/, '').replace(/\/rest\/v1$/, ''); key = key.trim();
  if (!/^https:\/\//.test(url) || !key) throw new Error('חסרים כתובת הפרויקט או המפתח הציבורי');
  if (/^sb_secret_/.test(key) || jwtRole(key) === 'service_role') throw new Error('זה מפתח סודי. יש להשתמש רק במפתח הציבורי (anon או publishable).');
  localStorage.setItem(CFG, JSON.stringify({ url, key })); sb = null;
}
export const inviteLink = () => { const c = config(); return location.origin + location.pathname + '#join=' + encodeURIComponent(btoa(JSON.stringify({ url: c.url, key: c.key }))); };
export function takeInvite() {
  const m = /[#&]join=([^&]+)/.exec(location.hash); if (!m) return null; history.replaceState(null, '', location.pathname);
  try { const c = JSON.parse(atob(decodeURIComponent(m[1]))), o = config(); return { ...c, change: !!(o.url && o.url !== c.url) }; } catch { return null; }
}
export const start = () => starting ||= connect().finally(() => { starting = null; });
// חזרה לאפליקציה, חזרת הרשת או הזמן הקבוע: אם ההתחברות עוד לא הושלמה (פתיחה בלי רשת) משלימים אותה, אחרת מסנכרנים
export const resume = first => entered && st.role ? sync(first) : start();
async function connect() {
  timer ||= setInterval(() => { if (!document.hidden) resume(); }, 300000);
  const m = await restoreMe();
  try { const c = await client(); if (!c) return; const { data, error } = await c.auth.getSession(); if (data?.session) await enter(data.session.user); else if (error && /retryable|fetch|network|timeout/i.test(error.name + error.message)) throw error; else if (m) await forget(); } catch { st.down = true; say('אין חיבור לענן כרגע. הנתונים במכשיר זמינים.'); onStatus('down'); }
}
const forget = async () => { const m = await db.get('kv', 'me').catch(() => null); if (m) await db.put('kv', 'last', m); await db.del('kv', 'me'); Object.assign(S.me, { id: 'local', name: '', level: S.D.base?.cloud ? 0 : 9, notes: true }); st.user = st.role = null; entered = false; };
export async function login(email, password) {
  const c = await client(); if (!c) throw new Error('קודם מגדירים את החיבור לענן, או פותחים את קישור ההזמנה.');
  const { data, error } = await c.auth.signInWithPassword({ email: email.trim(), password }); if (error) throw new Error(he(error));
  await enter(data.user, true);
}
// מוחק רק את מה ששייך לאפליקציה הזו. אפליקציות אחרות באותו אתר לא נפגעות. החיבור לענן נשאר, כדי שאפשר יהיה להיכנס שוב
export async function wipeApp() {
  await pages.clear();
  for (const s of ['kv', 'files', 'items']) await db.clear(s); for (const k of Object.keys(localStorage)) if (k.startsWith('singleline.') && k !== CFG) localStorage.removeItem(k);
  for (const k of await caches.keys()) if (k.startsWith('singleline-')) await caches.delete(k); const mine = new URL('./', location.href).href; for (const r of await navigator.serviceWorker?.getRegistrations() || []) if (r.scope === mine) await r.unregister(); location.reload();
}
export async function logout(wipe) {
  st.role = null; if (sb) await sb.auth.signOut({ scope: 'local' }); await forget(); say('מנותק');
  if (wipe) await wipeApp();
}
// עובד שהמנהל הסיר: אחרי אישור כפול מהשרת, הנתונים והגיליונות נמחקים מהמכשיר שלו
async function gone() {
  const m = await db.get('kv', 'me').catch(() => null) || await db.get('kv', 'last').catch(() => null); if (!m || m.id !== st.user?.id || m.role === 'admin' || !S.D.base?.cloud) return false;
  const { data, error } = await sb.rpc('lvl'); if (error || data !== 0) return false;
  st.role = null; await pages.clear(); for (const s of ['files', 'items']) await db.clear(s); for (const k of ['data', 'me', 'last', 'rev', 'conf']) await db.del('kv', k); S.items.clear(); S.D.base = null; S.conf.v = null; S.build();
  await sb.auth.signOut({ scope: 'local' }).catch(() => {}); st.user = null; S.me.level = 0; say('הגישה שלך לאפליקציה הוסרה, והנתונים נמחקו מהמכשיר. לשאלות פנה למנהל.'); onStatus('gone'); return true;
}
async function enter(user, fresh) {
  st.user = user; const { data, error } = await sb.from('members').select('role,name,notes').eq('user_id', user.id).maybeSingle();
  if (error) { if (NET.test(error.message)) { st.down = true; onStatus('down'); } say(he(error)); if (fresh) throw new Error(he(error)); return; }
  if (!data) { if (await gone()) return; st.role = null; S.me.level = 0; say('המשתמש לא מורשה. המנהל צריך להוסיף אותו.'); return; }
  const old = await db.get('kv', 'me').catch(() => null) || await db.get('kv', 'last').catch(() => null), full = !old || old.id !== user.id || old.role !== data.role || old.notes !== data.notes;
  st.role = data.role; Object.assign(S.me, { id: user.id, name: data.name, level: LV[data.role] || 1, notes: data.notes || data.role === 'admin', role: data.role });
  await db.put('kv', 'me', { ...S.me });
  if (full) { await db.put('kv', 'rev', 0); if (old && old.id !== user.id) await S.drop([...S.items.values()].filter(i => !i.dirty).map(i => i.id)); }
  // עריכות שנעשו במכשיר לפני הכניסה עוברות לבעלות המשתמש
  for (const it of S.items.values()) if (it.owner === 'local') { it.owner = user.id; it.dirty ||= Date.now(); await db.put('items', it.id, it); }
  await folks(); S.build(); entered = true; say('מחובר'); await sync(true); onStatus('user');
}
export async function folks() { const { data } = await sb.rpc('people'); if (data) { S.people.clear(); data.forEach(p => S.people.set(p.user_id, p)); } }

let running = null, again = false, tm = 0;
export const sync = first => { if (!st.role || !sb) return Promise.resolve(); if (running) { again = true; return running; } return running = (async () => { try { await push(); await pullBase(); if (!st.role) return; await pullItems(first); st.down = false; st.wait = [...S.items.values()].filter(i => i.dirty && !i.bad).length; say(st.wait ? `${st.wait} שינויים ממתינים לעלות` : 'מעודכן'); } catch (e) { st.wait = [...S.items.values()].filter(i => i.dirty).length; say(he(e)); if (NET.test(String(e?.message || e))|| /אין תשובה/.test(String(e?.message))) { st.down = true; onStatus('down'); } } finally { running = null; if (again) { again = false; later(); } } })(); };
const later = () => { clearTimeout(tm); tm = setTimeout(() => sync(), 700); };
S.setPush(later);
async function push() {
  const L = [...S.items.values()].filter(i => i.dirty && !i.bad); if (!L.length) return; say('שומר בענן');
  for (const it of L.filter(i => i.kind === 'file' && !i.deleted && i.data.add)) for (const k of ['clean', 'marked']) if (it.data.f[k]) await upFile(it.data.f[k], k);
  const row = i => ({ id: i.id, kind: i.kind, data: i.data, shared: !!i.shared, deleted: !!i.deleted });
  const send = async a => { const d = chk(await sb.from('items').upsert(a.map(row)).select('id,rev')), rv = new Map(d.map(x => [x.id, x.rev])), up = []; for (const i of a) { const c = S.items.get(i.id); if (c && c.dirty === i.dirty) c.dirty = 0; if (c) { c.rev = rv.get(c.id) || c.rev; up.push([c.id, c]); } } await db.putMany('items', up); };
  for (let i = 0; i < L.length; i += 100) {
    const a = L.slice(i, i + 100);
    try { await send(a); } catch (e) { if (!e.code) throw e; for (const x of a) try { await send([x]); } catch (y) { if (!y.code) throw y; if (DENIED.test(y.code)) await reject(x, y); } }
  }
}
// סירוב אמיתי: אין הרשאה (42501) או נתון לא תקין (22, 23). כל תקלה אחרת: השינוי נשאר במכשיר וינסה שוב
const DENIED = /^(42501|2[23])/;
// השרת סירב: מחזירים את מה שיש בענן ומודיעים
async function reject(x, e) {
  const { data, error } = await sb.from('items').select('*').eq('id', x.id).maybeSingle(); if (error) throw error; x.dirty = 0; x.rev = -1; if (data) await S.fromCloud([data]); else await S.drop([x.id]); onStatus('denied', e.message);
}
async function pullItems(first) {
  let cur = await db.get('kv', 'rev') || 0; const cut = cur;
  for (;;) { const d = chk(await sb.from('items').select('id,kind,owner,by,shared,data,deleted,rev,updated_at').gt('rev', cur).order('rev').limit(500)); if (!d.length) break; await S.fromCloud(d); cur = d[d.length - 1].rev; await db.put('kv', 'rev', cur); if (d.length < 500) break; }
  // סימונים שהיו משותפים איתי והפסיקו להיות
  if (first && cut && S.me.level < 9) { const seen = new Set(); for (let f = 0; ; f += 1000) { const d = chk(await sb.from('items').select('id').eq('kind', 'mark').eq('deleted', false).neq('owner', S.me.id).order('id').range(f, f + 999)); d.forEach(x => seen.add(x.id)); if (d.length < 1000) break; } await S.drop([...S.items.values()].filter(i => i.kind === 'mark' && i.owner !== S.me.id && !i.deleted && !i.dirty && !seen.has(i.id)).map(i => i.id)); }
}
const PARTS = ['panels', 'notes', 'files'];
export async function pullBase() {
  const two = chk(await sb.from('entities').select('id,data').in('id', ['v2:meta', 'v2:conf'])), m = two.find(x => x.id === 'v2:meta'), cf = two.find(x => x.id === 'v2:conf')?.data, mine = S.conf.v;
  if (mine?.dirty && isAdmin()) { const v = { at: mine.at, kinds: mine.kinds }; chk(await sb.from('entities').upsert({ id: 'v2:conf', data: v, updated_at: Date.now(), deleted: false })); if (S.conf.v === mine) await S.setConf(v); } else if (cf && cf.at !== mine?.at) await S.setConf(cf);
  if (!m) { if (!isAdmin()) await gone(); return; }
  const cur = S.D.base; if (cur?.meta?.at === m.data.at && !!cur.notes?.length === !!(S.me.notes && m.data.notes)) return; if (isAdmin() && !cur?.cloud && cur?.meta?.at > m.data.at) return;
  const r = chk(await sb.from('entities').select('id,data').in('id', PARTS.map(p => 'v2:' + p))), d = { meta: m.data, notes: [], cloud: true }; for (const x of r) d[x.id.slice(3)] = x.data.rows;
  if (Array.isArray(d.panels) && Array.isArray(d.files)) await S.setBase(d);
}
export const needsPublish = async () => { if (!isAdmin() || !S.D.base || S.D.base.cloud) return false; const m = chk(await sb.from('entities').select('data').eq('id', 'v2:meta').maybeSingle()); return m?.data?.at !== S.D.base.meta.at; };
const inCloud = new Set();
async function listDir(d) { const o = []; for (let off = 0; ; off += 1000) { const l = chk(await sb.storage.from('plans').list(d, { limit: 1000, offset: off })); o.push(...l.filter(x => x.id)); if (l.length < 1000) break; } return o; }
async function upFile(k, w) {
  const p = at(k, w); if (inCloud.has(p)) return; const b = await db.get('files', k); if (!b) return;
  const r = await sb.storage.from('plans').upload(p, b, { contentType: w[0] === 'x' ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'application/pdf', cacheControl: '31536000' }); if (r.error && !/exists|duplicate/i.test(r.error.message)) throw r.error; inCloud.add(p);
}
export async function publish() {
  if (!isAdmin()) throw new Error('רק המנהל יכול לפרסם'); const d = S.D.base; if (st.busy || !d) return; st.busy = true;
  try {
    inCloud.clear(); for (const w of ['v2', 'n']) (await listDir(w)).forEach(x => inCloud.add(w + '/' + x.name));
    const need = d.files.flatMap(f => ['clean', 'marked'].filter(w => f[w] && !inCloud.has(at(f[w], w))).map(w => [f[w], w])); const xs = d.meta.src || {}; for (const [k, w] of [[xs.panels, 'xp'], [xs.notes, 'xn']]) if (k && !inCloud.has(at(k, w))) need.push([k, w]); let n = 0;
    for (const [k, w] of need) { say(`מעלה קבצים ${++n} מתוך ${need.length}`); if (!await db.get('files', k)) throw new Error('קובץ חסר במכשיר. טען שוב את התיקייה.'); await upFile(k, w); }
    say('מעדכן נתונים'); const now = Date.now(), row = (id, x) => ({ id: 'v2:' + id, data: x, updated_at: now, deleted: false });
    chk(await sb.from('entities').upsert(PARTS.map(p => row(p, { rows: d[p] })))); chk(await sb.from('entities').upsert(row('meta', d.meta))); await S.absorb();
    const old = await cleanOld().catch(() => 0); say(`פורסם. ${need.length} קבצים הועלו${old ? `, ${old} ישנים נמחקו` : ''}.`);
  } catch (e) { say('הפרסום נכשל: ' + he(e)); throw new Error(he(e)); } finally { st.busy = false; }
}
// אחרי פרסום: מוחקים מהענן קבצים שאף גיליון לא משתמש בהם יותר. בודקים גם מול הפריטים שבענן (אולי עובד הוסיף גיליון), ולא נוגעים בקובץ שעלה בשעה האחרונה
async function cleanOld() {
  if (!S.D.base?.files?.length) return 0;
  const use = new Set(), add = f => { for (const w of ['clean', 'marked']) if (f?.[w]) use.add(at(f[w], w)); };
  S.D.base.files.forEach(add); const xs = S.D.base.meta.src || {}; if (xs.panels) use.add(at(xs.panels, 'xp')); if (xs.notes) use.add(at(xs.notes, 'xn'));
  for (const i of S.items.values()) if (i.kind === 'file') add(i.data.f);
  for (let o = 0; ; o += 1000) { const d = chk(await sb.from('items').select('data').eq('kind', 'file').order('id').range(o, o + 999)); d.forEach(x => add(x.data?.f)); if (d.length < 1000) break; }
  const old = [], before = Date.now() - 36e5; for (const d of ['v2', 'n']) for (const x of await listDir(d)) { const p = d + '/' + x.name; if (!use.has(p) && /^[0-9a-f]{64}\.(pdf|xlsx)$/.test(x.name) && Date.parse(x.created_at) < before) old.push(p); }
  for (let i = 0; i < old.length; i += 100) { const a = old.slice(i, i + 100); chk(await sb.storage.from('plans').remove(a)); a.forEach(p => inCloud.delete(p)); }
  return old.length;
}
const getting = new Map(); // קובץ שכבר בהורדה: מחכים לו ולא מורידים שוב
export async function fetchFile(key, w = 'clean') {
  const l = await db.get('files', key); if (l) return l;
  if (!st.role || !sb) throw new Error('הקובץ לא נמצא במכשיר. צריך להתחבר לענן או לטעון את התיקייה.');
  let job = getting.get(key); if (!job) getting.set(key, job = download(key, w).finally(() => getting.delete(key))); return job;
}
async function download(key, w) {
  const { data, error } = await sb.storage.from('plans').download(at(key, w)); if (error) throw new Error('הורדת הקובץ נכשלה. בדוק את החיבור לאינטרנט.');
  try { await db.put('files', key, data); } catch { /* אין מקום במכשיר, מציגים בלי לשמור */ } return data;
}
export const team = {
  list: async () => chk(await sb.rpc('team_list')),
  save: async m => { const id = chk(await sb.rpc('team_save', { p_user: m.user_id || null, p_email: m.email, p_password: m.password || null, p_role: m.role, p_name: m.name, p_notes: m.notes })); await folks(); return id; },
  remove: async id => { chk(await sb.rpc('team_remove', { p_user: id })); await folks(); },
};
export async function saveMe({ name, email, password }) {
  if (isAdmin()) { await team.save({ user_id: S.me.id, email: email || st.user.email, password: '', role: 'admin', name, notes: true }); st.user.email = (email || st.user.email).trim().toLowerCase(); } else chk(await sb.rpc('my_name', { p_name: name }));
  if (password) { if (password.length < 8) throw new Error('הסיסמה קצרה מדי. צריך 8 תווים לפחות.'); const { error } = await sb.auth.updateUser({ password }); if (error) throw new Error(he(error)); }
  S.me.name = name; await db.put('kv', 'me', { ...S.me }); await folks();
}
