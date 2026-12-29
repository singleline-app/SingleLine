// קורא xlsx מינימלי: רק ערכי תאים. בלי ספרייה חיצונית.
const td = new TextDecoder();
async function unzip(buf) {
  const v = new DataView(buf), u = new Uint8Array(buf); let e = buf.byteLength - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('קובץ Excel לא תקין');
  const n = v.getUint16(e + 10, true), out = {}; let p = v.getUint32(e + 16, true);
  for (let i = 0; i < n; i++) {
    const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true),
      xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), off = v.getUint32(p + 42, true), name = td.decode(u.subarray(p + 46, p + 46 + nl));
    const s = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true), raw = u.subarray(s, s + size);
    out[name] = async () => method === 0 ? td.decode(raw)
      : new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    p += 46 + nl + xl + cl;
  }
  return out;
}
const xml = s => new DOMParser().parseFromString(s, 'application/xml');
const els = (n, t) => [...n.getElementsByTagNameNS('*', t)];
const textOf = n => els(n, 't').filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent).join('');
const colOf = r => { let c = 0; for (const ch of r) { if (ch < 'A') break; c = c * 26 + ch.charCodeAt(0) - 64; } return c - 1; };
export const serialToISO = n => new Date(Math.round((n - 25569) * 864e5)).toISOString().slice(0, 10);
// מחזיר מערך שורות, כל שורה אובייקט לפי הכותרות בשורה הראשונה
export async function readSheet(file, sheetName) {
  const z = await unzip(await file.arrayBuffer());
  const wb = xml(await z['xl/workbook.xml']()), rels = xml(await z['xl/_rels/workbook.xml.rels']());
  const sh = els(wb, 'sheet').find(s => s.getAttribute('name') === sheetName);
  if (!sh) throw new Error(`בקובץ ${file.name} חסר הגיליון "${sheetName}"`);
  const id = sh.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') || sh.getAttribute('r:id');
  const t = els(rels, 'Relationship').find(r => r.getAttribute('Id') === id).getAttribute('Target');
  const path = t.startsWith('/') ? t.slice(1) : 'xl/' + t;
  const ss = z['xl/sharedStrings.xml'] ? els(xml(await z['xl/sharedStrings.xml']()), 'si').map(textOf) : [];
  const rows = els(xml(await z[path]()), 'row').map(r => {
    const a = [];
    for (const c of els(r, 'c')) {
      const k = c.getAttribute('t'), vn = els(c, 'v')[0]; let v;
      if (k === 'inlineStr') v = textOf(c); else if (!vn) v = ''; else if (k === 's') v = ss[+vn.textContent] ?? '';
      else if (k === 'str' || k === 'e') v = vn.textContent; else v = +vn.textContent;
      a[colOf(c.getAttribute('r'))] = v;
    }
    return a;
  });
  const head = (rows.shift() || []).map(h => String(h ?? '').trim());
  return rows.map(r => Object.fromEntries(head.map((h, i) => [h, r[i] ?? '']))).filter(o => Object.values(o).some(v => v !== ''));
}
