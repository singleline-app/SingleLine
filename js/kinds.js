// סוג ההזנה של הלוח והצבע שלו. הרשימה ניתנת לעריכה בהגדרות, והסדר קובע: הסוג הראשון שמתאים הוא הצבע.
// k ריק: כל מה שלא רשום או לא מתאים לאף סוג. c: צבע השלט, b: צבע המסגרת (ריק = בלי)
import { $, esc, ic, dialog, ltr } from './util.js';
import * as S from './store.js';
export const DEF = [{ k: 'חירום', c: '#b3201a', b: '' }, { k: 'חיוני', c: '#cc5f00', b: '' }, { k: 'בלתי חיוני', c: '#1d4f86', b: '' }, { k: '', c: '#1d4f86', b: '#ffd21f' }];
export const list = () => S.conf.v?.kinds || DEF;
const NEG = /(?:לא|ב\.)\s*חיוני/g, neat = t => String(t ?? '').replace(NEG, 'בלתי חיוני').replace(/\s+/g, ' ');
export function kindOf(p) {
  const t = neat(p.kind), R = list(), hit = k => t.replace(k.startsWith('בלתי') ? /$^/ : /בלתי \S+/g, ' ').includes(k); return R.find(r => r.k && hit(neat(r.k))) || R.find(r => !r.k) || DEF[3];
}
const HEX = c => /^#[0-9a-f]{6}$/i.test(c) ? c : '#1d4f86', ink = c => { const [r, g, b] = [1, 3, 5].map(i => { const v = parseInt(c.slice(i, i + 2), 16) / 255; return v <= .04 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b > .3 ? '#17232d' : '#fff'; };
export const css = r => { const c = HEX(r.c); return `--pb:${c};--pt:${ink(c)}${r.b ? `;--pr:${HEX(r.b)}` : ''}`; };
export const name = r => r.k || 'לא רשום';
export const legend = () => `<div class="chips wrap">${list().map(r => `<span class="plate ${r.b ? 'rim' : ''}" style="${css(r)}">${esc(name(r))}</span>`).join('')}</div>`;
const row = r => `<div class="kr" data-k0="${r.k ? '' : 1}"><span class="plate ${r.b ? 'rim' : ''}" style="${css(r)}">${ltr('DPB-1')}</span>${r.k ? `<input name="k" value="${esc(r.k)}" aria-label="סוג ההזנה, כמו שהוא כתוב באקסל" placeholder="סוג ההזנה">` : '<b>לא רשום, וכל השאר</b>'}<label>צבע<input type="color" name="c" value="${HEX(r.c)}"></label><label><input type="checkbox" name="on" ${r.b ? 'checked' : ''}>מסגרת<input type="color" name="b" value="${HEX(r.b || '#ffd21f')}"></label><span class="sp"></span>${r.k ? `<button type="button" class="ib" data-m="up" aria-label="למעלה">${ic('up')}</button><button type="button" class="ib" data-m="down" aria-label="למטה">${ic('down')}</button><button type="button" class="ib dng" data-m="del" aria-label="מחיקה">${ic('trash')}</button>` : ''}</div>`;
export const edit = () => dialog('צבעי ההזנה', `<p class="hint">השם צריך להופיע בעמודה "סוג הזנה". לוח שמתאים לכמה סוגים מקבל את הצבע של העליון ברשימה.</p><div class="krs"></div><button type="button" class="lnk" data-m="add">הוסף סוג</button> <button type="button" class="lnk" data-m="def">חזור לברירת המחדל</button>`, {
  wide: 1, foot: '<button class="pri" data-m="ok">שמור</button><button data-x>ביטול</button>', init(d, close) {
    const box = $('.krs', d), draw = R => { box.innerHTML = R.map(row).join(''); }, one = e => ({ k: e.dataset.k0 ? '' : $('[name=k]', e).value.trim(), c: $('[name=c]', e).value, b: $('[name=on]', e).checked ? $('[name=b]', e).value : '' }), read = () => [...box.children].map(one); draw(list());
    d.addEventListener('input', e => { const r = e.target.closest('.kr'); if (!r || e.target.name === 'k') return; if (e.target.name === 'b') $('[name=on]', r).checked = true; const o = one(r), p = $('.plate', r); p.style.cssText = css(o); p.classList.toggle('rim', !!o.b); });
    d.addEventListener('click', e => {
      const m = e.target.closest('[data-m]')?.dataset.m, r = e.target.closest('.kr'); if (!m) return;
      if (m === 'up' && r.previousElementSibling) r.previousElementSibling.before(r); else if (m === 'down' && r.nextElementSibling?.dataset.k0 === '') r.nextElementSibling.after(r); else if (m === 'del') r.remove(); else if (m === 'def') draw(DEF);
      else if (m === 'add') { box.lastElementChild.insertAdjacentHTML('beforebegin', row({ k: ' ', c: '#5b3a8c', b: '' })); const i = box.lastElementChild.previousElementSibling.querySelector('[name=k]'); i.value = ''; i.focus(); }
      else if (m === 'ok') close(read().filter((o, i, A) => o.k || i === A.length - 1));
    });
  }
});
