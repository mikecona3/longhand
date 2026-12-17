/* ---------- .docx export (docx library) ---------- */
function hashStr(str) { // cyrb53
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
const NS_LH = 'urn:longhand:document:1';
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
async function needLibs() { // the two file-format libraries normally load with the page; if that failed, try once more before giving up
  const want = [['JSZip', 0], ['docx', 1]].filter(([g]) => !window[g]);
  for (const [, i] of want) { const src = (window.LH_LIBS || [])[i]; if (!src) continue; await new Promise(res => { const sc = document.createElement('script'); sc.src = src; sc.onload = sc.onerror = res; document.head.append(sc); setTimeout(res, 15000); }); }
  if (!window.docx || !window.JSZip) throw new Error('The Word file tools did not load. Check your internet connection, then try again.');
}

function runFmt(e, f) {
  f = Object.assign({}, f); const t = e.tagName, st = e.style;
  if (t === 'B') f.bold = true; else if (t === 'I') f.italics = true; else if (t === 'U') f.u = true; else if (t === 'S') f.strike = true; else if (t === 'SUB') { f.sub = true; f.sup = false; } else if (t === 'SUP') { f.sup = true; f.sub = false; }
  if (st.fontWeight) f.bold = st.fontWeight === 'bold' || +st.fontWeight >= 600;
  if (st.fontStyle) f.italics = st.fontStyle === 'italic';
  const td = st.textDecorationLine || st.textDecoration || ''; if (/underline/.test(td)) f.u = true; if (/line-through/.test(td)) f.strike = true;
  if (st.color) f.color = hex(st.color) || f.color;
  if (st.backgroundColor) f.bg = hex(st.backgroundColor) || f.bg;
  if (st.fontFamily) f.font = st.fontFamily.split(',')[0].replace(/["']/g, '').trim();
  if (st.fontSize) { const pt = cssLen(st.fontSize, 'pt'); if (pt) f.size = pt; }
  if (st.verticalAlign === 'super') f.sup = true; if (st.verticalAlign === 'sub') f.sub = true;
  return f;
}
async function buildDocx() {
  await needLibs();
  const D = window.docx, { Document, Packer, Paragraph, TextRun, ImageRun, ExternalHyperlink, CheckBox, Table, TableRow, TableCell, WidthType, AlignmentType, HeadingLevel, PageBreak, Tab, TabStopType, PageNumber, Header, Footer, BorderStyle, ShadingType, LevelFormat, PageOrientation, LineRuleType } = D;
  let olInst = 1;
  const runOpts = f => {
    const o = {};
    if (f.bold != null) o.bold = !!f.bold; if (f.italics != null) o.italics = !!f.italics;
    if (f.u || f.link) o.underline = {}; if (f.strike) o.strike = true;
    if (f.color || f.link) o.color = f.color || '1155CC';
    if (f.bg) o.shading = { type: ShadingType.CLEAR, fill: f.bg, color: 'auto' };
    if (f.font) o.font = f.font; if (f.size) o.size = Math.round(f.size * 2);
    if (f.sub) o.subScript = true; if (f.sup) o.superScript = true;
    return o;
  };
  const pushText = (s, f, out) => {
    s = s.replace(/\u200b/g, ''); if (!s) return;
    for (const p of s.split(/(\t|\n)/)) {
      if (p === '') continue;
      if (p === '\t') out.push(new TextRun(Object.assign(runOpts(f), { children: [new Tab()] })));
      else if (p === '\n') out.push(new TextRun({ break: 1 }));
      else out.push(new TextRun(Object.assign(runOpts(f), { text: p })));
    }
  };
  const imageRun = async img => {
    const rec = IMG.get(img.getAttribute('src')); if (!rec) return null;
    let blob = rec.blob, type = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/bmp': 'bmp' }[blob.type];
    if (!type) { blob = await rasterize(rec.dataUrl, 2000); type = 'png'; }
    const nw = img.naturalWidth || 200, nh = img.naturalHeight || 150, room = pageH() - S.page.m.t - S.page.m.b;
    let w = Math.min(parseFloat(img.style.width) || nw, contentW()), ht = w * nh / nw; if (ht > room) { ht = room; w = ht * nw / nh; }
    w = Math.round(w); ht = Math.round(ht);
    return new ImageRun({ type, data: new Uint8Array(await blob.arrayBuffer()), transformation: { width: Math.max(1, w), height: Math.max(1, ht) } });
  };
  const inlines = async (nodes, f, out) => {
    nodes = [...nodes];
    while (nodes.length && nodes[nodes.length - 1].nodeName === 'BR') nodes.pop(); // a trailing <br> only holds an empty line open
    for (const c of nodes) {
      if (c.nodeType === 3) pushText(c.nodeValue, f, out);
      else if (c.nodeType === 1) {
        const t = c.tagName;
        if (t === 'BR') out.push(new TextRun({ break: 1 }));
        else if (t === 'IMG') { const ir = await imageRun(c); if (ir) out.push(ir); }
        else if (t === 'UL' || t === 'OL' || t === 'TABLE') { /* handled by the caller */ }
        else if (t === 'A' && c.getAttribute('href') && !f.link) { const kids = []; await inlines(c.childNodes, Object.assign(runFmt(c, f), { link: true }), kids); if (kids.length) out.push(new ExternalHyperlink({ link: c.getAttribute('href'), children: kids })); }
        else await inlines(c.childNodes, runFmt(c, f), out);
      }
    }
  };
  const tw = v => { const px = cssLen(v); return px == null ? null : Math.round(px * 15); };
  const paraOpts = b => {
    const o = {}, st = b.style, sp = {};
    const al = { center: AlignmentType.CENTER, right: AlignmentType.RIGHT, justify: AlignmentType.JUSTIFIED }[st.textAlign]; if (al) o.alignment = al;
    if (st.lineHeight && !isNaN(+st.lineHeight)) { sp.line = Math.round(+st.lineHeight / LS * 240); sp.lineRule = LineRuleType.AUTO; }
    if (st.marginTop && tw(st.marginTop) != null) sp.before = tw(st.marginTop);
    if (st.marginBottom && tw(st.marginBottom) != null) sp.after = tw(st.marginBottom);
    if (Object.keys(sp).length) o.spacing = sp;
    if (st.marginLeft && tw(st.marginLeft)) o.indent = { left: tw(st.marginLeft) };
    return o;
  };
  const isBlk = n => n.nodeType === 1 && /^(P|H1|H2|H3|BLOCKQUOTE|UL|OL|TABLE|HR|DIV)$/.test(n.tagName);
  const listParas = async (list, level, inst) => {
    const out = [], ordered = list.tagName === 'OL', check = list.classList.contains('checklist');
    for (const li of list.children) {
      if (li.tagName === 'UL' || li.tagName === 'OL') { out.push(...await listParas(li, level + 1, li.tagName === 'OL' ? olInst++ : 0)); continue; }
      if (li.tagName !== 'LI') continue;
      const kids = []; const base = runFmt(li, {});
      if (check) { const sym = { font: 'Segoe UI Symbol' }; kids.push(new CheckBox({ checked: li.getAttribute('data-checked') === 'true', checkedState: Object.assign({ value: '2611' }, sym), uncheckedState: Object.assign({ value: '2610' }, sym) }), new TextRun({ text: ' ' })); }
      await inlines(li.childNodes, base, kids);
      const o = paraOpts(li); delete o.indent;
      const lastTop = level === 0 && li === list.lastElementChild; o.spacing = Object.assign({ after: lastTop ? 160 : 40 }, o.spacing);
      if (check) o.indent = { left: 720 * (level + 1), hanging: 360 }; else o.numbering = { reference: ordered ? 'lh-num' : 'lh-bul', level: Math.min(level, 8), instance: inst };
      out.push(new Paragraph(Object.assign(o, { children: kids })));
      for (const sub of li.children) if (sub.tagName === 'UL' || sub.tagName === 'OL') out.push(...await listParas(sub, level + 1, sub.tagName === 'OL' ? olInst++ : 0));
    }
    return out;
  };
  const tableOf = async tbl => {
    const total = Math.round(contentW() * 15), rowsEl = [...tbl.rows];
    const nCols = Math.max(1, ...rowsEl.map(r => [...r.cells].reduce((a, c) => a + (c.colSpan || 1), 0))), colTw = Math.floor(total / nCols);
    const rows = [];
    for (const tr of rowsEl) {
      const cells = [];
      for (const td of tr.cells) {
        let kids = await blocksOf(td, true);
        if (!kids.length) kids = [new Paragraph({})];
        const co = { children: kids, width: { size: colTw * (td.colSpan || 1), type: WidthType.DXA }, margins: { top: 60, bottom: 60, left: 110, right: 110 } };
        if (td.colSpan > 1) co.columnSpan = td.colSpan; if (td.rowSpan > 1) co.rowSpan = td.rowSpan;
        const bg = hex(td.style.backgroundColor); if (bg) co.shading = { type: ShadingType.CLEAR, fill: bg, color: 'auto' };
        cells.push(new TableCell(co));
      }
      if (cells.length) rows.push(new TableRow({ children: cells }));
    }
    return new Table({ rows, width: { size: total, type: WidthType.DXA }, columnWidths: Array(nCols).fill(colTw) });
  };
  const blocksOf = async (container, inCell) => {
    const out = []; let pb = false, loose = [];
    const cellBase = inCell ? runFmt(container, {}) : {};
    const flushLoose = async () => {
      if (!loose.length) return; const kids = []; await inlines(loose, cellBase, kids); loose = [];
      const o = inCell ? paraOpts(container) : {}; if (inCell) o.spacing = Object.assign({ after: 0 }, o.spacing);
      if (kids.length || inCell) out.push(new Paragraph(Object.assign(o, { children: kids })));
    };
    const takePb = () => { if (pb) { out.push(new Paragraph({ children: [new PageBreak()] })); pb = false; } };
    for (const b of container.childNodes) {
      if (!isBlk(b)) { if (!(b.nodeType === 3 && !b.nodeValue.trim() && !loose.length)) loose.push(b); continue; }
      await flushLoose();
      const t = b.tagName;
      if (t === 'DIV') { if (b.classList.contains('pagebreak')) pb = true; continue; }
      if (t === 'UL' || t === 'OL') { takePb(); out.push(...await listParas(b, 0, t === 'OL' ? olInst++ : 0)); }
      else if (t === 'TABLE') { takePb(); if (inCell) continue; out.push(await tableOf(b)); }
      else {
        const o = paraOpts(b), kids = [];
        if (t === 'HR') o.border = { bottom: { style: BorderStyle.SINGLE, size: 6, color: '999999', space: 1 } };
        else {
          await inlines(b.childNodes, runFmt(b, cellBase), kids);
          if (t === 'H1') o.heading = HeadingLevel.HEADING_1; else if (t === 'H2') o.heading = HeadingLevel.HEADING_2; else if (t === 'H3') o.heading = HeadingLevel.HEADING_3;
          else if (t === 'BLOCKQUOTE') o.style = 'Quote'; else if (b.classList.contains('title')) o.heading = HeadingLevel.TITLE; else if (b.classList.contains('subtitle')) o.style = 'Subtitle';
        }
        if (pb) { o.pageBreakBefore = true; pb = false; }
        out.push(new Paragraph(Object.assign(o, { children: kids })));
      }
    }
    await flushLoose(); takePb();
    return out;
  };
  const cw = Math.round(contentW() * 15);
  const hf = zone => {
    const a = { left: [], center: [], right: [] }; let any = false;
    const ro = { size: 20, color: '5B5B5B' };
    if (S[zone].text) { a[S[zone].align].push(new TextRun(Object.assign({ text: S[zone].text }, ro))); any = true; }
    if (S.pnum.where === zone) {
      const kids = S.pnum.format === 'n' ? [PageNumber.CURRENT] : S.pnum.format === 'page-n' ? ['Page ', PageNumber.CURRENT] : ['Page ', PageNumber.CURRENT, ' of ', PageNumber.TOTAL_PAGES];
      if (a[S.pnum.align].length) kids.unshift('   ');
      a[S.pnum.align].push(new TextRun(Object.assign({ children: kids }, ro))); any = true;
    }
    if (!any) return null;
    const tab = () => new TextRun({ children: [new Tab()] });
    return new Paragraph({ tabStops: [{ type: TabStopType.CENTER, position: Math.round(cw / 2) }, { type: TabStopType.RIGHT, position: cw }], children: [...a.left, tab(), ...a.center, tab(), ...a.right] });
  };
  const children = await blocksOf(doc, false);
  const m = S.page.m, sz = PAGE_SIZES[S.page.size].tw, hp = hf('header'), fp = hf('footer');
  const edge = v => Math.round(Math.max(10, Math.min(48, v / 2 - 8)) * 15);
  const section = {
    properties: { page: { size: { width: sz[0], height: sz[1], orientation: S.page.landscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT }, margin: { top: m.t * 15, right: m.r * 15, bottom: m.b * 15, left: m.l * 15, header: edge(m.t), footer: edge(m.b) } } },
    children,
  };
  if (S.skipFirst && (hp || fp)) section.properties.titlePage = true;
  if (hp) section.headers = { default: new Header({ children: [hp] }) };
  if (fp) section.footers = { default: new Footer({ children: [fp] }) };
  const lvl = (i, bullet) => ({ level: i, format: bullet ? LevelFormat.BULLET : [LevelFormat.DECIMAL, LevelFormat.LOWER_LETTER, LevelFormat.LOWER_ROMAN][i % 3], text: bullet ? ['\u2022', '\u25e6', '\u25aa'][i % 3] : `%${i + 1}.`, alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 720 * (i + 1), hanging: 360 } } } });
  const font = S.base.font, sp = (before, after, line) => ({ spacing: { before, after, line, lineRule: LineRuleType.AUTO } });
  const d = new Document({
    creator: 'Longhand', title: S.title,
    numbering: { config: [{ reference: 'lh-bul', levels: [...Array(9)].map((_, i) => lvl(i, true)) }, { reference: 'lh-num', levels: [...Array(9)].map((_, i) => lvl(i, false)) }] },
    styles: {
      default: {
        document: { run: { font, size: Math.round(S.base.size * 2) }, paragraph: { spacing: { after: 160, line: 276, lineRule: LineRuleType.AUTO } } },
        title: { run: { font, size: 52, bold: true, color: '111111' }, paragraph: sp(0, 80, 240) },
        heading1: { run: { font, size: 40, bold: true, color: '111111' }, paragraph: sp(360, 120, 250) },
        heading2: { run: { font, size: 32, bold: true, color: '111111' }, paragraph: sp(280, 100, 260) },
        heading3: { run: { font, size: 26, bold: true, color: '333333' }, paragraph: sp(240, 80, 270) },
      },
      paragraphStyles: [
        { id: 'Normal', name: 'Normal', quickFormat: true },
        { id: 'Subtitle', name: 'Subtitle', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { size: 28, color: '5A5A5A' }, paragraph: { spacing: { after: 280 } } },
        { id: 'Quote', name: 'Quote', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { italics: true, color: '444444' }, paragraph: { indent: { left: 280 }, border: { left: { style: BorderStyle.SINGLE, size: 18, color: 'B9C2BD', space: 10 } } } },
      ],
    },
    sections: [section],
  });
  const raw = await Packer.toBlob(d);
  // tuck an exact copy of the document inside the file so Longhand reopens it without any loss
  const zip = await window.JSZip.loadAsync(raw);
  const docXml = await zip.file('word/document.xml').async('string');
  const payload = JSON.stringify({ v: 1, hash: hashStr(docXml), state: docState(), html: serialize() })
    .replace(/[\ud800-\udfff\ufffe\uffff]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'))
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  zip.file('customXml/item1.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<lh:longhand xmlns:lh="${NS_LH}">${payload}</lh:longhand>`, { createFolders: false });
  const relsPath = 'word/_rels/document.xml.rels', rels = await zip.file(relsPath).async('string');
  zip.file(relsPath, rels.replace('</Relationships>', '<Relationship Id="rIdLonghand1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/customXml" Target="../customXml/item1.xml"/></Relationships>'));
  for (const k of Object.keys(zip.files)) if (zip.files[k].dir) delete zip.files[k]; // folder entries upset some cloud editors
  return zip.generateAsync({ type: 'blob', mimeType: DOCX_MIME, compression: 'DEFLATE', compressionOptions: { level: 6 } });
}

/* ---------- .docx import (reads Word's XML directly) ---------- */
const HL = { yellow: '#FFFF00', green: '#00FF00', cyan: '#00FFFF', magenta: '#FF00FF', blue: '#0000FF', red: '#FF0000', darkBlue: '#000080', darkCyan: '#008080', darkGreen: '#008000', darkMagenta: '#800080', darkRed: '#800000', darkYellow: '#808000', darkGray: '#808080', lightGray: '#C0C0C0', black: '#000000' };
async function importDocx(buf) {
  await needLibs();
  let zip; try { zip = await window.JSZip.loadAsync(buf); } catch { throw new Error('That file is not a Word document Longhand can read.'); }
  const read = async p => { const f = zip.file(p); return f ? f.async('string') : null; };
  const docXml = await read('word/document.xml'); if (!docXml) throw new Error('That file is not a Word document Longhand can read.');
  const X = s => s ? new DOMParser().parseFromString(s, 'application/xml') : null;
  const own = await read('customXml/item1.xml');
  if (own && own.includes(NS_LH)) { try { const p = JSON.parse(X(own).documentElement.textContent); if (p && p.hash === hashStr(docXml) && typeof p.html === 'string') return { native: true, html: p.html, state: p.state }; } catch { } }
  const kids = (n, name) => n ? [...n.children].filter(c => c.localName === name) : [];
  const kid = (n, name) => { if (n) for (const c of n.children) if (c.localName === name) return c; return null; };
  const at = (n, name) => { if (!n) return null; for (const a of n.attributes) if (a.localName === name) return a.value; return null; };
  const on = n => !!n && !/^(0|false|off)$/.test(at(n, 'val') || '1');
  const rels = async path => { const m = {}; const x = X(await read(path)); if (x) for (const r of x.getElementsByTagName('Relationship')) m[r.getAttribute('Id')] = { target: r.getAttribute('Target'), ext: r.getAttribute('TargetMode') === 'External' }; return m; };
  const docRels = await rels('word/_rels/document.xml.rels');
  // theme fonts
  const themeX = X(await read('word/theme/theme1.xml')); const theme = {};
  if (themeX) for (const k of ['minorFont', 'majorFont']) { const f = themeX.getElementsByTagNameNS('*', k)[0]; const l = f && kid(f, 'latin'); if (l) theme[k.slice(0, 5)] = l.getAttribute('typeface'); }
  const runProps = rPr => {
    const f = {}; if (!rPr) return f;
    for (const c of rPr.children) switch (c.localName) {
      case 'b': f.bold = on(c); break; case 'i': f.italic = on(c); break; case 'strike': f.strike = on(c); break;
      case 'u': f.u = (at(c, 'val') || 'single') !== 'none'; break;
      case 'color': { const v = at(c, 'val'); if (v && /^[0-9a-f]{6}$/i.test(v)) f.color = '#' + v; } break;
      case 'highlight': { const v = HL[at(c, 'val')]; if (v) f.bg = v; } break;
      case 'shd': { const v = at(c, 'fill'); if (v && /^[0-9a-f]{6}$/i.test(v) && !f.bg) f.bg = '#' + v; } break;
      case 'sz': { const v = +at(c, 'val'); if (v) f.size = v / 2; } break;
      case 'rFonts': { const t = at(c, 'asciiTheme'); const v = at(c, 'ascii') || at(c, 'hAnsi') || (t ? theme[/major/.test(t) ? 'major' : 'minor'] : null); if (v) f.font = v; } break;
      case 'vertAlign': { const v = at(c, 'val'); f.sup = v === 'superscript'; f.sub = v === 'subscript'; } break;
    }
    return f;
  };
  // styles
  const styles = {}; let base = {}, defPara = null;
  const sx = X(await read('word/styles.xml'));
  if (sx) {
    const dd = sx.getElementsByTagNameNS('*', 'rPrDefault')[0]; if (dd) base = runProps(kid(dd, 'rPr'));
    for (const s of sx.getElementsByTagNameNS('*', 'style')) {
      const id = at(s, 'styleId'); if (!id) continue;
      styles[id] = { name: (at(kid(s, 'name'), 'val') || id).toLowerCase(), basedOn: at(kid(s, 'basedOn'), 'val'), pPr: kid(s, 'pPr'), rPr: kid(s, 'rPr') };
      if (at(s, 'type') === 'paragraph' && /^(1|true|on)$/.test(at(s, 'default') || '')) defPara = id;
    }
    if (defPara) base = Object.assign(base, runProps(styles[defPara].rPr));
  }
  const chain = id => { const out = []; let g = 0; while (id && styles[id] && g++ < 12) { out.unshift(styles[id]); id = styles[id].basedOn; } return out; };
  const styleKind = id => { for (const s of chain(id).reverse()) { const n = s.name; const m = /^heading\s*(\d)/.exec(n); if (m) return 'h' + Math.min(3, +m[1]); if (n === 'title') return 'title'; if (n === 'subtitle') return 'subtitle'; if (/quote/.test(n)) return 'quote'; } return null; };
  const styleRun = id => { let f = {}; for (const s of chain(id)) if (s !== styles[defPara]) Object.assign(f, runProps(s.rPr)); return f; };
  const stylePPr = (id, name) => { for (const s of chain(id).reverse()) { const v = kid(s.pPr, name); if (v) return v; } return null; };
  // numbering
  const nums = {}; const nx = X(await read('word/numbering.xml'));
  if (nx) {
    const abs = {}; for (const a of nx.getElementsByTagNameNS('*', 'abstractNum')) { const lv = {}; for (const l of kids(a, 'lvl')) lv[at(l, 'ilvl')] = at(kid(l, 'numFmt'), 'val') || 'decimal'; abs[at(a, 'abstractNumId')] = lv; }
    for (const n of nx.getElementsByTagNameNS('*', 'num')) nums[at(n, 'numId')] = abs[at(kid(n, 'abstractNumId'), 'val')] || {};
  }
  const twPx = v => Math.round(+v / 15);
  const wrapRun = (node, f) => {
    let n = node; const w = t => { const e = document.createElement(t); e.append(n); n = e; };
    if (f.sup) w('sup'); if (f.sub) w('sub'); if (f.strike) w('s'); if (f.u) w('u'); if (f.italic) w('i'); if (f.bold) w('b');
    const st = {}; if (f.color && f.color !== '#000000') st.color = f.color; if (f.bg) st.backgroundColor = f.bg;
    if (f.font && f.font !== baseFont) st.fontFamily = (FONTS.find(x => x[0].toLowerCase() === f.font.toLowerCase()) || [0, `"${f.font.replace(/[^\w \-]/g, '')}", Arial, sans-serif`])[1];
    if (f.size && f.size !== baseSize) st.fontSize = clamp(f.size, 6, 96) + 'pt';
    if (Object.keys(st).length) { const sp = document.createElement('span'); Object.assign(sp.style, st); sp.append(n); n = sp; }
    return n;
  };
  const baseFont = base.font || 'Arial', baseSize = base.size || 11;
  const media = async (rid, relMap) => {
    const r = relMap[rid]; if (!r || r.ext) return null;
    const path = r.target.startsWith('/') ? r.target.slice(1) : 'word/' + r.target.replace(/^\.\//, ''); const f = zip.file(path); if (!f) return null;
    const ext = path.split('.').pop().toLowerCase(), mime = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', webp: 'image/webp' }[ext]; if (!mime) return null;
    try { const p = await prepImage(new Blob([await f.async('uint8array')], { type: mime })); return await registerImage(p.blob); } catch { return null; }
  };
  const inlineKids = async (parent, f0, out, st) => {
    for (const c of parent.children) {
      const ln = c.localName;
      if (ln === 'r') {
        const rp = kid(c, 'rPr'); const rs = rp && at(kid(rp, 'rStyle'), 'val');
        const f = Object.assign({}, f0, rs ? styleRun(rs) : {}, runProps(rp)); if (st.link) { f.u = false; if (f.color && /^#(0563C1|0000FF|1155CC)$/i.test(f.color)) delete f.color; }
        for (const t of c.children) {
          const n = t.localName;
          if (n === 't') { if (t.textContent) { out.append(wrapRun(document.createTextNode(t.textContent), f)); st.text = true; } }
          else if (n === 'tab') { out.append(document.createTextNode('\t')); st.text = true; }
          else if (n === 'br') { const ty = at(t, 'type'); if (ty === 'page') { if (st.text) st.pbAfter = true; else st.pbBefore = true; } else out.append(document.createElement('br')); }
          else if (n === 'noBreakHyphen') out.append(document.createTextNode('\u2011'));
          else if (n === 'sym') { const ch = at(t, 'char'); if (ch) out.append(document.createTextNode(String.fromCharCode(parseInt(ch, 16) & 0xff || 0x2022))); }
          else if (n === 'drawing' || n === 'pict') {
            const blip = t.getElementsByTagNameNS('*', 'blip')[0] || t.getElementsByTagNameNS('*', 'imagedata')[0];
            const rid = blip && (at(blip, 'embed') || at(blip, 'id')); const url = rid && await media(rid, st.rels);
            if (url) { const im = document.createElement('img'); im.setAttribute('src', url); const ex = t.getElementsByTagNameNS('*', 'extent')[0]; const cx = ex && +ex.getAttribute('cx'); if (cx) im.style.width = clamp(Math.round(cx / 9525), 8, 2000) + 'px'; out.append(im); st.text = true; }
          }
        }
      } else if (ln === 'hyperlink') {
        const r = st.rels[at(c, 'id')]; const href = r && r.ext && /^(https?:|mailto:)/i.test(r.target) ? r.target : null;
        if (href) { const a = document.createElement('a'); a.setAttribute('href', href); await inlineKids(c, f0, a, Object.assign(st, { link: true })); st.link = false; out.append(a); }
        else await inlineKids(c, f0, out, st);
      } else if (ln === 'sdt') {
        const box = c.getElementsByTagNameNS('*', 'checkbox')[0];
        if (box && !st.text && st.check === undefined) { const ck = kid(box, 'checked'); st.check = !!ck && !/^(0|false)$/.test(at(ck, 'val') || '1'); }
        else await inlineKids(c, f0, out, st);
      } else if (ln === 'ins' || ln === 'smartTag' || ln === 'fldSimple' || ln === 'sdtContent' || ln === 'bdo' || ln === 'dir') await inlineKids(c, f0, out, st);
    }
  };
  const convP = async (p, relMap) => {
    const pPr = kid(p, 'pPr'); const sid = at(kid(pPr, 'pStyle'), 'val') || null; const kind = sid ? styleKind(sid) : null;
    const numPr = kid(pPr, 'numPr') || (sid ? stylePPr(sid, 'numPr') : null); let list = null;
    if (numPr) { const id = at(kid(numPr, 'numId'), 'val'), lv = +(at(kid(numPr, 'ilvl'), 'val') || 0); if (id && id !== '0') list = { id, lv, ordered: ((nums[id] || {})[lv] || 'bullet') !== 'bullet' }; }
    const tag = list ? 'li' : kind && kind[0] === 'h' ? kind : kind === 'quote' ? 'blockquote' : 'p';
    const e = document.createElement(tag); if (kind === 'title' || kind === 'subtitle') e.className = kind;
    const jc = at(kid(pPr, 'jc') || (sid ? stylePPr(sid, 'jc') : null), 'val'); const ta = { center: 'center', right: 'right', end: 'right', both: 'justify', distribute: 'justify' }[jc]; if (ta) e.style.textAlign = ta;
    const spc = kid(pPr, 'spacing');
    if (spc) {
      const line = at(spc, 'line'), rule = at(spc, 'lineRule') || 'auto'; if (line && rule === 'auto') e.style.lineHeight = String(+clamp(+line / 240 * LS, 0.9, 4).toFixed(3));
      const b = at(spc, 'before'), a = at(spc, 'after'); if (b != null && !kind) e.style.marginTop = clamp(Math.round(+b / 20), 0, 72) + 'pt'; if (a != null && !kind) e.style.marginBottom = clamp(Math.round(+a / 20), 0, 72) + 'pt';
    }
    const ind = kid(pPr, 'ind'); if (ind && !list) { const l = +(at(ind, 'left') || at(ind, 'start') || 0); if (l > 0) e.style.marginLeft = clamp(twPx(l), 0, 480) + 'px'; }
    const pbb = on(kid(pPr, 'pageBreakBefore'));
    const st = { rels: relMap, text: false, pbBefore: pbb, pbAfter: false, link: false };
    await inlineKids(p, (kind || !sid) ? {} : styleRun(sid), e, st);
    if (!st.text && !e.textContent && !pbb && st.pbBefore) return { el: null, pbBefore: true }; // a paragraph that only held a page break
    if (st.check !== undefined) { e.lhCheck = st.check; const t0 = e.firstChild; if (t0 && t0.nodeType === 3) t0.nodeValue = t0.nodeValue.replace(/^\s/, ''); }
    if (!e.childNodes.length) e.append(document.createElement('br'));
    return { el: e, list: st.check !== undefined ? null : list, pbBefore: st.pbBefore, pbAfter: st.pbAfter };
  };
  const convBody = async (container, relMap, inCell) => {
    const out = []; let stack = []; // open lists, outermost first
    const pb = () => { if (!inCell) out.push(h('div', { class: 'pagebreak', contenteditable: 'false' })); };
    const addLi = (li, info) => {
      let lv = Math.min(info.lv, stack.length);
      const kindOf = () => info.ordered ? 'OL' : 'UL';
      if (stack.length && (lv === 0 && (stack[0].id !== info.id || stack[0].el.tagName !== kindOf()))) stack = [];
      while (stack.length - 1 > lv) stack.pop();
      if (stack.length - 1 === lv && stack[lv].el.tagName !== kindOf()) stack.pop();
      if (stack.length - 1 < lv) {
        const l = document.createElement(kindOf().toLowerCase());
        if (!stack.length) out.push(l); else { const parent = stack[stack.length - 1].el; let host = parent.lastElementChild; if (!host) { host = document.createElement('li'); parent.append(host); } host.append(l); }
        stack.push({ el: l, id: info.id });
      }
      stack[stack.length - 1].el.append(li);
    };
    const each = async node => {
      for (const c of node.children) {
        const ln = c.localName;
        if (ln === 'p') { const r = await convP(c, relMap); if (r.pbBefore) { stack = []; pb(); } if (!r.el) continue; if (r.list) addLi(r.el, r.list); else { stack = []; out.push(r.el); } if (r.pbAfter) { stack = []; pb(); } }
        else if (ln === 'tbl') { stack = []; out.push(await convTbl(c, relMap)); }
        else if (ln === 'sdt') { const sc = kid(c, 'sdtContent'); if (sc) await each(sc); }
        else if (ln === 'customXml' || ln === 'ins') await each(c);
      }
    };
    await each(container);
    return out;
  };
  const convTbl = async (t, relMap) => {
    const table = h('table'), tb = h('tbody'); table.append(tb); const open = [];
    for (const tr of kids(t, 'tr')) {
      const row = document.createElement('tr'); let ci = 0;
      for (const tc of kids(tr, 'tc')) {
        const pr = kid(tc, 'tcPr'); const gs = clamp(+(at(kid(pr, 'gridSpan'), 'val') || 1), 1, 60); const vm = kid(pr, 'vMerge');
        if (vm && (at(vm, 'val') || 'continue') !== 'restart') { const o = open[ci]; if (o) o.rowSpan = (o.rowSpan || 1) + 1; ci += gs; continue; }
        const td = document.createElement('td'); if (gs > 1) td.colSpan = gs; open[ci] = vm ? td : null;
        const fill = at(kid(pr, 'shd'), 'fill'); if (fill && /^[0-9a-f]{6}$/i.test(fill) && !/^ffffff$/i.test(fill)) td.style.backgroundColor = '#' + fill;
        const bl = await convBody(tc, relMap, true);
        if (bl.length === 1 && bl[0].tagName === 'P' && !bl[0].className) { if (bl[0].style.textAlign) td.style.textAlign = bl[0].style.textAlign; td.append(...bl[0].childNodes); }
        else for (const b of bl) td.append(b.tagName === 'TABLE' ? h('p', { text: b.textContent }) : b);
        if (!td.childNodes.length) td.append(document.createElement('br'));
        row.append(td); ci += gs;
      }
      if (row.children.length) tb.append(row);
    }
    return table.rows.length ? table : h('p', {}, h('br'));
  };
  const dx = X(docXml); const body = dx.getElementsByTagNameNS('*', 'body')[0]; if (!body) throw new Error('That Word document has no readable text.');
  const blocks = await convBody(body, docRels, false);
  // "☐ item" paragraphs become a checklist
  const frag = document.createDocumentFragment(); let cl = null;
  for (const b of blocks) {
    const box = (b.tagName === 'P' || b.tagName === 'LI') && b.lhCheck !== undefined;
    const m = box ? ['', b.lhCheck ? '\u2611' : '\u2610'] : b.tagName === 'P' && !b.className && /^\s*([\u2610\u2611\u2612])\s?/.exec(b.textContent);
    if (m) {
      if (!cl) { cl = h('ul', { class: 'checklist' }); frag.append(cl); }
      const li = h('li'); if (m[1] !== '\u2610') li.setAttribute('data-checked', 'true'); li.append(...b.childNodes);
      const tw2 = document.createTreeWalker(li, NodeFilter.SHOW_TEXT); let need = m[0].length; while (need > 0 && tw2.nextNode()) { const n = tw2.currentNode, k = Math.min(need, n.nodeValue.length); n.nodeValue = n.nodeValue.slice(k); need -= k; }
      if (!li.textContent && !li.querySelector('img')) li.append(document.createElement('br'));
      cl.append(li);
    } else { cl = null; frag.append(b); }
  }
  // page setup, header and footer
  const state = defaults(); state.base = { font: baseFont, size: baseSize };
  const sect = [...body.children].reverse().find(c => c.localName === 'sectPr');
  if (sect) {
    const ps = kid(sect, 'pgSz'), pm = kid(sect, 'pgMar');
    if (ps) {
      let w = +at(ps, 'w'), ht = +at(ps, 'h'); const land = at(ps, 'orient') === 'landscape' || w > ht; if (land) [w, ht] = [Math.min(w, ht), Math.max(w, ht)];
      let best = 'letter', bd = 1e9; for (const k in PAGE_SIZES) { const d = Math.abs(PAGE_SIZES[k].tw[0] - w) + Math.abs(PAGE_SIZES[k].tw[1] - ht); if (d < bd) { bd = d; best = k; } }
      state.page.size = best; state.page.landscape = land;
    }
    if (pm) state.page.m = { t: twPx(Math.abs(at(pm, 'top') || 1440)), r: twPx(at(pm, 'right') || 1440), b: twPx(Math.abs(at(pm, 'bottom') || 1440)), l: twPx(at(pm, 'left') || 1440) };
    state.skipFirst = !!kid(sect, 'titlePg');
    for (const [refName, zone] of [['headerReference', 'header'], ['footerReference', 'footer']]) {
      const ref = kids(sect, refName).find(r => (at(r, 'type') || 'default') === 'default'); const rel = ref && docRels[at(ref, 'id')]; if (!rel) continue;
      const hx = X(await read('word/' + rel.target.replace(/^\.\//, ''))); if (!hx) continue;
      for (const p of hx.getElementsByTagNameNS('*', 'p')) {
        const instr = [...p.getElementsByTagNameNS('*', 'instrText')].map(i => i.textContent).join(' ') + ' ' + [...p.getElementsByTagNameNS('*', 'fldSimple')].map(i => at(i, 'instr') || '').join(' ');
        const jc = at(kid(kid(p, 'pPr'), 'jc'), 'val'); const al = { center: 'center', right: 'right', end: 'right' }[jc] || 'left';
        const txt = [...p.getElementsByTagNameNS('*', 't')].map(t => t.textContent).join('').trim();
        if (/\bPAGE\b/.test(instr)) { state.pnum = { where: zone, align: p.getElementsByTagNameNS('*', 'tab').length >= 2 ? 'right' : p.getElementsByTagNameNS('*', 'tab').length === 1 && al === 'left' ? 'center' : al, format: /NUMPAGES/.test(instr) ? 'n-of-m' : /page/i.test(txt) ? 'page-n' : 'n' }; }
        else if (txt && !state[zone].text) state[zone] = { text: txt.slice(0, 200), align: al };
      }
    }
  }
  const holder = document.createElement('div'); holder.append(frag);
  return { native: false, fragment: blockify(holder, false), state };
}

/* ---------- HTML and plain text ---------- */
function buildHtmlFile() {
  const st = JSON.stringify(docState()).replace(/</g, '\\u003c');
  const m = S.page.m, esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  return `<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8"><meta name="generator" content="Longhand"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(S.title)}</title>\n<style>html{background:#e8ebe8}body{background:#fff;max-width:${contentW()}px;margin:24px auto;padding:${m.t}px ${m.r}px ${m.b}px ${m.l}px;box-shadow:0 2px 14px rgba(0,0,0,.15);white-space:pre-wrap;overflow-wrap:break-word;tab-size:48px}.pagebreak{break-after:page;height:0}@media print{html{background:#fff}body{box-shadow:none;margin:0;padding:0;max-width:none}}${docCss('body')}</style>\n<script type="application/json" id="longhand-state">${st}<\/script></head>\n<body>${serialize()}</body></html>\n`;
}
function buildText() {
  const lines = [];
  const walk = (n, depth) => {
    for (const b of n.children) {
      const t = b.tagName;
      if (t === 'UL' || t === 'OL') { let i = 0; for (const li of b.children) { i++; const c = li.cloneNode(true); for (const s of $$('ul,ol', c)) s.remove(); const mark = b.classList.contains('checklist') ? (li.getAttribute('data-checked') === 'true' ? '[x] ' : '[ ] ') : t === 'OL' ? i + '. ' : '\u2022 '; lines.push('  '.repeat(depth) + mark + c.innerText.replace(/\n+$/, '')); for (const s of li.children) if (s.tagName === 'UL' || s.tagName === 'OL') { const w = document.createElement('div'); w.append(s.cloneNode(true)); walk(w, depth + 1); } } lines.push(''); }
      else if (t === 'TABLE') { for (const tr of b.rows) lines.push([...tr.cells].map(c => c.innerText.replace(/\s*\n\s*/g, ' ').trim()).join('\t')); lines.push(''); }
      else if (t === 'HR') lines.push('----------', '');
      else if (t === 'DIV') lines.push('');
      else lines.push(b.innerText.replace(/\n$/, ''), '');
    }
  };
  // innerText needs rendered nodes, so read from the live document
  walk(doc, 0);
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}
async function importHtml(text) {
  const src = new DOMParser().parseFromString(text, 'text/html'); let state = null;
  const tag = src.getElementById('longhand-state'); if (tag) { try { state = JSON.parse(tag.textContent); } catch { } }
  const own = !!src.querySelector('meta[name="generator"][content="Longhand"]');
  const fragment = await sanitize(text, { foreign: !own });
  if (!state) { state = defaults(); const t = src.querySelector('title'); if (t && t.textContent.trim()) state.title = t.textContent.trim(); }
  return { fragment, state };
}
function importText(text) {
  const f = document.createDocumentFragment();
  for (const para of text.replace(/\r\n?/g, '\n').split(/\n/)) { if (!para.trim()) continue; f.append(h('p', { text: para })); }
  if (!f.childNodes.length) f.append(emptyP());
  return { fragment: f, state: defaults() };
}
