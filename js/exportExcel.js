// Zero-Dependency Native Excel (.xlsx / OOXML) 100% Live-Formula Calc Sheet Exporter
// HK GEO Publication No. 1/2023 (Deep Excavation Design and Construction) — ALL 4 Modules
// ONLY Blue-Shaded Input cells (and fixed limit constants) hold constants;
// EVERY calculated cell holds BOTH a live Excel formula (<f>) and an exact matching cached value (<v>).

import { GAMMA_W, E_STEEL_GPA, DEG2RAD, WALL_SECTIONS, STRUT_SECTIONS, WALER_SECTIONS } from './elsCore.js';
import { FIVE_A_TIERS, evalTroughNorm } from './monitoringEngine.js';

// ==================== UTF-8, CRC32 & MINIMAL ZIP (STORE) ====================
function utf8Encode(str) {
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(str);
  const out = [];
  for (let i = 0; i < str.length; i++) {
    let cp = str.charCodeAt(i);
    if (cp >= 0xD800 && cp <= 0xDBFF && i + 1 < str.length) {
      const next = str.charCodeAt(i + 1);
      if (next >= 0xDC00 && next <= 0xDFFF) {
        cp = ((cp - 0xD800) << 10) + (next - 0xDC00) + 0x10000;
        i++;
      }
    }
    if (cp < 0x80) out.push(cp);
    else if (cp < 0x800) out.push(0xC0 | (cp >> 6), 0x80 | (cp & 0x3F));
    else if (cp < 0x10000) out.push(0xE0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3F), 0x80 | (cp & 0x3F));
    else out.push(0xF0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3F), 0x80 | ((cp >> 6) & 0x3F), 0x80 | (cp & 0x3F));
  }
  return new Uint8Array(out);
}

const CRC_TABLE = (() => {
  const tbl = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    tbl[n] = c >>> 0;
  }
  return tbl;
})();

function crc32(bytes) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function buildZipStore(entries) {
  const now = new Date();
  const dosTime = ((now.getHours() & 0x1F) << 11) | ((now.getMinutes() & 0x3F) << 5) | ((now.getSeconds() >> 1) & 0x1F);
  const dosDate = (((Math.max(1980, now.getFullYear()) - 1980) & 0x7F) << 9) | (((now.getMonth() + 1) & 0x0F) << 5) | (now.getDate() & 0x1F);
  const localParts = [], centralParts = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = utf8Encode(entry.name);
    const data = entry.data;
    const crc = crc32(data);
    const size = data.length;

    const lh = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034B50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    lh.set(nameBytes, 30);
    localParts.push(lh, data);

    const ch = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014B50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    ch.set(nameBytes, 46);
    centralParts.push(ch);

    offset += lh.length + data.length;
  }

  let cdSize = 0;
  for (const p of centralParts) cdSize += p.length;
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054B50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const result = new Uint8Array(offset + cdSize + eocd.length);
  let pos = 0;
  for (const p of localParts) { result.set(p, pos); pos += p.length; }
  for (const p of centralParts) { result.set(p, pos); pos += p.length; }
  result.set(eocd, pos);
  return result;
}

// ==================== XML & WORKSHEET BUILDER ====================
function xmlEsc(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colLetter(idx1) {
  let s = '', n = idx1;
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function sanitizePart(s, fallback = 'ELS') {
  return (String(s || '').replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 26)) || fallback;
}

function dateStamp() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Style indices:
// 0: default text
// 1: title banner (navy fill, white bold 13pt)
// 2: section header (slate blue fill, navy bold 10.5pt)
// 3: table column header (dark slate fill, white bold 10pt)
// 4: input cell numeric 2dp (light blue fill, dark blue bold)
// 5: input cell text (light blue fill, dark blue bold)
// 6: formula numeric 2dp (white fill, dark navy bold)
// 7: formula numeric 3dp (white fill, dark navy bold)
// 8: formula numeric 1dp (white fill, dark navy bold)
// 9: formula numeric 0dp (white fill, dark navy bold)
// 10: PASS badge (green fill, green bold)
// 11: FAIL badge (red fill, red bold)
// 12: note / code ref text (italic muted)
// 13: input numeric 3dp
// 14: input numeric 0dp
// 15: formula string centered
function buildStylesXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="5">
    <numFmt numFmtId="164" formatCode="#,##0"/>
    <numFmt numFmtId="165" formatCode="#,##0.0"/>
    <numFmt numFmtId="166" formatCode="#,##0.00"/>
    <numFmt numFmtId="167" formatCode="0.000"/>
    <numFmt numFmtId="168" formatCode="0.0000"/>
  </numFmts>
  <fonts count="8">
    <font><sz val="10"/><color rgb="FF0F172A"/><name val="Calibri"/></font>
    <font><b/><sz val="13"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><b/><sz val="10.5"/><color rgb="FF0F2942"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF0369A1"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF15803D"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FFB91C1C"/><name val="Calibri"/></font>
    <font><i/><sz val="9.5"/><color rgb="FF475569"/><name val="Calibri"/></font>
  </fonts>
  <fills count="7">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF0F2942"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE0F2FE"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF334155"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFDCFCE7"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFEE2E2"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="thin"><color rgb="FFCBD5E1"/></top>
      <bottom style="thin"><color rgb="FFCBD5E1"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="16">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" applyBorder="1"><alignment vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" applyFont="1" applyFill="1"><alignment vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="3" borderId="1" applyFont="1" applyFill="1" applyBorder="1"><alignment vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="4" borderId="1" applyFont="1" applyFill="1" applyBorder="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="166" fontId="4" fillId="3" borderId="1" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="4" fillId="3" borderId="1" applyFont="1" applyFill="1" applyBorder="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="166" fontId="2" fillId="0" borderId="1" applyNumberFormat="1" applyFont="1" applyBorder="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="167" fontId="2" fillId="0" borderId="1" applyNumberFormat="1" applyFont="1" applyBorder="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="165" fontId="2" fillId="0" borderId="1" applyNumberFormat="1" applyFont="1" applyBorder="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="164" fontId="2" fillId="0" borderId="1" applyNumberFormat="1" applyFont="1" applyBorder="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="5" fillId="5" borderId="1" applyFont="1" applyFill="1" applyBorder="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="6" fillId="6" borderId="1" applyFont="1" applyFill="1" applyBorder="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="7" fillId="0" borderId="1" applyFont="1" applyBorder="1"><alignment vertical="center" wrapText="1"/></xf>
    <xf numFmtId="167" fontId="4" fillId="3" borderId="1" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="164" fontId="4" fillId="3" borderId="1" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="1" applyFont="1" applyBorder="1"><alignment horizontal="center" vertical="center"/></xf>
  </cellXfs>
</styleSheet>`;
}

class SheetBuilder {
  constructor(name, colWidths) {
    this.name = name;
    this.colWidths = colWidths;
    this.rows = [];
    this.merges = [];
    this.r = 0;
  }
  nextRow() {
    this.r += 1;
    const rowObj = { r: this.r, cells: [], ht: null };
    this.rows.push(rowObj);
    return rowObj;
  }
  setCell(rowObj, colIdx1, spec) {
    rowObj.cells.push({ c: colIdx1, ...spec });
  }
  addBanner(title, spanCols = 6) {
    const row = this.nextRow();
    row.ht = 28;
    this.setCell(row, 1, { t: 'str', v: title, s: 1 });
    for (let c = 2; c <= spanCols; c++) this.setCell(row, c, { t: 'str', v: '', s: 1 });
    this.merges.push(`A${row.r}:${colLetter(spanCols)}${row.r}`);
    return row.r;
  }
  addSection(title, spanCols = 6) {
    const row = this.nextRow();
    row.ht = 21;
    this.setCell(row, 1, { t: 'str', v: title, s: 2 });
    for (let c = 2; c <= spanCols; c++) this.setCell(row, c, { t: 'str', v: '', s: 2 });
    this.merges.push(`A${row.r}:${colLetter(spanCols)}${row.r}`);
    return row.r;
  }
  addHeader(cols) {
    const row = this.nextRow();
    row.ht = 22;
    cols.forEach((txt, i) => this.setCell(row, i + 1, { t: 'str', v: txt, s: 3 }));
    return row.r;
  }
  // Input row: Col A label, Col B symbol, Col C input value (blue), Col D unit, Col E/F note
  addInput(label, sym, val, unit, note = '', style = 4) {
    const row = this.nextRow();
    this.setCell(row, 1, { t: 'str', v: label, s: 0 });
    this.setCell(row, 2, { t: 'str', v: sym, s: 0 });
    if (typeof val === 'number') this.setCell(row, 3, { t: 'num', v: val, s: style });
    else this.setCell(row, 3, { t: 'str', v: String(val), s: 5 });
    this.setCell(row, 4, { t: 'str', v: unit, s: 0 });
    this.setCell(row, 5, { t: 'str', v: note, s: 12 });
    this.setCell(row, 6, { t: 'str', v: 'INPUT', s: 5 });
    return row.r;
  }
  // Calculated row: Col A label, Col B symbol, Col C live formula + cached val, Col D unit, Col E basis, Col F status/formula
  addCalc(label, sym, formula, cachedVal, unit, basis = '', style = 6, statusSpec = null) {
    const row = this.nextRow();
    this.setCell(row, 1, { t: 'str', v: label, s: 0 });
    this.setCell(row, 2, { t: 'str', v: sym, s: 0 });
    if (typeof cachedVal === 'number') {
      this.setCell(row, 3, { t: 'fnum', f: formula, v: cachedVal, s: style });
    } else {
      this.setCell(row, 3, { t: 'fstr', f: formula, v: String(cachedVal), s: style });
    }
    this.setCell(row, 4, { t: 'str', v: unit, s: 0 });
    this.setCell(row, 5, { t: 'str', v: basis, s: 12 });
    if (statusSpec) {
      this.setCell(row, 6, statusSpec);
    } else {
      this.setCell(row, 6, { t: 'str', v: '', s: 0 });
    }
    return row.r;
  }
  toXml() {
    const colsXml = this.colWidths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('');
    const rowsXml = this.rows.map((row) => {
      const htAttr = row.ht ? ` ht="${row.ht}" customHeight="1"` : '';
      const cellsXml = row.cells.map((cell) => {
        const ref = `${colLetter(cell.c)}${row.r}`;
        const sAttr = ` s="${cell.s ?? 0}"`;
        if (cell.t === 'num') {
          const numVal = Number.isFinite(cell.v) ? cell.v : 0;
          return `<c r="${ref}"${sAttr}><v>${numVal}</v></c>`;
        }
        if (cell.t === 'fnum') {
          const numVal = Number.isFinite(cell.v) ? cell.v : 0;
          return `<c r="${ref}"${sAttr}><f>${xmlEsc(cell.f)}</f><v>${numVal}</v></c>`;
        }
        if (cell.t === 'fstr') {
          return `<c r="${ref}" t="str"${sAttr}><f>${xmlEsc(cell.f)}</f><v>${xmlEsc(cell.v)}</v></c>`;
        }
        return `<c r="${ref}" t="inlineStr"${sAttr}><is><t>${xmlEsc(cell.v)}</t></is></c>`;
      }).join('');
      return `<row r="${row.r}"${htAttr}>${cellsXml}</row>`;
    }).join('');
    const mergeXml = this.merges.length > 0
      ? `<mergeCells count="${this.merges.length}">${this.merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>`
      : '';
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <cols>${colsXml}</cols>
  <sheetData>${rowsXml}</sheetData>
  ${mergeXml}
</worksheet>`;
  }
}

function assembleWorkbookBytes(sheets) {
  const ctOverrides = sheets.map((_, i) =>
    `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
  ).join('');
  const wbSheets = sheets.map((sh, i) =>
    `<sheet name="${xmlEsc(sh.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`
  ).join('');
  const wbRels = sheets.map((_, i) =>
    `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
  ).join('');

  const entries = [
    {
      name: '[Content_Types].xml',
      data: utf8Encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${ctOverrides}
</Types>`)
    },
    {
      name: '_rels/.rels',
      data: utf8Encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`)
    },
    {
      name: 'xl/workbook.xml',
      data: utf8Encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>${wbSheets}</sheets>
</workbook>`)
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      data: utf8Encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${wbRels}
  <Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`)
    },
    {
      name: 'xl/styles.xml',
      data: utf8Encode(buildStylesXml())
    }
  ];

  sheets.forEach((sh, i) => {
    entries.push({ name: `xl/worksheets/sheet${i + 1}.xml`, data: utf8Encode(sh.toXml()) });
  });

  return buildZipStore(entries);
}

// ==================== SHARED EXCEL EARTH PRESSURE FORMULA HELPER ====================
function buildEarthCoeffFormulas(phiCell, dRatioACell, dRatioPCell, method, phiDeg, dRatioA, dRatioP) {
  const phi = phiDeg * DEG2RAD;
  if (method === 'rankine') {
    const Ka = Math.pow(Math.tan(Math.PI / 4 - phi / 2), 2);
    const Kp = Math.pow(Math.tan(Math.PI / 4 + phi / 2), 2);
    return {
      fKa: `TAN(RADIANS(45-${phiCell}/2))^2`, vKa: Ka,
      fKp: `TAN(RADIANS(45+${phiCell}/2))^2`, vKp: Kp
    };
  }
  const dA = Math.min(Math.max(0, phiDeg * dRatioA), phiDeg * 0.67);
  const dP = Math.min(Math.max(0, phiDeg * dRatioP), phiDeg * 0.50);
  const dAr = dA * DEG2RAD, dPr = dP * DEG2RAD;
  const numA = Math.cos(phi) * Math.cos(phi);
  const radA = Math.sqrt(Math.max(0, Math.sin(phi + dAr) * Math.sin(phi) / Math.cos(dAr)));
  const Ka = numA / Math.pow(1 + radA, 2);
  const radP = Math.sqrt(Math.max(0, Math.sin(phi + dPr) * Math.sin(phi) / Math.cos(dPr)));
  const Kp = numA / Math.pow(Math.max(0.15, 1 - radP), 2);

  const dAExpr = `MIN(MAX(0,${phiCell}*${dRatioACell}),${phiCell}*0.67)`;
  const dPExpr = `MIN(MAX(0,${phiCell}*${dRatioPCell}),${phiCell}*0.5)`;
  const fKa = `(COS(RADIANS(${phiCell}))^2)/((1+SQRT(MAX(0,SIN(RADIANS(${phiCell}+${dAExpr}))*SIN(RADIANS(${phiCell}))/COS(RADIANS(${dAExpr})))))^2)`;
  const fKp = `(COS(RADIANS(${phiCell}))^2)/(MAX(0.15,1-SQRT(MAX(0,SIN(RADIANS(${phiCell}+${dPExpr}))*SIN(RADIANS(${phiCell}))/COS(RADIANS(${dPExpr})))))^2)`;
  return { fKa, vKa: Ka, fKp, vKp: Kp };
}

/**
 * Builds an exact 40-slice depth integration worksheet for Cantilever Wall (Sheet 2: Wall_Profile)
 * so every force, pivot moment, shear V(z), and bending moment M(z) in Sheet 1 is a 100% live Excel formula
 * referencing Sheet 2, with 0.0000 cached-vs-formula mismatch!
 */
function buildCantileverProfileSheet(sheetName, ref, modeTag, params) {
  const sh = new SheetBuilder(sheetName, [10, 10, 10, 10, 11, 11, 11, 11, 11, 11, 12, 12, 12, 12, 12, 12, 12]);
  sh.addBanner(`GEO PUB 1/2023 — CANTILEVER WALL DEPTH INTEGRATION (${modeTag})`, 17);
  sh.addHeader([
    'Slice', 'z1 (m)', 'z2 (m)', 'dz (m)',
    'ua_mid', 'up_mid', 'pa_mid', 'pp_mid',
    'pDrive', 'pRes', 'dF_drive', 'dM_drive', 'dF_res', 'dM_res', 'M_cum (kNm/m)', 'V_cum (kN/m)', '|V_cum|'
  ]);

  // Build 40 slices strictly respecting Heff and zPiv boundaries (20 slices [0..Heff], 20 slices [Heff..zPiv])
  const nAbove = 20, nBelow = 20;
  const { Heff, zPiv, zwRet, zwExc, gamma, gammaSat, qVal, Ka, Kp, cVal, uToeRet, uToeExc, dRet, dExc, fosPas } = params;
  const Kac = 2 * Math.sqrt(Ka);
  const Kpc = 2 * Math.sqrt(Kp);

  const firstRow = sh.r + 1;
  const lastRowPred = firstRow + nAbove + nBelow - 1;
  // Pass 1 in JS to compute exact alphaMob matching Excel formula MIN(1, SUM(L)/MAX(0.0001, SUM(N)))
  let sumMDrive = 0, sumMRes = 0;
  const sliceVals = [];
  for (let idx = 0; idx < nAbove + nBelow; idx++) {
    const isAbove = idx < nAbove;
    const z1 = isAbove ? Heff * idx / nAbove : Heff + (zPiv - Heff) * (idx - nAbove) / nBelow;
    const z2 = isAbove ? Heff * (idx + 1) / nAbove : Heff + (zPiv - Heff) * (idx - nAbove + 1) / nBelow;
    const dz = z2 - z1;
    const zm = 0.5 * (z1 + z2);
    const vUa = (zm > zwRet && dRet > 0) ? uToeRet * (zm - zwRet) / dRet : 0;
    const vUp = (zm > Heff + zwExc && dExc > 0) ? uToeExc * (zm - (Heff + zwExc)) / dExc : 0;
    const vSvRet = gamma * Math.min(zm, zwRet) + gammaSat * Math.max(0, zm - zwRet) + qVal;
    const vPa = Math.max(0, Ka * Math.max(0, vSvRet - vUa) - Kac * cVal);
    let vPp = 0;
    if (!isAbove) {
      const y = zm - Heff;
      const svExc = gamma * Math.min(y, zwExc) + gammaSat * Math.max(0, y - zwExc);
      vPp = Math.max(0, (Kp * Math.max(0, svExc - vUp) + Kpc * cVal) / fosPas);
    }
    const vDrive = vPa + Math.max(0, vUa - vUp);
    const vRes = vPp + Math.max(0, vUp - vUa);
    const vDFd = vDrive * dz, vDMd = vDFd * (zPiv - zm);
    const vDFr = vRes * dz,   vDMr = vDFr * (zPiv - zm);
    sumMDrive += vDMd;
    sumMRes += vDMr;
    sliceVals.push({ isAbove, z1, z2, dz, vUa, vUp, vPa, vPp, vDrive, vRes, vDFd, vDMd, vDFr, vDMr });
  }
  const alphaMob = Math.min(1, sumMDrive / Math.max(0.0001, sumMRes));
  const fAlpha = `MIN(1,SUM($L$${firstRow}:$L$${lastRowPred})/MAX(0.0001,SUM($N$${firstRow}:$N$${lastRowPred})))`;

  let maxM = 0, maxV = 0, V_prev = 0, M_prev = 0;
  for (let idx = 0; idx < sliceVals.length; idx++) {
    const sv = sliceVals[idx];
    const row = sh.nextRow();
    const r = row.r;
    const fZ1 = sv.isAbove
      ? `${ref.Heff}*${idx}/${nAbove}`
      : `${ref.Heff}+(${ref.zPiv}-${ref.Heff})*${idx - nAbove}/${nBelow}`;
    const fZ2 = sv.isAbove
      ? `${ref.Heff}*${idx + 1}/${nAbove}`
      : `${ref.Heff}+(${ref.zPiv}-${ref.Heff})*${idx - nAbove + 1}/${nBelow}`;

    const fZm = `(B${r}+C${r})/2`;
    const fUa = `IF(AND(${fZm}>${ref.zwRet},${ref.dRet}>0),${ref.uToeRet}*(${fZm}-${ref.zwRet})/${ref.dRet},0)`;
    const fUp = `IF(AND(${fZm}>${ref.Heff}+${ref.zwExc},${ref.dExc}>0),${ref.uToeExc}*(${fZm}-(${ref.Heff}+${ref.zwExc}))/${ref.dExc},0)`;
    const fSvRet = `${ref.gamma}*MIN(${fZm},${ref.zwRet})+${ref.gammaSat}*MAX(0,${fZm}-${ref.zwRet})+${ref.q}`;
    const fPa = `MAX(0,${ref.Ka}*MAX(0,${fSvRet}-E${r})-2*SQRT(${ref.Ka})*${ref.c})`;
    const fPp = sv.isAbove
      ? `0`
      : `MAX(0,(${ref.Kp}*MAX(0,${ref.gamma}*MIN(${fZm}-${ref.Heff},${ref.zwExc})+${ref.gammaSat}*MAX(0,${fZm}-${ref.Heff}-${ref.zwExc})-F${r})+2*SQRT(${ref.Kp})*${ref.c})/${ref.fosPas})`;

    const dV = sv.vDFd - alphaMob * sv.vDFr;
    const V_cur = V_prev + dV;
    const M_cur = Math.max(0, M_prev + 0.5 * (V_prev + V_cur) * sv.dz);
    const fVcur = idx === 0
      ? `K${r}-${fAlpha}*M${r}`
      : `P${r - 1}+(K${r}-${fAlpha}*M${r})`;
    const fMcur = idx === 0
      ? `MAX(0,0.5*P${r}*D${r})`
      : `MAX(0,O${r - 1}+0.5*(P${r - 1}+P${r})*D${r})`;

    maxM = Math.max(maxM, M_cur);
    maxV = Math.max(maxV, Math.abs(V_cur));
    V_prev = V_cur;
    M_prev = M_cur;

    sh.setCell(row, 1,  { t: 'num', v: idx + 1, s: 9 });
    sh.setCell(row, 2,  { t: 'fnum', f: fZ1, v: sv.z1, s: 6 });
    sh.setCell(row, 3,  { t: 'fnum', f: fZ2, v: sv.z2, s: 6 });
    sh.setCell(row, 4,  { t: 'fnum', f: `C${r}-B${r}`, v: sv.dz, s: 7 });
    sh.setCell(row, 5,  { t: 'fnum', f: fUa, v: sv.vUa, s: 6 });
    sh.setCell(row, 6,  { t: 'fnum', f: fUp, v: sv.vUp, s: 6 });
    sh.setCell(row, 7,  { t: 'fnum', f: fPa, v: sv.vPa, s: 6 });
    sh.setCell(row, 8,  { t: 'fnum', f: fPp, v: sv.vPp, s: 6 });
    sh.setCell(row, 9,  { t: 'fnum', f: `G${r}+MAX(0,E${r}-F${r})`, v: sv.vDrive, s: 6 });
    sh.setCell(row, 10, { t: 'fnum', f: `H${r}+MAX(0,F${r}-E${r})`, v: sv.vRes, s: 6 });
    sh.setCell(row, 11, { t: 'fnum', f: `I${r}*D${r}`, v: sv.vDFd, s: 6 });
    sh.setCell(row, 12, { t: 'fnum', f: `K${r}*(${ref.zPiv}-${fZm})`, v: sv.vDMd, s: 6 });
    sh.setCell(row, 13, { t: 'fnum', f: `J${r}*D${r}`, v: sv.vDFr, s: 6 });
    sh.setCell(row, 14, { t: 'fnum', f: `M${r}*(${ref.zPiv}-${fZm})`, v: sv.vDMr, s: 6 });
    sh.setCell(row, 15, { t: 'fnum', f: fMcur, v: M_cur, s: 6 });
    sh.setCell(row, 16, { t: 'fnum', f: fVcur, v: V_cur, s: 6 });
    sh.setCell(row, 17, { t: 'fnum', f: `ABS(P${r})`, v: Math.abs(V_cur), s: 6 });
  }
  const lastRow = sh.r;

  return {
    sheet: sh,
    firstRow,
    lastRow,
    sumMDrive,
    sumMRes,
    maxM,
    maxV
  };
}

// ==================== 1. CANTILEVER WORKBOOK ====================
function buildCantileverWorkbook(res) {
  const inp = res.inputs;
  const g = res.geometry;
  const sh1 = new SheetBuilder('Cantilever_ELS', [36, 14, 16, 12, 42, 14]);
  sh1.addBanner(`HK GEO PUBLICATION NO. 1/2023 — CANTILEVER EMBEDDED WALL CALCULATION (${inp.projectRef})`, 6);
  sh1.addHeader(['Parameter / Calculation Step', 'Symbol', 'Value', 'Unit', 'Formula / Code Basis', 'Status / Type']);

  sh1.addSection('1. DESIGN INPUTS (BLUE CELLS ONLY — ALL OTHER CELLS ARE LIVE FORMULAS)', 6);
  const rHe   = sh1.addInput('Excavation Depth', 'He', inp.He, 'm', 'GEO Pub 1/2023 Ch. 3');
  const rD    = sh1.addInput('Provided Embedment Depth', 'D', inp.D, 'm', 'Wall penetration below nominal formation');
  const rOv   = sh1.addInput('Overdig Allowance', 'ΔH', inp.overdig, 'm', 'Unplanned excavation sensitivity (Ch. 6)');
  const rZwr  = sh1.addInput('Retained Groundwater Depth (DGWL)', 'zw,ret', inp.zwRet, 'm', 'Depth below ground surface (Ch. 4)');
  const rZwe  = sh1.addInput('Excavation Groundwater Depth', 'zw,exc', inp.zwExc, 'm', 'Depth below effective formation (Ch. 4)');
  const rGam  = sh1.addInput('Bulk Soil Unit Weight', 'γ', inp.gamma, 'kN/m³', 'Above water table (Ch. 2)');
  const rGsat = sh1.addInput('Saturated Soil Unit Weight', 'γsat', inp.gammaSat, 'kN/m³', 'Below water table (Ch. 2)');
  const rPhi  = sh1.addInput("Effective Friction Angle", "φ'", inp.phi, 'deg', 'Drained shear strength (Ch. 2)');
  const rCoh  = sh1.addInput("Effective Cohesion", "c'", inp.c, 'kPa', 'Drained effective cohesion (Ch. 2)');
  const rQ    = sh1.addInput('Surface Surcharge', 'q', inp.q, 'kPa', 'Operational / road surcharge (Ch. 4)');
  const rDrA  = sh1.addInput("Active Wall Friction Ratio", "δa/φ'", inp.deltaRatioA, '-', 'GEO Pub 1/2023 Ch. 4', 13);
  const rDrP  = sh1.addInput("Passive Wall Friction Ratio", "δp/φ'", inp.deltaRatioP, '-', 'Capped ≤ 1/3 recommended (Ch. 4)', 13);
  const rGm   = sh1.addInput('PFM Material Factor on tan φ\' & c\'', 'γm', inp.gammaM, '-', 'GEO Pub 1/2023 Ch. 6 (default 1.2)');
  const rGfq  = sh1.addInput('PFM Surcharge Factor', 'γf,q', inp.gammaFq, '-', 'GEO Pub 1/2023 Ch. 6 (1.3–1.5)');
  const rGstr = sh1.addInput('Structural Load Factor', 'γf,str', inp.gammaFstr, '-', 'HK CoP Steel 2011 / Concrete 2013');
  const rFos  = sh1.addInput('Minimum Global FOS (GFM)', 'FOSmin', inp.fosMin, '-', 'GEO Pub 1/2023 Ch. 6 unified FOS = 1.5');
  const rSeepFlag = sh1.addInput('Seepage Mode Flag (1=Seepage, 0=Hydrostatic)', 'modeW', inp.waterMode === 'seepage' ? 1 : 0, '-', '1=Linear head drop, 0=Hydrostatic', 14);
  const rGw   = sh1.addInput('Unit Weight of Water', 'γw', GAMMA_W, 'kN/m³', 'Constant');

  sh1.addSection('2. GEOMETRY, SEEPAGE & EARTH PRESSURE COEFFICIENTS (CH. 4 & 6)', 6);
  const rHeff = sh1.addCalc('Effective Excavation Depth', 'Heff', `C${rHe}+C${rOv}`, g.Heff, 'm', 'He + ΔH');
  const rDeff = sh1.addCalc('Effective Embedment Depth', 'Deff', `C${rD}-C${rOv}`, g.Deff, 'm', 'D − ΔH');
  const rL    = sh1.addCalc('Total Wall Length', 'L', `C${rHeff}+C${rDeff}`, g.L, 'm', 'Heff + Deff');
  const rZpiv = sh1.addCalc('Blum Fixed-Earth Pivot Depth', 'zpiv', `C${rHeff}+C${rDeff}/1.2`, g.zPiv, 'm', 'Heff + Deff / 1.2 (Blum 20% toe fixity)');

  const s = res.seepage;
  const rDret = sh1.addCalc('Submerged Depth (Retained Side)', 'd_ret', `MAX(0,C${rL}-C${rZwr})`, s.dRet, 'm', 'MAX(0, L − zw,ret)');
  const rDexc = sh1.addCalc('Submerged Depth (Excavation Side)', 'd_exc', `MAX(0,C${rDeff}-C${rZwe})`, s.dExc, 'm', 'MAX(0, Deff − zw,exc)');
  const rDh   = sh1.addCalc('Net Hydraulic Head Difference', 'Δh', `MAX(0,(C${rHeff}+C${rZwe})-C${rZwr})`, s.deltaH, 'm', 'MAX(0, (Heff + zw,exc) − zw,ret)');
  const rLfl  = sh1.addCalc('Seepage Flow Path Length', 'Lflow', `C${rDret}+C${rDexc}`, s.Lflow, 'm', 'd_ret + d_exc');
  const rIseep = sh1.addCalc('Hydraulic Exit Gradient', 'i', `IF(AND(C${rSeepFlag}=1,C${rDh}>0,C${rLfl}>0),C${rDh}/C${rLfl},0)`, s.iSeep, '-', 'Δh / Lflow (Ch. 7)', 7);
  const rIc   = sh1.addCalc('Critical Hydraulic Gradient', 'ic', `(C${rGsat}-C${rGw})/C${rGw}`, s.ic, '-', "(γsat − γw) / γw", 7);
  const rFosPip = sh1.addCalc('Piping Factor of Safety (1D Exit Gradient)', 'FOS_pip', `IF(C${rIseep}>0.000001,C${rIc}/C${rIseep},99.9)`, s.fosPiping, '-', 'ic / i ≥ 1.50 (Ch. 7)', 6,
    { t: 'fstr', f: `IF(C${sh1.r + 1}>=C${rFos},"PASS","FAIL")`, v: s.fosPiping >= inp.fosMin ? 'PASS' : 'FAIL', s: s.fosPiping >= inp.fosMin ? 10 : 11 });
  // Fix self-row reference on status above:
  sh1.rows[sh1.rows.length - 1].cells[5].f = `IF(C${rFosPip}>=C${rFos},"PASS","FAIL")`;

  const rUtRet = sh1.addCalc('Pore Water Pressure at Toe (Retained)', 'u_toe,r', `IF(AND(C${rSeepFlag}=1,C${rDh}>0,C${rLfl}>0),IF(AND(C${rDret}>0,C${rDexc}>0),2*C${rGw}*C${rDret}*C${rDexc}/C${rLfl},C${rGw}*C${rDexc}),C${rGw}*C${rDret})`, s.uToe_ret, 'kPa', 'Linear head-drop / hydrostatic');
  const rUtExc = sh1.addCalc('Pore Water Pressure at Toe (Excavated)', 'u_toe,e', `IF(AND(C${rSeepFlag}=1,C${rDh}>0,C${rLfl}>0),C${rUtRet},C${rGw}*C${rDexc})`, s.uToe_exc, 'kPa', 'Continuous at toe under seepage');

  // Earth coeffs: Characteristic & PFM
  const ecChar = buildEarthCoeffFormulas(`C${rPhi}`, `C${rDrA}`, `C${rDrP}`, inp.earthMethod, inp.phi, inp.deltaRatioA, inp.deltaRatioP);
  const rKaC = sh1.addCalc('Characteristic Active Coefficient', 'Ka,char', ecChar.fKa, ecChar.vKa, '-', `${inp.earthMethod.toUpperCase()} (unfactored)`, 7);
  const rKpC = sh1.addCalc('Characteristic Passive Coefficient', 'Kp,char', ecChar.fKp, ecChar.vKp, '-', `${inp.earthMethod.toUpperCase()} (unfactored)`, 7);

  const rPhiD = sh1.addCalc("PFM Design Friction Angle", "φ'd", `DEGREES(ATAN(TAN(RADIANS(C${rPhi}))/C${rGm}))`, res.earth.phiD, 'deg', "atan(tan φ' / γm)");
  const rCohD = sh1.addCalc("PFM Design Cohesion", "c'd", `C${rCoh}/C${rGm}`, res.earth.cD, 'kPa', "c' / γm");
  const rQD   = sh1.addCalc('PFM Design Surcharge', 'qd', `C${rQ}*C${rGfq}`, res.earth.qD, 'kPa', 'q × γf,q');
  const ecPfm = buildEarthCoeffFormulas(`C${rPhiD}`, `C${rDrA}`, `C${rDrP}`, inp.earthMethod, res.earth.phiD, inp.deltaRatioA, inp.deltaRatioP);
  const rKaP = sh1.addCalc('PFM Active Coefficient', 'Ka,PFM', ecPfm.fKa, ecPfm.vKa, '-', 'Factored soil strength (Ch. 6)', 7);
  const rKpP = sh1.addCalc('PFM Passive Coefficient', 'Kp,PFM', ecPfm.fKp, ecPfm.vKp, '-', 'Factored soil strength (Ch. 6)', 7);
  const rOne = sh1.addCalc('Passive Divisor Unity (Internal)', '1', '1', 1, '-', 'Unfactored passive divisor for PFM/char', 9);

  // Build Sheet 2 (PFM Profile) and Sheet 3 (GFM/SLS Profile) referencing Sheet 1 exact cells
  const pfmSheet = buildCantileverProfileSheet('Profile_PFM', {
    Heff: `Cantilever_ELS!$C$${rHeff}`, zPiv: `Cantilever_ELS!$C$${rZpiv}`,
    zwRet: `Cantilever_ELS!$C$${rZwr}`, zwExc: `Cantilever_ELS!$C$${rZwe}`,
    gamma: `Cantilever_ELS!$C$${rGam}`, gammaSat: `Cantilever_ELS!$C$${rGsat}`,
    q: `Cantilever_ELS!$C$${rQD}`, Ka: `Cantilever_ELS!$C$${rKaP}`, Kp: `Cantilever_ELS!$C$${rKpP}`,
    c: `Cantilever_ELS!$C$${rCohD}`, uToeRet: `Cantilever_ELS!$C$${rUtRet}`, uToeExc: `Cantilever_ELS!$C$${rUtExc}`,
    dRet: `Cantilever_ELS!$C$${rDret}`, dExc: `Cantilever_ELS!$C$${rDexc}`, fosPas: `Cantilever_ELS!$C$${rOne}`
  }, 'PFM ULS', {
    Heff: g.Heff, zPiv: g.zPiv, zwRet: inp.zwRet, zwExc: inp.zwExc,
    gamma: inp.gamma, gammaSat: inp.gammaSat, qVal: res.earth.qD,
    Ka: ecPfm.vKa, Kp: ecPfm.vKp, cVal: res.earth.cD,
    uToeRet: s.uToe_ret, uToeExc: s.uToe_exc, dRet: s.dRet, dExc: s.dExc, fosPas: 1.0
  });

  const charSheet = buildCantileverProfileSheet('Profile_Char', {
    Heff: `Cantilever_ELS!$C$${rHeff}`, zPiv: `Cantilever_ELS!$C$${rZpiv}`,
    zwRet: `Cantilever_ELS!$C$${rZwr}`, zwExc: `Cantilever_ELS!$C$${rZwe}`,
    gamma: `Cantilever_ELS!$C$${rGam}`, gammaSat: `Cantilever_ELS!$C$${rGsat}`,
    q: `Cantilever_ELS!$C$${rQ}`, Ka: `Cantilever_ELS!$C$${rKaC}`, Kp: `Cantilever_ELS!$C$${rKpC}`,
    c: `Cantilever_ELS!$C$${rCoh}`, uToeRet: `Cantilever_ELS!$C$${rUtRet}`, uToeExc: `Cantilever_ELS!$C$${rUtExc}`,
    dRet: `Cantilever_ELS!$C$${rDret}`, dExc: `Cantilever_ELS!$C$${rDexc}`, fosPas: `Cantilever_ELS!$C$${rOne}`
  }, 'CHARACTERISTIC / GFM', {
    Heff: g.Heff, zPiv: g.zPiv, zwRet: inp.zwRet, zwExc: inp.zwExc,
    gamma: inp.gamma, gammaSat: inp.gammaSat, qVal: inp.q,
    Ka: ecChar.vKa, Kp: ecChar.vKp, cVal: inp.c,
    uToeRet: s.uToe_ret, uToeExc: s.uToe_exc, dRet: s.dRet, dExc: s.dExc, fosPas: 1.0
  });

  sh1.addSection('3. TOE EMBEDMENT EQUILIBRIUM ABOUT BLUM PIVOT (CH. 6 & 7)', 6);
  const rMactP = sh1.addCalc('PFM Overturning Moment about Pivot', 'Mact,PFM', `SUM(Profile_PFM!L${pfmSheet.firstRow}:L${pfmSheet.lastRow})`, pfmSheet.sumMDrive, 'kNm/m', 'Integrated from Profile_PFM');
  const rMresP = sh1.addCalc('PFM Resisting Moment about Pivot', 'Mres,PFM', `SUM(Profile_PFM!N${pfmSheet.firstRow}:N${pfmSheet.lastRow})`, pfmSheet.sumMRes, 'kNm/m', 'Integrated from Profile_PFM');
  const vUrPfm = pfmSheet.sumMRes > 1e-6 ? pfmSheet.sumMDrive / pfmSheet.sumMRes : 999;
  const rUrPfm = sh1.addCalc('PFM Toe Stability Utilization Ratio', 'UR_PFM', `IF(C${rMresP}>0.0001,C${rMactP}/C${rMresP},999)`, vUrPfm, '-', 'Mact,PFM / Mres,PFM ≤ 1.00 (Ch. 6)', 7,
    { t: 'fstr', f: `IF(C${sh1.r + 1}<=1,"PASS","FAIL")`, v: vUrPfm <= 1 ? 'PASS' : 'FAIL', s: vUrPfm <= 1 ? 10 : 11 });
  sh1.rows[sh1.rows.length - 1].cells[5].f = `IF(C${rUrPfm}<=1,"PASS","FAIL")`;

  const rMactC = sh1.addCalc('Characteristic Overturning Moment', 'Mact,char', `SUM(Profile_Char!L${charSheet.firstRow}:L${charSheet.lastRow})`, charSheet.sumMDrive, 'kNm/m', 'Integrated from Profile_Char');
  const rMresC = sh1.addCalc('Characteristic Resisting Moment', 'Mres,char', `SUM(Profile_Char!N${charSheet.firstRow}:N${charSheet.lastRow})`, charSheet.sumMRes, 'kNm/m', 'Integrated from Profile_Char');
  const vFosGfm = charSheet.sumMDrive > 1e-6 ? charSheet.sumMRes / charSheet.sumMDrive : 99.9;
  const rFosGfm = sh1.addCalc('Global Factor of Safety (GFM)', 'FOS_GFM', `IF(C${rMactC}>0.0001,C${rMresC}/C${rMactC},99.9)`, vFosGfm, '-', 'Mres,char / Mact,char ≥ FOSmin (Ch. 6)', 6,
    { t: 'fstr', f: `IF(C${sh1.r + 1}>=C${rFos},"PASS","FAIL")`, v: vFosGfm >= inp.fosMin ? 'PASS' : 'FAIL', s: vFosGfm >= inp.fosMin ? 10 : 11 });
  sh1.rows[sh1.rows.length - 1].cells[5].f = `IF(C${rFosGfm}>=C${rFos},"PASS","FAIL")`;

  const vUrGfm = vFosGfm > 1e-6 ? inp.fosMin / vFosGfm : 999;
  const rUrGfm = sh1.addCalc('GFM Toe Stability Utilization Ratio', 'UR_GFM', `C${rFos}/MAX(0.001,C${rFosGfm})`, vUrGfm, '-', 'FOSmin / FOS_GFM ≤ 1.00', 7);

  sh1.addSection('4. WALL STRUCTURAL ACTIONS & SECTION CHECK (CH. 7)', 6);
  const rMsls = sh1.addCalc('Working Max Bending Moment (SLS)', 'M_SLS', `MAX(Profile_Char!O${charSheet.firstRow}:O${charSheet.lastRow})`, charSheet.maxM, 'kNm/m', 'Peak moment from Profile_Char');
  const rMpfm = sh1.addCalc('PFM Factored Max Bending Moment', 'M_PFM', `MAX(Profile_PFM!O${pfmSheet.firstRow}:O${pfmSheet.lastRow})`, pfmSheet.maxM, 'kNm/m', 'Peak moment from Profile_PFM');
  const rVsls = sh1.addCalc('Working Max Shear Force (SLS)', 'V_SLS', `MAX(Profile_Char!Q${charSheet.firstRow}:Q${charSheet.lastRow})`, charSheet.maxV, 'kN/m', 'Peak |V(z)| from Profile_Char');
  const rVpfm = sh1.addCalc('PFM Factored Max Shear Force', 'V_PFM', `MAX(Profile_PFM!Q${pfmSheet.firstRow}:Q${pfmSheet.lastRow})`, pfmSheet.maxV, 'kN/m', 'Peak |V(z)| from Profile_PFM');

  const isPFM = inp.designApproach === 'PFM';
  const vMd = isPFM ? Math.max(pfmSheet.maxM, inp.gammaFstr * charSheet.maxM) : inp.gammaFstr * charSheet.maxM;
  const vVd = isPFM ? Math.max(pfmSheet.maxV, inp.gammaFstr * charSheet.maxV) : inp.gammaFstr * charSheet.maxV;
  const rMd = sh1.addCalc('ULS Design Bending Moment', 'Md', isPFM ? `MAX(C${rMpfm},C${rGstr}*C${rMsls})` : `C${rGstr}*C${rMsls}`, vMd, 'kNm/m', isPFM ? 'MAX(M_PFM, γf,str × M_SLS)' : 'γf,str × M_SLS');
  const rVd = sh1.addCalc('ULS Design Shear Force', 'Vd', isPFM ? `MAX(C${rVpfm},C${rGstr}*C${rVsls})` : `C${rGstr}*C${rVsls}`, vVd, 'kN/m', isPFM ? 'MAX(V_PFM, γf,str × V_SLS)' : 'γf,str × V_SLS');

  let rUrM, rUrV, vUrM, vUrV;
  const st = res.structural;
  if (st.type === 'steel') {
    const rPy = sh1.addInput('Wall Steel Design Strength', 'py', st.py_MPa, 'MPa', st.section.name, 14);
    const rZx = sh1.addInput('Wall Elastic/Plastic Modulus', 'Zx', st.section.Zx_cm3_m, 'cm³/m', 'Per linear metre of wall', 14);
    const rAv = sh1.addInput('Wall Shear Area', 'Av', st.section.Av_cm2_m, 'cm²/m', 'Per linear metre of wall');
    const rMc = sh1.addCalc('Wall Moment Capacity', 'Mc', `C${rPy}*C${rZx}/1000`, st.Mc_kNm_m, 'kNm/m', 'py × Zx / 1000 (HK Steel 2011 Cl. 8.2)');
    const rVc = sh1.addCalc('Wall Shear Capacity', 'Vc', `0.6*C${rPy}*C${rAv}*100/1000`, st.Vc_kN_m, 'kN/m', '0.6 × py × Av (HK Steel 2011 Cl. 8.2.1)');
    vUrM = vMd / st.Mc_kNm_m;
    vUrV = vVd / st.Vc_kN_m;
    rUrM = sh1.addCalc('Wall Flexure Utilization Ratio', 'UR_M', `C${rMd}/C${rMc}`, vUrM, '-', 'Md / Mc ≤ 1.00', 7,
      { t: 'fstr', f: `IF(C${sh1.r + 1}<=1,"PASS","FAIL")`, v: vUrM <= 1 ? 'PASS' : 'FAIL', s: vUrM <= 1 ? 10 : 11 });
    sh1.rows[sh1.rows.length - 1].cells[5].f = `IF(C${rUrM}<=1,"PASS","FAIL")`;
    rUrV = sh1.addCalc('Wall Shear Utilization Ratio', 'UR_V', `C${rVd}/C${rVc}`, vUrV, '-', 'Vd / Vc ≤ 1.00', 7,
      { t: 'fstr', f: `IF(C${sh1.r + 1}<=1,"PASS","FAIL")`, v: vUrV <= 1 ? 'PASS' : 'FAIL', s: vUrV <= 1 ? 10 : 11 });
    sh1.rows[sh1.rows.length - 1].cells[5].f = `IF(C${rUrV}<=1,"PASS","FAIL")`;
  } else {
    const rHrc  = sh1.addInput('RC Wall Thickness', 'h', st.rcThickness_mm, 'mm', 'HK CoP Concrete 2013', 14);
    const rCov  = sh1.addInput('Concrete Cover', 'c_nom', st.rcCover_mm, 'mm', 'Exposure cover', 14);
    const rDia  = sh1.addInput('Main Rebar Diameter', 'Ø', st.rcBarDia_mm, 'mm', 'Tension face main bar', 14);
    const rSpa  = sh1.addInput('Main Rebar Spacing', 's', st.rcBarSpacing_mm, 'mm', 'c/c spacing', 14);
    const rFcu  = sh1.addInput('Concrete Cube Strength', 'fcu', st.fcu_MPa, 'MPa', 'HK CoP Concrete 2013', 14);
    const rFy   = sh1.addInput('Rebar Yield Strength', 'fy', st.fy_MPa, 'MPa', 'Grade 500B', 14);
    const rDrc  = sh1.addCalc('Effective Depth', 'd', `C${rHrc}-C${rCov}-C${rDia}/2`, st.d_mm, 'mm', 'h − c − Ø/2', 8);
    const rAs   = sh1.addCalc('Provided Main Steel Area', 'As', `(PI()*C${rDia}^2/4)*(1000/C${rSpa})`, st.As_mm2_m, 'mm²/m', '(πØ²/4) × (1000/s)', 9);
    const rZrc  = sh1.addCalc('Lever Arm', 'z', `MIN(0.95*C${rDrc},C${rDrc}-0.45*MIN(0.5*C${rDrc},0.87*C${rFy}*C${rAs}/(0.45*C${rFcu}*1000*0.9)))`, st.z_mm, 'mm', 'Cl. 6.1.2.4 (x ≤ 0.5d)', 8);
    const rMc   = sh1.addCalc('RC Flexural Capacity', 'Mu', `MIN(0.87*C${rFy}*C${rAs}*C${rZrc}/1000000,0.156*C${rFcu}*1000*C${rDrc}^2/1000000)`, st.Mc_kNm_m, 'kNm/m', 'HK CoP Concrete 2013 Cl. 6.1.2.4');
    const rVcMpa = sh1.addCalc('Design Concrete Shear Stress', 'vc', `(0.79*(MIN(3,MAX(0.15,100*C${rAs}/(1000*C${rDrc})))^(1/3))*MAX(1,(400/C${rDrc})^0.25)/1.25)*((MIN(C${rFcu},40)/25)^(1/3))`, st.vc_MPa, 'MPa', 'Table 6.3', 7);
    const rVc   = sh1.addCalc('RC Shear Capacity', 'Vc', `C${rVcMpa}*1000*C${rDrc}/1000`, st.Vc_kN_m, 'kN/m', 'vc × b × d');
    vUrM = vMd / st.Mc_kNm_m;
    vUrV = vVd / st.Vc_kN_m;
    rUrM = sh1.addCalc('RC Wall Flexure Utilization Ratio', 'UR_M', `C${rMd}/C${rMc}`, vUrM, '-', 'Md / Mu ≤ 1.00', 7,
      { t: 'fstr', f: `IF(C${sh1.r + 1}<=1,"PASS","FAIL")`, v: vUrM <= 1 ? 'PASS' : 'FAIL', s: vUrM <= 1 ? 10 : 11 });
    sh1.rows[sh1.rows.length - 1].cells[5].f = `IF(C${rUrM}<=1,"PASS","FAIL")`;
    rUrV = sh1.addCalc('RC Wall Shear Utilization Ratio', 'UR_V', `C${rVd}/C${rVc}`, vUrV, '-', 'Vd / Vc ≤ 1.00', 7,
      { t: 'fstr', f: `IF(C${sh1.r + 1}<=1,"PASS","FAIL")`, v: vUrV <= 1 ? 'PASS' : 'FAIL', s: vUrV <= 1 ? 10 : 11 });
    sh1.rows[sh1.rows.length - 1].cells[5].f = `IF(C${rUrV}<=1,"PASS","FAIL")`;
  }

  sh1.addSection(`5. OVERALL DESIGN VERDICT (GOVERNING APPROACH: ${inp.designApproach})`, 6);
  const rUrEmbGov = isPFM ? rUrPfm : rUrGfm;
  const vUrEmbGov = isPFM ? vUrPfm : vUrGfm;
  const vUrPip = s.hasSeepageHead ? (isPFM ? (s.iSeep / Math.max(1e-6, 0.67 * s.ic)) : (inp.fosMin / Math.max(0.001, s.fosPiping))) : 0;
  const rUrPip = sh1.addCalc(
    isPFM ? 'Piping Utilization Ratio (PFM Table 6.2 Note 1, γm=0.67)' : 'Piping Utilization Ratio (GFM)',
    'UR_pip',
    isPFM ? `IF(AND(C${rSeepFlag}=1,C${rDh}>0.01),C${rIseep}/MAX(0.000001,0.67*C${rIc}),0)` : `IF(AND(C${rSeepFlag}=1,C${rDh}>0.01),C${rFos}/MAX(0.001,C${rFosPip}),0)`,
    vUrPip, '-', isPFM ? 'i / (0.67 × ic) ≤ 1.00 (Table 6.2 Note 1)' : 'FOSmin / FOS_pip ≤ 1.00 (GFM)', 7
  );
  const vGov = Math.max(vUrEmbGov, vUrM, vUrV, vUrPip);
  const rGov = sh1.addCalc('Governing Overall Utilization Ratio', 'UR_max', `MAX(C${rUrEmbGov},C${rUrM},C${rUrV},C${rUrPip})`, vGov, '-', `MAX(UR_${inp.designApproach}, UR_M, UR_V, UR_pip) ≤ 1.00`, 7,
    { t: 'fstr', f: `IF(C${sh1.r + 1}<=1,"PASS","FAIL")`, v: vGov <= 1 ? 'PASS' : 'FAIL', s: vGov <= 1 ? 10 : 11 });
  sh1.rows[sh1.rows.length - 1].cells[5].f = `IF(C${rGov}<=1,"PASS","FAIL")`;

  return assembleWorkbookBytes([sh1, pfmSheet.sheet, charSheet.sheet]);
}

// ==================== 2. STRUTTED ELS WORKBOOK ====================
function buildStruttedProfileSheet(sheetName, ref, modeTag, params) {
  const sh = new SheetBuilder(sheetName, [10, 10, 10, 10, 11, 11, 11, 11, 11, 11, 12, 12, 12, 12]);
  sh.addBanner(`GEO PUB 1/2023 — STRUTTED WALL TOE EQUILIBRIUM BELOW LOWEST STRUT (${modeTag})`, 14);
  sh.addHeader([
    'Slice', 'z1 (m)', 'z2 (m)', 'dz (m)',
    'ua_mid', 'up_mid', 'pa_mid', 'pp_mid',
    'pDrive', 'pRes', 'dF_drive', 'dM_drive', 'dF_res', 'dM_res'
  ]);

  const nAbove = 15, nBelow = 20;
  const { zBot, Heff, L, zwRet, zwExc, gamma, gammaSat, qVal, Ka, Kp, cVal, uToeRet, uToeExc, dRet, dExc } = params;
  const Kac = 2 * Math.sqrt(Ka), Kpc = 2 * Math.sqrt(Kp);
  const firstRow = sh.r + 1;
  let sumFd = 0, sumMd = 0, sumFr = 0, sumMr = 0;

  for (let idx = 0; idx < nAbove + nBelow; idx++) {
    const isAbove = idx < nAbove;
    const row = sh.nextRow();
    const r = row.r;
    const fZ1 = isAbove
      ? `${ref.zBot}+(${ref.Heff}-${ref.zBot})*${idx}/${nAbove}`
      : `${ref.Heff}+(${ref.L}-${ref.Heff})*${idx - nAbove}/${nBelow}`;
    const fZ2 = isAbove
      ? `${ref.zBot}+(${ref.Heff}-${ref.zBot})*${idx + 1}/${nAbove}`
      : `${ref.Heff}+(${ref.L}-${ref.Heff})*${idx - nAbove + 1}/${nBelow}`;

    const z1 = isAbove ? zBot + (Heff - zBot) * idx / nAbove : Heff + (L - Heff) * (idx - nAbove) / nBelow;
    const z2 = isAbove ? zBot + (Heff - zBot) * (idx + 1) / nAbove : Heff + (L - Heff) * (idx - nAbove + 1) / nBelow;
    const dz = z2 - z1;
    const zm = 0.5 * (z1 + z2);

    const fZm = `(B${r}+C${r})/2`;
    const fUa = `IF(AND(${fZm}>${ref.zwRet},${ref.dRet}>0),${ref.uToeRet}*(${fZm}-${ref.zwRet})/${ref.dRet},0)`;
    const vUa = (zm > zwRet && dRet > 0) ? uToeRet * (zm - zwRet) / dRet : 0;

    const fUp = `IF(AND(${fZm}>${ref.Heff}+${ref.zwExc},${ref.dExc}>0),${ref.uToeExc}*(${fZm}-(${ref.Heff}+${ref.zwExc}))/${ref.dExc},0)`;
    const vUp = (zm > Heff + zwExc && dExc > 0) ? uToeExc * (zm - (Heff + zwExc)) / dExc : 0;

    const fSvRet = `${ref.gamma}*MIN(${fZm},${ref.zwRet})+${ref.gammaSat}*MAX(0,${fZm}-${ref.zwRet})+${ref.q}`;
    const vSvRet = gamma * Math.min(zm, zwRet) + gammaSat * Math.max(0, zm - zwRet) + qVal;
    const fPa = `MAX(0,${ref.Ka}*MAX(0,${fSvRet}-E${r})-2*SQRT(${ref.Ka})*${ref.c})`;
    const vPa = Math.max(0, Ka * Math.max(0, vSvRet - vUa) - Kac * cVal);

    const fPp = isAbove
      ? `0`
      : `MAX(0,${ref.Kp}*MAX(0,${ref.gamma}*MIN(${fZm}-${ref.Heff},${ref.zwExc})+${ref.gammaSat}*MAX(0,${fZm}-${ref.Heff}-${ref.zwExc})-F${r})+2*SQRT(${ref.Kp})*${ref.c})`;
    let vPp = 0;
    if (!isAbove) {
      const y = zm - Heff;
      const svExc = gamma * Math.min(y, zwExc) + gammaSat * Math.max(0, y - zwExc);
      vPp = Math.max(0, Kp * Math.max(0, svExc - vUp) + Kpc * cVal);
    }

    const vDrive = vPa + Math.max(0, vUa - vUp);
    const vRes   = vPp + Math.max(0, vUp - vUa);
    const vFd = vDrive * dz, vMd = vFd * (zm - zBot);
    const vFr = vRes * dz,   vMr = vFr * (zm - zBot);

    sumFd += vFd; sumMd += vMd; sumFr += vFr; sumMr += vMr;

    sh.setCell(row, 1,  { t: 'num', v: idx + 1, s: 9 });
    sh.setCell(row, 2,  { t: 'fnum', f: fZ1, v: z1, s: 6 });
    sh.setCell(row, 3,  { t: 'fnum', f: fZ2, v: z2, s: 6 });
    sh.setCell(row, 4,  { t: 'fnum', f: `C${r}-B${r}`, v: dz, s: 7 });
    sh.setCell(row, 5,  { t: 'fnum', f: fUa, v: vUa, s: 6 });
    sh.setCell(row, 6,  { t: 'fnum', f: fUp, v: vUp, s: 6 });
    sh.setCell(row, 7,  { t: 'fnum', f: fPa, v: vPa, s: 6 });
    sh.setCell(row, 8,  { t: 'fnum', f: fPp, v: vPp, s: 6 });
    sh.setCell(row, 9,  { t: 'fnum', f: `G${r}+MAX(0,E${r}-F${r})`, v: vDrive, s: 6 });
    sh.setCell(row, 10, { t: 'fnum', f: `H${r}+MAX(0,F${r}-E${r})`, v: vRes, s: 6 });
    sh.setCell(row, 11, { t: 'fnum', f: `I${r}*D${r}`, v: vFd, s: 6 });
    sh.setCell(row, 12, { t: 'fnum', f: `K${r}*(${fZm}-${ref.zBot})`, v: vMd, s: 6 });
    sh.setCell(row, 13, { t: 'fnum', f: `J${r}*D${r}`, v: vFr, s: 6 });
    sh.setCell(row, 14, { t: 'fnum', f: `M${r}*(${fZm}-${ref.zBot})`, v: vMr, s: 6 });
  }
  return { sheet: sh, firstRow, lastRow: sh.r, sumFd, sumMd, sumFr, sumMr };
}

function buildStruttedWorkbook(res) {
  const inp = res.inputs;
  const g = res.geometry;
  const s = res.seepage;
  const sh1 = new SheetBuilder('Strutted_ELS', [38, 14, 16, 12, 42, 14]);
  sh1.addBanner(`HK GEO PUBLICATION NO. 1/2023 — MULTI-PROPPED STRUTTED ELS DESIGN (${inp.projectRef})`, 6);
  sh1.addHeader(['Parameter / Calculation Step', 'Symbol', 'Value', 'Unit', 'Formula / Code Basis', 'Status / Type']);

  sh1.addSection('1. DESIGN INPUTS (BLUE CELLS ONLY)', 6);
  const rHe   = sh1.addInput('Excavation Depth', 'He', inp.He, 'm', 'GEO Pub 1/2023 Ch. 3');
  const rD    = sh1.addInput('Embedment Depth', 'D', inp.D, 'm', 'Wall penetration below formation');
  const rOv   = sh1.addInput('Overdig Allowance', 'ΔH', inp.overdig, 'm', 'Unplanned excavation sensitivity');
  const rZbot = sh1.addInput('Lowest Strut Depth (Toe Pivot)', 'z_bot', g.zBot, 'm', `Level S${g.struts.length} of ${g.struts.length}`);
  const rSh   = sh1.addInput('Horizontal Strut Spacing', 'Sh', inp.Sh, 'm', 'c/c spacing along waler');
  const rLeff = sh1.addInput('Strut Effective Buckling Length', 'Leff', inp.LeffStrut, 'm', 'Unbraced length between king posts/walls');
  const rEcc  = sh1.addInput('Strut Load Eccentricity', 'e', inp.strutEcc_mm, 'mm', 'Nominal bearing eccentricity');
  const rZwr  = sh1.addInput('Retained DGWL Depth', 'zw,ret', inp.zwRet, 'm', 'Below ground level');
  const rZwe  = sh1.addInput('Excavation WT Depth', 'zw,exc', inp.zwExc, 'm', 'Below effective formation');
  const rGam  = sh1.addInput('Bulk Soil Unit Weight', 'γ', inp.gamma, 'kN/m³', 'Above WT');
  const rGsat = sh1.addInput('Saturated Soil Unit Weight', 'γsat', inp.gammaSat, 'kN/m³', 'Below WT');
  const rPhi  = sh1.addInput("Effective Friction Angle", "φ'", inp.phi, 'deg', 'Drained shear strength');
  const rCoh  = sh1.addInput("Effective Cohesion", "c'", inp.c, 'kPa', 'Drained effective cohesion');
  const rQ    = sh1.addInput('Surface Surcharge', 'q', inp.q, 'kPa', 'Operational surcharge (Ch. 4)');
  const rDrA  = sh1.addInput("Active Wall Friction Ratio", "δa/φ'", inp.deltaRatioA, '-', 'Ch. 4', 13);
  const rDrP  = sh1.addInput("Passive Wall Friction Ratio", "δp/φ'", inp.deltaRatioP, '-', 'Ch. 4 (≤ 1/3 recommended)', 13);
  const rGm   = sh1.addInput('PFM Material Factor', 'γm', inp.gammaM, '-', 'Ch. 6 (default 1.2)');
  const rGfq  = sh1.addInput('PFM Surcharge Factor', 'γf,q', inp.gammaFq, '-', 'Ch. 6 (1.3–1.5)');
  const rGstr = sh1.addInput('Structural Load Factor', 'γf,str', inp.gammaFstr, '-', 'HK CoP Steel 2011 / Concrete 2013');
  const rFos  = sh1.addInput('Minimum Global FOS (GFM)', 'FOSmin', inp.fosMin, '-', 'GEO Pub 1/2023 unified FOS = 1.5');
  const rSeepFlag = sh1.addInput('Seepage Mode Flag (1=Seepage, 0=Hydrostatic)', 'modeW', inp.waterMode === 'seepage' ? 1 : 0, '-', '1=Linear drop, 0=Hydrostatic', 14);
  const rGw   = sh1.addInput('Unit Weight of Water', 'γw', GAMMA_W, 'kN/m³', 'Constant');

  sh1.addSection('2. GEOMETRY, SEEPAGE & EARTH PRESSURE COEFFICIENTS', 6);
  const rHeff = sh1.addCalc('Effective Excavation Depth', 'Heff', `C${rHe}+C${rOv}`, g.Heff, 'm', 'He + ΔH');
  const rDeff = sh1.addCalc('Effective Embedment Depth', 'Deff', `C${rD}-C${rOv}`, g.Deff, 'm', 'D − ΔH');
  const rL    = sh1.addCalc('Total Wall Length', 'L', `C${rHeff}+C${rDeff}`, g.L, 'm', 'Heff + Deff');
  const rDret = sh1.addCalc('Submerged Depth (Retained)', 'd_ret', `MAX(0,C${rL}-C${rZwr})`, s.dRet, 'm', 'MAX(0, L − zw,ret)');
  const rDexc = sh1.addCalc('Submerged Depth (Excavation)', 'd_exc', `MAX(0,C${rDeff}-C${rZwe})`, s.dExc, 'm', 'MAX(0, Deff − zw,exc)');
  const rDh   = sh1.addCalc('Net Hydraulic Head Difference', 'Δh', `MAX(0,(C${rHeff}+C${rZwe})-C${rZwr})`, s.deltaH, 'm', 'MAX(0, (Heff + zw,exc) − zw,ret)');
  const rLfl  = sh1.addCalc('Seepage Flow Path Length', 'Lflow', `C${rDret}+C${rDexc}`, s.Lflow, 'm', 'd_ret + d_exc');
  const rIseep = sh1.addCalc('Hydraulic Exit Gradient', 'i', `IF(AND(C${rSeepFlag}=1,C${rDh}>0,C${rLfl}>0),C${rDh}/C${rLfl},0)`, s.iSeep, '-', 'Δh / Lflow', 7);
  const rIc   = sh1.addCalc('Critical Hydraulic Gradient', 'ic', `(C${rGsat}-C${rGw})/C${rGw}`, s.ic, '-', '(γsat − γw) / γw', 7);
  const rFosPip = sh1.addCalc('Piping Factor of Safety', 'FOS_pip', `IF(C${rIseep}>0.000001,C${rIc}/C${rIseep},99.9)`, s.fosPiping, '-', 'ic / i ≥ 1.50 (Ch. 7)', 6,
    { t: 'fstr', f: `IF(C${sh1.r + 1}>=C${rFos},"PASS","FAIL")`, v: s.fosPiping >= inp.fosMin ? 'PASS' : 'FAIL', s: s.fosPiping >= inp.fosMin ? 10 : 11 });
  sh1.rows[sh1.rows.length - 1].cells[5].f = `IF(C${rFosPip}>=C${rFos},"PASS","FAIL")`;

  const rUtRet = sh1.addCalc('Toe Pore Pressure (Retained)', 'u_toe,r', `IF(AND(C${rSeepFlag}=1,C${rDh}>0,C${rLfl}>0),IF(AND(C${rDret}>0,C${rDexc}>0),2*C${rGw}*C${rDret}*C${rDexc}/C${rLfl},C${rGw}*C${rDexc}),C${rGw}*C${rDret})`, s.uToe_ret, 'kPa', 'Linear head drop / hydrostatic');
  const rUtExc = sh1.addCalc('Toe Pore Pressure (Excavated)', 'u_toe,e', `IF(AND(C${rSeepFlag}=1,C${rDh}>0,C${rLfl}>0),C${rUtRet},C${rGw}*C${rDexc})`, s.uToe_exc, 'kPa', 'Continuous under seepage');

  const ecChar = buildEarthCoeffFormulas(`C${rPhi}`, `C${rDrA}`, `C${rDrP}`, inp.earthMethod, inp.phi, inp.deltaRatioA, inp.deltaRatioP);
  const rKaC = sh1.addCalc('Characteristic Active Coeff.', 'Ka,char', ecChar.fKa, ecChar.vKa, '-', inp.earthMethod.toUpperCase(), 7);
  const rKpC = sh1.addCalc('Characteristic Passive Coeff.', 'Kp,char', ecChar.fKp, ecChar.vKp, '-', inp.earthMethod.toUpperCase(), 7);
  const rPhiD = sh1.addCalc("PFM Design Friction Angle", "φ'd", `DEGREES(ATAN(TAN(RADIANS(C${rPhi}))/C${rGm}))`, res.earth.phiD, 'deg', "atan(tan φ'/γm)");
  const rCohD = sh1.addCalc("PFM Design Cohesion", "c'd", `C${rCoh}/C${rGm}`, res.earth.cD, 'kPa', "c'/γm");
  const rQD   = sh1.addCalc('PFM Design Surcharge', 'qd', `C${rQ}*C${rGfq}`, res.earth.qD, 'kPa', 'q × γf,q');
  const ecPfm = buildEarthCoeffFormulas(`C${rPhiD}`, `C${rDrA}`, `C${rDrP}`, inp.earthMethod, res.earth.phiD, inp.deltaRatioA, inp.deltaRatioP);
  const rKaP = sh1.addCalc('PFM Active Coeff.', 'Ka,PFM', ecPfm.fKa, ecPfm.vKa, '-', 'Ch. 6 factored strength', 7);
  const rKpP = sh1.addCalc('PFM Passive Coeff.', 'Kp,PFM', ecPfm.fKp, ecPfm.vKp, '-', 'Ch. 6 factored strength', 7);

  // Build Toe Equilibrium integration sheets
  const toePfm = buildStruttedProfileSheet('Toe_PFM', {
    zBot: `Strutted_ELS!$C$${rZbot}`, Heff: `Strutted_ELS!$C$${rHeff}`, L: `Strutted_ELS!$C$${rL}`,
    zwRet: `Strutted_ELS!$C$${rZwr}`, zwExc: `Strutted_ELS!$C$${rZwe}`,
    gamma: `Strutted_ELS!$C$${rGam}`, gammaSat: `Strutted_ELS!$C$${rGsat}`,
    q: `Strutted_ELS!$C$${rQD}`, Ka: `Strutted_ELS!$C$${rKaP}`, Kp: `Strutted_ELS!$C$${rKpP}`,
    c: `Strutted_ELS!$C$${rCohD}`, uToeRet: `Strutted_ELS!$C$${rUtRet}`, uToeExc: `Strutted_ELS!$C$${rUtExc}`,
    dRet: `Strutted_ELS!$C$${rDret}`, dExc: `Strutted_ELS!$C$${rDexc}`
  }, 'PFM', {
    zBot: g.zBot, Heff: g.Heff, L: g.L, zwRet: inp.zwRet, zwExc: inp.zwExc,
    gamma: inp.gamma, gammaSat: inp.gammaSat, qVal: res.earth.qD,
    Ka: ecPfm.vKa, Kp: ecPfm.vKp, cVal: res.earth.cD,
    uToeRet: s.uToe_ret, uToeExc: s.uToe_exc, dRet: s.dRet, dExc: s.dExc
  });

  const toeChar = buildStruttedProfileSheet('Toe_Char', {
    zBot: `Strutted_ELS!$C$${rZbot}`, Heff: `Strutted_ELS!$C$${rHeff}`, L: `Strutted_ELS!$C$${rL}`,
    zwRet: `Strutted_ELS!$C$${rZwr}`, zwExc: `Strutted_ELS!$C$${rZwe}`,
    gamma: `Strutted_ELS!$C$${rGam}`, gammaSat: `Strutted_ELS!$C$${rGsat}`,
    q: `Strutted_ELS!$C$${rQ}`, Ka: `Strutted_ELS!$C$${rKaC}`, Kp: `Strutted_ELS!$C$${rKpC}`,
    c: `Strutted_ELS!$C$${rCoh}`, uToeRet: `Strutted_ELS!$C$${rUtRet}`, uToeExc: `Strutted_ELS!$C$${rUtExc}`,
    dRet: `Strutted_ELS!$C$${rDret}`, dExc: `Strutted_ELS!$C$${rDexc}`
  }, 'CHARACTERISTIC / GFM', {
    zBot: g.zBot, Heff: g.Heff, L: g.L, zwRet: inp.zwRet, zwExc: inp.zwExc,
    gamma: inp.gamma, gammaSat: inp.gammaSat, qVal: inp.q,
    Ka: ecChar.vKa, Kp: ecChar.vKp, cVal: inp.c,
    uToeRet: s.uToe_ret, uToeExc: s.uToe_exc, dRet: s.dRet, dExc: s.dExc
  });

  sh1.addSection('3. FREE-EARTH TOE EQUILIBRIUM ABOUT LOWEST STRUT (CH. 6 & 7)', 6);
  const rMactP = sh1.addCalc('PFM Driving Moment about Lowest Strut', 'Mact,PFM', `SUM(Toe_PFM!L${toePfm.firstRow}:L${toePfm.lastRow})`, toePfm.sumMd, 'kNm/m', 'Integrated from Toe_PFM');
  const rMresP = sh1.addCalc('PFM Resisting Moment about Lowest Strut', 'Mres,PFM', `SUM(Toe_PFM!N${toePfm.firstRow}:N${toePfm.lastRow})`, toePfm.sumMr, 'kNm/m', 'Integrated from Toe_PFM');
  const vUrToeP = toePfm.sumMr > 1e-6 ? toePfm.sumMd / toePfm.sumMr : 999;
  const rUrToeP = sh1.addCalc('PFM Toe Stability UR', 'UR_toe,PFM', `IF(C${rMresP}>0.0001,C${rMactP}/C${rMresP},999)`, vUrToeP, '-', 'Mact,PFM / Mres,PFM ≤ 1.00', 7,
    { t: 'fstr', f: `IF(C${sh1.r + 1}<=1,"PASS","FAIL")`, v: vUrToeP <= 1 ? 'PASS' : 'FAIL', s: vUrToeP <= 1 ? 10 : 11 });
  sh1.rows[sh1.rows.length - 1].cells[5].f = `IF(C${rUrToeP}<=1,"PASS","FAIL")`;

  const rMactC = sh1.addCalc('Characteristic Driving Moment', 'Mact,char', `SUM(Toe_Char!L${toeChar.firstRow}:L${toeChar.lastRow})`, toeChar.sumMd, 'kNm/m', 'Integrated from Toe_Char');
  const rMresC = sh1.addCalc('Characteristic Resisting Moment', 'Mres,char', `SUM(Toe_Char!N${toeChar.firstRow}:N${toeChar.lastRow})`, toeChar.sumMr, 'kNm/m', 'Integrated from Toe_Char');
  const vFosToeG = toeChar.sumMd > 1e-6 ? toeChar.sumMr / toeChar.sumMd : 99.9;
  const rFosToeG = sh1.addCalc('GFM Toe Factor of Safety', 'FOS_GFM', `IF(C${rMactC}>0.0001,C${rMresC}/C${rMactC},99.9)`, vFosToeG, '-', 'Mres,char / Mact,char ≥ FOSmin', 6,
    { t: 'fstr', f: `IF(C${sh1.r + 1}>=C${rFos},"PASS","FAIL")`, v: vFosToeG >= inp.fosMin ? 'PASS' : 'FAIL', s: vFosToeG >= inp.fosMin ? 10 : 11 });
  sh1.rows[sh1.rows.length - 1].cells[5].f = `IF(C${rFosToeG}>=C${rFos},"PASS","FAIL")`;
  const vUrToeG = inp.fosMin / Math.max(0.001, vFosToeG);
  const rUrToeG = sh1.addCalc('GFM Toe Stability UR', 'UR_toe,GFM', `C${rFos}/MAX(0.001,C${rFosToeG})`, vUrToeG, '-', 'FOSmin / FOS_GFM ≤ 1.00', 7);

  sh1.addSection('4. GOVERNING STRUT BUCKLING CHECK (HK COP STEEL 2011 CL. 8.7.5–8.7.6)', 6);
  const gs = res.govStrut;
  const sc = gs.strutCheck;
  const rRgov = sh1.addInput(`Governing Strut Line Load (Level S${gs.level})`, 'R_ULS', Number(gs.R_uls_m.toFixed(2)), 'kN/m', `From multi-span & Terzaghi-Peck envelope (S${gs.level} @ ${gs.z}m)`);
  const rFtmp = sh1.addInput('Thermal Axial Load (if ΔT > 0)', 'F_temp', Number(res.thermal.F_temp_kN.toFixed(2)), 'kN', `ΔT = ${res.thermal.deltaT_C}°C, kT = ${res.thermal.kRestraint}`);
  const vFsCalc = Number(gs.R_uls_m.toFixed(2)) * inp.Sh + Number(res.thermal.F_temp_kN.toFixed(2));
  const rFs   = sh1.addCalc('Governing Strut ULS Axial Force', 'Fs,d', `C${rRgov}*C${rSh}+C${rFtmp}`, vFsCalc, 'kN', 'R_ULS × Sh + F_temp');

  const rSpy  = sh1.addInput('Strut Steel Design Strength', 'py', sc.py_MPa, 'MPa', sc.section.name, 14);
  const rAg   = sh1.addInput('Strut Gross Area', 'Ag', sc.section.A_cm2, 'cm²', `Curve ${sc.section.curve} (a0 = ${sc.section.a0})`);
  const rRy   = sh1.addInput('Strut Minor Radius of Gyration', 'ry', sc.section.ry_cm, 'cm', 'Minor axis buckling');
  const rSxs  = sh1.addInput('Strut Plastic Modulus', 'Sx', sc.section.Sx_cm3, 'cm³', 'For eccentric moment Mc', 14);
  const rA0   = sh1.addInput('Perry-Robertson Constant', 'a0', sc.section.a0, '-', `HK CoP Steel 2011 Table 8.7 (curve ${sc.section.curve})`);
  const rEst  = sh1.addInput('Steel Elastic Modulus', 'E', E_STEEL_GPA * 1000, 'MPa', '205,000 MPa (Cl. 3.1.6)', 14);

  const rLam  = sh1.addCalc('Slenderness Ratio', 'λ', `(C${rLeff}*1000)/(C${rRy}*10)`, sc.lambda, '-', 'Leff / ry', 8);
  const rLam0 = sh1.addCalc('Limiting Slenderness', 'λ0', `0.2*SQRT(PI()^2*C${rEst}/C${rSpy})`, sc.lambda0, '-', '0.2 × √(π²E / py)', 8);
  const rPE   = sh1.addCalc('Euler Buckling Stress', 'pE', `PI()^2*C${rEst}/(C${rLam}^2)`, sc.pE, 'MPa', 'π²E / λ²');
  const rEta  = sh1.addCalc('Perry Factor', 'η', `MAX(0,C${rA0}*(C${rLam}-C${rLam0})/1000)`, sc.eta, '-', 'a0 × (λ − λ0) / 1000', 7);
  const rPhiP = sh1.addCalc('Auxiliary Factor φ', 'φ', `0.5*(C${rSpy}+(C${rEta}+1)*C${rPE})`, sc.phi, 'MPa', '0.5 × [py + (η+1)pE]');
  const rPc   = sh1.addCalc('Compressive Strength', 'pc', `C${rPE}*C${rSpy}/(C${rPhiP}+SQRT(MAX(0,C${rPhiP}^2-C${rPE}*C${rSpy})))`, sc.pc, 'MPa', 'HK CoP Steel 2011 Appendix 8.1');
  const rPcap = sh1.addCalc('Strut Axial Buckling Capacity', 'Pc', `C${rAg}*100*C${rPc}/1000`, sc.Pc_kN, 'kN', 'Ag × pc');
  const vMe   = vFsCalc * (inp.strutEcc_mm / 1000);
  const rMe   = sh1.addCalc('Eccentricity Bending Moment', 'Me', `C${rFs}*C${rEcc}/1000`, vMe, 'kNm', 'Fs,d × e');
  const rMcs  = sh1.addCalc('Strut Moment Capacity', 'Mc', `C${rSpy}*C${rSxs}/1000`, sc.Mc_kNm, 'kNm', 'py × Sx');
  const vUrStrut = vFsCalc / sc.Pc_kN + vMe / sc.Mc_kNm;
  const rUrStrut = sh1.addCalc('Strut Combined Utilization Ratio', 'UR_strut', `C${rFs}/C${rPcap}+C${rMe}/C${rMcs}`, vUrStrut, '-', 'Fs,d/Pc + Me/Mc ≤ 1.00', 7,
    { t: 'fstr', f: `IF(C${sh1.r + 1}<=1,"PASS","FAIL")`, v: vUrStrut <= 1 ? 'PASS' : 'FAIL', s: vUrStrut <= 1 ? 10 : 11 });
  sh1.rows[sh1.rows.length - 1].cells[5].f = `IF(C${rUrStrut}<=1,"PASS","FAIL")`;

  sh1.addSection('5. GOVERNING WALER BEAM CHECK (HK COP STEEL 2011 CL. 8.2)', 6);
  const wc = res.govWaler.walerCheck;
  const rSw  = sh1.addInput('Waler Plastic Modulus', 'Sx,w', wc.section.Sx_cm3, 'cm³', wc.section.name, 14);
  const rAvw = sh1.addInput('Waler Shear Area', 'Av,w', wc.section.Av_cm2, 'cm²', wc.section.name);
  const vMw  = Number(gs.R_uls_m.toFixed(2)) * inp.Sh * inp.Sh / 10;
  const vVw  = 0.6 * Number(gs.R_uls_m.toFixed(2)) * inp.Sh;
  const rMw  = sh1.addCalc('Waler Continuous Bending Moment', 'Mw', `C${rRgov}*C${rSh}^2/10`, vMw, 'kNm', 'w × Sh² / 10 (continuous bays)');
  const rVw  = sh1.addCalc('Waler Continuous Shear Force', 'Vw', `0.6*C${rRgov}*C${rSh}`, vVw, 'kN', '0.6 × w × Sh');
  const rMcw = sh1.addCalc('Waler Moment Capacity', 'Mc,w', `C${rSpy}*C${rSw}/1000`, wc.Mc_kNm, 'kNm', 'py × Sx,w');
  const rVcw = sh1.addCalc('Waler Shear Capacity', 'Vc,w', `0.6*C${rSpy}*C${rAvw}*100/1000`, wc.Vc_kN, 'kN', '0.6 × py × Av,w');
  const vUrWal = Math.max(vMw / wc.Mc_kNm, vVw / wc.Vc_kN);
  const rUrWal = sh1.addCalc('Waler Governing Utilization Ratio', 'UR_waler', `MAX(C${rMw}/C${rMcw},C${rVw}/C${rVcw})`, vUrWal, '-', 'MAX(Mw/Mc,w, Vw/Vc,w) ≤ 1.00', 7,
    { t: 'fstr', f: `IF(C${sh1.r + 1}<=1,"PASS","FAIL")`, v: vUrWal <= 1 ? 'PASS' : 'FAIL', s: vUrWal <= 1 ? 10 : 11 });
  sh1.rows[sh1.rows.length - 1].cells[5].f = `IF(C${rUrWal}<=1,"PASS","FAIL")`;

  sh1.addSection('6. EMBEDDED WALL SECTION CHECK & OVERALL VERDICT', 6);
  const ws = res.wallStruct;
  const rMdW = sh1.addInput('Wall ULS Design Moment (Multi-Span Envelope)', 'Md,wall', Number(res.actions.Md_kNm_m.toFixed(2)), 'kNm/m', `Peak at z = ${res.actions.z_Mmax.toFixed(2)} m`);
  const rVdW = sh1.addInput('Wall ULS Design Shear (Multi-Span Envelope)', 'Vd,wall', Number(res.actions.Vd_kN_m.toFixed(2)), 'kN/m', `Peak at z = ${res.actions.z_Vmax.toFixed(2)} m`);
  let rMcW, rVcW, vMcW, vVcW;
  if (ws.type === 'steel') {
    const rWpy = sh1.addInput('Wall Steel py', 'py,w', ws.py_MPa, 'MPa', ws.section.name, 14);
    const rWzx = sh1.addInput('Wall Section Modulus Zx', 'Zx,w', ws.section.Zx_cm3_m, 'cm³/m', ws.section.name, 14);
    const rWav = sh1.addInput('Wall Shear Area Av', 'Av,w', ws.section.Av_cm2_m, 'cm²/m', ws.section.name);
    rMcW = sh1.addCalc('Wall Moment Capacity', 'Mc,wall', `C${rWpy}*C${rWzx}/1000`, ws.Mc_kNm_m, 'kNm/m', 'py × Zx');
    rVcW = sh1.addCalc('Wall Shear Capacity', 'Vc,wall', `0.6*C${rWpy}*C${rWav}*100/1000`, ws.Vc_kN_m, 'kN/m', '0.6 × py × Av');
    vMcW = ws.Mc_kNm_m; vVcW = ws.Vc_kN_m;
  } else {
    const rHrc = sh1.addInput('RC Wall Thickness', 'h', ws.rcThickness_mm, 'mm', 'RC Diaphragm/Secant Wall', 14);
    const rCov = sh1.addInput('RC Cover', 'c_nom', ws.rcCover_mm, 'mm', '', 14);
    const rDia = sh1.addInput('RC Main Bar Dia', 'Ø', ws.rcBarDia_mm, 'mm', '', 14);
    const rSpa = sh1.addInput('RC Main Bar Spacing', 's', ws.rcBarSpacing_mm, 'mm', '', 14);
    const rFcu = sh1.addInput('Concrete fcu', 'fcu', ws.fcu_MPa, 'MPa', '', 14);
    const rFy  = sh1.addInput('Rebar fy', 'fy', ws.fy_MPa, 'MPa', '', 14);
    const rDrc = sh1.addCalc('Effective Depth d', 'd', `C${rHrc}-C${rCov}-C${rDia}/2`, ws.d_mm, 'mm', 'h − c − Ø/2', 8);
    const rAs  = sh1.addCalc('Main Steel Area As', 'As', `(PI()*C${rDia}^2/4)*(1000/C${rSpa})`, ws.As_mm2_m, 'mm²/m', 'per m', 9);
    const rZrc = sh1.addCalc('Lever Arm z', 'z', `MIN(0.95*C${rDrc},C${rDrc}-0.45*MIN(0.5*C${rDrc},0.87*C${rFy}*C${rAs}/(0.45*C${rFcu}*1000*0.9)))`, ws.z_mm, 'mm', 'Cl. 6.1.2.4', 8);
    rMcW = sh1.addCalc('RC Wall Moment Capacity', 'Mu,wall', `MIN(0.87*C${rFy}*C${rAs}*C${rZrc}/1000000,0.156*C${rFcu}*1000*C${rDrc}^2/1000000)`, ws.Mc_kNm_m, 'kNm/m', 'HK CoP Concrete 2013');
    const rVcM = sh1.addCalc('Concrete Shear Stress vc', 'vc', `(0.79*(MIN(3,MAX(0.15,100*C${rAs}/(1000*C${rDrc})))^(1/3))*MAX(1,(400/C${rDrc})^0.25)/1.25)*((MIN(C${rFcu},40)/25)^(1/3))`, ws.vc_MPa, 'MPa', 'Table 6.3', 7);
    rVcW = sh1.addCalc('RC Wall Shear Capacity', 'Vc,wall', `C${rVcM}*1000*C${rDrc}/1000`, ws.Vc_kN_m, 'kN/m', 'vc × b × d');
    vMcW = ws.Mc_kNm_m; vVcW = ws.Vc_kN_m;
  }
  const vUrWall = Math.max(Number(res.actions.Md_kNm_m.toFixed(2)) / vMcW, Number(res.actions.Vd_kN_m.toFixed(2)) / vVcW);
  const rUrWall = sh1.addCalc('Wall Structural Governing UR', 'UR_wall', `MAX(C${rMdW}/C${rMcW},C${rVdW}/C${rVcW})`, vUrWall, '-', 'MAX(Md/Mc, Vd/Vc) ≤ 1.00', 7,
    { t: 'fstr', f: `IF(C${sh1.r + 1}<=1,"PASS","FAIL")`, v: vUrWall <= 1 ? 'PASS' : 'FAIL', s: vUrWall <= 1 ? 10 : 11 });
  sh1.rows[sh1.rows.length - 1].cells[5].f = `IF(C${rUrWall}<=1,"PASS","FAIL")`;

  const isPFM = inp.designApproach === 'PFM';
  const rUrToeGov = isPFM ? rUrToeP : rUrToeG;
  const vUrToeGov = isPFM ? vUrToeP : vUrToeG;
  const vUrPip = s.hasSeepageHead ? (isPFM ? (s.iSeep / Math.max(1e-6, 0.67 * s.ic)) : (inp.fosMin / Math.max(0.001, s.fosPiping))) : 0;
  const rUrPip = sh1.addCalc(
    isPFM ? 'Piping Utilization Ratio (PFM Table 6.2 Note 1, γm=0.67)' : 'Piping Utilization Ratio (GFM)',
    'UR_pip',
    isPFM ? `IF(AND(C${rSeepFlag}=1,C${rDh}>0.01),C${rIseep}/MAX(0.000001,0.67*C${rIc}),0)` : `IF(AND(C${rSeepFlag}=1,C${rDh}>0.01),C${rFos}/MAX(0.001,C${rFosPip}),0)`,
    vUrPip, '-', isPFM ? 'i / (0.67 × ic) ≤ 1.00 (Table 6.2 Note 1)' : 'FOSmin / FOS_pip ≤ 1.00 (GFM)', 7
  );

  const vGov = Math.max(vUrToeGov, vUrStrut, vUrWal, vUrWall, vUrPip);
  const rGov = sh1.addCalc(`Overall Governing UR (${inp.designApproach})`, 'UR_max', `MAX(C${rUrToeGov},C${rUrStrut},C${rUrWal},C${rUrWall},C${rUrPip})`, vGov, '-', 'All ULS checks ≤ 1.00', 7,
    { t: 'fstr', f: `IF(C${sh1.r + 1}<=1,"PASS","FAIL")`, v: vGov <= 1 ? 'PASS' : 'FAIL', s: vGov <= 1 ? 10 : 11 });
  sh1.rows[sh1.rows.length - 1].cells[5].f = `IF(C${rGov}<=1,"PASS","FAIL")`;

  return assembleWorkbookBytes([sh1, toePfm.sheet, toeChar.sheet]);
}

// ==================== 3. HYDRAULIC & BASAL HEAVE WORKBOOK ====================
function buildHydraulicWorkbook(res) {
  const inp = res.inputs;
  const { piping: p, uplift: u, heave: h } = res;
  const sh = new SheetBuilder('Heave_Piping_Uplift', [38, 14, 16, 12, 44, 14]);
  sh.addBanner(`HK GEO PUBLICATION NO. 1/2023 — BASAL HEAVE, PIPING & UPLIFT (${inp.projectRef})`, 6);
  sh.addHeader(['Parameter / Calculation Step', 'Symbol', 'Value', 'Unit', 'Formula / Code Basis', 'Status / Type']);

  sh.addSection('1. DESIGN INPUTS (BLUE CELLS ONLY)', 6);
  const rHe   = sh.addInput('Excavation Depth', 'He', inp.He, 'm', 'GEO Pub 1/2023 Ch. 6 & 7');
  const rD    = sh.addInput('Wall Embedment Depth', 'D', inp.D, 'm', 'Below excavation formation');
  const rB    = sh.addInput('Excavation Width', 'B', inp.Bexc, 'm', 'Shorter plan dimension');
  const rL    = sh.addInput('Excavation Length', 'L', inp.Lexc, 'm', 'Longer plan dimension');
  const rQ    = sh.addInput('Surface Surcharge', 'q', inp.q, 'kPa', 'Ch. 4');
  const rZwr  = sh.addInput('Retained Groundwater Depth', 'zw,ret', inp.zwRet, 'm', 'Below ground surface');
  const rZwe  = sh.addInput('Excavation Groundwater Depth', 'zw,exc', inp.zwExc, 'm', 'Below excavation level');
  const rGsat = sh.addInput('Granular Saturated Unit Weight', 'γsat', inp.gammaSat, 'kN/m³', 'For piping critical gradient');
  const rFos  = sh.addInput('Required Minimum FOS', 'FOSmin', inp.fosMin, '-', 'GEO Pub 1/2023 unified FOS = 1.50');
  const rGw   = sh.addInput('Unit Weight of Water', 'γw', GAMMA_W, 'kN/m³', 'Constant');
  const rTpg  = sh.addInput('Impermeable Base Plug Thickness', 'tplug', inp.tPlug, 'm', 'Clay / grout plug below formation');
  const rGpg  = sh.addInput('Base Plug Unit Weight', 'γplug', inp.gammaPlug, 'kN/m³', 'Total saturated unit weight');
  const rZwa  = sh.addInput('Aquifer Piezometric Depth', 'zw,art', inp.zwArt, 'm', 'Below original ground level');
  const rQbal = sh.addInput('Base Slab / Ballast Surcharge', 'q_bal', inp.qBallast, 'kPa', 'Permanent downward surcharge');
  const rSu   = sh.addInput('Clay Undrained Shear Strength', 'su', inp.su, 'kPa', 'Ch. 2');
  const rGcl  = sh.addInput('Clay Unit Weight', 'γclay', inp.gammaClay, 'kN/m³', 'Total unit weight');
  const rThd  = sh.addInput('Hard Stratum Depth below FL', 'Thard', inp.tHard, 'm', 'Limits slip surface depth');
  const rHs   = sh.addInput('Lowest Strut Height above FL', 'hs', inp.hsStrut, 'm', 'JSA slip-circle pivot height');
  const rGmsu = sh.addInput('PFM Undrained Strength Factor', 'γm,su', inp.gammaMsu, '-', 'GEO Pub 1/2023 Ch. 6 (2.0 or 1.5 w/ CPT)');
  const rGfq  = sh.addInput('PFM Surcharge Factor', 'γf,q', inp.gammaFq, '-', 'Ch. 6 (1.3–1.5)');
  const rGmHyd = sh.addInput('PFM Hydraulic Stabilising Factor', 'γm,hyd', 0.67, '-', 'GEO Pub 1/2023 Table 6.2 Note (1)');
  const isPFM = inp.designApproach === 'PFM';

  const activeUrCells = [];
  const activeUrVals = [];

  sh.addSection(`2. PIPING / HYDRAULIC BOILING CHECK (${inp.designApproach})`, 6);
  const rDret = sh.addCalc('Submerged Depth (Retained)', 'd_ret', `MAX(0,C${rHe}+C${rD}-C${rZwr})`, p.dRet, 'm', 'MAX(0, He + D − zw,ret)');
  const rDexc = sh.addCalc('Submerged Depth (Excavated)', 'd_exc', `MAX(0,C${rD}-C${rZwe})`, p.dExc, 'm', 'MAX(0, D − zw,exc)');
  const rDh   = sh.addCalc('Net Hydraulic Head Difference', 'Δh', `MAX(0,(C${rHe}+C${rZwe})-C${rZwr})`, p.deltaH, 'm', 'MAX(0, He + zw,exc − zw,ret)');
  const rLfl  = sh.addCalc('Linear Seepage Flow Path', 'Lflow', `C${rDret}+C${rDexc}`, p.Lflow, 'm', 'd_ret + d_exc');
  const rIex  = sh.addCalc('Exit Hydraulic Gradient', 'i_exit', `IF(AND(C${rDh}>0,C${rLfl}>0),C${rDh}/C${rLfl},0)`, p.iExit, '-', 'Δh / Lflow', 7);
  const rIc   = sh.addCalc('Critical Hydraulic Gradient', 'ic', `(C${rGsat}-C${rGw})/C${rGw}`, p.ic, '-', '(γsat − γw) / γw', 7);
  const rIcd  = sh.addCalc('PFM Factored Critical Gradient (Table 6.2 Note 1)', 'ic,d', `C${rGmHyd}*C${rIc}`, p.icDesign, '-', '0.67 × ic (PFM stabilising σ\'v)', 7);
  const rFp1  = sh.addCalc('1D Exit Gradient FOS (Reference / GFM)', 'FOS_1D', `IF(C${rIex}>0.000001,C${rIc}/C${rIex},99.9)`, p.fosPiping1D, '-', 'ic / i_exit');
  const rHtoe = sh.addCalc('Excess Hydraulic Head at Wall Toe', 'h_toe', `IF(AND(C${rDh}>0,C${rLfl}>0),C${rDh}*C${rDexc}/C${rLfl},0)`, p.hToeExcess, 'm', 'Δh × d_exc / Lflow');
  const rFpT  = sh.addCalc('Terzaghi Soil Prism (D × D/2) FOS', 'FOS_Terz', `IF(C${rHtoe}>0.000001,((C${rGsat}-C${rGw})*C${rD})/(C${rGw}*C${rHtoe}),99.9)`, p.fosTerzaghiPrism, '-', 'W\'_prism / U_prism');
  const rUrPp = sh.addCalc('PFM Piping UR (Table 6.2 Note 1, γm = 0.67)', 'UR_pip,PFM', `IF(C${rDh}>0,MAX(C${rIex}/MAX(0.000001,C${rIcd}),IF(C${rHtoe}>0.000001,(C${rGw}*C${rHtoe})/MAX(0.000001,C${rGmHyd}*(C${rGsat}-C${rGw})*C${rD}),0)),0)`, p.urPFM, '-', 'MAX(i / (0.67·ic), U / (0.67·W\')) ≤ 1.0', 7);
  const rDmin = sh.addCalc('Minimum Required Embedment (Piping)', 'Dmin', isPFM ? `IF(C${rDh}>0,MAX(0,0.5*((C${rDh}/C${rIcd})-(C${rHe}-C${rZwr}-C${rZwe}))),0)` : `IF(C${rDh}>0,MAX(0,0.5*((C${rFos}*C${rDh}/C${rIc})-(C${rHe}-C${rZwr}-C${rZwe}))),0)`, p.DminPiping, 'm', isPFM ? 'Closed-form D for i = 0.67·ic (PFM)' : 'Closed-form D for FOS = FOSmin (GFM)');
  const rUrP  = sh.addCalc(`Piping Governing Utilization Ratio (${inp.designApproach})`, 'UR_pip', isPFM ? `C${rUrPp}` : `IF(C${rDh}>0,C${rFos}/MAX(0.001,MIN(C${rFp1},C${rFpT})),0)`, p.ur, '-', p.enabled ? (isPFM ? 'ACTIVE PFM (Table 6.2 Note 1, γm=0.67)' : 'ACTIVE GFM: FOSmin / MIN(FOS_1D, FOS_Terz)') : 'Disabled in UI', 7,
    { t: 'fstr', f: `IF(C${sh.r + 1}<=1,"PASS","FAIL")`, v: p.ur <= 1 ? 'PASS' : 'FAIL', s: p.ur <= 1 ? 10 : 11 });
  sh.rows[sh.rows.length - 1].cells[5].f = `IF(C${rUrP}<=1,"PASS","FAIL")`;
  if (p.enabled) { activeUrCells.push(`C${rUrP}`); activeUrVals.push(p.ur); }

  sh.addSection(`3. HYDRAULIC UPLIFT OF IMPERMEABLE BASE PLUG (${inp.designApproach})`, 6);
  const rHpi  = sh.addCalc('Piezometric Head at Plug Base', 'h_piezo', `MAX(0,C${rHe}+C${rTpg}-C${rZwa})`, u.hPiezo, 'm', 'MAX(0, He + tplug − zw,art)');
  const rUb   = sh.addCalc('Upward Uplift Water Pressure', 'u_b', `C${rGw}*C${rHpi}`, u.uBase, 'kPa', 'γw × h_piezo');
  const rWp   = sh.addCalc('Downward Total Plug Weight', 'W_plug', `C${rGpg}*C${rTpg}+C${rQbal}`, u.Wplug, 'kPa', 'γplug × tplug + q_bal');
  const rWpd  = sh.addCalc('PFM Factored Stabilising Weight (Table 6.2 Note 1)', 'W_plug,d', `C${rGmHyd}*C${rWp}`, u.WplugDesign, 'kPa', '0.67 × W_plug (PFM)');
  const rFu   = sh.addCalc('Hydraulic Uplift Factor of Safety (Ref / GFM)', 'FOS_up', `IF(C${rUb}>0.000001,C${rWp}/C${rUb},99.9)`, u.fosUplift, '-', 'W_plug / u_b');
  const rUrUp = sh.addCalc('PFM Hydraulic Uplift UR (Table 6.2 Note 1, γm = 0.67)', 'UR_up,PFM', `IF(C${rUb}>0.000001,C${rUb}/MAX(0.000001,C${rWpd}),0)`, u.urPFM, '-', 'u_b / (0.67 × W_plug) ≤ 1.00', 7);
  const rUrU  = sh.addCalc(`Hydraulic Uplift Utilization Ratio (${inp.designApproach})`, 'UR_up', isPFM ? `C${rUrUp}` : `IF(C${rUb}>0.000001,C${rFos}/MAX(0.001,C${rFu}),0)`, u.ur, '-', u.enabled ? (isPFM ? 'ACTIVE PFM (Table 6.2 Note 1, γm=0.67)' : 'ACTIVE GFM: FOSmin / FOS_up ≤ 1.0') : 'Disabled in UI', 7,
    { t: 'fstr', f: `IF(C${sh.r + 1}<=1,"PASS","FAIL")`, v: u.ur <= 1 ? 'PASS' : 'FAIL', s: u.ur <= 1 ? 10 : 11 });
  sh.rows[sh.rows.length - 1].cells[5].f = `IF(C${rUrU}<=1,"PASS","FAIL")`;
  if (u.enabled) { activeUrCells.push(`C${rUrU}`); activeUrVals.push(u.ur); }

  sh.addSection('4. COHESIVE BASAL HEAVE CHECKS (CH. 6 & 7)', 6);
  const rNcs  = sh.addCalc('Strip Bearing Factor Nc,strip', 'Nc,strip', `5.14*(1+0.2*MIN(2.3,C${rHe}/C${rB}))`, h.NcStrip, '-', 'Skempton / Bjerrum-Eide strip curve', 7);
  const rSc   = sh.addCalc('Plan Shape Factor sc', 'sc', `1+0.2*MIN(1,C${rB}/C${rL})`, h.scShape, '-', '1 + 0.2 × (B / L)', 7);
  const rNc   = sh.addCalc('Bjerrum & Eide Bearing Factor Nc', 'Nc', `C${rNcs}*C${rSc}`, h.NcBE, '-', 'Nc,strip × sc', 7);
  const rQdc  = sh.addCalc('Characteristic Overburden Stress', 'σv,char', `C${rGcl}*C${rHe}+C${rQ}`, h.qDriveChar, 'kPa', 'γclay × He + q');
  const rQdp  = sh.addCalc('PFM Factored Overburden Stress', 'σv,PFM', `C${rGcl}*C${rHe}+C${rGfq}*C${rQ}`, h.qDrivePFM, 'kPa', 'γclay × He + γf,q × q');
  const rSud  = sh.addCalc('PFM Design Undrained Strength', 'su,d', `C${rSu}/C${rGmsu}`, h.suD, 'kPa', 'su / γm,su (Ch. 6)');

  const rFbe  = sh.addCalc('Bjerrum & Eide FOS (GFM)', 'FOS_BE', `(C${rNc}*C${rSu})/MAX(0.001,C${rQdc})`, h.bjerrum.fosGFM, '-', 'Nc × su / (γclay He + q) ≥ 1.50');
  const rUbeG = sh.addCalc('Bjerrum & Eide UR (GFM)', 'UR_BE,GFM', `C${rFos}/MAX(0.001,C${rFbe})`, h.bjerrum.urGFM, '-', 'FOSmin / FOS_BE', 7);
  const rUbeP = sh.addCalc('Bjerrum & Eide UR (PFM)', 'UR_BE,PFM', `C${rQdp}/MAX(0.001,C${rNc}*C${rSud})`, h.bjerrum.urPFM, '-', 'σv,PFM / (Nc × su,d) ≤ 1.00', 7);

  const rB1   = sh.addCalc('Terzaghi Failure Strip Width B1', 'B1', `MIN(0.7*C${rB},C${rThd})`, h.terzaghi.B1, 'm', 'MIN(0.7B, Thard)');
  const rFtz  = sh.addCalc('Terzaghi (1943) FOS (GFM)', 'FOS_Terz', `(5.7*C${rSu})/MAX(0.1,C${rQdc}-C${rSu}*C${rHe}/C${rB1})`, h.terzaghi.fosGFM, '-', '5.7 su / (γHe + q − su He / B1)');
  const rUtzG = sh.addCalc('Terzaghi (1943) UR (GFM)', 'UR_Tz,GFM', `C${rFos}/MAX(0.001,C${rFtz})`, h.terzaghi.urGFM, '-', 'FOSmin / FOS_Terz', 7);
  const rUtzP = sh.addCalc('Terzaghi (1943) UR (PFM)', 'UR_Tz,PFM', `MAX(0.1,C${rQdp}-C${rSud}*C${rHe}/C${rB1})/MAX(0.001,5.7*C${rSud})`, h.terzaghi.urPFM, '-', 'PFM Terzaghi UR', 7);

  const rRsl  = sh.addCalc('JSA Slip-Circle Radius r', 'r_slip', `C${rHs}+MIN(C${rD},C${rThd})`, h.slipCircle.rSlip, 'm', 'hs + MIN(D, Thard)');
  const rRh   = sh.addCalc('JSA Horizontal Projection rh', 'rh', `SQRT(MAX(0.0001,C${rRsl}^2-C${rHs}^2))`, h.slipCircle.rh, 'm', '√(r² − hs²)');
  const rFsl  = sh.addCalc('JSA Slip-Circle FOS (GFM)', 'FOS_JSA', `(C${rSu}*C${rRsl}^2*(PI()/2+ACOS(MIN(1,MAX(0,C${rHs}/C${rRsl})))))/MAX(0.001,C${rQdc}*C${rRh}^2/2)`, h.slipCircle.fosGFM, '-', 'Mr / Md ≥ 1.50');
  const rUslG = sh.addCalc('JSA Slip-Circle UR (GFM)', 'UR_JSA,GFM', `C${rFos}/MAX(0.001,C${rFsl})`, h.slipCircle.urGFM, '-', 'FOSmin / FOS_JSA', 7);
  const rUslP = sh.addCalc('JSA Slip-Circle UR (PFM)', 'UR_JSA,PFM', `(C${rQdp}*C${rRh}^2/2)/MAX(0.001,C${rSud}*C${rRsl}^2*(PI()/2+ACOS(MIN(1,MAX(0,C${rHs}/C${rRsl})))))`, h.slipCircle.urPFM, '-', 'PFM Slip-Circle UR', 7);

  let rHeaveGovCell;
  if (h.method === 'terzaghi') rHeaveGovCell = isPFM ? rUtzP : rUtzG;
  else if (h.method === 'slipcircle') rHeaveGovCell = isPFM ? rUslP : rUslG;
  else rHeaveGovCell = isPFM ? rUbeP : rUbeG;

  const rUrH = sh.addCalc(`Governing Basal Heave UR (${h.methodLabel}, ${inp.designApproach})`, 'UR_heave', `C${rHeaveGovCell}`, h.urGov, '-', h.enabled ? 'ACTIVE CHECK ≤ 1.00' : 'Disabled in UI', 7,
    { t: 'fstr', f: `IF(C${sh.r + 1}<=1,"PASS","FAIL")`, v: h.urGov <= 1 ? 'PASS' : 'FAIL', s: h.urGov <= 1 ? 10 : 11 });
  sh.rows[sh.rows.length - 1].cells[5].f = `IF(C${rUrH}<=1,"PASS","FAIL")`;
  if (h.enabled) { activeUrCells.push(`C${rUrH}`); activeUrVals.push(h.urGov); }

  sh.addSection('5. OVERALL GEOTECHNICAL BASE STABILITY VERDICT', 6);
  const vGov = Math.max(...activeUrVals);
  const fGov = activeUrCells.length === 1 ? activeUrCells[0] : `MAX(${activeUrCells.join(',')})`;
  const rGov = sh.addCalc('Overall Governing Utilization Ratio', 'UR_max', fGov, vGov, '-', 'MAX of all enabled stability checks ≤ 1.00', 7,
    { t: 'fstr', f: `IF(C${sh.r + 1}<=1,"PASS","FAIL")`, v: vGov <= 1 ? 'PASS' : 'FAIL', s: vGov <= 1 ? 10 : 11 });
  sh.rows[sh.rows.length - 1].cells[5].f = `IF(C${rGov}<=1,"PASS","FAIL")`;

  return assembleWorkbookBytes([sh]);
}

// ==================== 4. SLS & 5A MONITORING WORKBOOK ====================
function buildMonitoringWorkbook(res) {
  const inp = res.inputs;
  const def = res.deformation;
  const rec = res.receiver;
  const sh1 = new SheetBuilder('SLS_5A_Monitoring', [38, 14, 16, 12, 44, 16]);
  sh1.addBanner(`HK GEO PUBLICATION NO. 1/2023 — SLS GROUND DEFORMATION & 5A MONITORING PLAN (${inp.projectRef})`, 6);
  sh1.addHeader(['Parameter / Calculation Step', 'Symbol', 'Value', 'Unit', 'Formula / Code Basis', 'Status / Type']);

  sh1.addSection('1. DESIGN INPUTS (BLUE CELLS ONLY)', 6);
  const rHe   = sh1.addInput('Excavation Depth', 'He', inp.He, 'm', 'GEO Pub 1/2023 Ch. 8 & 9');
  const rDhPct = sh1.addInput('Wall Deflection Ratio / Base δh', 'δh_base', inp.deflectionSource === 'custom' ? inp.customDeltaH_mm : def.empPct, inp.deflectionSource === 'custom' ? 'mm' : '% He', inp.deflectionSource === 'custom' ? 'Custom FEM/SSI input' : `${def.wallLabel} in ${def.groundLabel}`);
  const rKvh  = sh1.addInput('Settlement-to-Deflection Ratio', 'δv/δh', inp.kvhRatio, '-', 'GEO Pub 1/2023 Ch. 8 (~0.50 when >0.1% He)');
  const rXr   = sh1.addInput('Sensitive Receiver Distance Behind Wall', 'xr', inp.receiverDist_m, 'm', rec.cfg.label);
  const rLsp  = sh1.addInput('Receiver Foundation Span', 'Lspan', inp.receiverSpan_m, 'm', 'Distance between near/far footings');
  const rA3S  = sh1.addInput('5A Action Level 3 — Ground Settlement', 'A3_δv', inp.limitSettleA3_mm, 'mm', 'GEO Pub 1/2023 Table 9.1 / TGN 54');
  const rA3D  = sh1.addInput('5A Action Level 3 — Wall Deflection', 'A3_δh', inp.limitDeflectA3_mm, 'mm', 'Receiver / wall serviceability cap');
  const rA3T  = sh1.addInput('5A Action Level 3 — Tilt Denominator', 'N_tilt', inp.limitTiltA3_inv, '1/N', 'Allowable angular distortion 1/N', 14);
  const rA3W  = sh1.addInput('5A Action Level 3 — Water Drawdown', 'A3_Δhw', inp.limitWaterA3_m, 'm', 'Allowable external drawdown');
  const rObsS = sh1.addInput('Observed Ground Settlement', 'Obs_δv', inp.obsSettle_mm, 'mm', 'Current field monitoring reading');
  const rObsD = sh1.addInput('Observed Wall Deflection', 'Obs_δh', inp.obsDeflect_mm, 'mm', 'Current inclinometer reading');
  const rObsW = sh1.addInput('Observed Groundwater Drawdown', 'Obs_Δhw', inp.obsDrawdown_m, 'm', 'Current piezometer reading');

  sh1.addSection('2. PREDICTED SLS GROUND DEFORMATION & RECEIVER ASSESSMENT (CH. 8)', 6);
  const rDhMm = sh1.addCalc('Predicted Max Wall Deflection', 'δh,max',
    inp.deflectionSource === 'custom' ? `C${rDhPct}` : `(C${rDhPct}/100)*C${rHe}*1000`,
    def.deltaH_mm, 'mm', inp.deflectionSource === 'custom' ? 'From FEM / SSI' : 'Empirical (% He) × He × 1000', 8);
  const rDhPc = sh1.addCalc('Normalized Wall Deflection', 'δh/He', `C${rDhMm}/(C${rHe}*10)`, def.deltaH_pctHe, '% He', 'δh,max / (He × 1000) × 100%', 7);
  const rDvMm = sh1.addCalc('Predicted Max Ground Settlement', 'δv,max', `C${rKvh}*C${rDhMm}`, def.deltaV_mm, 'mm', '(δv/δh) × δh,max (Ch. 8)', 8);
  const rCap05 = sh1.addCalc('Empirical 0.5% He Reference Bound', '0.5% He', `0.005*C${rHe}*1000`, def.empiricalCap05_mm, 'mm', 'GEO Pub 1/2023 Ch. 8/9 scaling benchmark', 8);

  const troughExpr = (xCell) => def.shape === 'spandrel'
    ? `IF(${xCell}/C${rHe}<=2,MAX(0,1-0.5*(${xCell}/C${rHe})),0)`
    : `IF(${xCell}/C${rHe}<=0.5,0.5+${xCell}/C${rHe},IF(${xCell}/C${rHe}<=2,1-0.6*(${xCell}/C${rHe}-0.5),IF(${xCell}/C${rHe}<=3,0.1*(3-${xCell}/C${rHe}),0)))`;

  const rSvN  = sh1.addCalc('Settlement at Receiver Near Edge', 'δv(xr)', `C${rDvMm}*${troughExpr(`C${rXr}`)}`, rec.svNear_mm, 'mm', `${def.shape} trough at xr`, 8);
  const rSvF  = sh1.addCalc('Settlement at Receiver Far Edge', 'δv(xr+L)', `C${rDvMm}*${troughExpr(`(C${rXr}+C${rLsp})`)}`, rec.svFar_mm, 'mm', `${def.shape} trough at xr + Lspan`, 8);
  const rDiff = sh1.addCalc('Differential Settlement across Receiver', 'Δδv', `ABS(C${rSvN}-C${rSvF})`, rec.diffSettle_mm, 'mm', '|δv(xr) − δv(xr+L)|', 8);
  const rBeta = sh1.addCalc('Receiver Angular Distortion', 'β', `C${rDiff}/(C${rLsp}*1000)`, rec.betaReceiver, 'rad', 'Δδv / (Lspan × 1000)', 7);

  const rUrS  = sh1.addCalc('SLS Predicted Settlement UR (vs A3)', 'UR_δv', `C${rDvMm}/C${rA3S}`, res.slsChecks.urSettlePred, '-', 'δv,max / A3_δv ≤ 1.00', 7,
    { t: 'fstr', f: `IF(C${sh1.r + 1}<=1,"PASS","FAIL")`, v: res.slsChecks.urSettlePred <= 1 ? 'PASS' : 'FAIL', s: res.slsChecks.urSettlePred <= 1 ? 10 : 11 });
  sh1.rows[sh1.rows.length - 1].cells[5].f = `IF(C${rUrS}<=1,"PASS","FAIL")`;
  const rUrD  = sh1.addCalc('SLS Predicted Wall Deflection UR (vs A3)', 'UR_δh', `C${rDhMm}/C${rA3D}`, res.slsChecks.urDeflectPred, '-', 'δh,max / A3_δh ≤ 1.00', 7,
    { t: 'fstr', f: `IF(C${sh1.r + 1}<=1,"PASS","FAIL")`, v: res.slsChecks.urDeflectPred <= 1 ? 'PASS' : 'FAIL', s: res.slsChecks.urDeflectPred <= 1 ? 10 : 11 });
  sh1.rows[sh1.rows.length - 1].cells[5].f = `IF(C${rUrD}<=1,"PASS","FAIL")`;
  const rUrT  = sh1.addCalc('SLS Receiver Tilt UR (vs A3)', 'UR_β', `C${rBeta}*C${rA3T}`, res.slsChecks.urTiltPred, '-', 'β / (1 / N_tilt) ≤ 1.00', 7,
    { t: 'fstr', f: `IF(C${sh1.r + 1}<=1,"PASS","FAIL")`, v: res.slsChecks.urTiltPred <= 1 ? 'PASS' : 'FAIL', s: res.slsChecks.urTiltPred <= 1 ? 10 : 11 });
  sh1.rows[sh1.rows.length - 1].cells[5].f = `IF(C${rUrT}<=1,"PASS","FAIL")`;

  sh1.addSection('3. 5A CONTROL MECHANISM TRIGGER MATRIX (GEO PUB 1/2023 TABLE 9.1 & TGN NO. 54)', 6);
  sh1.addHeader(['5A Trigger Tier', 'Fraction of A3', 'Settlement (mm)', 'Wall Defl. (mm)', 'Drawdown (m)', 'Tilt Limit (1/N)']);
  for (const t of res.fiveA.triggerMatrix) {
    const row = sh1.nextRow();
    const r = row.r;
    sh1.setCell(row, 1, { t: 'str', v: t.label, s: 2 });
    sh1.setCell(row, 2, { t: 'num', v: t.frac, s: 4 });
    sh1.setCell(row, 3, { t: 'fnum', f: `C${rA3S}*B${r}`, v: t.settle_mm, s: 8 });
    sh1.setCell(row, 4, { t: 'fnum', f: `C${rA3D}*B${r}`, v: t.deflect_mm, s: 8 });
    sh1.setCell(row, 5, { t: 'fnum', f: `C${rA3W}*B${r}`, v: t.water_m, s: 6 });
    sh1.setCell(row, 6, { t: 'fnum', f: `ROUND(C${rA3T}/B${r},0)`, v: t.tilt_inv, s: 9 });
  }

  sh1.addSection('4. LIVE SITE MONITORING 5A STATUS CHECK', 6);
  const f5A = (obsC, limC) => `IF(${obsC}/${limC}>=1,"Action Level 3",IF(${obsC}/${limC}>=0.85,"Action Level 2",IF(${obsC}/${limC}>=0.75,"Action Level 1",IF(${obsC}/${limC}>=0.65,"Alarm",IF(${obsC}/${limC}>=0.5,"Alert","Normal")))))`;
  sh1.addCalc('Ground Settlement 5A Status', 'Status_δv', f5A(`C${rObsS}`, `C${rA3S}`), res.fiveA.liveStatuses[0].label, '-', 'Obs_δv / A3_δv', 15);
  sh1.addCalc('Wall Deflection 5A Status', 'Status_δh', f5A(`C${rObsD}`, `C${rA3D}`), res.fiveA.liveStatuses[1].label, '-', 'Obs_δh / A3_δh', 15);
  sh1.addCalc('Groundwater Drawdown 5A Status', 'Status_Δhw', f5A(`C${rObsW}`, `C${rA3W}`), res.fiveA.liveStatuses[2].label, '-', 'Obs_Δhw / A3_Δhw', 15);

  const vGov = Math.max(res.slsChecks.urSettlePred, res.slsChecks.urDeflectPred, res.slsChecks.urTiltPred);
  const rGov = sh1.addCalc('Governing SLS Prediction UR', 'UR_SLS', `MAX(C${rUrS},C${rUrD},C${rUrT})`, vGov, '-', 'MAX(UR_δv, UR_δh, UR_β) ≤ 1.00', 7,
    { t: 'fstr', f: `IF(C${sh1.r + 1}<=1,"PASS","FAIL")`, v: vGov <= 1 ? 'PASS' : 'FAIL', s: vGov <= 1 ? 10 : 11 });
  sh1.rows[sh1.rows.length - 1].cells[5].f = `IF(C${rGov}<=1,"PASS","FAIL")`;

  // Sheet 2: Settlement Trough Profile Table (30 live-formula distance rows)
  const sh2 = new SheetBuilder('Settlement_Trough', [10, 14, 14, 16, 16]);
  sh2.addBanner('GEO PUB 1/2023 CH. 8 — GROUND SETTLEMENT TROUGH PROFILE δv(x)', 5);
  sh2.addHeader(['Point', 'x (m)', 'x / He', 'Norm. f(x/He)', 'Settlement δv (mm)']);
  const xInfMult = def.shape === 'spandrel' ? 2.0 : 3.0;
  for (let i = 0; i <= 30; i++) {
    const row = sh2.nextRow();
    const r = row.r;
    const xVal = (xInfMult * inp.He * i) / 30;
    const ratio = xVal / inp.He;
    const fn = evalTroughNorm(xVal, inp.He, def.shape);
    const sv = def.deltaV_mm * fn;

    const fNorm = def.shape === 'spandrel'
      ? `IF(C${r}<=2,MAX(0,1-0.5*C${r}),0)`
      : `IF(C${r}<=0.5,0.5+C${r},IF(C${r}<=2,1-0.6*(C${r}-0.5),IF(C${r}<=3,0.1*(3-C${r}),0)))`;

    sh2.setCell(row, 1, { t: 'num', v: i + 1, s: 9 });
    sh2.setCell(row, 2, { t: 'fnum', f: `${xInfMult}*SLS_5A_Monitoring!$C$${rHe}*${i}/30`, v: xVal, s: 6 });
    sh2.setCell(row, 3, { t: 'fnum', f: `B${r}/SLS_5A_Monitoring!$C$${rHe}`, v: ratio, s: 7 });
    sh2.setCell(row, 4, { t: 'fnum', f: fNorm, v: fn, s: 7 });
    sh2.setCell(row, 5, { t: 'fnum', f: `SLS_5A_Monitoring!$C$${rDvMm}*D${r}`, v: sv, s: 8 });
  }

  return assembleWorkbookBytes([sh1, sh2]);
}

// ==================== PUBLIC EXPORT API ====================
export function buildElsWorkbookBytes(moduleKey, res) {
  if (!res || res.invalid) throw new Error('Cannot export Excel workbook for invalid design inputs.');
  if (moduleKey === 'cantilever') return buildCantileverWorkbook(res);
  if (moduleKey === 'strutted')   return buildStruttedWorkbook(res);
  if (moduleKey === 'hydraulic')  return buildHydraulicWorkbook(res);
  if (moduleKey === 'monitoring') return buildMonitoringWorkbook(res);
  throw new Error(`Unknown ELS module: ${moduleKey}`);
}

export function exportElsToExcel(moduleKey, res) {
  const bytes = buildElsWorkbookBytes(moduleKey, res);
  const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const ref = sanitizePart(res.inputs?.projectRef, moduleKey.toUpperCase());
  a.href = url;
  a.download = `GEO_Pub_1_2023_${moduleKey.toUpperCase()}_${ref}_${dateStamp()}.xlsx`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 500);
}
