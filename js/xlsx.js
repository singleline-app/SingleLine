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
    const res = () => new Response(method === 0 ? raw : new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')));
    out[name] = () => res().text(); out[name].bytes = async () => new Uint8Array(await res().arrayBuffer());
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
  const all = els(wb, 'sheet'), sh = sheetName ? all.find(s => s.getAttribute('name') === sheetName) : all[0];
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
  // בקובץ חיצוני הכותרות לא תמיד בשורה הראשונה
  if (!sheetName) { const i = rows.slice(0, 15).findIndex(r => r.some(v => /^(שם( ה)?לוח|לוח|שם)$/.test(String(v ?? '').trim()))); if (i > 0) rows.splice(0, i); }
  const head = Array.from(rows.shift() || [], h => String(h ?? '').trim()), raw = rows.filter(r => r.some(v => v !== '' && v != null));
  return { head, raw, rows: raw.map(r => Object.fromEntries(head.map((h, i) => [h, r[i] ?? '']))) };
}

// כתיבת xlsx: גיליונות מימין לשמאל, כותרת מודגשת, סינון ושורה עליונה קפואה
const enc = new TextEncoder(), X = v => String(v ?? '').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const CT = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc = u => { let c = -1; for (const b of u) c = CT[(c ^ b) & 255] ^ (c >>> 8); return ~c >>> 0; };
async function zip(files) {
  const parts = [], cd = []; let off = 0;
  for (const [name, txt] of files) {
    const n = enc.encode(name), raw = typeof txt === 'string' ? enc.encode(txt) : txt, z = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()), h = new DataView(new ArrayBuffer(30)), c = new DataView(new ArrayBuffer(46));
    const put = (v, o) => { v.setUint16(o, 20, true); v.setUint16(o + 2, 0x800, true); v.setUint16(o + 4, 8, true); v.setUint16(o + 8, 0x5b21, true); v.setUint32(o + 10, crc(raw), true); v.setUint32(o + 14, z.length, true); v.setUint32(o + 18, raw.length, true); v.setUint16(o + 22, n.length, true); };
    h.setUint32(0, 0x04034b50, true); put(h, 4); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); put(c, 6); c.setUint32(42, off, true); parts.push(h.buffer, n, z); cd.push(c.buffer, n); off += 30 + n.length + z.length;
  }
  const size = cd.reduce((a, x) => a + (x.byteLength ?? x.length), 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, off, true);
  return new Blob([...parts, ...cd, e.buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
const L = i => { let r = ''; for (i++; i; i = Math.floor((i - 1) / 26)) r = String.fromCharCode(65 + (i - 1) % 26) + r; return r; };
export function writeXlsx(sheets) {
  const N = 'http://schemas.openxmlformats.org/', M = N + 'spreadsheetml/2006/main', R = N + 'officeDocument/2006/relationships', P = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const cell = (v, r, c, st) => v === '' || v == null ? `<c r="${L(c)}${r}" s="${st}"/>` : typeof v === 'number' ? `<c r="${L(c)}${r}" s="${st}"><v>${v}</v></c>` : `<c r="${L(c)}${r}" s="${st}" t="inlineStr"><is><t xml:space="preserve">${X(v)}</t></is></c>`;
  const out = [['[Content_Types].xml', `${P}<Types xmlns="${N}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${P}<Relationships xmlns="${N}package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${P}<workbook xmlns="${M}" xmlns:r="${R}"><bookViews><workbookView/></bookViews><sheets>${sheets.map((s, i) => `<sheet name="${X(s.name.slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><definedNames>${sheets.map((s, i) => `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${X(s.name.slice(0, 31))}'!$A$1:$${L(s.cols.length - 1)}$${s.rows.length + 1}</definedName>`).join('')}</definedNames></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${P}<Relationships xmlns="${N}package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `${P}<styleSheet xmlns="${M}"><fonts count="2"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Arial"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1B3455"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFD0D7E2"/></left><right style="thin"><color rgb="FFD0D7E2"/></right><top style="thin"><color rgb="FFD0D7E2"/></top><bottom style="thin"><color rgb="FFD0D7E2"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/><xf fontId="1" fillId="2" borderId="1" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf borderId="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="top" wrapText="1" readingOrder="2"/></xf></cellXfs></styleSheet>`]];
  sheets.forEach((s, i) => out.push([`xl/worksheets/sheet${i + 1}.xml`, `${P}<worksheet xmlns="${M}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView rightToLeft="1" workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${s.cols.map((c, j) => `<col min="${j + 1}" max="${j + 1}" width="${c.w || 18}" customWidth="1"/>`).join('')}</cols><sheetData><row r="1" ht="32" customHeight="1">${s.cols.map((c, j) => cell(c.t, 1, j, 1)).join('')}</row>${s.rows.map((r, k) => `<row r="${k + 2}">${r.map((v, j) => cell(v, k + 2, j, 2)).join('')}</row>`).join('')}</sheetData><autoFilter ref="A1:${L(s.cols.length - 1)}${s.rows.length + 1}"/><pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToHeight="0"/></worksheet>`]));
  return zip(out);
}

// עריכת xlsx קיים: משנים רק תאים שהשתנו. העיצוב, הרוחבים, הצבעים והגיליונות האחרים נשארים כמו במקור.
// jobs: [{sheet, run(api)}]. api: head, rows (get/set לפי כותרת), add(שורה לדוגמה), del(שורה), col(כותרת חדשה)
export async function editXlsx(file, jobs) {
  const z = await unzip(await file.arrayBuffer()), out = {}, NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', P = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', ser = d => P + new XMLSerializer().serializeToString(d).replace(/^<\?xml[^>]*\?>/, '');
  const wb = xml(await z['xl/workbook.xml']()), rels = xml(await z['xl/_rels/workbook.xml.rels']()), ss = z['xl/sharedStrings.xml'] ? els(xml(await z['xl/sharedStrings.xml']()), 'si').map(textOf) : [], ends = {}, docs = {};
  const pathOf = sh => { const id = sh.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id'), t = els(rels, 'Relationship').find(r => r.getAttribute('Id') === id).getAttribute('Target'); return t.startsWith('/') ? t.slice(1) : 'xl/' + t; };
  for (const sh of els(wb, 'sheet')) docs[sh.getAttribute('name')] = { path: pathOf(sh), doc: xml(await z[pathOf(sh)]()) };
  for (const { sheet, run } of jobs) {
    if (!docs[sheet]) continue; const { doc } = docs[sheet], sd = els(doc, 'sheetData')[0], R = els(sd, 'row');
    const val = c => { const k = c.getAttribute('t'), v = els(c, 'v')[0]; return String(k === 'inlineStr' ? textOf(c) : !v ? '' : k === 's' ? ss[+v.textContent] ?? '' : v.textContent).trim(); };
    const mk = el => { const m = new Map(els(el, 'c').map(c => [colOf(c.getAttribute('r')), c])); return { el, cell: i => m.get(i), get: i => m.has(i) ? val(m.get(i)) : '', set(i, v) { let c = m.get(i); if (!c) { c = doc.createElementNS(NS, 'c'); c.setAttribute('r', L(i) + '1'); const nx = [...m].filter(x => x[0] > i).sort((a, b) => a[0] - b[0])[0]; el.insertBefore(c, nx ? nx[1] : null); m.set(i, c); } while (c.firstChild) c.firstChild.remove(); c.removeAttribute('t'); if (v === '' || v == null) return; if (typeof v === 'number') { const e = doc.createElementNS(NS, 'v'); e.textContent = v; c.append(e); return; } c.setAttribute('t', 'inlineStr'); const is = doc.createElementNS(NS, 'is'), t = doc.createElementNS(NS, 't'); t.textContent = String(v).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, ''); t.setAttribute('xml:space', 'preserve'); is.append(t); c.append(is); } }; };
    const H = mk(R[0]), head = []; for (const c of els(R[0], 'c')) head[colOf(c.getAttribute('r'))] = val(c); let rows = R.slice(1).map(mk).filter(r => els(r.el, 'c').some(c => val(c) !== ''));
    run({ head, rows: [...rows], ix: t => head.indexOf(t), style(r, i, from) { const a = from?.cell(i)?.getAttribute('s'), c = r.cell(i); if (a && c) c.setAttribute('s', a); },
      col(t) { let i = head.indexOf(t); if (i < 0) { i = head.length; head.push(t); H.set(i, t); H.cell(i).setAttribute('s', H.cell(i - 1).getAttribute('s') || 0); for (const r of rows) { r.set(i, ''); const s = r.cell(i - 1)?.getAttribute('s'); if (s) r.cell(i).setAttribute('s', s); } } return i; },
      add(like) { const el = (like || rows.at(-1)).el.cloneNode(true); sd.append(el); const r = mk(el); els(el, 'c').forEach(c => r.set(colOf(c.getAttribute('r')), '')); rows.push(r); return r; }, del(r) { r.el.remove(); rows = rows.filter(x => x !== r); } });
    const n = rows.length + 1; R.slice(1).forEach(e => { if (e.parentNode && !rows.some(r => r.el === e)) e.remove(); });
    [H, ...rows].forEach((r, i) => { r.el.setAttribute('r', i + 1); r.el.removeAttribute('hidden'); r.el.removeAttribute('spans'); els(r.el, 'c').forEach(c => c.setAttribute('r', L(colOf(c.getAttribute('r'))) + (i + 1))); });
    const last = L(head.length - 1), dim = els(doc, 'dimension')[0]; if (dim) dim.setAttribute('ref', `A1:${last}${n}`); const af = els(doc, 'autoFilter')[0]; if (af) { af.setAttribute('ref', `A1:${last}${n}`); while (af.firstChild) af.firstChild.remove(); }
    for (const e of [...els(doc, 'conditionalFormatting'), ...els(doc, 'dataValidation')]) e.setAttribute('sqref', e.getAttribute('sqref').replace(/([A-Z]+2:[A-Z]+)(\d+)/g, (m, a, b) => a + Math.max(+b, n)));
    const dn = els(wb, 'definedName').find(d => d.getAttribute('name') === '_xlnm._FilterDatabase' && d.textContent.includes(sheet)); if (dn) dn.textContent = `'${sheet}'!$A$1:$${last}$${n}`; ends[sheet] = n;
  }
  // נוסחאות הסיכום מתעדכנות לאורך הרשימה החדש, ומחושבות מחדש בפתיחה
  for (const { path, doc } of Object.values(docs)) { for (const f of els(doc, 'f')) f.textContent = f.textContent.replace(/'([^']+)'!(\$?[A-Z]+\$?2:\$?[A-Z]+\$?)\d+/g, (m, s, r) => ends[s] ? `'${s}'!${r}${ends[s]}` : m); out[path] = ser(doc); }
  let cp = els(wb, 'calcPr')[0]; if (!cp) { cp = wb.createElementNS(NS, 'calcPr'); const a = els(wb, 'definedNames')[0] || els(wb, 'sheets')[0]; a.after(cp); } cp.setAttribute('fullCalcOnLoad', '1'); out['xl/workbook.xml'] = ser(wb);
  const L2 = []; for (const k in z) L2.push([k, out[k] ?? await z[k].bytes()]); return zip(L2);
}
