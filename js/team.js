// עובדים והרשאות (מנהל), והפרטים שלי
import { $, esc, ic, toast, field, form, ask, copy, when } from './util.js';
import * as cloud from './cloud.js';
import * as S from './store.js';
let L = [], err = '';
const gen = () => { const c = 'abcdefghjkmnpqrstuvwxyzACDEFGHJKLMNPQRTUVWXYZ2346789'; return [...crypto.getRandomValues(new Uint8Array(10))].map(b => c[b % c.length]).join(''); };
export const meCard = () => `<div class="card"><h2>הפרטים שלי</h2><div class="tm"><span class="g1"><b>${esc(S.me.name || 'עוד לא הוגדר שם')}</b><small dir="ltr">${esc(cloud.st.user?.email)}</small></span><span class="bd gry">${cloud.ROLES[S.me.role] || ''}</span><button data-a="meEdit">${ic('edit')}ערוך</button></div></div>`;
export const teamCard = () => `<div class="card"><h2>עובדים והרשאות</h2><div id="team"><p>טוען…</p></div></div>`;
const LV = [['view', 'צפייה בלבד', 'רואה לוחות וגיליונות'], ['mark', 'צפייה וסימון', 'גם מסמן על גיליונות. עורך רק את הסימונים שלו.'], ['edit', 'עריכה מלאה', 'גם מוסיף, עורך ומוחק לוחות, גיליונות והערות']];
async function edit(m) {
  let pw = '', id = null; const sub = m ? 'עריכת עובד' : 'עובד חדש';
  const o = await form(sub, [['name', 'שם', { req: 1, half: 1 }], ['email', 'אימייל', { type: 'email', req: 1, dir: 'ltr', half: 1 }], ['password', m ? 'סיסמה חדשה (ריק = בלי שינוי)' : 'סיסמה ראשונית', { dir: 'ltr', min: 8, req: !m, hint: '8 תווים לפחות' }]], m || {}, {
    wide: 1, ok: m ? 'שמור' : 'הוסף עובד', extra: `<div class="fld"><button type="button" class="lnk" data-gen>צור סיסמה</button></div><fieldset class="lv"><legend>מה מותר לו</legend>${LV.map(([v, t, s]) => `<label><input type="radio" name="role" value="${v}" ${(m?.role || 'view') === v ? 'checked' : ''}><span><b>${t}</b><small>${s}</small></span></label>`).join('')}<label><input type="checkbox" name="notes" ${m ? (m.notes ? 'checked' : '') : ''}><span><b>רואה הערות ליועץ</b><small>כולל גיליונות "עם הערות"</small></span></label></fieldset>`,
    init: d => $('[data-gen]', d).onclick = () => { $('[name=password]', d).value = gen(); }, check: async o => { pw = o.password; id = await cloud.team.save({ user_id: m?.user_id, name: o.name, email: o.email, password: o.password, role: o.role, notes: !!o.notes }); }
  });
  if (!o) return; await draw(); if (pw && await ask(m ? 'הסיסמה עודכנה' : 'העובד נוסף', 'העתק הודעה לעובד', 'pri', `<p>הסיסמה לא נשמרת באפליקציה, לכן כדאי לשלוח אותה עכשיו. ההודעה כוללת קישור, אימייל וסיסמה.</p><p dir="ltr">${esc(o.email)}<br>${esc(pw)}</p>`)) copy(`שלום ${o.name}, זו אפליקציית לוחות החשמל.\nקישור: ${cloud.inviteLink()}\nאימייל: ${o.email}\nסיסמה: ${pw}`);
}
async function draw() {
  const e = $('#team'); if (!e) return; try { L = await cloud.team.list(); err = ''; } catch (x) { err = x.message; } const b = $('#team'); if (!b) return; if (err) { b.innerHTML = `<p class="err">${esc(err)}</p>`; return; }
  const n = id => [...S.items.values()].filter(i => i.kind === 'mark' && !i.deleted && i.owner === id).length, W = L.filter(m => m.role !== 'admin');
  b.innerHTML = `<button class="pri" data-a="tAdd">${ic('plus')}הוסף עובד</button>${W.map(m => `<div class="tm"><span class="g1"><b>${esc(m.name || 'בלי שם')}</b><small dir="ltr">${esc(m.email)}</small><small>${m.last_in ? 'נכנס לאחרונה ' + when(m.last_in) : 'עוד לא נכנס'}${n(m.user_id) ? ` · ${n(m.user_id)} סימונים` : ''}</small></span><span class="bd ${m.role === 'edit' ? 'amb' : 'gry'}">${LV.find(l => l[0] === m.role)?.[1]}</span>${m.notes ? '<span class="bd gry">רואה הערות</span>' : ''}<button data-a="tEdit" data-x="${m.user_id}">${ic('edit')}ערוך</button><button class="ib dng" data-a="tDel" data-x="${m.user_id}" aria-label="הסרת ${esc(m.name || m.email)}">${ic('trash')}</button></div>`).join('') || '<p class="hint">עוד אין עובדים.</p>'}`;
}
export const teamActions = {
  draw, render: () => {}, A: {
    tAdd: () => edit(), tEdit: x => edit(L.find(m => m.user_id === x)),
    tDel: async x => { const m = L.find(q => q.user_id === x); if (!await ask(`להסיר את ${m.name || m.email}?`, 'הסר', 'dng', '<p>הוא לא יוכל להיכנס יותר. הסימונים שהוא עשה נשארים אצלך.</p>')) return; try { await cloud.team.remove(x); await draw(); toast('העובד הוסר'); } catch (e) { toast(e.message, 6000); } },
    meEdit: async () => { const adm = cloud.isAdmin(), o = await form('הפרטים שלי', [['name', 'השם שלי', { req: 1, hint: 'כך העובדים יראו מי סימן ומי ערך' }], ...(adm ? [['email', 'אימייל לכניסה', { type: 'email', req: 1, dir: 'ltr' }]] : []), ['password', 'סיסמה חדשה (ריק = בלי שינוי)', { type: 'password', dir: 'ltr', ac: 'new-password' }]], { name: S.me.name, email: cloud.st.user.email }, { check: o => cloud.saveMe(o) }); if (o) { toast('נשמר'); teamActions.render(); } },
  }
};
