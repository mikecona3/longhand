/* ---------- small UI pieces ---------- */
let toastTimer = 0;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.style.display = 'block'; clearTimeout(toastTimer); toastTimer = setTimeout(() => t.style.display = 'none', Math.min(9000, 2600 + msg.length * 45)); }
const pd = e => e.preventDefault();
const fld = (label, control) => h('label', { class: 'fld' }, h('span', { text: label }), control);
function dialog({ title, body, buttons, wide }) {
  closePop();
  return new Promise(res => {
    const foot = h('div', { class: 'foot' });
    const dl = h('div', { class: 'dlg' + (wide ? ' wide' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, h('h3', { text: title }), h('div', { class: 'body' }, body), foot);
    const scrim = h('div', { class: 'scrim' }, dl);
    const close = v => { scrim.remove(); res(v); };
    for (const b of buttons) foot.append(h('button', { class: 'btn' + (b.primary ? ' primary' : '') + (b.danger ? ' danger' : ''), text: b.label, onclick: () => { const v = b.run ? b.run() : b.value; if (v === false) return; close(v === undefined ? true : v); } }));
    scrim.addEventListener('mousedown', e => { if (e.target === scrim) close(null); });
    scrim.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.stopPropagation(); close(null); }
      else if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') { const p = foot.querySelector('.primary'); if (p) { e.preventDefault(); p.click(); } }
    });
    document.body.append(scrim);
    const first = dl.querySelector('.body input, .body select'); (first || foot.querySelector('.primary') || foot.lastChild).focus(); if (first && first.select && first.type !== 'checkbox') first.select();
  });
}
let popEl = null, popAnchor = null;
function closePop() { if (popEl) { popEl.remove(); popEl = null; } if (popAnchor) { popAnchor.classList.remove('open'); popAnchor = null; } }
function openPop(anchor, content) {
  const same = popAnchor === anchor; closePop(); if (same) return null;
  const p = h('div', { class: 'pop', onmousedown: e => { if (!/^(INPUT|SELECT)$/.test(e.target.tagName)) e.preventDefault(); } }, content);
  document.body.append(p);
  const r = anchor.getBoundingClientRect(), w = p.offsetWidth, ht = p.offsetHeight;
  p.style.left = clamp(r.left, 6, Math.max(6, innerWidth - w - 6)) + 'px';
  p.style.top = (r.bottom + 4 + ht > innerHeight ? Math.max(6, r.top - ht - 4) : r.bottom + 4) + 'px';
  popEl = p; popAnchor = anchor; anchor.classList.add('open'); return p;
}
document.addEventListener('mousedown', e => { if (popEl && !popEl.contains(e.target) && !(popAnchor && popAnchor.contains(e.target))) closePop(); }, true);
function menuItems(items) {
  return items.map(it => {
    if (it === '-') return h('div', { class: 'msep' });
    if (it.head) return h('div', { class: 'mhead', text: it.head });
    return h('button', { class: 'mi', disabled: !!(it.disabled && it.disabled()), style: it.style, onclick: () => { closePop(); it.run(); } },
      it.checked ? h('span', { class: 'ck', text: it.checked() ? '\u2713' : '' }) : null, h('span', { text: it.label }), it.key ? h('span', { class: 'k', text: K(it.key) }) : null);
  });
}

/* ---------- dialogs ---------- */
async function linkDialog(a) {
  restoreRange(); a = a || (curEl() && curEl().closest('a')); const s = sel();
  const t = h('input', { type: 'text', id: 'lk-text', value: a ? a.textContent : s.toString() }), u = h('input', { type: 'text', id: 'lk-url', value: a ? a.getAttribute('href') : '', placeholder: 'example.com', spellcheck: 'false' });
  const r = await dialog({ title: a ? 'Edit link' : 'Insert link', body: [fld('Text to show', t), fld('Web or email address', u)], buttons: [{ label: 'Cancel', value: null }, { label: a ? 'Update link' : 'Insert link', primary: true, value: 'ok' }] });
  hideLinkBubble();
  if (r !== 'ok') { restoreRange(); return; }
  restoreRange();
  const url = normUrl(u.value); if (!url) { toast('Enter a web address such as example.com, or an email address.'); return; }
  act(() => {
    if (a && doc.contains(a)) { a.setAttribute('href', url); if (t.value && t.value !== a.textContent) a.textContent = t.value; return; }
    const cur = sel();
    if (cur.isCollapsed || (t.value && t.value !== cur.toString())) insertInline(h('a', { href: url, text: t.value || url }));
    else document.execCommand('createLink', false, url);
  });
}
async function tableDialog() {
  const r = h('input', { type: 'number', id: 'tb-rows', min: 1, max: 50, value: 3 }), c = h('input', { type: 'number', id: 'tb-cols', min: 1, max: 12, value: 3 });
  const ok = await dialog({ title: 'Insert table', body: [h('div', { class: 'grid2' }, fld('Rows', r), fld('Columns', c))], buttons: [{ label: 'Cancel', value: null }, { label: 'Insert table', primary: true, value: 'ok' }] });
  if (ok === 'ok') insertTable(clamp(+r.value || 1, 1, 50), clamp(+c.value || 1, 1, 12)); else restoreRange();
}
function seg(id, options, value) {
  const e = h('div', { class: 'seg', id, role: 'group' }); e.value = value;
  for (const [v, label] of options) e.append(h('button', { type: 'button', class: v === value ? 'on' : '', text: label, onclick: ev => { e.value = v; for (const b of e.children) b.classList.toggle('on', b === ev.currentTarget); } }));
  return e;
}
const ALIGN3 = [['left', 'Left'], ['center', 'Center'], ['right', 'Right']];
async function pageSetupDialog() {
  const cm = () => PAGE_SIZES[size.value].unit === 'cm', per = () => cm() ? 37.795 : 96, m = S.page.m;
  const size = h('select', { id: 'ps-size' }, Object.entries(PAGE_SIZES).map(([k, v]) => h('option', { value: k, selected: k === S.page.size, text: `${v.name} (${v.note})` })));
  const orient = seg('ps-orient', [['p', 'Portrait'], ['l', 'Landscape']], S.page.landscape ? 'l' : 'p');
  const mk = (id, v) => h('input', { type: 'number', id, step: '0.05', min: 0, max: 8, value: +(v / per()).toFixed(2) });
  const mt = mk('ps-mt', m.t), mb = mk('ps-mb', m.b), ml = mk('ps-ml', m.l), mr = mk('ps-mr', m.r);
  const unit = h('span', { text: '' }); const setUnit = () => unit.textContent = `Margins, in ${cm() ? 'centimetres' : 'inches'}`; setUnit();
  let lastPer = per(); size.addEventListener('change', () => { const p = per(); if (p !== lastPer) { for (const i of [mt, mb, ml, mr]) i.value = +((+i.value * lastPer) / p).toFixed(2); lastPer = p; } setUnit(); });
  const font = h('select', { id: 'ps-font' }, [...new Set([S.base.font, ...FONTS.map(f => f[0])])].map(f => h('option', { value: f, selected: f === S.base.font, text: f })));
  const fs = h('input', { type: 'number', id: 'ps-fsize', min: 6, max: 72, step: '0.5', value: S.base.size });
  const ok = await dialog({
    title: 'Page setup', body: [fld('Paper size', size), h('div', { class: 'fld' }, h('span', { text: 'Orientation' }), orient),
    h('div', { class: 'fld' }, unit, h('div', { class: 'grid4' }, fld('Top', mt), fld('Bottom', mb), fld('Left', ml), fld('Right', mr))),
    h('div', { class: 'grid2' }, fld('Default font', font), fld('Default size (pt)', fs))], buttons: [{ label: 'Cancel', value: null }, { label: 'Apply', primary: true, value: 'ok' }]
  });
  if (ok !== 'ok') return restoreRange();
  const px = i => clamp(Math.round((+i.value || 0) * per()), 0, 300);
  S.page = { size: size.value, landscape: orient.value === 'l', m: { t: px(mt), b: px(mb), l: px(ml), r: px(mr) } };
  if (contentW() < 150) { S.page.m.l = S.page.m.r = 96; }
  if (pageH() - S.page.m.t - S.page.m.b < 150) { S.page.m.t = S.page.m.b = 96; }
  S.base = { font: font.value, size: clamp(+fs.value || 11, 6, 72) };
  $('#doccss').textContent = docCss('#doc'); S.dirty = true; updateSaveState(); scheduleDraft(); paginate(); restoreRange();
}
async function hfDialog() {
  const ht = h('input', { type: 'text', id: 'hf-head', value: S.header.text, maxlength: 200 }), ft = h('input', { type: 'text', id: 'hf-foot', value: S.footer.text, maxlength: 200 });
  const ha = seg('hf-head-al', ALIGN3, S.header.align), fa = seg('hf-foot-al', ALIGN3, S.footer.align);
  const where = h('select', { id: 'hf-where' }, [['none', 'No page numbers'], ['header', 'Top of page'], ['footer', 'Bottom of page']].map(([v, l]) => h('option', { value: v, selected: v === S.pnum.where, text: l })));
  const pa = seg('hf-num-al', ALIGN3, S.pnum.align);
  const pf = h('select', { id: 'hf-format' }, [['n', '1, 2, 3'], ['page-n', 'Page 1'], ['n-of-m', 'Page 1 of 3']].map(([v, l]) => h('option', { value: v, selected: v === S.pnum.format, text: l })));
  const skip = h('input', { type: 'checkbox', id: 'hf-skip', checked: S.skipFirst });
  const ok = await dialog({
    title: 'Header, footer and page numbers', wide: true, body: [
      h('div', { class: 'grid2' }, fld('Header text (top of every page)', ht), h('div', { class: 'fld' }, h('span', { text: 'Position' }), ha)),
      h('div', { class: 'grid2' }, fld('Footer text (bottom of every page)', ft), h('div', { class: 'fld' }, h('span', { text: 'Position' }), fa)),
      h('div', { class: 'grid2' }, fld('Page numbers', where), fld('Number style', pf)),
      h('div', { class: 'fld' }, h('span', { text: 'Page number position' }), pa),
      h('label', { class: 'chk' }, skip, h('span', { text: 'Leave the first page without header, footer or number' }))],
    buttons: [{ label: 'Cancel', value: null }, { label: 'Apply', primary: true, value: 'ok' }]
  });
  if (ok !== 'ok') return restoreRange();
  S.header = { text: ht.value.trim(), align: ha.value }; S.footer = { text: ft.value.trim(), align: fa.value };
  S.pnum = { where: where.value, align: pa.value, format: pf.value }; S.skipFirst = skip.checked;
  S.dirty = true; updateSaveState(); scheduleDraft(); paginate(); restoreRange();
}
function wordSpacingOf(b) { if (!b) return 1.15; const cs = getComputedStyle(b); const v = parseFloat(cs.lineHeight) / parseFloat(cs.fontSize) / LS; return isNaN(v) ? 1.15 : Math.round(v * 100) / 100; }
async function spacingDialog() {
  restoreRange(); const b = curBlock(); const cs = b ? getComputedStyle(b) : null; const cur = wordSpacingOf(b);
  const line = h('select', { id: 'sp-line' }, [[1, 'Single'], [1.15, '1.15'], [1.5, '1.5'], [2, 'Double']].concat([1, 1.15, 1.5, 2].includes(cur) ? [] : [[cur, String(cur)]]).map(([v, l]) => h('option', { value: v, selected: v === cur, text: l })));
  const pt = v => Math.round(parseFloat(v) * 0.75) || 0;
  const bf = h('input', { type: 'number', id: 'sp-before', min: 0, max: 72, value: cs ? pt(cs.marginTop) : 0 }), af = h('input', { type: 'number', id: 'sp-after', min: 0, max: 72, value: cs ? pt(cs.marginBottom) : 8 });
  const ok = await dialog({ title: 'Line and paragraph spacing', body: [fld('Line spacing', line), h('div', { class: 'grid2' }, fld('Space before paragraph (pt)', bf), fld('Space after paragraph (pt)', af))], buttons: [{ label: 'Cancel', value: null }, { label: 'Apply', primary: true, value: 'ok' }] });
  restoreRange(); if (ok !== 'ok') return;
  act(() => { for (const x of selBlocks()) { x.style.lineHeight = String(+(+line.value * LS).toFixed(3)); x.style.marginTop = clamp(+bf.value || 0, 0, 72) + 'pt'; x.style.marginBottom = clamp(+af.value || 0, 0, 72) + 'pt'; } });
}
const SYMBOLS = '\u2014 \u2013 \u2026 \u2022 \u00b7 \u00a9 \u00ae \u2122 \u00b0 \u00b1 \u00d7 \u00f7 \u2260 \u2264 \u2265 \u2248 \u221e \u221a \u03c0 \u00b5 \u03a9 \u20ac \u00a3 \u00a5 \u00a2 \u00a7 \u00b6 \u2020 \u2192 \u2190 \u2191 \u2193 \u2713 \u2717 \u2605 \u2606 \u2665 \u266a \u00bd \u00bc \u00be \u2153 \u00b2 \u00b3 \u00e9 \u00e8 \u00f1 \u00fc \u00f6 \u00e4 \u00e7 \u00df \u00bf \u00a1 \u201c \u201d \u2018 \u2019 \u00ab \u00bb'.split(' ');
async function symbolDialog() {
  restoreRange(); let pick = null;
  const grid = h('div', { class: 'sym' }, SYMBOLS.map(s => h('button', { type: 'button', text: s, 'aria-label': 'Insert ' + s, onclick: () => { pick = s; scrimClose(); } })));
  let scrimClose = () => { };
  const p = dialog({ title: 'Special characters', wide: true, body: [grid], buttons: [{ label: 'Close', value: null }] });
  scrimClose = () => { const f = $('.scrim .foot .btn'); if (f) f.click(); };
  await p; restoreRange(); if (pick) insertText(pick);
}
async function wordCountDialog() {
  const text = doc.innerText.replace(/\u200b/g, ''), s = sel(); const selTxt = s.rangeCount && inDoc(s.anchorNode) && !s.isCollapsed ? s.toString() : '';
  const rows = [['Pages', nPages], ['Words', countWords(text)], ['Characters', text.replace(/\n/g, '').length], ['Characters without spaces', text.replace(/\s/g, '').length], ['Paragraphs', $$(LEAF, doc).filter(b => b.textContent.trim()).length]];
  if (selTxt) rows.push(['Words in selection', countWords(selTxt)]);
  await dialog({ title: 'Word count', body: [h('div', { class: 'stat' }, rows.flatMap(([a, b]) => [h('span', { text: a }), h('b', { text: Number(b).toLocaleString() })]))], buttons: [{ label: 'Close', primary: true, value: 1 }] });
  restoreRange();
}
async function shortcutsDialog() {
  const rows = [['Save', 'Ctrl+S'], ['Open', 'Ctrl+O'], ['Print or save as PDF', 'Ctrl+P'], ['Undo / Redo', 'Ctrl+Z / Ctrl+Y'], ['Find and replace', 'Ctrl+F'], ['Bold / Italic / Underline', 'Ctrl+B / Ctrl+I / Ctrl+U'], ['Insert link', 'Ctrl+K'], ['Page break', 'Ctrl+Enter'], ['Normal text, Heading 1 to 3', 'Ctrl+Alt+0 to 3'], ['Numbered / bulleted / checklist', 'Ctrl+Shift+7 / 8 / 9'], ['Align left / center / right / justify', 'Ctrl+Shift+L / E / R / J'], ['Bigger / smaller text', 'Ctrl+Shift+. / ,'], ['Indent list item or move between table cells', 'Tab'], ['Clear formatting', 'Ctrl+\\'], ['Zoom', 'Ctrl+scroll']];
  await dialog({ title: 'Keyboard shortcuts', wide: true, body: [h('div', { class: 'keys' }, rows.flatMap(([a, b]) => [h('span', { text: a }), h('kbd', { text: K(b) })]))], buttons: [{ label: 'Close', primary: true, value: 1 }] });
  restoreRange();
}
async function aboutDialog() {
  await dialog({ title: 'About Longhand', body: [h('p', { text: 'Longhand is a small word processor for everyday documents. It saves standard .docx files that Word and Google Docs can open, and opens .docx, .html and .txt files.' }), h('p', { text: 'Your documents stay on this device. Nothing you write is sent anywhere by Longhand.' })], buttons: [{ label: 'Close', primary: true, value: 1 }] });
  restoreRange();
}

/* ---------- find and replace ---------- */
const FIND = { open: false, ranges: [], i: -1, timer: 0 };
const findbar = $('#findbar');
function buildFindbar() {
  const q = h('input', { type: 'text', id: 'find-q', placeholder: 'Find', 'aria-label': 'Find', spellcheck: 'false' }), r = h('input', { type: 'text', id: 'find-r', placeholder: 'Replace with', 'aria-label': 'Replace with', spellcheck: 'false' });
  const cs = h('input', { type: 'checkbox', id: 'find-case' }), cnt = h('span', { class: 'cnt', id: 'find-cnt', text: '' });
  const ib = (ic, label, fn) => { const b = h('button', { class: 'ib', 'aria-label': label, title: label, onclick: fn }); b.append(icon(ic)); return b; };
  findbar.append(
    h('div', { class: 'row' }, q, cnt, ib('up', 'Previous match', () => goFind(-1)), ib('down', 'Next match', () => goFind(1)), ib('close', 'Close find', closeFind)),
    h('div', { class: 'row' }, r, h('button', { class: 'btn', text: 'Replace', onclick: replaceOne }), h('button', { class: 'btn', text: 'All', title: 'Replace all', onclick: replaceAll })),
    h('label', { class: 'chk' }, cs, h('span', { text: 'Match case' })));
  q.addEventListener('input', () => runFind(true)); cs.addEventListener('change', () => runFind(true));
  q.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); goFind(e.shiftKey ? -1 : 1); } });
  r.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); replaceOne(); } });
}
function openFind() {
  FIND.open = true; findbar.style.display = 'block'; const sr = stage.getBoundingClientRect(); findbar.style.top = (sr.top + 34) + 'px';
  const s = sel(), q = $('#find-q'); if (s.rangeCount && inDoc(s.anchorNode) && !s.isCollapsed && s.toString().length < 80 && !/\n/.test(s.toString())) q.value = s.toString();
  q.focus(); q.select(); runFind(true);
}
function closeFind() { if (!FIND.open) return; FIND.open = false; findbar.style.display = 'none'; FIND.ranges = []; FIND.i = -1; paintFind(); }
function runFind(reset) {
  const q = $('#find-q').value, cs = $('#find-case').checked, out = [];
  if (q) {
    const needle = cs ? q : q.toLowerCase();
    for (const b of $$(LEAF + ',td', doc)) {
      const tw = document.createTreeWalker(b, NodeFilter.SHOW_TEXT), nodes = []; let s = '';
      while (tw.nextNode()) { const n = tw.currentNode; if (n.parentElement.closest(LEAF + ',td') !== b) continue; nodes.push([n, s.length]); s += n.nodeValue; }
      if (!nodes.length) continue; const hay = cs ? s : s.toLowerCase(); let at = 0;
      const loc = (pos, end) => { for (let i = nodes.length - 1; i >= 0; i--) { const [n, st] = nodes[i]; if (end ? pos > st : pos >= st) return [n, pos - st]; } return [nodes[0][0], 0]; };
      while ((at = hay.indexOf(needle, at)) !== -1) { const r = document.createRange(), a = loc(at, false), z = loc(at + needle.length, true); r.setStart(a[0], a[1]); r.setEnd(z[0], z[1]); out.push(r); at += needle.length; }
    }
  }
  FIND.ranges = out; FIND.i = out.length ? (reset ? 0 : clamp(FIND.i, 0, out.length - 1)) : -1;
  paintFind(); if (reset && out.length) revealFind();
}
function paintFind() {
  const n = FIND.ranges.length; const c = $('#find-cnt'); if (c) c.textContent = FIND.open && $('#find-q').value ? (n ? `${FIND.i + 1} of ${n}` : 'No matches') : '';
  if (!(window.Highlight && window.CSS && CSS.highlights)) return;
  CSS.highlights.delete('lh-find'); CSS.highlights.delete('lh-cur');
  if (n) { CSS.highlights.set('lh-find', new Highlight(...FIND.ranges)); if (FIND.i >= 0) CSS.highlights.set('lh-cur', new Highlight(FIND.ranges[FIND.i])); }
}
function revealFind() {
  const r = FIND.ranges[FIND.i]; if (!r) return; const rc = r.getBoundingClientRect(), sr = stage.getBoundingClientRect();
  if (rc.top < sr.top + 60 || rc.bottom > sr.bottom - 30) stage.scrollTop += rc.top - sr.top - stage.clientHeight / 3;
  if (!(window.Highlight && window.CSS && CSS.highlights)) { const s = sel(); s.removeAllRanges(); s.addRange(r); }
}
function goFind(d) { const n = FIND.ranges.length; if (!n) return; FIND.i = (FIND.i + d + n) % n; paintFind(); revealFind(); }
function replaceOne() {
  const r = FIND.ranges[FIND.i]; if (!r) return; commit();
  r.deleteContents(); const v = $('#find-r').value; if (v) r.insertNode(document.createTextNode(v));
  changed(); commit(); runFind(false); revealFind();
}
function replaceAll() {
  const n = FIND.ranges.length; if (!n) return; commit(); const v = $('#find-r').value;
  for (const r of [...FIND.ranges].reverse()) { r.deleteContents(); if (v) r.insertNode(document.createTextNode(v)); }
  changed(); commit(); runFind(true); toast(`Replaced ${n} ${n === 1 ? 'match' : 'matches'}`);
}
function refreshFind() { if (!FIND.open) return; clearTimeout(FIND.timer); FIND.timer = setTimeout(() => runFind(false), 200); }

/* ---------- outline and link bubble ---------- */
function renderOutline() {
  const o = $('#outline'); o.hidden = !S.outline; if (!S.outline) return;
  const hs = $$('p.title,h1,h2,h3', doc).filter(x => x.textContent.trim());
  o.textContent = ''; o.append(h('h2', { text: 'Outline' }));
  if (!hs.length) o.append(h('p', { text: 'Headings you add to the document appear here.' }));
  for (const x of hs) o.append(h('button', { class: 'oi l' + (x.tagName === 'P' ? 0 : x.tagName[1]), text: x.textContent.trim().slice(0, 90), onclick: () => { const r = x.getBoundingClientRect(), s = stage.getBoundingClientRect(); stage.scrollTop += r.top - s.top - 60; doc.focus({ preventScroll: true }); placeCaret(x, true); queueUI(); } }));
}
const linkbub = $('#linkbub'); let bubA = null;
function hideLinkBubble() { linkbub.style.display = 'none'; bubA = null; }
function showLinkBubble(a) {
  if (bubA !== a) {
    bubA = a; linkbub.textContent = ''; const href = a.getAttribute('href') || '';
    linkbub.append(h('a', { href, target: '_blank', rel: 'noopener noreferrer', text: href.replace(/^mailto:/, '') }), h('button', { text: 'Edit', onmousedown: pd, onclick: () => linkDialog(a) }), h('button', { text: 'Remove', onmousedown: pd, onclick: () => { removeLink(a); hideLinkBubble(); } }));
  }
  linkbub.style.display = 'flex'; const r = a.getBoundingClientRect();
  linkbub.style.left = clamp(r.left, 8, Math.max(8, innerWidth - linkbub.offsetWidth - 8)) + 'px'; linkbub.style.top = Math.min(innerHeight - 44, r.bottom + 6) + 'px';
}

/* ---------- toolbar ---------- */
const PALETTE = ['000000', '434343', '666666', '999999', 'B7B7B7', 'D9D9D9', 'EFEFEF', 'FFFFFF', '7A1F1F', '1D6B52',
  'C0392B', 'E67E22', 'F1C40F', '27AE60', '16A085', '2980B9', '2C3E94', '8E44AD', 'C2185B', '795548',
  'F5B7B1', 'FAD7A0', 'FFF176', 'ABEBC6', 'A3E4D7', 'AED6F1', 'C5CAE9', 'D7BDE2', 'F8BBD0', 'D7CCC8'];
function colorPop(anchor, cmd, noneLabel, noneValue) {
  const sw = h('div', { class: 'sw' }, PALETTE.map(c => h('button', { type: 'button', style: { background: '#' + c }, title: '#' + c, 'aria-label': 'Color #' + c, onclick: () => { closePop(); fmt(cmd, '#' + c); setBar(cmd, '#' + c); } })));
  const custom = h('input', { type: 'color', id: 'custom-' + cmd, value: '#1d6b52', 'aria-label': 'Custom color' });
  custom.addEventListener('change', () => { closePop(); fmt(cmd, custom.value); setBar(cmd, custom.value); });
  openPop(anchor, [sw, h('div', { class: 'swrow' }, h('button', { class: 'btn', text: noneLabel, onclick: () => { closePop(); fmt(cmd, noneValue); } }), h('span', { class: 'spacer' }), h('span', { text: 'Custom' }), custom)]);
}
const setBar = (cmd, c) => { const b = $(cmd === 'foreColor' ? '#tb-color .cbar' : '#tb-hilite .cbar'); if (b) b.style.background = c; };
function buildToolbar() {
  const tb = $('#toolbar');
  const btn = (id, title, content, fn, cls) => { const b = h('button', { class: 'tb ' + (cls || ''), id: 'tb-' + id, title, 'aria-label': title, onmousedown: pd, onclick: fn }); b.append(...[].concat(content)); tb.append(b); return b; };
  const sep = () => tb.append(h('span', { class: 'tsep' }));
  btn('undo', `Undo (${K('Ctrl+Z')})`, icon('undo'), undo); btn('redo', `Redo (${K('Ctrl+Y')})`, icon('redo'), redo); btn('print', `Print or save as PDF (${K('Ctrl+P')})`, icon('print'), doPrint);
  sep();
  const style = btn('style', 'Paragraph style', h('span', { text: 'Normal text' }), () => openPop(style, menuItems(STYLES.map(([k, label]) => ({ label, run: () => setBlockStyle(k), checked: () => blockKind(curBlock()) === k, style: { fontSize: { title: '19px', h1: '17px', h2: '15px' }[k] || '13px', fontWeight: /^(title|h\d)$/.test(k) ? '700' : '400', fontStyle: k === 'quote' ? 'italic' : 'normal', color: k === 'subtitle' ? 'var(--ink-2)' : '' } })))), 'sel');
  style.style.width = '118px'; style.append(icon('chev'));
  const font = btn('font', 'Font', h('span', { text: 'Arial' }), () => openPop(font, menuItems(FONTS.map(([name, stack]) => ({ label: name, run: () => setFont(name), style: { fontFamily: stack, fontSize: '14px' } })))), 'sel');
  font.style.width = '132px'; font.append(icon('chev'));
  const minus = h('button', { title: 'Smaller text', 'aria-label': 'Smaller text', onmousedown: pd, onclick: () => bumpSize(-1) }); minus.append(icon('minus'));
  const plus = h('button', { title: 'Bigger text', 'aria-label': 'Bigger text', onmousedown: pd, onclick: () => bumpSize(1) }); plus.append(icon('plus'));
  const fsize = h('input', { id: 'fsize', type: 'text', inputmode: 'decimal', value: '11', title: 'Font size in points', 'aria-label': 'Font size in points', autocomplete: 'off' });
  fsize.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); const v = parseFloat(fsize.value); if (v) setSize(v); doc.focus({ preventScroll: true }); } else if (e.key === 'Escape') { restoreRange(); } });
  fsize.addEventListener('focus', () => { fsize.select(); openPop(fsize.parentElement, menuItems(SIZES.map(s => ({ label: String(s), run: () => setSize(s) })))); });
  fsize.addEventListener('change', () => { const v = parseFloat(fsize.value); if (v && document.activeElement === fsize) setSize(v); });
  tb.append(h('span', { class: 'sizebox' }, minus, fsize, plus));
  sep();
  btn('bold', `Bold (${K('Ctrl+B')})`, h('b', { text: 'B' }), () => fmt('bold'), 'txt');
  btn('italic', `Italic (${K('Ctrl+I')})`, h('i', { text: 'I', style: { fontFamily: 'Georgia,serif' } }), () => fmt('italic'), 'txt');
  btn('underline', `Underline (${K('Ctrl+U')})`, h('u', { text: 'U' }), () => fmt('underline'), 'txt');
  btn('strike', 'Strikethrough', h('s', { text: 'S' }), () => fmt('strikeThrough'), 'txt');
  const col = btn('color', 'Text color', [h('span', { text: 'A' }), h('span', { class: 'cbar', style: { background: '#c0392b' } })], () => colorPop(col, 'foreColor', 'Automatic', '#111111'), 'col');
  const hil = btn('hilite', 'Highlight color', [h('span', { text: 'A', style: { background: 'var(--marker)', color: '#17201b', padding: '0 3px', borderRadius: '2px' } }), h('span', { class: 'cbar', style: { background: '#FFF176' } })], () => colorPop(hil, 'hiliteColor', 'No highlight', 'transparent'), 'col');
  btn('clear', `Clear formatting (${K('Ctrl+\\')})`, icon('clear'), clearFormatting);
  sep();
  btn('link', `Insert link (${K('Ctrl+K')})`, icon('link'), () => linkDialog());
  btn('image', 'Insert picture', icon('image'), () => { restoreRange(); $('#pick-img').click(); });
  const tbl = btn('table', 'Insert table', icon('table'), () => {
    const label = h('div', { class: 'mhead', text: 'Pick a size' }), grid = h('div', { class: 'tgrid' });
    for (let r = 1; r <= 8; r++) for (let c = 1; c <= 10; c++) { const cell = h('i'); cell.dataset.r = r; cell.dataset.c = c; grid.append(cell); }
    const over = e => { const t = e.target; if (!t.dataset.r) return; for (const x of grid.children) x.classList.toggle('on', +x.dataset.r <= +t.dataset.r && +x.dataset.c <= +t.dataset.c); label.textContent = `${t.dataset.r} rows \u00d7 ${t.dataset.c} columns`; };
    grid.addEventListener('mouseover', over); grid.addEventListener('click', e => { if (e.target.dataset.r) { closePop(); insertTable(+e.target.dataset.r, +e.target.dataset.c); } });
    openPop(tbl, [label, grid]);
  });
  btn('pbreak', `Page break (${K('Ctrl+Enter')})`, icon('pbreak'), insertPageBreak);
  sep();
  for (const a of ['left', 'center', 'right', 'justify']) btn('al-' + a, { left: 'Align left', center: 'Center', right: 'Align right', justify: 'Justify' }[a], icon(a), () => setAlign(a));
  const spc = btn('spacing', 'Line and paragraph spacing', icon('spacing'), () => openPop(spc, menuItems([[1, 'Single'], [1.15, '1.15'], [1.5, '1.5'], [2, 'Double']].map(([v, label]) => ({ label, run: () => setLineSpacing(v), checked: () => Math.abs(wordSpacingOf(curBlock()) - v) < 0.03 })).concat(['-', { label: 'Paragraph spacing\u2026', run: spacingDialog }]))));
  sep();
  btn('ul', `Bulleted list (${K('Ctrl+Shift+8')})`, icon('ul'), () => toggleList('ul'));
  btn('ol', `Numbered list (${K('Ctrl+Shift+7')})`, icon('ol'), () => toggleList('ol'));
  btn('check', `Checklist (${K('Ctrl+Shift+9')})`, icon('check'), () => toggleList('check'));
  btn('outdent', 'Decrease indent', icon('outdent'), () => indent(-1)); btn('indent', 'Increase indent', icon('indent'), () => indent(1));
  sep();
  btn('find', `Find and replace (${K('Ctrl+F')})`, icon('search'), () => FIND.open ? closeFind() : openFind());
  btn('outline', 'Show or hide the outline', icon('panel'), toggleOutline);
}
function toggleOutline() { S.outline = !S.outline; renderOutline(); sizeStage(); scheduleDraft(); queueUI(); }
function toggleRuler() { S.ruler = !S.ruler; drawRuler(); scheduleDraft(); }
function updateUI() {
  const e = curEl(), on = (id, v) => { const b = $('#tb-' + id); if (b) b.classList.toggle('on', !!v); };
  on('outline', S.outline); on('find', FIND.open);
  if (!e) { updateStatus(); return; }
  const b = curBlock();
  $('#tb-style span').textContent = (STYLES.find(s => s[0] === blockKind(b)) || STYLES[0])[1];
  const fam = getComputedStyle(e).fontFamily.split(',')[0].replace(/["']/g, '').trim(); $('#tb-font span').textContent = fam;
  const fs = $('#fsize'); if (document.activeElement !== fs) fs.value = curSize();
  for (const [id, cmd] of [['bold', 'bold'], ['italic', 'italic'], ['underline', 'underline'], ['strike', 'strikeThrough']]) { let v = false; try { v = document.queryCommandState(cmd); } catch { } on(id, v); }
  let al = b ? getComputedStyle(b).textAlign : 'left'; al = { start: 'left', end: 'right' }[al] || al;
  for (const a of ['left', 'center', 'right', 'justify']) on('al-' + a, al === a);
  const li = b && b.closest('li'), list = li && li.parentElement, chk = !!list && list.classList.contains('checklist');
  on('ul', list && list.tagName === 'UL' && !chk); on('ol', list && list.tagName === 'OL'); on('check', chk);
  const a = e.closest('a'); if (a && doc.contains(a) && sel().isCollapsed && document.activeElement === doc) showLinkBubble(a); else if (!linkbub.contains(document.activeElement)) hideLinkBubble();
  updateStatus();
}

/* ---------- menus ---------- */
const inTable = () => !curCell();
const MENUS = [
  ['File', () => [
    { label: 'New', run: newDoc }, NATIVE && { label: 'New window', run: () => NATIVE.newWindow(), key: 'Ctrl+N' }, { label: 'Open\u2026', run: openDoc, key: 'Ctrl+O' }, { label: 'Save', run: () => save(false), key: 'Ctrl+S' }, { label: 'Save as\u2026', run: () => save(true), key: 'Ctrl+Shift+S' },
    '-', { head: 'Download a copy' }, { label: 'Word document (.docx)', run: () => exportAs('docx') }, { label: 'Web page (.html)', run: () => exportAs('html') }, { label: 'Plain text (.txt)', run: () => exportAs('txt') },
    '-', { label: 'Page setup\u2026', run: pageSetupDialog }, { label: NATIVE ? 'Print\u2026' : 'Print or save as PDF\u2026', run: doPrint, key: 'Ctrl+P' }, NATIVE && { label: 'Export as PDF\u2026', run: exportPdf }, NATIVE && '-', NATIVE && { label: 'Close window', run: () => NATIVE.closeWindow(), key: 'Ctrl+W' }].filter(Boolean)],
  ['Edit', () => [
    { label: 'Undo', run: undo, key: 'Ctrl+Z', disabled: () => HIST.idx <= 0 && !HIST.timer }, { label: 'Redo', run: redo, key: 'Ctrl+Y', disabled: () => HIST.idx >= HIST.stack.length - 1 },
    '-', { label: 'Cut', run: () => act(() => document.execCommand('cut')), key: 'Ctrl+X' }, { label: 'Copy', run: () => { restoreRange(); document.execCommand('copy'); }, key: 'Ctrl+C' },
    { label: 'Paste', run: pasteFromMenu, key: 'Ctrl+V' },
    { label: 'Select all', run: () => { doc.focus(); const r = document.createRange(); r.selectNodeContents(doc); sel().removeAllRanges(); sel().addRange(r); }, key: 'Ctrl+A' },
    '-', { label: 'Find and replace\u2026', run: openFind, key: 'Ctrl+F' }]],
  ['View', () => [
    { label: 'Zoom in', run: () => setZoom(S.zoom + 0.1) }, { label: 'Zoom out', run: () => setZoom(S.zoom - 0.1) }, { label: 'Actual size (100%)', run: () => setZoom(1) }, { label: 'Fit page width', run: fitWidth },
    '-', { label: 'Ruler', run: toggleRuler, checked: () => S.ruler }, { label: 'Outline', run: toggleOutline, checked: () => S.outline },
    '-', { label: 'Page layout', run: () => setReflow(false), checked: () => !S.reflow }, { label: 'Web layout (fit text to the window)', run: () => setReflow(true), checked: () => S.reflow }]],
  ['Insert', () => [
    { label: 'Picture\u2026', run: () => { restoreRange(); $('#pick-img').click(); } }, { label: 'Table\u2026', run: tableDialog }, { label: 'Link\u2026', run: () => linkDialog(), key: 'Ctrl+K' },
    '-', { label: 'Horizontal line', run: insertRule }, { label: 'Page break', run: insertPageBreak, key: 'Ctrl+Enter' },
    '-', { label: "Today's date", run: () => insertText(new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })) }, { label: 'Special characters\u2026', run: symbolDialog },
    '-', { label: 'Header, footer and page numbers\u2026', run: hfDialog }]],
  ['Format', () => [
    { label: 'Bold', run: () => fmt('bold'), key: 'Ctrl+B' }, { label: 'Italic', run: () => fmt('italic'), key: 'Ctrl+I' }, { label: 'Underline', run: () => fmt('underline'), key: 'Ctrl+U' }, { label: 'Strikethrough', run: () => fmt('strikeThrough') },
    { label: 'Superscript', run: () => fmt('superscript') }, { label: 'Subscript', run: () => fmt('subscript') },
    '-', { label: 'Line and paragraph spacing\u2026', run: spacingDialog }, { label: 'Increase indent', run: () => indent(1) }, { label: 'Decrease indent', run: () => indent(-1) },
    '-', { label: 'Clear formatting', run: clearFormatting, key: 'Ctrl+\\' }]],
  ['Table', () => [
    { label: 'Insert table\u2026', run: tableDialog },
    '-', { label: 'Insert row above', run: () => tableOp('rowAbove'), disabled: inTable }, { label: 'Insert row below', run: () => tableOp('rowBelow'), disabled: inTable }, { label: 'Insert column left', run: () => tableOp('colLeft'), disabled: inTable }, { label: 'Insert column right', run: () => tableOp('colRight'), disabled: inTable },
    '-', { label: 'Delete row', run: () => tableOp('delRow'), disabled: inTable }, { label: 'Delete column', run: () => tableOp('delCol'), disabled: inTable }, { label: 'Delete table', run: () => tableOp('delTable'), disabled: inTable }]],
  ['Help', () => [{ label: 'Word count\u2026', run: wordCountDialog }, { label: 'Keyboard shortcuts\u2026', run: shortcutsDialog }, { label: 'About Longhand', run: aboutDialog }]],
];
function buildMenus() {
  const bar = $('#menubar');
  for (const [name, items] of MENUS) {
    const b = h('button', { class: 'menu-t', text: name, 'aria-haspopup': 'menu', onmousedown: pd });
    const open = () => { restoreRangeQuiet(); openPop(b, menuItems(items())); };
    b.addEventListener('click', open);
    b.addEventListener('mouseenter', () => { if (popAnchor && popAnchor !== b && popAnchor.classList.contains('menu-t')) open(); });
    bar.append(b);
  }
}
function restoreRangeQuiet() { const s = sel(); if (!(s.rangeCount && inDoc(s.anchorNode)) && lastRange && inDoc(lastRange.startContainer) && !$('.scrim')) { doc.focus({ preventScroll: true }); s.removeAllRanges(); s.addRange(lastRange); } }

/* ---------- events ---------- */
document.addEventListener('selectionchange', () => {
  const s = sel(); if (!s.rangeCount || !inDoc(s.anchorNode)) return;
  const r = s.getRangeAt(0); lastRange = r.cloneRange();
  if (curImg) { const still = !r.collapsed && r.startContainer === curImg.parentNode && r.startContainer.childNodes[r.startOffset] === curImg; if (!still) { curImg = null; positionImgBox(); } }
  queueUI();
});
doc.addEventListener('blur', () => { const s = sel(); if (s.rangeCount && inDoc(s.anchorNode)) lastRange = s.getRangeAt(0).cloneRange(); });
doc.addEventListener('beforeinput', e => { if (e.inputType === 'historyUndo') { e.preventDefault(); undo(); } else if (e.inputType === 'historyRedo') { e.preventDefault(); redo(); } });
doc.addEventListener('input', e => {
  if (e.inputType === 'insertParagraph') {
    const b = curBlock();
    if (b && b.tagName === 'LI') b.removeAttribute('data-checked');
    else if (b && !b.textContent && doc.contains(b) && b.parentNode === doc && (/^(H1|H2|H3|BLOCKQUOTE)$/.test(b.tagName) || b.classList.contains('title') || b.classList.contains('subtitle'))) { const p = retag(b, 'p', 'normal'); p.removeAttribute('style'); placeCaret(p, true); }
  }
  changed();
});
doc.addEventListener('keydown', e => {
  const mod = MAC ? e.metaKey : e.ctrlKey, k = e.key.toLowerCase(), c = e.code;
  const go = fn => { e.preventDefault(); fn(); };
  if (mod && e.altKey) { const i = ['Digit0', 'Digit1', 'Digit2', 'Digit3'].indexOf(c); if (i >= 0) go(() => setBlockStyle(['normal', 'h1', 'h2', 'h3'][i])); return; }
  if (mod) {
    if (k === 'z') return go(e.shiftKey ? redo : undo);
    if (k === 'y') return go(redo);
    if (e.shiftKey) {
      if (c === 'Digit7') return go(() => toggleList('ol')); if (c === 'Digit8') return go(() => toggleList('ul')); if (c === 'Digit9') return go(() => toggleList('check'));
      if (k === 'l') return go(() => setAlign('left')); if (k === 'e') return go(() => setAlign('center')); if (k === 'r') return go(() => setAlign('right')); if (k === 'j') return go(() => setAlign('justify'));
      if (c === 'Period') return go(() => bumpSize(1)); if (c === 'Comma') return go(() => bumpSize(-1));
      if (k === 'x') return go(() => fmt('strikeThrough'));
      return;
    }
    if (k === 'b') return go(() => fmt('bold')); if (k === 'i') return go(() => fmt('italic')); if (k === 'u') return go(() => fmt('underline'));
    if (k === 'k') return go(() => linkDialog()); if (k === 'enter') return go(insertPageBreak); if (c === 'Backslash') return go(clearFormatting);
    return;
  }
  if (e.key === 'Tab' && !e.altKey) {
    e.preventDefault(); const td = curCell(), b = curBlock();
    if (td && !(b && b.tagName === 'LI')) {
      const cells = $$('td', td.closest('table')), i = cells.indexOf(td) + (e.shiftKey ? -1 : 1);
      if (i >= cells.length) { tableOp('rowBelow'); const c2 = curCell(); if (c2) placeCaret(c2.parentElement.cells[0], true); }
      else if (i >= 0) { const r = document.createRange(); r.selectNodeContents(cells[i]); sel().removeAllRanges(); sel().addRange(r); }
    } else if (b && b.tagName === 'LI') indent(e.shiftKey ? -1 : 1);
    else if (e.shiftKey) indent(-1); else insertText('\t');
    return;
  }
  if (e.key === 'Backspace') {
    const s = sel(), b = curBlock();
    if (b && s.isCollapsed && b.tagName !== 'LI' && b.tagName !== 'TD' && parseFloat(b.style.marginLeft) > 0) { const t = document.createRange(); t.selectNodeContents(b); t.setEnd(s.anchorNode, s.anchorOffset); if (!t.toString()) { e.preventDefault(); indent(-1); } }
  }
});
doc.addEventListener('mousedown', e => {
  const li = e.target.closest && e.target.closest('ul.checklist>li');
  if (li && e.target === li && e.clientX < li.getBoundingClientRect().left) { e.preventDefault(); commit(); li.getAttribute('data-checked') === 'true' ? li.removeAttribute('data-checked') : li.setAttribute('data-checked', 'true'); changed(); commit(); }
});
doc.addEventListener('click', e => { if (e.target.tagName === 'IMG') selectImage(e.target); });
doc.addEventListener('dblclick', e => {
  if (e.target !== doc) return; const y = (e.clientY - doc.getBoundingClientRect().top) / S.zoom, step = pageH() + GAP, yy = y - Math.floor(y / step) * step;
  if (yy < S.page.m.t || (yy > pageH() - S.page.m.b && yy < pageH())) hfDialog();
});
doc.addEventListener('load', e => { if (e.target.tagName === 'IMG') { schedulePaginate(); positionImgBox(); } }, true);
async function pasteContent(html, text) {
  if (html) {
    const frag = await sanitize(html, { foreign: true }); if (!frag.childNodes.length) return;
    const kids = [...frag.childNodes]; const holder = document.createElement('div');
    if (kids.length === 1 && kids[0].tagName === 'P' && !kids[0].className) holder.append(...kids[0].childNodes); else holder.append(frag);
    if (curCell()) for (const t of $$('table', holder)) t.replaceWith(h('p', { text: t.textContent }));
    act(() => insertHTML(holder.innerHTML));
  } else if (text) {
    const lines = text.replace(/\r\n?/g, '\n').split('\n');
    if (lines.length === 1) insertText(text);
    else { const holder = document.createElement('div'); for (const l of lines) holder.append(l ? h('p', { text: l }) : emptyP()); act(() => insertHTML(holder.innerHTML)); }
  }
}
doc.addEventListener('paste', e => {
  const cd = e.clipboardData; if (!cd) return; e.preventDefault();
  const html = cd.getData('text/html'), text = cd.getData('text/plain'), imgs = [...cd.files].filter(f => f.type.startsWith('image/'));
  if (imgs.length && !html && !text) return insertImageFiles(imgs);
  pasteContent(html, text);
});
async function pasteFromMenu() {
  restoreRange();
  if (NATIVE) return NATIVE.paste();
  try {
    const items = await navigator.clipboard.read(); let html = '', text = '';
    for (const it of items) {
      if (it.types.includes('text/html')) html = await (await it.getType('text/html')).text();
      if (it.types.includes('text/plain')) text = await (await it.getType('text/plain')).text();
      const im = it.types.find(t => t.startsWith('image/')); if (im && !html && !text) { restoreRange(); return insertImageFiles([await it.getType(im)]); }
    }
    restoreRange(); await pasteContent(html, text);
  } catch { toast(`Press ${K('Ctrl+V')} to paste. This browser does not let a menu read the clipboard.`); }
}
let dragDepth = 0;
const hasFiles = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
window.addEventListener('dragenter', e => { if (hasFiles(e)) { dragDepth++; $('#drop').style.display = 'flex'; } });
window.addEventListener('dragleave', e => { if (hasFiles(e) && --dragDepth <= 0) { dragDepth = 0; $('#drop').style.display = 'none'; } });
window.addEventListener('dragover', e => { if (hasFiles(e)) e.preventDefault(); });
window.addEventListener('drop', async e => {
  if (!hasFiles(e)) return; e.preventDefault(); dragDepth = 0; $('#drop').style.display = 'none';
  const files = [...e.dataTransfer.files], imgs = files.filter(f => f.type.startsWith('image/'));
  if (imgs.length) { restoreRange(); return insertImageFiles(imgs); }
  if (files[0] && await confirmDiscard()) loadFile(files[0]);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (popEl) closePop(); else if (FIND.open && !$('.scrim')) { closeFind(); restoreRange(); } return; }
  const mod = MAC ? e.metaKey : e.ctrlKey; if (!mod || e.altKey || $('.scrim')) return; const k = e.key.toLowerCase();
  if (k === 'n' && NATIVE) { e.preventDefault(); NATIVE.newWindow(); } else if (k === 'w' && NATIVE) { e.preventDefault(); NATIVE.closeWindow(); } else if (k === 's') { e.preventDefault(); save(e.shiftKey); } else if (k === 'o') { e.preventDefault(); openDoc(); } else if (k === 'p') { e.preventDefault(); doPrint(); }
  else if (k === 'f' && !e.shiftKey) { e.preventDefault(); openFind(); }
});
stage.addEventListener('scroll', () => { hideLinkBubble(); updateStatus(); }, { passive: true });
stage.addEventListener('wheel', e => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); setZoom(S.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1)); } }, { passive: false });
stage.addEventListener('mousedown', e => { if (e.target === stage || e.target === zoomwrap) { e.preventDefault(); restoreRange(); } });
window.addEventListener('resize', () => { if (S.reflow) schedulePaginate(); else drawRuler(); hideLinkBubble(); closePop(); });
$('#title').addEventListener('input', e => { S.title = e.target.value.trim() || 'Untitled document'; S.dirty = true; updateSaveState(); scheduleDraft(); });
$('#title').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); restoreRange(); } });
$('#btn-save').addEventListener('click', () => save(false)); $('#btn-open').addEventListener('click', openDoc);
$('#z-out').append(icon('minus')); $('#z-in').append(icon('plus'));
$('#z-out').addEventListener('click', () => setZoom(S.zoom - 0.1)); $('#z-in').addEventListener('click', () => setZoom(S.zoom + 0.1));
$('#zval').addEventListener('click', e => openPop(e.currentTarget, menuItems([50, 75, 90, 100, 125, 150, 200].map(v => ({ label: v + '%', run: () => setZoom(v / 100) })).concat(['-', { label: 'Fit page width', run: fitWidth }]))));

/* ---------- start ---------- */
async function boot(hotData) {
  buildMenus(); buildToolbar(); buildFindbar();
  try { document.execCommand('defaultParagraphSeparator', false, 'p'); document.execCommand('styleWithCSS', false, true); } catch { }
  let restored = false, d = null;
  if (NATIVE) {
    $('#st-env').textContent = '';
    const init = await NATIVE.init().catch(() => ({}));
    const blank = () => { const f = document.createDocumentFragment(); f.append(emptyP()); S.outline = false; setDocument(f, defaults()); S.dirty = false; updateSaveState(''); };
    if (init.draft) { try { d = JSON.parse(init.draft); } catch { d = null; } if (!d) { blank(); restored = true; } }
    else if (init.file) { blank(); await loadFile(new File([init.file.data], init.file.name), null, init.file.path); restored = true; }
    else if (!init.firstRun) { blank(); restored = true; }
  } else { d = hotData && hotData.draft; if (!d) d = await kvGet(DRAFT_KEY); }
  if (d && typeof d.html === 'string' && d.html) {
    try {
      const frag = await sanitize(d.html, {});
      if (d.ui) { S.ruler = d.ui.ruler !== false; S.outline = !!d.ui.outline && innerWidth >= 900; }
      setDocument(frag, d.state); S.fileName = d.fileName || null; S.dirty = NATIVE ? true : !!d.dirty; if (NATIVE) S.path = d.path || null; updateSaveState(d.note || ''); restored = true;
      if (NATIVE) toast('Recovered work that was not saved last time.');
    } catch (e) { console.error(e); }
  }
  if (!restored) {
    S.outline = innerWidth >= 1180;
    const st = defaults(); st.title = 'Welcome to Longhand';
    setDocument(await sanitize(SAMPLE, {}), st); S.dirty = false; updateSaveState('');
  }
  if (innerWidth < 700) setReflow(true); else if (stage.clientWidth < pageW() + 30) fitWidth(); // small screens start in web layout
  renderOutline(); sizeStage(); updateUI();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => paginate());
  window.LH_READY = true;
}
const hot = window.claude && window.claude.hot;
try { if (hot && hot.snapshot) hot.snapshot(() => { const d = packDraft(); return JSON.stringify(d).length < 2.5e6 ? { draft: d } : {}; }); } catch { }
if (hot && hot.ready) hot.ready(d => boot(d || {})); else boot((hot && hot.data) || {});
