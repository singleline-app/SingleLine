import { layer } from './nav.js';
export const $ = (s, r = document) => r.querySelector(s);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const fmtDate = d => { const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(d || ''); return m ? `${m[3]}.${m[2]}.${m[1]}` : ''; };
let tt;
export function toast(t, ms = 3200) {
  const e = $('#toast'); e.textContent = t; e.classList.add('on');
  clearTimeout(tt); tt = setTimeout(() => e.classList.remove('on'), ms);
}
export async function copy(t) {
  try { await navigator.clipboard.writeText(t); toast('הועתק'); } catch { prompt('העתק:', t); }
}
export const ltr = t => String(t ?? '').split(/([A-Za-z0-9][A-Za-z0-9.\-+/]*[A-Za-z0-9])/).map((x, i) => i % 2 ? `<bdi dir="ltr">${esc(x)}</bdi>` : esc(x)).join('');
export const when = t => new Date(t).toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' });
export const safeName = t => String(t).replace(/[\\/:*?"<>|\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90);
export function saveFile(f) { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); }
// הודעה עם כפתור פעולה, למשל "בטל"
export function snack(t, act, fn, ms = 7000) { toast('', ms); const e = $('#toast'); e.textContent = t; const b = document.createElement('button'); b.textContent = act; b.onclick = () => { e.classList.remove('on'); fn(); }; e.append(b); }

// חלון עם תוכן חופשי. מחזיר את הערך שאיתו נסגר
export function dialog(title, body, { wide, foot = '', init } = {}) {
  return new Promise(res => {
    const d = document.createElement('dialog'); d.className = wide ? 'wide' : ''; d.innerHTML = `<header><h2>${esc(title)}</h2><button type="button" class="ib" data-x aria-label="סגירה">${ic('x')}</button></header><div class="dbody">${body}</div>${foot ? `<footer>${foot}</footer>` : ''}`;
    let val = null; const close = v => { val = v; d.close(); }, off = layer(() => d.close()); d.onclose = () => { d.remove(); off(); res(val); };
    d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-x]')) close(null); const v = e.target.closest('[data-v]'); if (v) close(v.dataset.v); });
    document.body.append(d); init?.(d, close); d.showModal();
  });
}
// טופס: [שם, תווית, {type, opts, list, hint, ph, req, dir}]
export const field = ([n, l, o = {}], v) => { const id = 'f_' + n, x = `id="${id}" name="${n}" ${o.req ? 'required' : ''} ${o.dir ? `dir="${o.dir}"` : 'dir="auto"'} ${o.ph ? `placeholder="${esc(o.ph)}"` : ''} ${o.min ? `minlength="${o.min}"` : ''}`; return `<div class="fld ${o.half ? 'half' : ''}"><label for="${id}">${l}</label>${o.opts ? `<select ${x}>${o.opts.map(z => { const [a, b] = Array.isArray(z) ? z : [z, z]; return `<option value="${esc(a)}" ${String(v ?? '') === String(a) ? 'selected' : ''}>${esc(b)}</option>`; }).join('')}</select>` : o.type === 'area' ? `<textarea ${x} rows="${o.rows || 3}">${esc(v)}</textarea>` : `<input ${x} type="${o.type || 'text'}" value="${esc(v)}" autocomplete="${o.ac || 'off'}" ${o.list ? `list="${id}_l"` : ''}>${o.list ? `<datalist id="${id}_l">${o.list.map(z => `<option value="${esc(z)}">`).join('')}</datalist>` : ''}`}${o.hint ? `<small>${o.hint}</small>` : ''}</div>`; };
export function form(title, fields, vals = {}, { ok = 'שמור', extra = '', wide, init, check } = {}) {
  return dialog(title, `<form class="grid">${fields.map(f => field(f, vals[f[0]])).join('')}${extra}<p class="err" role="alert"></p><div class="dact"><button class="pri">${ok}</button><button type="button" data-x>ביטול</button></div></form>`, {
    wide, init: (d, close) => { const f = $('form', d); f.onsubmit = async e => { e.preventDefault(); const o = Object.fromEntries([...new FormData(f)].map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v])), b = $('.pri', f); b.disabled = true; try { if (check) await check(o, f); close(o); } catch (x) { $('.err', f).textContent = x.message; } b.disabled = false; }; init?.(d, close); }
  });
}
export const ask = (t, yes = 'אישור', cls = 'pri', body = '') => dialog(t, body || '', { foot: `<button class="${cls}" data-v="1">${yes}</button><button data-x>ביטול</button>` }).then(v => v === '1');
export const menu = (title, L) => dialog(title, `<div class="menu">${L.filter(Boolean).map(([v, i, t, sub, c]) => `<button data-v="${v}" class="${c || ''}">${ic(i)}<span><b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</span></button>`).join('')}</div>`);
const P = {
  poly: '<path d="M4 18 9 8l7 7 4-10"/><circle cx="4" cy="18" r="1.6"/><circle cx="9" cy="8" r="1.6"/><circle cx="16" cy="15" r="1.6"/><circle cx="20" cy="5" r="1.6"/>', turn: '<path d="M20 12a8 8 0 1 1-2.4-5.7L21 9"/><path d="M21 3v6h-6"/>', turnl: '<path d="M4 12a8 8 0 1 0 2.4-5.7L3 9"/><path d="M3 3v6h6"/>', full: '<path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/>', unfull: '<path d="M20 10h-6V4M14 10l7-7M4 14h6v6M10 14l-7 7"/>', group: '<rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="13" width="8" height="8" rx="1"/><path d="M15 7h4v4M9 17H5v-4"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  panel: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="m13 7-4 6h6l-4 5"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>',
  note: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 8h8M8 12h5"/>',
  gear: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
  back: '<path d="M5 12h14M12 5l7 7-7 7"/>', x: '<path d="M18 6 6 18M6 6l12 12"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
  up: '<path d="m18 15-6-6-6 6"/>', down: '<path d="m6 9 6 6 6-6"/>',
  fit: '<path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/>',
  share: '<path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M16 6l-4-4-4 4M12 2v13"/>',
  star: '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8-6.2-3.2L5.8 21 7 14.2 2 9.3l6.9-1z"/>',
  folder: '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>',
};
Object.assign(P, {
  edit: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>', trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15M10 11v6M14 11v6"/>', copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>', chat: '<path d="M21 11.5a8.4 8.4 0 0 1-12.3 7.4L3 21l2.1-5.6A8.4 8.4 0 1 1 21 11.5z"/>', dl: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>', up2: '<path d="M12 21V9M7 13l5-5 5 5M4 3h16"/>', users: '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M16 4a4 4 0 0 1 0 8M22 21a7 7 0 0 0-5-6.7"/>',
  mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4"/>', list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>', table: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M10 4v16"/>', floors: '<path d="M3 21h18M5 21V5l7-3 7 3v16M9 9h6M9 13h6M9 17h6"/>', filter: '<path d="M3 5h18l-7 8v6l-4 2v-8z"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>', redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>', more: '<circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/>', eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', eyeoff: '<path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3 3.6M6.5 6.6A17 17 0 0 0 2 12s4 7 10 7a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  hand: '<path d="M8 13V5a1.5 1.5 0 0 1 3 0v6M11 11V3.5a1.5 1.5 0 0 1 3 0V11M14 11V5a1.5 1.5 0 0 1 3 0v8M17 9a1.5 1.5 0 0 1 3 0v6a7 7 0 0 1-7 7h-1a7 7 0 0 1-5.6-2.8L3 14a1.6 1.6 0 0 1 2.4-2L8 14"/>', arrow: '<path d="M5 19 19 5M9 5h10v10"/>', line: '<path d="M5 19 19 5"/>', rect: '<rect x="4" y="6" width="16" height="12"/>', ellipse: '<ellipse cx="12" cy="12" rx="9" ry="6"/>', pen: '<path d="M3 17c3-8 6-8 7-3s4 4 5-1 3-6 6-5"/>', hl: '<path d="m9 11 6 6M4 20h6l10-10-6-6L4 14z"/>', text: '<path d="M5 6V4h14v2M12 4v16M9 20h6"/>', check: '<path d="m4 12 6 6L20 6"/>', cross: '<path d="M18 6 6 18M6 6l12 12"/>', cloud: '<path d="M7 18a4 4 0 0 1-1-7.9 5 5 0 0 1 9.6-1.6A4.5 4.5 0 1 1 17 18z"/>', erase: '<path d="M20 20H9l-6-6L14 3l7 7-9 9"/>', layers: '<path d="m12 2 10 5-10 5L2 7zM2 12l10 5 10-5M2 17l10 5 10-5"/>', print: '<path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 14h12v8H6z"/>', lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>', sq: '<rect x="3" y="3" width="18" height="18" rx="4"/>'
});
export const ic = n => `<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || ''}</svg>`;
