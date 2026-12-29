// סנכרון עם Supabase. טבלה entities (נתונים) ודלי פרטי plans (קובצי PDF). המפתח כאן ציבורי; ההרשאות נאכפות בשרת.
import * as db from './db.js';
export const ADMIN = 'showplansapp@gmail.com';
const CFG = 'ptk.sb', DIR = 'v2/';
export const st = { user: null, role: null, msg: 'לא מחובר', busy: false };
let sb = null, onChange = () => {};
export const listen = f => { onChange = f; };
const say = m => { st.msg = m; onChange('status'); };
export const config = () => { try { return JSON.parse(localStorage.getItem(CFG) || '{}'); } catch { return {}; } };
export const isAdmin = () => st.user?.email?.toLowerCase() === ADMIN;
export const isEditor = () => st.role === 'editor';
let lib;
const load = () => window.supabase ? Promise.resolve() : (lib ||= new Promise((ok, no) => { const e = document.createElement('script'); e.src = 'lib/supabase.js'; e.onload = ok; e.onerror = () => { lib = null; no(new Error('ספריית הענן לא נטענה')); }; document.head.append(e); }));
async function client() {
  const c = config(); if (!c.url || !c.key) return null; await load();
  return sb ||= window.supabase.createClient(c.url, c.key, { auth: { storageKey: 'ptk.auth' } });
}
export function setConfig(url, key) {
  url = url.trim().replace(/\/+$/, '').replace(/\/rest\/v1$/, ''); key = key.trim();
  if (!/^https:\/\//.test(url) || !key) throw new Error('חסרים כתובת הפרויקט או המפתח הציבורי');
  if (/^sb_secret_/.test(key) || jwtRole(key) === 'service_role') throw new Error('זה מפתח סודי. יש להשתמש רק במפתח הציבורי (anon או publishable).');
  localStorage.setItem(CFG, JSON.stringify({ url, key })); sb = null;
}
const jwtRole = k => { try { return JSON.parse(atob(k.split('.')[1])).role; } catch { return ''; } };
export function inviteLink() { const c = config(); return location.origin + location.pathname + '#join=' + encodeURIComponent(btoa(JSON.stringify({ url: c.url, key: c.key }))); }
export function takeInvite() {
  const m = /[#&]join=([^&]+)/.exec(location.hash); if (!m) return false; history.replaceState(null, '', location.pathname);
  try { const c = JSON.parse(atob(decodeURIComponent(m[1]))); const o = config(); if (o.url && o.url !== c.url && !confirm('הקישור מחבר את האפליקציה למאגר אחר מזה שמוגדר במכשיר. להמשיך?')) return false; setConfig(c.url, c.key); return true; } catch { return false; }
}
export async function start() {
  try { const c = await client(); if (!c) return; const { data } = await c.auth.getSession(); if (data.session) await enter(data.session.user); } catch (e) { say('אין חיבור לענן כרגע. הנתונים במכשיר זמינים.'); }
}
export async function login(email, password) {
  const c = await client(); if (!c) throw new Error('קודם יש להגדיר את החיבור לענן, או לפתוח את קישור ההזמנה שקיבלת.');
  const { data, error } = await c.auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw new Error(/invalid login/i.test(error.message) ? 'האימייל או הסיסמה שגויים' : error.message);
  await enter(data.user);
}
export async function logout(wipe) {
  if (sb) await sb.auth.signOut({ scope: 'local' }); st.user = st.role = null; say('מנותק');
  if (wipe) { await db.clear('kv'); await db.clear('files'); location.reload(); }
}
async function enter(user) {
  st.user = user; const { data, error } = await sb.from('members').select('role').eq('user_id', user.id).maybeSingle();
  if (error) { say('שגיאה: ' + error.message + '. אם זו הפעלה ראשונה, יש להריץ את supabase.sql.'); return; }
  st.role = data?.role || null; if (!st.role) { say('המשתמש לא מורשה. המנהל צריך להוסיף אותו.'); return; }
  say('מחובר'); await pull();
}
const PARTS = ['panels', 'notes', 'files'];
export async function pull() {
  if (!st.role) return false; say('בודק עדכונים');
  const m = await sb.from('entities').select('data,updated_at').eq('id', 'v2:meta').maybeSingle();
  if (m.error) { say('שגיאה: ' + m.error.message); return false; }
  if (!m.data) { say(isEditor() ? 'מחובר. עוד לא פורסמו נתונים לענן.' : 'מחובר. המנהל עוד לא פרסם נתונים.'); return false; }
  const cur = await db.get('kv', 'data');
  if (cur?.meta?.at === m.data.data.at) { say('מעודכן'); return false; }
  if (isEditor() && cur?.meta?.at > m.data.data.at) { say('במכשיר הזה יש נתונים חדשים יותר שעוד לא פורסמו לענן'); return false; }
  const r = await sb.from('entities').select('id,data').in('id', PARTS.map(p => 'v2:' + p));
  if (r.error) { say('שגיאה: ' + r.error.message); return false; }
  const d = { meta: m.data.data }; for (const x of r.data) d[x.id.slice(3)] = x.data.rows;
  if (PARTS.some(p => !Array.isArray(d[p]))) { say('הנתונים בענן חלקיים. יש לפרסם שוב.'); return false; }
  await db.put('kv', 'data', d); say('מעודכן'); onChange('data'); return true;
}
export async function publish(data) {
  if (!isEditor()) throw new Error('רק עורך יכול לפרסם');
  if (st.busy) return; st.busy = true;
  try {
    const have = new Set(); for (let off = 0; ; off += 1000) { const { data: l, error } = await sb.storage.from('plans').list('v2', { limit: 1000, offset: off }); if (error) throw error; l.forEach(x => have.add(x.name.replace('.pdf', ''))); if (l.length < 1000) break; }
    const need = [...new Set(data.files.flatMap(f => [f.clean, f.marked]).filter(Boolean))].filter(k => !have.has(k)); let n = 0;
    for (const k of need) {
      say(`מעלה קבצים ${++n} מתוך ${need.length}`); const b = await db.get('files', k); if (!b) throw new Error('קובץ חסר במכשיר. יש לטעון שוב את התיקייה.');
      const { error } = await sb.storage.from('plans').upload(DIR + k + '.pdf', b, { contentType: 'application/pdf', upsert: true }); if (error) throw error;
    }
    say('מעדכן נתונים'); const now = Date.now(), row = (id, d) => ({ id: 'v2:' + id, data: d, updated_at: now, deleted: false });
    let r = await sb.from('entities').upsert(PARTS.map(p => row(p, { rows: data[p] }))); if (r.error) throw r.error;
    r = await sb.from('entities').upsert(row('meta', data.meta)); if (r.error) throw r.error;
    say(`פורסם. ${need.length} קבצים הועלו.`);
  } catch (e) { say('הפרסום נכשל: ' + (e.message || e)); throw e; } finally { st.busy = false; }
}
export async function fetchFile(key) {
  const l = await db.get('files', key); if (l) return l;
  if (!st.role) throw new Error('הקובץ לא נמצא במכשיר. יש להתחבר לענן.');
  const { data, error } = await sb.storage.from('plans').download(DIR + key + '.pdf'); if (error) throw new Error('הורדת הקובץ נכשלה. בדוק את החיבור לאינטרנט.');
  try { await db.put('files', key, data); } catch { /* אין מקום במכשיר, מציגים בלי לשמור */ } return data;
}
export const team = {
  list: async () => { const { data, error } = await sb.rpc('team_list'); if (error) throw error; return data; },
  save: async (id, email, pw, role) => { const { error } = await sb.rpc('team_save', { p_user: id, p_email: email, p_password: pw || null, p_role: role }); if (error) throw error; },
  remove: async id => { const { error } = await sb.rpc('team_remove', { p_user: id }); if (error) throw error; },
};
