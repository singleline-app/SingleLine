// ייצוא לאקסל ול-PDF, ושליחה במייל, ב-Outlook, בוואטסאפ או בשיתוף
import { dialog, esc, ic, $, saveFile, safeName, toast, fmtDate } from './util.js';
import { writeXlsx } from './xlsx.js';
import { COLS } from './importer.js';
let lib; export const pdfLib = () => window.PDFLib ? Promise.resolve(window.PDFLib) : (lib ||= new Promise((ok, no) => { const e = document.createElement('script'); e.src = 'lib/pdf-lib.min.js'; e.onload = () => ok(window.PDFLib); e.onerror = () => { lib = null; no(new Error('ספריית ה-PDF לא נטענה')); }; document.head.append(e); }));
const XL = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const stamp = () => new Date().toLocaleDateString('he-IL', { day: '2-digit', month: '2-digit', year: '2-digit' }).replace(/\//g, '.');
const val = (p, k) => Array.isArray(p[k]) ? p[k].join(', ') : p[k] ?? '';
export const PDF_COLS = ['bld', 'name', 'desc', 'loc', 'from', 'brk', 'cable', 'sheet', 'state'];
const SHORT = { feeds: 'מזין את', loc: 'מיקום', from: 'מוזן מ', fromLoc: 'מיקום המזין', other: 'מזין במקום אחר', brk: 'מפסק ביציאה', main: 'מפסק ראשי', plan: 'תוכנית קומה', cell: 'משבצת', notes: 'הערות ליועץ', state: 'מצב' };
export async function panelsXlsx(P, keys, title) {
  const C = COLS.filter(c => keys.includes(c[0])), ex = [...new Set(P.flatMap(p => Object.keys(p.extra || {})))];
  const b = await writeXlsx([{ name: 'איתור לוחות', cols: [...C.map(c => ({ t: c[1], w: c[2] })), ...ex.map(t => ({ t, w: 18 }))], rows: P.map(p => [...C.map(c => val(p, c[0])), ...ex.map(t => p.extra?.[t] || '')]) }]);
  return new File([b], safeName(`${title} ${stamp()}`) + '.xlsx', { type: XL });
}
export async function tableXlsx(name, cols, rows, title) { return new File([await writeXlsx([{ name, cols, rows }])], safeName(`${title} ${stamp()}`) + '.xlsx', { type: XL }); }
// טבלה ל-PDF: מציירים על קנבס כדי שהעברית תמיד תצא נכון
const iso = t => String(t).replace(/[A-Za-z0-9][A-Za-z0-9.\-+/]*[A-Za-z0-9]/g, m => '\u2066' + m + '\u2069');
function wrap(g, t, w) { const out = []; for (const para of String(t).split('\n')) { let l = ''; for (let wd of para.split(/\s+/)) { while (g.measureText(wd).width > w && wd.length > 4) { let n = wd.length - 1; while (n > 2 && g.measureText(wd.slice(0, n)).width > w) n--; if (l) { out.push(l); l = ''; } out.push(wd.slice(0, n)); wd = wd.slice(n); } const nl = l ? l + ' ' + wd : wd; if (g.measureText(nl).width > w && l) { out.push(l); l = wd; } else l = nl; } out.push(l); } return out; }
export async function tablePdf(title, cols, rows) {
  const { PDFDocument } = await pdfLib(), doc = await PDFDocument.create(), W = 2339, H = 1654, M = 70, fs = cols.length > 11 ? 20 : 25, lh = fs * 1.32, pad = 10, f = `${fs}px Arial, "Segoe UI", sans-serif`;
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = W; c.height = H; const sum = cols.reduce((a, x) => a + x.w, 0), cw = cols.map(x => x.w / sum * (W - 2 * M)); let y = 0, n = 0; const pages = [];
  const cell = (L, x, w, y0, bold) => { g.font = bold ? 'bold ' + f : f; g.textAlign = 'right'; g.direction = 'rtl'; L.forEach((t, i) => g.fillText(iso(t), x - pad, y0 + pad + lh * (i + .78))); };
  const row = (vals, head, alt) => {
    g.font = head ? 'bold ' + f : f; const L = vals.map((v, i) => wrap(g, v, cw[i] - 2 * pad)), h = Math.max(...L.map(l => l.length)) * lh + 2 * pad; if (!head && y + h > H - 90) { flush(); begin(); }
    g.fillStyle = head ? '#1b3455' : alt ? '#f4f6fa' : '#fff'; g.fillRect(M, y, W - 2 * M, h); g.strokeStyle = '#c9d2df'; g.lineWidth = 1.5; let x = W - M; L.forEach((l, i) => { g.strokeRect(x - cw[i], y, cw[i], h); g.fillStyle = head ? '#fff' : '#16202e'; cell(l, x, cw[i], y, head || i === cols.findIndex(z => z.b)); x -= cw[i]; }); y += h;
  };
  const begin = () => { g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.fillStyle = '#16202e'; g.direction = 'rtl'; g.textAlign = 'right'; g.font = 'bold 38px Arial, sans-serif'; g.fillText(title, W - M, 80); g.textAlign = 'left'; g.font = '24px Arial, sans-serif'; g.fillStyle = '#56637a'; g.fillText(`${rows.length} שורות · ${stamp()}`, M, 78); y = 110; row(cols.map(x => x.t), true); };
  const flush = () => { n++; g.direction = 'rtl'; g.textAlign = 'center'; g.font = '22px Arial, sans-serif'; g.fillStyle = '#56637a'; g.fillText('עמוד ' + n, W / 2, H - 30); pages.push(c.toDataURL('image/jpeg', .9)); };
  begin(); rows.forEach((r, i) => row(r.map(v => String(v ?? '')), false, i % 2)); flush();
  for (const p of pages) { const im = await doc.embedJpg(p); doc.addPage([841.89, 595.28]).drawImage(im, { x: 0, y: 0, width: 841.89, height: 595.28 }); }
  doc.setTitle(title); return new File([await doc.save()], safeName(`${title} ${stamp()}`) + '.pdf', { type: 'application/pdf' });
}
export const panelsPdf = (P, keys, title) => { const C = COLS.filter(c => keys.includes(c[0])); return tablePdf(title, C.map(c => ({ t: SHORT[c[0]] || c[1], w: c[2], b: c[0] === 'name' })), P.map(p => C.map(c => val(p, c[0])))); };
export const panelsText = P => P.map(p => [p.name, p.desc, p.bld, p.loc && !p.loc.startsWith('לא נמצא') ? 'נמצא ב: ' + p.loc : ''].filter(Boolean).join(' · ')).join('\n');

const can = files => { try { return !!navigator.canShare?.({ files }); } catch { return false; } };
const WIN = /Windows/i.test(navigator.userAgent);
const b64 = async f => { const u = new Uint8Array(await f.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s).replace(/.{76}/g, '$&\r\n'); };
const u8 = t => btoa(String.fromCharCode(...new TextEncoder().encode(t))), hd = t => `=?UTF-8?B?${u8(t)}?=`;
// טיוטת מייל עם הקבצים בפנים. Outlook הקלאסי פותח אותה כהודעה חדשה מוכנה לשליחה
async function eml(files, to, subj, body) {
  const B = 'b' + Date.now().toString(36), P = [`X-Unsent: 1`, `To: ${to}`, `Subject: ${hd(subj)}`, 'MIME-Version: 1.0', `Content-Type: multipart/mixed; boundary="${B}"`, '', `--${B}`, 'Content-Type: text/html; charset=utf-8', 'Content-Transfer-Encoding: base64', '', u8(`<div dir="rtl" style="font-family:Arial">${esc(body).replace(/\n/g, '<br>')}</div>`).replace(/.{76}/g, '$&\r\n')];
  for (const f of files) P.push(`--${B}`, `Content-Type: ${f.type || 'application/octet-stream'}`, 'Content-Transfer-Encoding: base64', `Content-Disposition: attachment; filename*=UTF-8''${encodeURIComponent(f.name)}`, '', await b64(f)); P.push(`--${B}--`, '');
  return new File([P.join('\r\n')], safeName(subj || 'הודעה') + '.eml', { type: 'message/rfc822' });
}
const cp = async t => { try { await navigator.clipboard.writeText(t); return true; } catch { return false; } };
export function send(files, { subject = '', text = '' } = {}) {
  const ok = can(files), kb = f => f.size > 1e6 ? (f.size / 1e6).toFixed(1) + 'MB' : Math.max(1, Math.round(f.size / 1024)) + 'KB', B = (a, i, t, s, c = '') => `<button type="button" data-s="${a}" class="${c}">${ic(i)}<span><b>${t}</b><small>${s}</small></span></button>`;
  return dialog('שליחה', `<ul class="flist">${files.map(f => `<li>${ic('file')}<bdi>${esc(f.name)}</bdi><small>${kb(f)}</small></li>`).join('')}</ul><div class="fld"><label for="sTo">אל (לא חובה)</label><input id="sTo" type="email" multiple dir="ltr" placeholder="name@example.com"></div><div class="fld"><label for="sSub">נושא</label><input id="sSub" value="${esc(subject)}"></div><div class="fld"><label for="sTxt">טקסט</label><textarea id="sTxt" rows="4">${esc(text)}</textarea></div><p class="hint" id="sHint" hidden></p><div class="menu">
  ${ok ? B('share', 'mail', 'מייל או Outlook', 'בחלון שנפתח בוחרים Outlook. הקבצים כבר מצורפים.', 'pri') + B('wa', 'chat', 'וואטסאפ', 'בחלון שנפתח בוחרים WhatsApp. הקבצים כבר מצורפים.') : B('mailto', 'mail', 'מייל', 'הקבצים יורדים ונפתחת הודעה חדשה. צריך לצרף אותם.', 'pri') + B('waweb', 'chat', 'וואטסאפ', 'הקבצים יורדים ונפתח וואטסאפ. צריך לצרף אותם.')}
  ${matchMedia('(pointer:fine)').matches ? B('eml', 'mail', 'טיוטה ל-Outlook במחשב', 'יורד קובץ. פותחים אותו, וההודעה מוכנה עם הקבצים.') : ''}${B('dl', 'dl', 'הורדה למכשיר', 'שמירת הקבצים בלבד')}</div>`, {
    init: (d, close) => d.addEventListener('click', async e => {
      const a = e.target.closest('[data-s]')?.dataset.s; if (!a) return; const to = $('#sTo', d).value.trim(), s = $('#sSub', d).value.trim(), t = $('#sTxt', d).value.trim(), hint = $('#sHint', d);
      try {
        if (a === 'dl') { files.forEach((f, i) => setTimeout(() => saveFile(f), i * 350)); close(1); }
        else if (a === 'eml') { saveFile(await eml(files, to, s, t)); hint.hidden = false; hint.textContent = 'הטיוטה ירדה. פתח אותה מתיקיית ההורדות. ב-Outlook החדש היא עלולה להיפתח לקריאה בלבד, ואז עדיף הכפתור "מייל או Outlook".'; }
        else if (a === 'share' || a === 'wa') {
          // Outlook החדש ב-Windows מקבל מהשיתוף רק קבצים, לכן מעתיקים את הטקסט להדבקה
          const only = WIN && a === 'share', c = only && await cp([s, t].filter(Boolean).join('\n')); await navigator.share(only ? { files } : { files, title: s, text: t }); if (c) { hint.hidden = false; hint.textContent = 'הנושא והטקסט הועתקו. אפשר להדביק אותם בהודעה (Ctrl+V).'; } else close(1);
        } else { files.forEach((f, i) => setTimeout(() => saveFile(f), i * 350)); if (a === 'waweb') window.open('https://wa.me/?text=' + encodeURIComponent([s, t].filter(Boolean).join('\n')), '_blank', 'noopener'); else location.href = `mailto:${encodeURIComponent(to).replace(/%40/g, '@').replace(/%2C/g, ',')}?subject=${encodeURIComponent(s)}&body=${encodeURIComponent(t.replace(/\n/g, '\r\n'))}`; toast('הקבצים ירדו לתיקיית ההורדות', 5000); }
      } catch (x) { if (x.name !== 'AbortError') toast('השליחה לא נפתחה. אפשר להוריד את הקבצים ולצרף.', 5000); }
    })
  });
}
