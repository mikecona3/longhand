'use strict';
/* ---------- helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const k in (attrs || {})) {
    const v = attrs[k];
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k === 'style') Object.assign(e.style, v);
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k);
  return e;
}
const MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || '');
const K = s => (MAC ? s.replace(/Ctrl\+/g, '\u2318').replace(/Alt\+/g, '\u2325').replace(/Shift\+/g, '\u21e7') : s);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sleep = ms => new Promise(r => setTimeout(r, ms));

const ICONS = {
  undo: 'M9 14 4 9l5-5 M4 9h10a6 6 0 0 1 0 12h-3',
  redo: 'M15 14l5-5-5-5 M20 9H10a6 6 0 0 0 0 12h3',
  print: 'M7 9V4h10v5 M7 18H5a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2 M7 14h10v6H7z',
  clear: 'M6 5h10 M11 5 8 17 M5 21h8 M15 14l5 5 M20 14l-5 5',
  link: 'M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1 M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1',
  image: 'M4 5h16v14H4z M4 16l5-4 4 3 3-2 4 3 M9 9.5h.01',
  table: 'M4 5h16v14H4z M4 10h16 M4 15h16 M10 5v14 M15 5v14',
  left: 'M4 6h16 M4 10h10 M4 14h16 M4 18h10',
  center: 'M4 6h16 M7 10h10 M4 14h16 M7 18h10',
  right: 'M4 6h16 M10 10h10 M4 14h16 M10 18h10',
  justify: 'M4 6h16 M4 10h16 M4 14h16 M4 18h16',
  spacing: 'M11 6h9 M11 12h9 M11 18h9 M5 5v14 M3 7l2-2 2 2 M3 17l2 2 2-2',
  ul: 'M9 6h11 M9 12h11 M9 18h11 M4.5 6h.01 M4.5 12h.01 M4.5 18h.01',
  ol: 'M10 6h10 M10 12h10 M10 18h10 M4 4.5l1.2-.8V8 M3.8 11h2.2l-2.2 3h2.4 M3.8 16.5h2.2l-1.2 1.3c1.6 0 1.6 2.2-.9 2.2',
  check: 'M11 6h9 M11 12h9 M11 18h9 M3.5 6l1.4 1.4L7.5 4.6 M3.5 12l1.4 1.4 2.6-2.8 M3.6 16.5h3.6v3.6H3.6z',
  outdent: 'M11 6h9 M11 12h9 M11 18h9 M7 9l-3 3 3 3',
  indent: 'M11 6h9 M11 12h9 M11 18h9 M4 9l3 3-3 3',
  panel: 'M4 5h16v14H4z M9 5v14',
  minus: 'M6 12h12', plus: 'M12 6v12 M6 12h12',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z M20 20l-4-4',
  close: 'M6 6l12 12 M18 6 6 18', chev: 'M6 9l6 6 6-6', up: 'M6 15l6-6 6 6', down: 'M6 9l6 6 6-6',
  pbreak: 'M6 3v5h12V3 M6 21v-5h12v5 M3 12h2 M8 12h2 M14 12h2 M19 12h2',
};
function icon(name) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', ICONS[name]); s.append(p); return s;
}

/* ---------- state ---------- */
const PAGE_SIZES = {
  letter: { name: 'Letter', note: '8.5 \u00d7 11 in', w: 816, h: 1056, tw: [12240, 15840], unit: 'in' },
  legal: { name: 'Legal', note: '8.5 \u00d7 14 in', w: 816, h: 1344, tw: [12240, 20160], unit: 'in' },
  a4: { name: 'A4', note: '210 \u00d7 297 mm', w: 794, h: 1123, tw: [11906, 16838], unit: 'cm' },
};
const FONTS = [
  ['Arial', 'Arial, Helvetica, sans-serif'], ['Calibri', 'Calibri, Carlito, "Segoe UI", sans-serif'],
  ['Cambria', 'Cambria, Caladea, Georgia, serif'], ['Comic Sans MS', '"Comic Sans MS", "Comic Sans", cursive'],
  ['Courier New', '"Courier New", Courier, monospace'], ['Garamond', 'Garamond, "EB Garamond", serif'],
  ['Georgia', 'Georgia, serif'], ['Helvetica', 'Helvetica, Arial, sans-serif'], ['Tahoma', 'Tahoma, Verdana, sans-serif'],
  ['Times New Roman', '"Times New Roman", Times, serif'], ['Trebuchet MS', '"Trebuchet MS", sans-serif'], ['Verdana', 'Verdana, Geneva, sans-serif'],
];
const SIZES = [8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 72];
const STYLES = [['normal', 'Normal text'], ['title', 'Title'], ['subtitle', 'Subtitle'], ['h1', 'Heading 1'], ['h2', 'Heading 2'], ['h3', 'Heading 3'], ['quote', 'Quote']];
const LS = 1.15; // Word's "single" line is about 1.15 em, so CSS line-height = Word spacing x 1.15
const defaults = () => ({
  title: 'Untitled document',
  page: { size: 'letter', landscape: false, m: { t: 96, r: 96, b: 96, l: 96 } },
  base: { font: 'Arial', size: 11 },
  header: { text: '', align: 'left' }, footer: { text: '', align: 'left' },
  pnum: { where: 'none', align: 'center', format: 'n' }, skipFirst: false,
});
const S = Object.assign(defaults(), { zoom: 1, dirty: false, handle: null, path: null, fileName: null, ruler: true, outline: false, reflow: false });
const DOC_KEYS = ['title', 'page', 'base', 'header', 'footer', 'pnum', 'skipFirst'];
const docState = () => JSON.parse(JSON.stringify(Object.fromEntries(DOC_KEYS.map(k => [k, S[k]]))));
function applyDocState(st) {
  const d = defaults();
  for (const k of DOC_KEYS) S[k] = st && st[k] != null ? (typeof d[k] === 'object' ? Object.assign(d[k], st[k]) : st[k]) : d[k];
  if (!PAGE_SIZES[S.page.size]) S.page.size = 'letter';
  S.page.m = Object.assign({ t: 96, r: 96, b: 96, l: 96 }, S.page.m);
  for (const k of 'trbl') S.page.m[k] = clamp(+S.page.m[k] || 0, 0, 300);
  S.base.size = clamp(+S.base.size || 11, 6, 72); S.base.font = String(S.base.font || 'Arial').replace(/[^\w \-]/g, '');
  S.title = String(S.title || 'Untitled document').slice(0, 200);
}
const pageW = () => { const p = PAGE_SIZES[S.page.size]; return S.page.landscape ? p.h : p.w; };
const pageH = () => { const p = PAGE_SIZES[S.page.size]; return S.page.landscape ? p.w : p.h; };
const contentW = () => pageW() - S.page.m.l - S.page.m.r;

const doc = $('#doc'), stage = $('#stage'), sheet = $('#sheet'), pagesEl = $('#pages'), zoomwrap = $('#zoomwrap');

/* ---------- document styles (shared by the editor, HTML export and print) ---------- */
function docCss(sel) {
  const ff = (FONTS.find(f => f[0] === S.base.font) || [0, `"${S.base.font}", Arial, sans-serif`])[1];
  return `
${sel}{font-family:${ff};font-size:${S.base.size}pt;line-height:${(1.15 * LS).toFixed(3)};color:#111}
${sel} p{margin:0 0 8pt}
${sel} h1{font-size:20pt;font-weight:700;margin:18pt 0 6pt;line-height:1.2}
${sel} h2{font-size:16pt;font-weight:700;margin:14pt 0 5pt;line-height:1.25}
${sel} h3{font-size:13pt;font-weight:700;margin:12pt 0 4pt;line-height:1.3;color:#333}
${sel} p.title{font-size:26pt;font-weight:700;margin:0 0 4pt;line-height:1.15}
${sel} p.subtitle{font-size:14pt;color:#5a5a5a;margin:0 0 14pt}
${sel} blockquote{margin:0 0 8pt;padding:2pt 0 2pt 14pt;border-left:3px solid #b9c2bd;color:#444;font-style:italic}
${sel} ul,${sel} ol{margin:0 0 8pt;padding-left:0.5in}
${sel} li{margin:0 0 2pt}
${sel} li>ul,${sel} li>ol,${sel} ul>ul,${sel} ol>ol,${sel} ul>ol,${sel} ol>ul{margin:2pt 0 0}
${sel} ol ol{list-style-type:lower-alpha}
${sel} ol ol ol{list-style-type:lower-roman}
${sel} ul ul{list-style-type:circle}
${sel} ul ul ul{list-style-type:square}
${sel} ul.checklist{list-style:none}
${sel} ul.checklist>li{position:relative}
${sel} ul.checklist>li::before{content:"";position:absolute;left:-23px;top:.22em;width:13px;height:13px;border:1.5px solid #5d6661;border-radius:3px;background:#fff}
${sel} ul.checklist>li[data-checked="true"]::before{border-color:#1d6b52;background:#1d6b52 url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12'%3E%3Cpath d='M2.5 6.2l2.4 2.4 4.6-5' fill='none' stroke='white' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") center/11px no-repeat}
${sel} ul.checklist>li[data-checked="true"]{color:#777}
${sel} table{border-collapse:collapse;width:100%;table-layout:fixed;margin:0 0 8pt}
${sel} td{border:1px solid #8f9993;padding:4pt 6pt;vertical-align:top;overflow-wrap:anywhere}
${sel} td>p:last-child{margin-bottom:0}
${sel} img{max-width:100%;height:auto;vertical-align:bottom}
${sel} hr{border:0;border-top:1px solid #999;margin:10pt 0}
${sel} a{color:#1155cc;text-decoration:underline}
`;
}

/* ---------- images: kept as blob URLs in the page, data URLs only when serialising ---------- */
const IMG = new Map(); // blob url -> {blob, dataUrl}
const blobToDataUrl = blob => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(blob); });
function dataUrlToBlob(d) {
  const i = d.indexOf(','); const head = d.slice(0, i); const mime = (head.match(/data:([^;,]+)/) || [0, 'image/png'])[1];
  const bin = /;base64/.test(head) ? atob(d.slice(i + 1)) : decodeURIComponent(d.slice(i + 1));
  const u = new Uint8Array(bin.length); for (let j = 0; j < bin.length; j++) u[j] = bin.charCodeAt(j);
  return new Blob([u], { type: mime });
}
async function registerImage(blob) {
  const url = URL.createObjectURL(blob);
  IMG.set(url, { blob, dataUrl: await blobToDataUrl(blob) });
  return url;
}
const loadImg = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('That image could not be read.')); i.src = src; });
async function rasterize(source, maxW, type = 'image/png') {
  const im = source instanceof HTMLImageElement ? source : await loadImg(source);
  const s = Math.min(1, (maxW || 1e9) / (im.naturalWidth || 1));
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(im.naturalWidth * s)); c.height = Math.max(1, Math.round(im.naturalHeight * s));
  const g = c.getContext('2d'); if (type === 'image/jpeg') { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); }
  g.drawImage(im, 0, 0, c.width, c.height);
  return new Promise(res => c.toBlob(b => res(b), type, 0.9));
}
/* make any picked/pasted image safe to store in a .docx: png/jpeg/gif only, at most 2000 px wide */
async function prepImage(blob) {
  const okType = /^image\/(png|jpeg|gif)$/.test(blob.type);
  const tmp = URL.createObjectURL(blob);
  try {
    const im = await loadImg(tmp);
    if (okType && im.naturalWidth <= 2000 && blob.size < 3e6) return { blob, w: im.naturalWidth, h: im.naturalHeight };
    if (blob.type === 'image/gif' && blob.size < 6e6) return { blob, w: im.naturalWidth, h: im.naturalHeight };
    const out = await rasterize(im, 2000, blob.type === 'image/jpeg' ? 'image/jpeg' : 'image/png');
    const s = Math.min(1, 2000 / im.naturalWidth);
    return { blob: out, w: Math.round(im.naturalWidth * s), h: Math.round(im.naturalHeight * s) };
  } finally { URL.revokeObjectURL(tmp); }
}
function serialize() {
  const c = doc.cloneNode(true);
  for (const im of $$('img', c)) { const r = IMG.get(im.getAttribute('src')); if (r) im.setAttribute('src', r.dataUrl); }
  return c.innerHTML;
}

/* ---------- colour ---------- */
const cctx = document.createElement('canvas').getContext('2d');
function hex(c) {
  if (!c) return null;
  cctx.fillStyle = '#000'; cctx.fillStyle = c; let v = cctx.fillStyle;
  if (v[0] === '#') return v.slice(1).toUpperCase();
  const m = v.match(/[\d.]+/g); if (!m) return null; if (m[3] !== undefined && +m[3] === 0) return null;
  return m.slice(0, 3).map(x => (+x).toString(16).padStart(2, '0')).join('').toUpperCase();
}

/* ---------- sanitiser: every piece of HTML from a file or the clipboard is rebuilt from a whitelist ---------- */
const OK_TAGS = new Set('P H1 H2 H3 UL OL LI TABLE TBODY TR TD BLOCKQUOTE BR HR A IMG SPAN B I U S SUB SUP DIV'.split(' '));
const MAP_TAGS = { STRONG: 'B', EM: 'I', STRIKE: 'S', DEL: 'S', H4: 'H3', H5: 'H3', H6: 'H3', TH: 'TD', THEAD: 'TBODY', TFOOT: 'TBODY', PRE: 'P', CODE: 'SPAN', FONT: 'SPAN', MARK: 'SPAN', TT: 'SPAN', KBD: 'SPAN', SECTION: 'DIV', ARTICLE: 'DIV', MAIN: 'DIV', HEADER: 'DIV', FOOTER: 'DIV', ASIDE: 'DIV', FIGURE: 'DIV', FIGCAPTION: 'P', CENTER: 'DIV', ADDRESS: 'P', DT: 'P', DD: 'P', BODY: 'DIV' };
const DROP_TAGS = new Set('SCRIPT STYLE META LINK HEAD TITLE IFRAME OBJECT EMBED SVG MATH NOSCRIPT TEMPLATE FORM INPUT BUTTON SELECT TEXTAREA VIDEO AUDIO CANVAS COLGROUP COL CAPTION'.split(' '));
const BLOCK_TAGS = new Set('P H1 H2 H3 UL OL TABLE BLOCKQUOTE HR DIV'.split(' '));
function cssLen(v, to) { // -> number in px or pt
  const m = /^(-?[\d.]+)(px|pt|in|cm|mm|em|rem)?$/.exec(String(v).trim()); if (!m) return null;
  const px = +m[1] * ({ px: 1, pt: 96 / 72, in: 96, cm: 37.8, mm: 3.78, em: 14.67, rem: 16 }[m[2] || 'px']);
  return to === 'pt' ? px * 0.75 : px;
}
function cleanStyle(src, dst, tag) {
  const st = src.style; if (!st) return;
  const fw = st.fontWeight; if (fw) dst.style.fontWeight = (fw === 'bold' || fw === 'bolder' || +fw >= 600) ? 'bold' : 'normal';
  if (st.fontStyle === 'italic' || st.fontStyle === 'normal') dst.style.fontStyle = st.fontStyle;
  const td = (st.textDecorationLine || st.textDecoration || ''); const tds = [/underline/.test(td) && 'underline', /line-through/.test(td) && 'line-through'].filter(Boolean).join(' ');
  if (tds) dst.style.textDecorationLine = tds;
  const col = hex(st.color); if (col) dst.style.color = '#' + col;
  if (tag !== 'TABLE' && tag !== 'TR') { const bg = hex(st.backgroundColor); if (bg && !(bg === 'FFFFFF' && tag !== 'TD')) dst.style.backgroundColor = '#' + bg; }
  if (st.fontFamily) { const f = st.fontFamily.split(',')[0].replace(/["']/g, '').trim(); if (/^[\w \-]{1,40}$/.test(f)) dst.style.fontFamily = (FONTS.find(x => x[0].toLowerCase() === f.toLowerCase()) || [0, `"${f}", Arial, sans-serif`])[1]; }
  if (st.fontSize) { const pt = cssLen(st.fontSize, 'pt'); if (pt) dst.style.fontSize = clamp(Math.round(pt * 2) / 2, 6, 96) + 'pt'; }
  const ta = { left: 'left', start: 'left', right: 'right', end: 'right', center: 'center', justify: 'justify' }[st.textAlign || src.getAttribute('align')]; if (ta && ta !== 'left') dst.style.textAlign = ta;
  if (st.lineHeight) { let lh = /%$/.test(st.lineHeight) ? parseFloat(st.lineHeight) / 100 : /^[\d.]+$/.test(st.lineHeight) ? +st.lineHeight : null; if (lh) dst.style.lineHeight = String(clamp(+lh.toFixed(3), 0.9, 4)); }
  if (st.marginLeft && BLOCK_TAGS.has(tag)) { const px = cssLen(st.marginLeft); if (px > 0) dst.style.marginLeft = clamp(Math.round(px), 0, 480) + 'px'; }
  if (BLOCK_TAGS.has(tag) || tag === 'LI') for (const k of ['marginTop', 'marginBottom']) { if (st[k]) { const pt = cssLen(st[k], 'pt'); if (pt != null && pt >= 0) dst.style[k] = clamp(Math.round(pt), 0, 72) + 'pt'; } }
  if (st.verticalAlign === 'super' || st.verticalAlign === 'sub') dst.style.verticalAlign = st.verticalAlign;
}
async function cleanNode(n, out, opt) {
  if (n.nodeType === 3) { let t = n.nodeValue; if (opt.foreign && !opt.pre) t = t.replace(/[ \t\r\n\f]+/g, ' '); if (t) out.append(t.replace(/\u00a0/g, opt.foreign ? ' ' : '\u00a0')); return; }
  if (n.nodeType !== 1) return;
  let tag = n.tagName.toUpperCase();
  if (DROP_TAGS.has(tag)) return;
  const orig = tag; tag = MAP_TAGS[tag] || tag;
  if (!OK_TAGS.has(tag)) { for (const c of [...n.childNodes]) await cleanNode(c, out, opt); return; }
  const cls = n.classList;
  if (tag === 'DIV' && cls.contains('pagebreak')) { out.append(h('div', { class: 'pagebreak', contenteditable: 'false' })); return; }
  if (tag === 'IMG') {
    let src = n.getAttribute('src') || ''; let url = null;
    try { if (/^data:image\/(png|jpe?g|gif|webp|bmp);/i.test(src)) { const p = await prepImage(dataUrlToBlob(src)); url = await registerImage(p.blob); } else if (IMG.has(src)) url = src; } catch { }
    if (!url) return;
    const im = h('img', { src: url }); const w = cssLen(n.style.width || n.getAttribute('width') || ''); if (w > 0) im.style.width = clamp(Math.round(w), 8, 2000) + 'px';
    out.append(im); return;
  }
  if (tag === 'BR' || tag === 'HR') { out.append(document.createElement(tag)); return; }
  const e = document.createElement(tag);
  cleanStyle(n, e, tag);
  if (orig === 'CODE' || orig === 'TT' || orig === 'KBD' || orig === 'PRE') e.style.fontFamily = '"Courier New", Courier, monospace';
  if (orig === 'MARK' && !e.style.backgroundColor) e.style.backgroundColor = '#FFF176';
  if (orig === 'TH') e.style.fontWeight = 'bold';
  if (orig === 'CENTER') e.style.textAlign = 'center';
  if (orig === 'FONT') { const c = hex(n.getAttribute('color')); if (c) e.style.color = '#' + c; }
  if (tag === 'A') { const href = (n.getAttribute('href') || '').trim(); if (/^(https?:|mailto:)/i.test(href)) e.setAttribute('href', href); else { for (const c of [...n.childNodes]) await cleanNode(c, out, opt); return; } }
  if (tag === 'P' && (cls.contains('title') || cls.contains('subtitle'))) e.className = cls.contains('title') ? 'title' : 'subtitle';
  if (tag === 'UL' && cls.contains('checklist')) e.className = 'checklist';
  if (tag === 'LI' && n.getAttribute('data-checked') === 'true') e.setAttribute('data-checked', 'true');
  if (tag === 'TD') { const cs = +n.getAttribute('colspan'), rs = +n.getAttribute('rowspan'); if (cs > 1 && cs < 50) e.colSpan = cs; if (rs > 1 && rs < 200) e.rowSpan = rs; }
  const sub = Object.assign({}, opt, { pre: opt.pre || orig === 'PRE' });
  for (const c of [...n.childNodes]) await cleanNode(c, e, sub);
  if (tag === 'SPAN' && !e.getAttribute('style')) { out.append(...e.childNodes); return; }
  out.append(e);
}
const isBlockEl = n => n.nodeType === 1 && (BLOCK_TAGS.has(n.tagName));
/* flatten wrappers so the top level is only paragraphs, headings, lists, tables, quotes, rules and page breaks */
function blockify(root, foreign) {
  const out = document.createDocumentFragment(); let cur = null;
  const flush = () => { if (cur) { if (foreign) trimBlock(cur); if (cur.textContent.trim() || cur.querySelector('img,br')) out.append(cur); cur = null; } };
  const walk = (parent, inherit) => {
    for (const n of [...parent.childNodes]) {
      if (n.nodeType === 1 && n.tagName === 'DIV' && !n.classList.contains('pagebreak')) {
        if ([...n.childNodes].some(isBlockEl)) { flush(); walk(n, n.style.textAlign || inherit); }
        else { flush(); const p = h('p'); if (n.getAttribute('style')) p.setAttribute('style', n.getAttribute('style')); if (inherit && !p.style.textAlign) p.style.textAlign = inherit; p.append(...n.childNodes); cur = p; flush(); }
      } else if (isBlockEl(n)) { flush(); fixBlock(n, foreign); out.append(n); }
      else if (n.nodeType === 1 && (n.tagName === 'LI')) { flush(); const ul = h('ul'); ul.append(n); fixBlock(ul, foreign); out.append(ul); }
      else if (n.nodeType === 1 && (n.tagName === 'TR' || n.tagName === 'TD' || n.tagName === 'TBODY')) { flush(); const p = h('p', { text: n.textContent }); out.append(p); }
      else { if (n.nodeType === 3 && !cur && foreign && !n.nodeValue.trim()) continue; if (!cur) { cur = h('p'); if (inherit) cur.style.textAlign = inherit; } cur.append(n); }
    }
  };
  walk(root, '');
  flush();
  return out;
}
function trimBlock(b) {
  const tw = document.createTreeWalker(b, NodeFilter.SHOW_TEXT); const ts = []; while (tw.nextNode()) ts.push(tw.currentNode);
  if (ts.length) { ts[0].nodeValue = ts[0].nodeValue.replace(/^\s+/, ''); const l = ts[ts.length - 1]; l.nodeValue = l.nodeValue.replace(/\s+$/, ''); }
}
function fixBlock(b, foreign) {
  const t = b.tagName;
  if (t === 'UL' || t === 'OL') {
    for (const c of [...b.childNodes]) {
      if (c.nodeType === 3) { if (!c.nodeValue.trim()) c.remove(); else { const li = h('li'); c.replaceWith(li); li.append(c); } }
      else if (c.tagName === 'LI') fixLi(c, foreign);
      else if (c.tagName === 'UL' || c.tagName === 'OL') { fixBlock(c, foreign); const prev = c.previousElementSibling; if (prev && prev.tagName === 'LI') prev.append(c); else { const li = h('li'); c.replaceWith(li); li.append(c); } }
      else { const li = h('li'); c.replaceWith(li); li.append(...(isBlockEl(c) ? c.childNodes : [c])); fixLi(li, foreign); }
    }
    if (!b.children.length) b.append(h('li', {}, h('br')));
  } else if (t === 'TABLE') {
    for (const c of [...b.childNodes]) { if (c.nodeType === 3) c.remove(); else if (c.tagName === 'TR') { let tb = c.previousElementSibling; if (!tb || tb.tagName !== 'TBODY') { tb = h('tbody'); c.before(tb); } tb.append(c); } else if (c.tagName !== 'TBODY') c.remove(); }
    for (const tb of [...b.children]) for (const tr of [...tb.childNodes]) {
      if (tr.nodeType !== 1 || tr.tagName !== 'TR') { tr.remove(); continue; }
      for (const td of [...tr.childNodes]) { if (td.nodeType !== 1 || td.tagName !== 'TD') { td.remove(); continue; } fixCell(td, foreign); }
      if (!tr.children.length) tr.remove();
    }
    for (const tb of [...b.children]) if (!tb.children.length) tb.remove();
    if (!b.rows.length) b.replaceWith(h('p', {}, h('br')));
  } else if (t === 'BLOCKQUOTE' || t === 'P' || /^H\d$/.test(t)) {
    // no blocks inside text blocks: unwrap them, separating with line breaks
    for (const inner of $$('p,div,h1,h2,h3,blockquote,ul,ol,li,table,tbody,tr,td,hr', b)) { if (inner.tagName === 'HR') { inner.remove(); continue; } if (inner.previousSibling) inner.before(h('br')); inner.replaceWith(...inner.childNodes); }
    if (foreign) trimBlock(b);
    if (!b.childNodes.length) b.append(h('br'));
  }
}
function fixLi(li, foreign) {
  for (const inner of $$(':scope>p,:scope>div,:scope>h1,:scope>h2,:scope>h3,:scope>blockquote', li)) { if (inner.previousSibling && inner.previousSibling.nodeName !== 'BR') inner.before(h('br')); inner.replaceWith(...inner.childNodes); }
  for (const t of $$(':scope>table,:scope>hr', li)) t.remove();
  for (const l of $$(':scope>ul,:scope>ol', li)) fixBlock(l, foreign);
  if (foreign) for (const c of [...li.childNodes]) if (c.nodeType === 3 && !c.nodeValue.trim() && (!c.previousSibling || !c.nextSibling || c.nextSibling.nodeName === 'UL' || c.nextSibling.nodeName === 'OL')) c.remove();
  if (!li.childNodes.length) li.append(h('br'));
}
function fixCell(td, foreign) {
  if ([...td.childNodes].some(isBlockEl)) {
    const f = blockify(td, foreign); td.textContent = '';
    if (f.childNodes.length === 1 && f.firstChild.tagName === 'P' && !f.firstChild.className) { if (f.firstChild.style.textAlign) td.style.textAlign = f.firstChild.style.textAlign; td.append(...f.firstChild.childNodes); }
    else { for (const t of $$('table', f)) t.replaceWith(h('p', { text: t.textContent })); td.append(f); }
  } else if (foreign) trimBlock(td);
  if (!td.childNodes.length) td.append(h('br'));
}
async function sanitize(html, opt = {}) {
  const src = new DOMParser().parseFromString(String(html), 'text/html');
  const tmp = document.createDocumentFragment(); const holder = document.createElement('div'); tmp.append(holder);
  for (const c of [...src.body.childNodes]) await cleanNode(c, holder, opt);
  return blockify(holder, !!opt.foreign);
}

/* ---------- selection ---------- */
const sel = () => window.getSelection();
const inDoc = n => !!n && (n === doc || doc.contains(n));
let lastRange = null;
function restoreRange() {
  const s = sel();
  if (s.rangeCount && inDoc(s.anchorNode)) { lastRange = s.getRangeAt(0).cloneRange(); return; }
  doc.focus({ preventScroll: true });
  if (lastRange && inDoc(lastRange.startContainer)) { s.removeAllRanges(); s.addRange(lastRange); }
  else placeCaret(doc.firstElementChild || doc, true);
}
function placeCaret(node, atStart) {
  const r = document.createRange(); r.selectNodeContents(node); r.collapse(!!atStart);
  const s = sel(); s.removeAllRanges(); s.addRange(r); lastRange = r.cloneRange();
}
const pathOf = n => { const p = []; while (n && n !== doc) { const par = n.parentNode; if (!par) return null; p.unshift([...par.childNodes].indexOf(n)); n = par; } return n ? p : null; };
const nodeAt = p => { let n = doc; for (const i of p) { n = n.childNodes[i]; if (!n) return null; } return n; };
function saveSel() {
  const s = sel(); if (!s.rangeCount || !inDoc(s.anchorNode)) return null;
  const a = pathOf(s.anchorNode), f = pathOf(s.focusNode); if (!a || !f) return null;
  return { a, ao: s.anchorOffset, f, fo: s.focusOffset };
}
function restoreSel(v) {
  if (!v) return false; const a = nodeAt(v.a), f = nodeAt(v.f); if (!a || !f) return false;
  const len = n => n.nodeType === 3 ? n.nodeValue.length : n.childNodes.length;
  try { sel().setBaseAndExtent(a, Math.min(v.ao, len(a)), f, Math.min(v.fo, len(f))); return true; } catch { return false; }
}
function curEl() { const s = sel(); let n = s.anchorNode; if (!inDoc(n)) return null; return n.nodeType === 3 ? n.parentElement : n; }
function curBlock() { const e = curEl(); return e && e !== doc ? e.closest('p,h1,h2,h3,li,blockquote,td') : null; }
function topBlock(node) { let n = node || sel().anchorNode; if (!inDoc(n) || n === doc) return null; while (n.parentNode !== doc) n = n.parentNode; return n; }
const LEAF = 'p,h1,h2,h3,li,blockquote';
function selBlocks() {
  const s = sel(); if (!s.rangeCount || !inDoc(s.anchorNode)) return [];
  const r = s.getRangeAt(0);
  if (r.collapsed) { const b = curBlock(); return b ? [b] : []; }
  const out = $$(LEAF + ',td', doc).filter(b => r.intersectsNode(b) && (b.tagName === 'LI' || !b.querySelector(LEAF)));
  if (out.length > 1) { // a selection that only touches the very start of the last block does not include it
    const last = out[out.length - 1]; const t = document.createRange(); t.selectNodeContents(last);
    try { t.setEnd(r.endContainer, r.endOffset); if (t.collapsed || !t.toString()) out.pop(); } catch { }
  }
  return out.filter(b => !(b.tagName === 'TD' && out.some(o => o !== b && b.contains(o))));
}
const emptyP = () => h('p', {}, h('br'));

/* ---------- undo history (snapshots, so every kind of edit is undoable the same way) ---------- */
const HIST = { stack: [], idx: -1, timer: 0 };
function commit() {
  clearTimeout(HIST.timer); HIST.timer = 0;
  const html = doc.innerHTML, s = saveSel();
  const cur = HIST.stack[HIST.idx];
  if (cur && cur.html === html) { if (s) cur.sel = s; return; }
  HIST.stack.length = HIST.idx + 1; HIST.stack.push({ html, sel: s });
  if (HIST.stack.length > 300) HIST.stack.shift();
  HIST.idx = HIST.stack.length - 1;
}
const commitSoon = () => { clearTimeout(HIST.timer); HIST.timer = setTimeout(commit, 500); };
function resetHistory() { HIST.stack = []; HIST.idx = -1; commit(); }
function travel(d) {
  if (HIST.timer) commit();
  const i = HIST.idx + d; if (i < 0 || i >= HIST.stack.length) return;
  HIST.idx = i; const st = HIST.stack[i];
  doc.innerHTML = st.html; // our own earlier snapshot of this same editor
  doc.focus({ preventScroll: true });
  if (!restoreSel(st.sel)) placeCaret(doc.lastElementChild || doc, false);
  changed(true);
}
const undo = () => travel(-1), redo = () => travel(1);
