/* ---------- page layout: pagination is a generated stylesheet, so the document's own HTML stays clean ---------- */
const GAP = 22;
let nPages = 1, pgTimer = 0;
const pgStyle = $('#pgcss');

function collectBlocks() {
  const out = [];
  const walk = (parent, s) => {
    let i = 0;
    for (const c of parent.children) {
      i++; const cs = `${s}>:nth-child(${i})`, t = c.tagName;
      if (t === 'UL' || t === 'OL') walk(c, cs);
      else if (t === 'LI') {
        const sub = c.querySelector(':scope>ul,:scope>ol');
        if (sub) { out.push({ el: c, sel: cs, bottom: () => sub.getBoundingClientRect().top }); let j = 0; for (const k of c.children) { j++; if (k.tagName === 'UL' || k.tagName === 'OL') walk(k, `${cs}>:nth-child(${j})`); } }
        else out.push({ el: c, sel: cs });
      } else if (t === 'TABLE') out.push({ el: c, sel: cs, table: true });
      else out.push({ el: c, sel: cs });
    }
  };
  walk(doc, '#doc');
  return out;
}
/* the on-screen width and margins: the real page, or the window itself in web layout */
const viewW = () => S.reflow ? Math.max(240, Math.floor((stage.clientWidth - 14) / S.zoom)) : pageW();
const viewM = () => S.reflow ? { t: 22, r: 18, b: 48, l: 18 } : S.page.m;
/* the lines of a text block, top to bottom, from where the browser actually wrapped them */
function lineBoxes(el) {
  const r = document.createRange(); r.selectNodeContents(el);
  const rects = [...r.getClientRects()].filter(x => x.height > 0).sort((a, b) => a.top - b.top);
  const lines = [];
  for (const x of rects) {
    const L = lines[lines.length - 1];
    if (L && x.top < L.bottom - Math.min(x.height, L.bottom - L.top) * 0.5) { L.top = Math.min(L.top, x.top); L.bottom = Math.max(L.bottom, x.bottom); }
    else lines.push({ top: x.top, bottom: x.bottom });
  }
  return lines;
}
const ROW_LINE = 'background-image:linear-gradient(#8f9993,#8f9993)!important;background-repeat:no-repeat!important;background-size:100% 1px!important;';
let gapMasks = new Set(), rowCuts = new Map();
function paginate() {
  clearTimeout(pgTimer); pgTimer = 0;
  const H = pageH(), m = viewM(), gap = GAP, step = H + gap, z = S.zoom, room = H - m.t - m.b;
  // screen rules move content past the gap between pages; print rules put real page breaks at the same places
  let css = '', pcss = ''; pgStyle.textContent = ''; gapMasks = new Set(); rowCuts = new Map();
  document.body.classList.toggle('reflow', !!S.reflow);
  sheet.style.width = viewW() + 'px'; doc.style.padding = `${m.t}px ${m.r}px ${m.b}px ${m.l}px`; doc.style.minHeight = '0';
  if (S.reflow) { // web layout: one continuous sheet as wide as the window, no page breaks
    nPages = 1; const hgt = Math.max(doc.offsetHeight, Math.floor((stage.clientHeight - 70) / z));
    sheet.style.height = hgt + 'px'; doc.style.minHeight = hgt + 'px';
    renderPages(step, hgt); sizeStage(); updateStatus(); if (revealAfter) revealCaret(); return;
  }
  const apply = () => { pgStyle.textContent = '@media screen{' + css + '}'; };
  const Y = v => (v - doc.getBoundingClientRect().top) / z;
  const topOf = k => k * step + m.t, botOf = k => k * step + H - m.b;
  let forced = false, lastBottom = m.t;
  const canSplit = b => !b.bottom && !b.table && (/^(P|BLOCKQUOTE)$/.test(b.el.tagName) || (b.el.tagName === 'LI' && !b.el.parentElement.classList.contains('checklist'))) && !b.el.classList.contains('title') && !b.el.classList.contains('subtitle');
  // Split a paragraph at a line: an invisible float inside it covers the rest of this page plus the gap, so the remaining lines start on the next page.
  const split = (b, k) => {
    const el = b.el, cs = getComputedStyle(el), bands = [], before = css;
    const cTop = () => Y(el.getBoundingClientRect().top) + (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.borderTopWidth) || 0);
    const rule = (list, less) => {
      const pts = list.map(([a, c], i) => { const y = (a - i * less).toFixed(2), e = (c - (i + 1) * less).toFixed(2); return `0 ${y}px,100% ${y}px,100% ${e}px,0 ${e}px`; });
      return `${b.sel}::before{content:"";float:left;width:100%;height:${(list[list.length - 1][1] - list.length * less).toFixed(2)}px;shape-outside:polygon(${pts.join(',')})}\n`;
    };
    let page = k, start = 0;
    for (let guard = 0; guard < 10; guard++) {
      const lines = lineBoxes(el).map(l => ({ top: Y(l.top), bottom: Y(l.bottom) }));
      if (!bands.length && lines.length < 4) return false;
      let f = -1; for (let i = start; i < lines.length; i++) if (lines[i].bottom > botOf(page) + 0.5) { f = i; break; }
      if (f < 0) break;
      if (lines.length - f < 2) f = lines.length - 2;                 // never leave a single last line alone on the next page
      if (f - start < 2 && !bands.length) return false;               // nor a single first line alone at the bottom of this one
      if (f - start < 1) break;
      const c = cTop(); bands.push([lines[f].top - c, topOf(page + 1) - c]);
      css = before + rule(bands, 0); apply();
      start = f; page++;
    }
    if (!bands.length) return false;
    pcss += rule(bands, gap);
    return true;
  };
  const place = (b, isRow) => {
    const measure = () => { const r = b.el.getBoundingClientRect(); return [Y(r.top), Y(b.bottom ? b.bottom() : r.bottom)]; };
    const push = target => {
      const top = measure()[0], rs = isRow ? b.sel + '>td' : b.sel;
      const base = parseFloat(getComputedStyle(isRow ? (b.el.cells[0] || b.el) : b.el)[isRow ? 'paddingTop' : 'marginTop']) || 0;
      let val = base + (target - top); const before = css;
      const rule = v => isRow ? `${rs}{padding-top:${v.toFixed(2)}px!important;${ROW_LINE}background-position:0 ${(v - base - 0.5).toFixed(2)}px!important}\n` : `${rs}{margin-top:${v.toFixed(2)}px!important}\n`;
      css = before + rule(val); apply();
      if (!isRow) { const t2 = measure()[0]; if (Math.abs(t2 - target) > 0.5) { val += target - t2; css = before + rule(val); apply(); } }
      else { const pk = Math.round((target - m.t) / step) - 1; gapMasks.add(pk); rowCuts.set(pk, top - pk * step); } // hide the empty stub the moved row leaves behind
      pcss += isRow ? `${b.sel}{break-before:page!important}${rs}{padding-top:${(base + m.t).toFixed(2)}px!important;${ROW_LINE}background-position:0 ${(m.t - 0.5).toFixed(2)}px!important}\n` : `${b.sel}{break-before:page!important;margin-top:${m.t}px!important}\n`;
    };
    let [top, bot] = measure(), k = Math.max(0, Math.floor(top / step));
    if (forced) { const t = top < topOf(k) + 0.5 ? topOf(k) : topOf(k + 1); if (Math.abs(t - top) >= 0.5) push(t); }
    else if (top < topOf(k) - 0.5) push(topOf(k));
    else if (top >= botOf(k) - 0.5) push(topOf(k + 1));
    forced = false;
    [top, bot] = measure(); k = Math.max(0, Math.floor(top / step));
    const tag = b.el.tagName, heading = !isRow && !b.last && (/^H[1-3]$/.test(tag) || (tag === 'P' && (b.el.classList.contains('title') || b.el.classList.contains('subtitle'))));
    const need = heading ? 46 : 0; // a heading keeps room for the first lines of whatever follows it
    if (bot + need > botOf(k) + 0.5) {
      if (!need && !isRow && canSplit(b) && split(b, k)) { /* split in place */ }
      else if (top > topOf(k) + 0.5 && bot - top + need <= room) push(topOf(k + 1));
    }
    lastBottom = Math.max(lastBottom, measure()[1]);
  };
  const blocks = collectBlocks(); if (blocks.length) blocks[blocks.length - 1].last = true;
  for (const b of blocks) {
    if (b.el.classList.contains('pagebreak')) { lastBottom = Math.max(lastBottom, Y(b.el.getBoundingClientRect().bottom)); forced = true; continue; }
    if (b.table) {
      const r = b.el.getBoundingClientRect(), rows = [...b.el.rows];
      if ((r.bottom - r.top) / z > room && rows.length > 1) { // too tall for one page: the table moves by its first row, later rows move one at a time
        place({ el: b.el, sel: b.sel, bottom: () => rows[0].getBoundingClientRect().bottom }, false);
        let i = 0;
        for (const tb of b.el.children) { i++; let j = 0; for (const tr of tb.children) { j++; if (tr === rows[0] || tr.tagName !== 'TR') continue; place({ el: tr, sel: `${b.sel}>:nth-child(${i})>:nth-child(${j})` }, true); } }
        continue;
      }
    }
    place(b, false);
  }
  if (forced) lastBottom = topOf(Math.floor(lastBottom / step) + 1) + 1;
  nPages = Math.max(1, Math.floor((lastBottom - 0.5) / step) + 1);
  const total = nPages * step - gap;
  sheet.style.height = total + 'px'; doc.style.minHeight = total + 'px';
  for (let k = 0; k < nPages; k++) pcss += `.pg:nth-child(${k + 1}){top:${k * H}px!important;height:${H - (k === nPages - 1 ? 2 : 0)}px!important}.ov:nth-child(${k + 1}){top:${k * H}px!important;height:${H - (k === nPages - 1 ? 2 : 0)}px!important}`;
  pcss += '#sheet{height:auto!important;transform:none!important}#doc{min-height:0!important;padding-bottom:0!important}#zoomwrap{width:auto!important;height:auto!important}';
  css += `#doc img{max-height:${room}px;object-fit:contain}`;
  pgStyle.textContent = `@media screen{${css}}@media print{${pcss}#doc img{max-height:${room}px;object-fit:contain}}`;
  $('#printcss').textContent = `@page{size:${(pageW() / 96).toFixed(4)}in ${(pageH() / 96).toFixed(4)}in;margin:0}`;
  renderPages(step);
  sizeStage();
  updateStatus();
  if (revealAfter) revealCaret();
}
const schedulePaginate = () => { if (!pgTimer) pgTimer = setTimeout(paginate, 120); };

function pageNumText(k) { return S.pnum.format === 'n' ? String(k) : S.pnum.format === 'page-n' ? `Page ${k}` : `Page ${k} of ${nPages}`; }
function hfSlots(zone, k) {
  const o = { left: '', center: '', right: '' };
  if (S.skipFirst && k === 0) return o;
  if (S[zone].text) o[S[zone].align] = S[zone].text;
  if (S.pnum.where === zone) { const n = pageNumText(k + 1); o[S.pnum.align] = o[S.pnum.align] ? o[S.pnum.align] + '   ' + n : n; }
  return o;
}
const overlayEl = $('#overlay');
function renderPages(step, reflowH) {
  const H = pageH(), m = viewM(), n = reflowH ? 1 : nPages;
  while (pagesEl.children.length > n) pagesEl.lastChild.remove();
  while (pagesEl.children.length < n) pagesEl.append(h('div', { class: 'pg' }));
  const nOv = reflowH ? 0 : n;
  while (overlayEl.children.length > nOv) overlayEl.lastChild.remove();
  // above the text: white bands over each page's margins (anything that strays there is hidden), then the header and footer
  while (overlayEl.children.length < nOv) overlayEl.append(h('div', { class: 'ov' }, h('div', { class: 'm-t' }), h('div', { class: 'm-b' }), h('div', { class: 'm-g' }), h('div', { class: 'pg-h' }, h('span'), h('span'), h('span')), h('div', { class: 'pg-f' }, h('span'), h('span'), h('span'))));
  [...pagesEl.children].forEach((pg, k) => { pg.style.top = k * step + 'px'; pg.style.height = (reflowH || H) + 'px'; });
  const edge = v => Math.max(10, Math.min(48, v / 2 - 8));
  [...overlayEl.children].forEach((ov, k) => {
    ov.style.top = k * step + 'px'; ov.style.height = H + 'px';
    const [mt, mb, mg, hd, ft] = ov.children;
    mt.style.height = Math.max(0, m.t - 1) + 'px'; const cut = rowCuts.has(k) ? Math.min(H - m.b, rowCuts.get(k)) + 1 : H - m.b + 1; mb.style.cssText = `top:${cut}px;height:${Math.max(0, H - cut)}px`;
    mg.style.cssText = gapMasks.has(k) && k < n - 1 ? `top:${H}px;height:${GAP}px` : 'display:none';
    hd.style.cssText = `left:${m.l}px;right:${m.r}px;top:${edge(m.t)}px`; ft.style.cssText = `left:${m.l}px;right:${m.r}px;bottom:${edge(m.b)}px`;
    const a = hfSlots('header', k), b = hfSlots('footer', k);
    ['left', 'center', 'right'].forEach((s, i) => { hd.children[i].textContent = a[s]; ft.children[i].textContent = b[s]; });
  });
}
function sizeStage() {
  const z = S.zoom;
  sheet.style.transform = z === 1 ? '' : `scale(${z})`;
  zoomwrap.style.width = viewW() * z + 'px'; zoomwrap.style.height = parseFloat(sheet.style.height) * z + 'px';
  drawRuler();
  $('#zval').textContent = Math.round(S.zoom * 100) + '%';
}
function setZoom(z) { S.zoom = clamp(Math.round(z * 100) / 100, 0.3, 3); if (S.reflow) paginate(); else sizeStage(); positionImgBox(); hideLinkBubble(); }
const fitWidth = () => { if (!S.reflow) setZoom((stage.clientWidth - 36) / pageW()); };
function setReflow(on) { S.reflow = !!on; if (S.reflow && S.zoom < 0.8) S.zoom = 1; paginate(); positionImgBox(); hideLinkBubble(); queueUI(); }

/* ruler: zero sits at the left margin, in inches for US paper and centimetres for A4 */
function drawRuler() {
  const r = $('#ruler'); r.hidden = !S.ruler || !!S.reflow; if (r.hidden) return;
  const z = S.zoom, W = pageW(), m = S.page.m, cm = PAGE_SIZES[S.page.size].unit === 'cm';
  const NS = 'http://www.w3.org/2000/svg'; const svg = document.createElementNS(NS, 'svg');
  const mk = (t, a) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); svg.append(e); return e; };
  svg.setAttribute('width', W * z); svg.setAttribute('height', 24);
  mk('rect', { class: 'rm', x: 0, y: 4, width: W * z, height: 16 });
  mk('rect', { class: 'rp', x: m.l * z, y: 4, width: (W - m.l - m.r) * z, height: 16 });
  const unit = cm ? 37.795 : 96, sub = cm ? 2 : 8;
  for (let i = -Math.ceil(m.l / unit * sub); i <= (W - m.l) / unit * sub; i++) {
    const x = (m.l + i * unit / sub) * z; if (x < 0 || x > W * z) continue;
    if (i % sub === 0) { if (i !== 0) mk('text', { x, y: 16 }).textContent = Math.abs(i / sub); }
    else mk('line', { x1: x, x2: x, y1: i % (sub / 2) === 0 ? 8 : 10.5, y2: i % (sub / 2) === 0 ? 16 : 13.5 });
  }
  r.textContent = ''; r.append(svg);
  const sr = stage.getBoundingClientRect(), zr = zoomwrap.getBoundingClientRect();
  svg.style.left = (zr.left - sr.left + stage.scrollLeft) + 'px';
  r.style.width = Math.max(stage.clientWidth, zoomwrap.offsetWidth + 40) + 'px';
}

/* ---------- reacting to edits ---------- */
let uiRaf = 0, pendingSize = null, statTimer = 0;
function normalize() {
  const s = sel(), an = s.anchorNode, ao = s.anchorOffset, fn = s.focusNode, fo = s.focusOffset, had = inDoc(an);
  let touched = false, run = null, repl = null;
  for (const n of [...doc.childNodes]) {
    if (n.nodeType === 1 && /^(P|H1|H2|H3|UL|OL|TABLE|BLOCKQUOTE|HR|DIV)$/.test(n.tagName)) {
      run = null;
      if (n.tagName === 'DIV' && !n.classList.contains('pagebreak')) {
        const p = h('p'); if (n.getAttribute('style')) p.setAttribute('style', n.getAttribute('style'));
        p.append(...n.childNodes); if (!p.childNodes.length) p.append(h('br')); n.replaceWith(p); touched = true; if (an === n) repl = p;
      }
      continue;
    }
    if (n.nodeType === 8 || (n.nodeType === 3 && !n.nodeValue)) { n.remove(); continue; }
    if (!run) { run = h('p'); n.before(run); }
    run.append(n); touched = true;
  }
  // browsers sometimes leave a list or paragraph nested inside a paragraph: lift it back out to the top level
  for (let pass = 0; pass < 6; pass++) {
    const bad = [...doc.children].filter(b => /^(P|H1|H2|H3|BLOCKQUOTE)$/.test(b.tagName) && [...b.children].some(c => /^(UL|OL|TABLE|P|H1|H2|H3|BLOCKQUOTE|HR|DIV)$/.test(c.tagName)));
    if (!bad.length) break; touched = true;
    for (const b of bad) {
      const out = [], runs = new Set(); let cur = null;
      for (const c of [...b.childNodes]) {
        if (c.nodeType === 1 && /^(UL|OL|TABLE|P|H1|H2|H3|BLOCKQUOTE|HR|DIV)$/.test(c.tagName)) { cur = null; out.push(c); }
        else { if (!cur) { cur = b.cloneNode(false); runs.add(cur); out.push(cur); } cur.append(c); }
      }
      const keep = out.filter(n => !(runs.has(n) && !n.textContent.trim() && !n.querySelector('img')));
      b.replaceWith(...(keep.length ? keep : [emptyP()]));
    }
  }
  if (!doc.children.length) { doc.append(emptyP()); touched = true; }
  if (/^(TABLE|HR|DIV)$/.test(doc.lastElementChild.tagName)) doc.append(emptyP());
  for (const li of $$('ul:not(.checklist)>li[data-checked]', doc)) li.removeAttribute('data-checked');
  if (touched && had) {
    const len = n => n.nodeType === 3 ? n.nodeValue.length : n.childNodes.length;
    try {
      if (repl) placeCaret(repl, false);
      else if (inDoc(an) && an !== doc && inDoc(fn) && fn !== doc) s.setBaseAndExtent(an, Math.min(ao, len(an)), fn, Math.min(fo, len(fn)));
      else placeCaret(doc.querySelector('p,h1,h2,h3,li,td') || doc, false);
    } catch { }
  }
}
function fixFontSizes() {
  if (pendingSize == null) return;
  for (const n of $$('span[style*="xxx-large"],font[size="7"]', doc)) {
    if (n.tagName === 'FONT') { const sp = h('span'); sp.append(...n.childNodes); n.replaceWith(sp); sp.style.fontSize = pendingSize + 'pt'; }
    else n.style.fontSize = pendingSize + 'pt';
  }
}
function changed(fromHistory) {
  normalize(); fixFontSizes();
  S.dirty = true; updateSaveState();
  revealAfter = document.activeElement === doc; schedulePaginate(); scheduleDraft();
  if (!fromHistory) commitSoon();
  queueUI(); refreshFind();
}
const queueUI = () => { if (!uiRaf) uiRaf = requestAnimationFrame(() => { uiRaf = 0; updateUI(); }); };
function act(fn) { restoreRange(); commit(); try { document.execCommand('styleWithCSS', false, true); } catch { } fn(); changed(); paginate(); commit(); revealCaret(); }
let revealAfter = false;
function revealCaret() {
  revealAfter = false; const s = sel(); if (!s.rangeCount || !inDoc(s.anchorNode) || curImg) return;
  let r = s.getRangeAt(0).getClientRects()[0]; if (!r) { const e = curEl(); if (!e || e === doc) return; r = e.getBoundingClientRect(); }
  const sr = stage.getBoundingClientRect();
  if (r.bottom > sr.bottom - 16) stage.scrollTop += r.bottom - sr.bottom + 70; else if (r.top < sr.top + 30) stage.scrollTop -= sr.top + 70 - r.top;
}
function insertInline(node) {
  const s = sel(); if (!s.rangeCount) return; const r = s.getRangeAt(0); r.deleteContents(); r.insertNode(node);
  r.setStartAfter(node); r.collapse(true); s.removeAllRanges(); s.addRange(r);
}

function countWords(t) { const m = t.replace(/[\u200b]/g, '').trim().match(/\S+/g); return m ? m.length : 0; }
function updateStatus() {
  clearTimeout(statTimer);
  statTimer = setTimeout(() => {
    const s = sel(); let txt;
    if (s.rangeCount && !s.isCollapsed && inDoc(s.anchorNode)) { const n = countWords(s.toString()); txt = `${n} of ${countWords(doc.innerText)} words`; }
    else { const n = countWords(doc.innerText); txt = `${n} ${n === 1 ? 'word' : 'words'}`; }
    $('#st-words').textContent = txt;
    const sr = stage.getBoundingClientRect();
    const page = clamp(Math.floor(((sr.top + stage.clientHeight * 0.4 - doc.getBoundingClientRect().top) / S.zoom) / (pageH() + GAP)) + 1, 1, nPages);
    $('#st-page').textContent = S.reflow ? 'Web layout' : `Page ${page} of ${nPages}`;
    renderOutline();
  }, 140);
}

/* ---------- editing commands ---------- */
function fmt(cmd, val) { act(() => document.execCommand(cmd, false, val)); }
function setFont(name) { const f = FONTS.find(x => x[0] === name); act(() => document.execCommand('fontName', false, f ? f[1] : name)); }
function setSize(pt) {
  pt = clamp(Math.round(+pt * 2) / 2, 6, 96); if (!pt) return;
  act(() => { pendingSize = pt; document.execCommand('fontSize', false, '7'); fixFontSizes(); });
}
function curSize() { const e = curEl(); if (!e) return S.base.size; return Math.round(parseFloat(getComputedStyle(e).fontSize) * 0.75 * 2) / 2; }
function bumpSize(d) { const c = curSize(); const next = d > 0 ? SIZES.find(s => s > c) : [...SIZES].reverse().find(s => s < c); if (next) setSize(next); }
function blockKind(b) {
  if (!b) return 'normal'; const e = b.closest('h1,h2,h3,blockquote,p'); if (!e || !doc.contains(e)) return 'normal';
  const t = e.tagName; return t === 'H1' ? 'h1' : t === 'H2' ? 'h2' : t === 'H3' ? 'h3' : t === 'BLOCKQUOTE' ? 'quote' : e.classList.contains('title') ? 'title' : e.classList.contains('subtitle') ? 'subtitle' : 'normal';
}
function setBlockStyle(kind) {
  const tag = { normal: 'p', title: 'p', subtitle: 'p', h1: 'h1', h2: 'h2', h3: 'h3', quote: 'blockquote' }[kind];
  act(() => {
    if (curBlock() && curBlock().closest('li,td')) { // inside lists and cells, restyle in place
      for (const b of selBlocks()) if (/^(P|H1|H2|H3|BLOCKQUOTE)$/.test(b.tagName)) retag(b, tag, kind);
      return;
    }
    document.execCommand('formatBlock', false, tag);
    for (const b of selBlocks()) if (b.tagName === 'P') { b.classList.remove('title', 'subtitle'); if (kind === 'title' || kind === 'subtitle') b.classList.add(kind); if (!b.classList.length) b.removeAttribute('class'); }
  });
}
function retag(b, tag, kind) {
  const saved = saveSel(); const e = h(tag); if (b.getAttribute('style')) e.setAttribute('style', b.getAttribute('style'));
  if (kind === 'title' || kind === 'subtitle') e.className = kind; e.append(...b.childNodes); b.replaceWith(e); restoreSel(saved); return e;
}
function setAlign(a) { fmt({ left: 'justifyLeft', center: 'justifyCenter', right: 'justifyRight', justify: 'justifyFull' }[a]); }
function setLineSpacing(word) { act(() => { for (const b of selBlocks()) b.style.lineHeight = String(+(word * LS).toFixed(3)); }); }
function setParaSpacing(before, after) { act(() => { for (const b of selBlocks()) { if (before != null) b.style.marginTop = before + 'pt'; if (after != null) b.style.marginBottom = after + 'pt'; } }); }
function toggleList(type) {
  act(() => {
    const li = curBlock() && curBlock().closest('li'), list = li && li.parentElement, isCheck = !!list && list.classList.contains('checklist');
    const uncheck = l => { l.classList.remove('checklist'); if (!l.classList.length) l.removeAttribute('class'); for (const x of l.children) x.removeAttribute('data-checked'); };
    if (type === 'check') {
      if (isCheck) { uncheck(list); document.execCommand('insertUnorderedList'); return; }
      if (!list || list.tagName !== 'UL') document.execCommand('insertUnorderedList');
      const e = curEl(), l2 = e && e.closest('ul'); if (l2) l2.classList.add('checklist');
    } else if (type === 'ul') { if (isCheck) uncheck(list); else document.execCommand('insertUnorderedList'); }
    else { if (isCheck) uncheck(list); document.execCommand('insertOrderedList'); }
  });
}
function indent(dir) {
  act(() => {
    const b = curBlock();
    if (b && b.closest('li')) { document.execCommand(dir > 0 ? 'indent' : 'outdent'); return; }
    for (const x of selBlocks()) { if (x.tagName === 'TD') continue; const n = clamp((parseFloat(x.style.marginLeft) || 0) + dir * 48, 0, 480); x.style.marginLeft = n ? n + 'px' : ''; }
  });
}
function clearFormatting() {
  act(() => {
    document.execCommand('removeFormat');
    for (const b of selBlocks()) { b.style.lineHeight = ''; b.style.marginTop = ''; b.style.marginBottom = ''; b.style.textAlign = ''; if (!b.getAttribute('style')) b.removeAttribute('style'); }
  });
}
function insertHTML(html) { document.execCommand('insertHTML', false, html); }
function insertText(t) { act(() => document.execCommand('insertText', false, t)); }
function insertBlock(node, caretInside) {
  act(() => {
    const tb = topBlock();
    if (!tb) doc.append(node);
    else if (tb.tagName === 'P' && !tb.textContent.trim() && !tb.querySelector('img')) tb.replaceWith(node);
    else {
      const s = sel(), r = s.rangeCount && s.getRangeAt(0); let atStart = false;
      if (r && r.collapsed && /^(P|H1|H2|H3|BLOCKQUOTE)$/.test(tb.tagName)) { const t = document.createRange(); t.selectNodeContents(tb); t.setEnd(r.startContainer, r.startOffset); atStart = !t.toString() && !!tb.textContent; }
      atStart ? tb.before(node) : tb.after(node);
    }
    let next = node.nextElementSibling;
    if (!next || !/^(P|H1|H2|H3|UL|OL|BLOCKQUOTE)$/.test(next.tagName)) { next = emptyP(); node.after(next); }
    placeCaret(caretInside || next, true);
  });
}
const insertPageBreak = () => insertBlock(h('div', { class: 'pagebreak', contenteditable: 'false' }));
const insertRule = () => insertBlock(h('hr'));
function insertTable(rows, cols) {
  const t = h('table'), tb = h('tbody'); t.append(tb);
  for (let r = 0; r < rows; r++) { const tr = h('tr'); for (let c = 0; c < cols; c++) tr.append(h('td', {}, h('br'))); tb.append(tr); }
  insertBlock(t, t.rows[0].cells[0]);
}
const curCell = () => { const e = curEl(); return e ? e.closest('td') : null; };
function tableOp(op) {
  const td = curCell(); if (!td) return;
  act(() => {
    const tr = td.parentElement, table = td.closest('table'), ci = td.cellIndex, n = tr.cells.length;
    const newRow = () => { const r = h('tr'); for (let i = 0; i < n; i++) r.append(h('td', {}, h('br'))); return r; };
    if (op === 'rowAbove') tr.before(newRow());
    else if (op === 'rowBelow') { const r = newRow(); tr.after(r); placeCaret(r.cells[Math.min(ci, n - 1)], true); }
    else if (op === 'colLeft' || op === 'colRight') { for (const r of table.rows) { const ref = r.cells[Math.min(ci, r.cells.length - 1)]; const c = h('td', {}, h('br')); if (!ref) r.append(c); else op === 'colLeft' ? ref.before(c) : ref.after(c); } }
    else if (op === 'delRow') { const tgt = tr.nextElementSibling || tr.previousElementSibling; if (table.rows.length <= 1) return removeTable(table); tr.remove(); if (tgt) placeCaret(tgt.cells[Math.min(ci, tgt.cells.length - 1)], true); }
    else if (op === 'delCol') { if (n <= 1) return removeTable(table); for (const r of [...table.rows]) { const c = r.cells[Math.min(ci, r.cells.length - 1)]; if (c) c.remove(); } placeCaret(tr.cells[Math.min(ci, tr.cells.length - 1)], true); }
    else if (op === 'delTable') removeTable(table);
  });
}
function removeTable(t) { const p = emptyP(); t.replaceWith(p); placeCaret(p, true); }

/* images */
async function insertImageFiles(files) {
  for (const f of files) {
    try {
      const p = await prepImage(f); const url = await registerImage(p.blob); const w = Math.min(p.w, contentW());
      act(() => { const im = h('img', { src: url }); im.style.width = Math.round(w) + 'px'; insertInline(im); });
    } catch (e) { toast(e.message || 'That image could not be added.'); }
  }
}
let curImg = null;
const imgbox = $('#imgbox');
function positionImgBox() {
  if (!curImg || !doc.contains(curImg)) { curImg = null; imgbox.style.display = 'none'; return; }
  const r = curImg.getBoundingClientRect(), s = sheet.getBoundingClientRect(), z = S.zoom;
  Object.assign(imgbox.style, { display: 'block', left: (r.left - s.left) / z + 'px', top: (r.top - s.top) / z + 'px', width: r.width / z + 'px', height: r.height / z + 'px' });
  imgbox.firstChild.textContent = `${Math.round(r.width / z)} \u00d7 ${Math.round(r.height / z)} px \u00b7 drag the corner to resize`;
}
function selectImage(img) { const r = document.createRange(); r.selectNode(img); const s = sel(); s.removeAllRanges(); s.addRange(r); curImg = img; positionImgBox(); }
imgbox.lastChild.addEventListener('pointerdown', e => {
  if (!curImg) return; e.preventDefault(); const img = curImg, x0 = e.clientX, w0 = img.getBoundingClientRect().width / S.zoom; commit();
  const hd = e.currentTarget; hd.setPointerCapture(e.pointerId);
  const mv = ev => { img.style.width = clamp(Math.round(w0 + (ev.clientX - x0) / S.zoom), 16, contentW()) + 'px'; img.style.height = ''; positionImgBox(); };
  const up = () => { hd.removeEventListener('pointermove', mv); hd.removeEventListener('pointerup', up); hd.removeEventListener('pointercancel', up); changed(); commit(); paginate(); positionImgBox(); };
  hd.addEventListener('pointermove', mv); hd.addEventListener('pointerup', up); hd.addEventListener('pointercancel', up);
});

/* links */
const normUrl = u => { u = String(u || '').trim(); if (!u) return ''; if (/^(https?:|mailto:)/i.test(u)) return u; if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(u)) return 'mailto:' + u; if (/^[\w-]+:/.test(u)) return ''; return 'https://' + u; };
function removeLink(a) { act(() => { if (a && doc.contains(a)) a.replaceWith(...a.childNodes); }); }
