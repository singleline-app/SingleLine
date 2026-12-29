import { $, esc, ic, toast, copy, fmtDate } from './util.js';
import { VERSION } from './version.js';
import * as db from './db.js'; import * as cloud from './cloud.js'; import * as imp from './importer.js';
import { index, find, textMatch, mainNumber } from './search.js'; import * as viewer from './viewer.js';

let D = null, IDX = [], tab = 'p', cur = null, limit = 60;
const F = { q: '', bld: '', st: '', nq: '', nu: '', ns: 'פתוח', fq: '' };
const LS = k => { try { return JSON.parse(localStorage.getItem('v2.' + k) || 'null'); } catch { return null; } };
const LSet = (k, v) => localStorage.setItem('v2.' + k, JSON.stringify(v));
const favs = new Set(LS('fav') || []); let recent = LS('rec') || [];
const key = p => p.bld + '|' + p.name, fileOf = id => D.files.find(f => f.id === id), noteOf = n => D.notes.find(x => x.n === n);
const U = { דחוף: 0, רגיל: 1, נמוך: 2 }, missing = p => p.state.startsWith('לוח חסר'), noLoc = p => p.state.includes('בלי מיקום'), openN = p => p.notes.map(noteOf).filter(n => n && n.status !== 'סגור');
const ltr = t => String(t ?? '').split(/([A-Za-z0-9][A-Za-z0-9.\-+/]*[A-Za-z0-9])/).map((x, i) => i % 2 ? `<bdi dir="ltr">${esc(x)}</bdi>` : esc(x)).join('');
const nav = () => `<nav>${[['p', 'panel', 'לוחות'], ['f', 'file', 'גיליונות'], ['n', 'note', 'הערות'], ['s', 'gear', 'הגדרות']].map(([k, i, l]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}" ${tab === k ? 'aria-current="page"' : ''}>${ic(i)}<span>${l}</span></button>`).join('')}</nav>`;
const badge = p => missing(p) ? '<span class="bd red">אין גיליון</span>' : p.state.startsWith('גיליון לא ברור') ? '<span class="bd amb">גיליון לא ברור</span>' : '<span class="bd grn">יש גיליון</span>';

function row(p) {
  const n = openN(p), u = n.filter(x => x.urg === 'דחוף').length;
  return `<button class="row" data-p="${p.id}"><span class="nm">${ltr(p.name)}</span><span class="ds">${ltr(p.desc)}</span><span class="lc">${esc(p.bld)}${p.loc && !p.loc.startsWith('לא נמצא') ? ' · ' + ltr(p.loc) : ' · מיקום לא ידוע'}</span><span class="bs">${badge(p)}${u ? `<span class="bd red2">${u} דחוף</span>` : ''}${favs.has(key(p)) ? `<span class="fv">${ic('star')}</span>` : ''}</span></button>`;
}
const flt = p => (!F.bld || p.bld.startsWith(F.bld)) && (!F.st || (F.st === 'miss' ? missing(p) : F.st === 'loc' ? noLoc(p) : F.st === 'urg' ? openN(p).some(n => n.urg === 'דחוף') : favs.has(key(p))));
function results() {
  const { hits, more } = find(IDX, F.q), a = hits.filter(flt), b = more.filter(flt); let h = '';
  if (!F.q && !F.bld && !F.st && recent.length) { const r = recent.map(k => D.panels.find(p => key(p) === k)).filter(Boolean).slice(0, 4); if (r.length) h += `<h2 class="sec">נצפו לאחרונה</h2>${r.map(row).join('')}<h2 class="sec">כל הלוחות</h2>`; }
  h += `<p class="ct" role="status">${a.length === 1 ? 'לוח אחד' : a.length + ' לוחות'}</p>` + a.slice(0, limit).map(row).join('');
  if (a.length > limit) h += `<button class="more" data-more>הצג עוד ${a.length - limit}</button>`;
  if (b.length) h += `<details ${a.length ? '' : 'open'}><summary>מוזכר גם ב-${b.length} לוחות אחרים</summary>${b.slice(0, 80).map(row).join('')}</details>`;
  return a.length || b.length ? h : '<div class="empty">לא נמצא לוח מתאים. נסה רק את המספר, או בטל את הסינון.</div>';
}
const BL = () => [...new Set(D.panels.map(p => p.bld))];
const chips = (name, val, list) => `<div class="chips" role="group">${list.map(([v, l]) => `<button data-chip="${name}" data-v="${esc(v)}" class="${val === v ? 'on' : ''}" aria-pressed="${val === v}">${l}</button>`).join('')}</div>`;
const vPanels = () => `<div class="top"><label class="sb">${ic('search')}<input id="q" type="search" placeholder="מספר או שם לוח, למשל 101" value="${esc(F.q)}" autocomplete="off" enterkeyhint="search"></label>
 <div class="fl"><select id="bld" aria-label="בניין"><option value="">כל הבניינים</option>${BL().map(b => `<option ${F.bld === b ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select>${chips('st', F.st, [['', 'הכל'], ['fav', 'מועדפים'], ['urg', 'הערה דחופה'], ['miss', 'אין גיליון'], ['loc', 'בלי מיקום']])}</div></div><div id="res">${results()}</div>`;

const base = p => p.name.replace(/ \(.*/, '');
// האם הטקסט "מוזן מ" מזכיר את הלוח הזה כשם שלם, גם בצורה "מ-AL-MEP-301"
const mentions = (from, p) => { from = from.replace(/\([^)]*\)/g, ''); const n = base(p); if (n.length < 5) return -1; if (!/^[A-Z][\w.\-]*\d[\w.\-]*$/i.test(n)) return from.startsWith(n) ? 0 : -1; const m = new RegExp('(?<![A-Za-z0-9.]|[A-Za-z0-9]-)' + n.replace(/[.]/g, '\\.') + '(?![A-Za-z0-9]|[.\\-][A-Za-z0-9])').exec(from); return m ? m.index : -1; };
const link = (from, me) => D.panels.filter(p => p !== me).map(p => [mentions(from, p), p]).filter(x => x[0] >= 0).sort((a, b) => a[0] - b[0] || base(b[1]).length - base(a[1]).length)[0]?.[1];
const fact = (l, v, x = '') => v && v !== '-' ? `<div><dt>${l}</dt><dd>${ltr(v)}${x}</dd></div>` : '';
function noteCard(n, back) {
  const ps = back ? D.panels.filter(p => p.notes.includes(n.n)).slice(0, 8) : [];
  return `<article class="note u${U[n.urg] ?? 1}"><header><b>הערה ${n.n}</b><span class="bd ${n.urg === 'דחוף' ? 'red2' : 'gry'}">${esc(n.urg)}</span><span class="bd ${n.status === 'סגור' ? 'grn' : 'gry'}">${esc(n.status)}</span>${n.mark ? `<small>בשרטוט: ${esc(n.mark)}</small>` : ''}</header>
  ${back ? `<small>${esc([n.bld, n.floor].filter(Boolean).join(' · '))}${n.panel ? ' · ' + ltr(n.panel) : ''}</small>` : ''}<p>${ltr(n.text)}</p><p class="ask"><b>מבקשים מהיועץ:</b> ${ltr(n.ask)}</p>${ps.length ? `<div class="chips">${ps.map(p => `<button data-p="${p.id}">${ltr(p.name)}</button>`).join('')}</div>` : ''}</article>`;
}
function docBtns(f, findNo, cls = '') {
  return `<div class="doc ${cls}"><div><b>${ltr(f.title)}</b><small><bdi dir="ltr">${esc(f.code)}</bdi>${f.rev ? ' · מהדורה ' + esc(f.rev) : ''}${f.date ? ' · ' + fmtDate(f.date) : ''}${f.change ? ' · שינוי ' + fmtDate(f.change) : ''}${f.status ? ' · ' + esc(f.status) : ''}</small></div>
  <div class="ac">${f.clean ? `<button class="pri" data-open="${esc(f.id)}" data-find="${esc(findNo)}">פתח</button>` : ''}${f.marked ? `<button data-open="${esc(f.id)}" data-mk="1" data-find="${esc(findNo)}">עם הערות</button>` : ''}</div></div>`;
}
function vPanel(p) {
  const ns = p.notes.map(noteOf).filter(Boolean).sort((a, b) => (a.status === 'סגור') - (b.status === 'סגור') || U[a.urg] - U[b.urg]), src = link(p.from, p);
  const kids = D.panels.filter(x => x !== p && mentions(x.from, p) >= 0);
  const alias = (p.sheet.match(/שם בגיליון: ([^)]+)/) || [])[1], fn = mainNumber(alias || p.name), sch = p.scheme && fileOf(p.scheme);
  return `<div class="ph"><button class="ib" data-back aria-label="חזרה">${ic('back')}</button><div><h1>${ltr(p.name)}</h1><p>${ltr(p.desc)}</p></div><button class="ib ${favs.has(key(p)) ? 'fv' : ''}" data-fav="${p.id}" aria-label="מועדפים" aria-pressed="${favs.has(key(p))}">${ic('star')}</button></div>
  <div class="bs">${badge(p)}${noLoc(p) ? '<span class="bd amb">בלי מיקום בתוכנית</span>' : ''}</div>
  <section><h2>הגיליון של הלוח</h2>${p.files.length ? p.files.map(id => docBtns(fileOf(id), fn)).join('') : `<div class="empty sm">${p.sheet && !/^לא נמצא$/.test(p.sheet) ? ltr(p.sheet) : 'לא נמצא גיליון ללוח הזה. בלי גיליון אי אפשר לבנות אותו.'}</div>`}${alias ? `<small>השם בגיליון: ${ltr(alias)}</small>` : ''}
  ${sch ? `<h2>הסכמה הראשית</h2>${docBtns(sch, mainNumber(p.name))}<small>משבצת ${ltr(p.cell)}</small>` : ''}</section>
  <section><h2>פרטים</h2><dl>${fact('נמצא ב', p.loc)}${fact('מוזן מ', p.from, src ? ` <button class="lnk" data-p="${src.id}">עבור ללוח המזין</button>` : '')}${fact('הלוח המזין נמצא ב', p.fromLoc)}${fact('מפסק ביציאה מהמזין', p.brk)}${fact('מפסק ראשי בלוח', p.main)}${fact('כבל', p.cable)}${fact('סוג הזנה', p.kind)}${fact('מזין את', p.feeds)}${fact('בניין', p.bld)}${fact('תוכנית הקומה', p.plan, p.plan && !p.plan.startsWith('לא') ? ` <button class="lnk" data-copy="${esc(p.plan.split(',')[0].trim())}">העתק שם תוכנית</button>` : '')}${fact('הערה', p.note)}</dl></section>
  ${kids.length ? `<section><h2>לוחות שמוזנים ממנו (${kids.length})</h2>${kids.map(row).join('')}</section>` : ''}
  <section><h2>הערות ליועץ (${ns.length})</h2>${ns.map(n => noteCard(n)).join('') || '<div class="empty sm">אין הערות ללוח הזה.</div>'}</section>`;
}
const fRes = () => { const L = D.files.filter(f => !F.fq || textMatch([f.code, f.title, f.panels, f.sheet, f.bld, f.floor, f.folder, f.date, fmtDate(f.date)].join(' '), F.fq)); let g = ''; return `<p class="ct">${L.length} קבצים</p>` + L.map(f => (f.folder !== g ? `<h2 class="sec">${esc((g = f.folder).replace(/0\d /g, ''))}</h2>` : '') + docBtns(f, /^\d[\d.]*$/.test(F.fq.trim()) ? F.fq.trim() : '', 'box')).join(''); };
const vFiles = () => `<div class="top"><label class="sb">${ic('search')}<input id="fq" type="search" placeholder="שם גיליון, לוח, קומה או תאריך" value="${esc(F.fq)}" autocomplete="off"></label></div><div id="res">${fRes()}</div>`;
const nRes = () => { const L = D.notes.filter(n => (!F.nu || n.urg === F.nu) && (!F.ns || n.status === F.ns) && (!F.nq || (/^\d+$/.test(F.nq.trim()) && n.n === +F.nq) || textMatch([n.panel, n.text, n.ask, n.bld, n.floor, n.files].join(' '), F.nq))).sort((a, b) => U[a.urg] - U[b.urg] || a.n - b.n); return `<p class="ct">${L.length} הערות</p>` + L.slice(0, limit).map(n => noteCard(n, 1)).join('') + (L.length > limit ? `<button class="more" data-more>הצג עוד ${L.length - limit}</button>` : ''); };
const vNotes = () => { const sts = [...new Set(D.notes.map(n => n.status))]; return `<div class="top"><label class="sb">${ic('search')}<input id="nq" type="search" placeholder="מספר הערה, לוח או מילה" value="${esc(F.nq)}" autocomplete="off"></label><div class="fl">${chips('nu', F.nu, [['', 'הכל'], ['דחוף', 'דחוף'], ['רגיל', 'רגיל'], ['נמוך', 'נמוך']])}<select id="ns" aria-label="סטטוס"><option value="">כל הסטטוסים</option>${sts.map(s => `<option ${F.ns === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></div></div><div id="res">${nRes()}</div>`; };

const welcome = () => `<div class="hero"><h1>לוחות חשמל</h1><p>חיפוש לוח לפי מספר, הגיליון שלו, מאיפה הוא מוזן והערות ליועץ.</p>${cloud.config().url ? loginForm() : `<p>עובד? פתח את קישור ההזמנה שקיבלת מהמנהל.</p>`}<div class="card"><h2>מנהל: טעינה מהמחשב</h2><p>בחר את התיקייה "חשמל - מסודר". הקבצים נשמרים בדפדפן שלך, ועולים לענן רק אחרי שמתחברים ומפרסמים.</p>${folderBtn()}<p id="prog" role="status"></p></div><button class="lnk" data-tab="s">הגדרות חיבור לענן</button></div>`;
const folderBtn = () => `<button class="pri" data-folder>${ic('folder')} בחר תיקייה</button><input id="dir" type="file" webkitdirectory hidden>`;
const loginForm = () => `<form class="card" id="login"><h2>כניסה</h2><label>אימייל<input name="e" type="email" autocomplete="username" required dir="ltr"></label><label>סיסמה<input name="p" type="password" autocomplete="current-password" required dir="ltr"></label><button class="pri">כניסה</button><p class="err" role="alert"></p></form>`;
function vSettings() {
  const c = cloud.config(), s = cloud.st, on = !!s.user, m = D?.meta;
  return `<h1>הגדרות</h1><div class="card"><h2>הנתונים</h2><p>${m ? `${m.panels} לוחות, ${m.files} קבצים, ${m.notes} הערות. עודכן ${new Date(m.at).toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' })}` : 'עוד לא נטענו נתונים.'}</p>${!on || cloud.isEditor() ? `<p>אחרי שינוי באקסל או בקבצים, טען שוב את התיקייה "חשמל - מסודר".</p>${folderBtn()}` : ''}${D ? '<button data-all>הורד הכל לעבודה בלי אינטרנט</button>' : ''}<p id="prog" role="status"></p></div>
  <div class="card"><h2>ענן ושיתוף</h2><p id="cst">${esc(s.msg)}${on ? ` · ${esc(s.user.email)} (${s.role === 'editor' ? 'עורך' : s.role === 'viewer' ? 'צופה' : 'ללא הרשאה'})` : ''}</p>${on ? `<div class="ac">${cloud.isEditor() ? `<button class="pri" data-pub ${D ? '' : 'disabled'}>פרסם לעובדים</button><button data-inv>העתק קישור הזמנה</button>` : ''}<button data-pull>בדוק עדכונים</button><button data-out>התנתק</button></div>` : ''}
  ${on ? '' : `<details ${c.url ? '' : 'open'}><summary>חיבור ל-Supabase (מנהל, פעם אחת)</summary><form id="cfg"><label>כתובת הפרויקט (Project URL)<input name="u" dir="ltr" value="${esc(c.url || '')}" placeholder="https://xxxx.supabase.co" required></label><label>מפתח ציבורי (anon או publishable)<input name="k" dir="ltr" value="${esc(c.key || '')}" required></label><button>שמור</button></form></details>`}</div>${!on && c.url ? loginForm() : ''}
  ${cloud.isAdmin() ? '<div class="card"><h2>עובדים</h2><div id="team">טוען…</div></div>' : ''}<p class="ct">גרסה ${VERSION}</p>`;
}
async function drawTeam(msg = '') {
  const e = $('#team'); if (!e) return; let L; try { L = await cloud.team.list(); } catch (x) { e.innerHTML = `<p class="err">${esc(x.message)}</p><p>יש להריץ פעם אחת את supabase.sql ב-SQL Editor.</p>`; return; }
  e.innerHTML = `<form id="tadd"><label>אימייל<input name="e" type="email" dir="ltr" required></label><label>סיסמה ראשונית (8 תווים לפחות)<input name="p" dir="ltr" minlength="8" required autocomplete="off"></label><label>הרשאה<select name="r"><option value="viewer">צופה</option><option value="editor">עורך, יכול לפרסם</option></select></label><button class="pri">הוסף עובד</button></form><p role="status">${esc(msg)}</p>` +
    L.map(m => `<div class="tm"><bdi dir="ltr">${esc(m.email)}</bdi><span class="bd gry">${m.role === 'editor' ? 'עורך' : 'צופה'}</span>${m.user_id === cloud.st.user.id ? '' : `<button data-tpw="${esc(m.user_id)}" data-e="${esc(m.email)}" data-r="${esc(m.role)}">סיסמה חדשה</button><button data-tdel="${esc(m.user_id)}" data-e="${esc(m.email)}">הסר</button>`}</div>`).join('');
}
function render(keep) {
  const y = scrollY, v = tab === 's' ? vSettings() : !D ? welcome() : cur ? vPanel(cur) : tab === 'p' ? vPanels() : tab === 'f' ? vFiles() : vNotes();
  $('#app').innerHTML = `<main>${v}</main>${nav()}`; if (keep) scrollTo(0, y); if (tab === 's' && cloud.isAdmin()) drawTeam();
}
const go = (s, replace) => { history[replace ? 'replaceState' : 'pushState']({ ...s }, ''); apply(s); };
const pos = {}; const sk = () => cur ? 'p' + cur.id : tab;
function apply(s) {
  pos[sk()] = scrollY; if (viewer.isOpen() && !s.v) viewer.close(); const t = tab, c = cur; tab = s.t || 'p'; cur = s.p && D ? D.panels.find(p => p.id === s.p) || null : null;
  if (s.v) return; if (t !== tab || c !== cur || !$('#app main')) { if (t !== tab) limit = 60; render(); scrollTo(0, pos[sk()] || 0); }
}
addEventListener('popstate', e => apply(e.state || { t: 'p' }));

async function setData(d) { D = d; IDX = d.panels.map(index); if (cur) cur = d.panels.find(p => key(p) === key(cur)) || null; }
async function doImport(entries) {
  const say = t => { const e = $('#prog'); if (e) e.textContent = t; };
  try { say('סורק את התיקייה'); const d = await imp.build(await entries, say); await db.put('kv', 'data', d); await setData(d); navigator.storage?.persist?.(); toast(`נטענו ${d.meta.panels} לוחות ו-${d.meta.files} קבצים`); if (tab === 's') render(true); else go({ t: 'p' }, true), render(); }
  catch (e) { say(e.message || String(e)); }
}
async function pickFolder() {
  if (!imp.hasPicker()) { $('#dir').click(); return; }
  let h = await db.get('kv', 'dir').catch(() => null);
  try {
    if (h && confirm(`לטעון שוב מהתיקייה "${h.name}"?\nביטול: בחירת תיקייה אחרת.`)) { if (await h.requestPermission({ mode: 'read' }) !== 'granted') return; }
    else { h = await showDirectoryPicker({ id: 'panels', mode: 'read' }); await db.put('kv', 'dir', h); }
    await doImport(imp.fromHandle(h));
  } catch (e) { if (e.name !== 'AbortError') toast(e.message); }
}
document.addEventListener('input', e => {
  const t = e.target; if (t.id === 'q') { F.q = t.value; limit = 60; $('#res').innerHTML = results(); } else if (t.id === 'fq') { F.fq = t.value; $('#res').innerHTML = fRes(); } else if (t.id === 'nq') { F.nq = t.value; limit = 60; $('#res').innerHTML = nRes(); }
});
document.addEventListener('change', e => { const t = e.target; if (t.id === 'bld') { F.bld = t.value; $('#res').innerHTML = results(); } else if (t.id === 'ns') { F.ns = t.value; $('#res').innerHTML = nRes(); } else if (t.id === 'dir' && t.files.length) doImport(imp.fromInput(t.files)); });
document.addEventListener('submit', async e => {
  const f = e.target, v = n => f.elements[n].value; e.preventDefault(); const b = $('button', f); b.disabled = true;
  try {
    if (f.id === 'login') { await cloud.login(v('e'), v('p')); render(); } else if (f.id === 'cfg') { cloud.setConfig(v('u'), v('k')); toast('נשמר'); render(true); }
    else if (f.id === 'tadd') { await cloud.team.save(null, v('e'), v('p'), v('r')); await drawTeam('העובד נוסף. שלח לו את קישור ההזמנה, האימייל והסיסמה.'); }
  } catch (x) { const er = $('.err', f); if (er) er.textContent = x.message; else toast(x.message, 6000); } finally { b.disabled = false; }
});
document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b || b.closest('#viewer')) return; const d = b.dataset;
  if (d.tab) go({ t: d.tab }); else if ('back' in d) history.length > 1 && history.state?.p ? history.back() : go({ t: 'p' }, true);
  else if (d.p) { const p = D.panels.find(x => x.id === +d.p); recent = [key(p), ...recent.filter(k => k !== key(p))].slice(0, 12); LSet('rec', recent); go({ t: tab, p: p.id }); scrollTo(0, 0); }
  else if (d.open) { const f = fileOf(d.open); history.pushState({ t: tab, p: cur?.id, v: 1 }, ''); viewer.open(f, { marked: !!d.mk, find: d.find || '' }); }
  else if (d.chip) { F[d.chip] = d.v; limit = 60; render(true); } else if ('more' in d) { limit += 100; $('#res').innerHTML = tab === 'n' ? nRes() : results(); }
  else if (d.fav) { const k = key(cur); favs.has(k) ? favs.delete(k) : favs.add(k); LSet('fav', [...favs]); render(true); } else if (d.copy) copy(d.copy);
  else if ('folder' in d) pickFolder(); else if ('inv' in d) copy(cloud.inviteLink());
  else if ('pub' in d) { if (confirm('לפרסם לענן את הנתונים והקבצים שבמכשיר הזה? כל העובדים המורשים יראו אותם, כולל ההערות ליועץ.')) { b.disabled = true; try { await cloud.publish(D); toast('פורסם'); } catch (x) { toast(x.message, 6000); } render(true); } }
  else if ('pull' in d) { await cloud.pull(); } else if ('out' in d) { const w = confirm('למחוק גם את הלוחות והקבצים מהמכשיר הזה?\nאישור: התנתקות ומחיקה. ביטול: התנתקות בלבד.'); await cloud.logout(w); render(true); }
  else if ('all' in d) { const ks = [...new Set(D.files.flatMap(f => [f.clean, f.marked]).filter(Boolean))], P = $('#prog'); let n = 0, bad = 0; b.disabled = true; for (const k of ks) { try { await cloud.fetchFile(k); n++; } catch { bad++; } P.textContent = `${n} מתוך ${ks.length} קבצים במכשיר`; } if (bad) P.textContent += `. ${bad} לא ירדו.`; b.disabled = false; }
  else if (d.tpw) { const p = prompt('סיסמה חדשה ל-' + d.e + ' (8 תווים לפחות):'); if (p) { if (p.length < 8) return toast('הסיסמה קצרה מדי'); try { await cloud.team.save(d.tpw, d.e, p, d.r); await drawTeam('הסיסמה עודכנה'); } catch (x) { toast(x.message, 6000); } } }
  else if (d.tdel) { if (confirm(`להסיר את ${d.e}? הוא לא יוכל להתחבר יותר.`)) try { await cloud.team.remove(d.tdel); await drawTeam('העובד הוסר'); } catch (x) { toast(x.message, 6000); } }
});
cloud.listen(async w => { if (w === 'data') { await setData(await db.get('kv', 'data')); render(true); toast('הנתונים עודכנו'); } else { const c = $('#cst'); if (c) c.textContent = cloud.st.msg; } });
(async () => {
  const inv = cloud.takeInvite(); history.replaceState({ t: 'p' }, ''); const d = await db.get('kv', 'data').catch(() => null); if (d) await setData(d); render(); if (inv) toast('החיבור הוגדר. עכשיו נכנסים עם האימייל והסיסמה.');
  await cloud.start(); if (!D || tab === 's') render(true);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && cloud.st.role) cloud.pull(); });
  if ('serviceWorker' in navigator && isSecureContext) { const had = !!navigator.serviceWorker.controller; navigator.serviceWorker.register('sw.js'); navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) toast('גרסה חדשה מוכנה. סגור ופתח את האפליקציה.', 8000); }); }
})();
