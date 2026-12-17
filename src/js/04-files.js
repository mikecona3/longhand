/* ---------- where files can go: the installed app's disk access, the browser's file pickers, a hosted download, or a plain download ---------- */
const NATIVE = window.lhNative || null; // set when running as the desktop program
const ENV = { claude: !!(window.claude && window.claude.use), desktop: null, fsaSave: typeof window.showSaveFilePicker === 'function', fsaOpen: typeof window.showOpenFilePicker === 'function', dir: '~/Documents' };
const useCap = name => { try { return ENV.claude ? Promise.resolve(window.claude.use(name)).catch(() => null) : Promise.resolve(null); } catch { return Promise.resolve(null); } };
const capDownloads = useCap('downloads'), capDesktop = useCap('desktop');
const within = (p, ms) => Promise.race([p, sleep(ms).then(() => null)]);
function drawIcon() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#1d6b52'; g.beginPath(); g.roundRect(8, 8, 240, 240, 54); g.fill();
  g.fillStyle = '#fff'; g.beginPath(); g.roundRect(62, 44, 132, 168, 10); g.fill();
  g.fillStyle = '#ffd84a'; g.fillRect(78, 78, 84, 20);
  g.fillStyle = '#9aa6a0'; for (const [y, w] of [[116, 100], [138, 100], [160, 100], [182, 62]]) g.fillRect(78, y, w, 8);
  return c.toDataURL('image/png');
}
capDesktop.then(async d => {
  if (!d) return; ENV.desktop = d;
  try {
    if (d.window) { d.app.dock.setIcon(drawIcon()).catch(() => { }); return; }
    if (!d.install) return;
    const b = $('#btn-install'); const st = await d.install.state();
    if (st === 'available' || (st === 'installed' && d.install.open)) {
      b.hidden = false; b.textContent = st === 'installed' ? 'Open app' : 'Install as app';
      b.onclick = () => d.install[st === 'installed' ? 'open' : 'request']().catch(() => toast('The app could not be opened from here.'));
    }
  } catch { }
});

const baseName = () => (S.title || 'Untitled document').replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Untitled document';
let savedNote = '';
function updateSaveState(note) {
  if (note !== undefined) savedNote = note;
  const e = $('#savestate');
  e.className = S.dirty ? 'dirty' : savedNote ? 'ok' : '';
  e.lastChild.textContent = S.dirty ? (S.fileName ? `Unsaved changes to ${S.fileName}` : 'Unsaved changes') : (savedNote || 'Not saved to a file yet');
  if (NATIVE) NATIVE.setState({ dirty: S.dirty, title: S.title });
}
function markSaved(name, note) { S.dirty = false; S.fileName = name; updateSaveState(note || `Saved to ${name}`); scheduleDraft(); toast(note || `Saved ${name}`); }
function adoptName(name) { S.title = name.replace(/\.[^.]+$/, ''); $('#title').value = S.title; }

async function download(blob, filename, isSave) {
  if (NATIVE) {
    const dot = filename.lastIndexOf('.'), p = await NATIVE.saveDialog(filename.slice(0, dot), filename.slice(dot + 1)); if (!p) return false;
    await NATIVE.write(p, new Uint8Array(await blob.arrayBuffer())); toast(`Saved a copy as ${p.split(/[\\/]/).pop()}`); return true;
  }
  if (ENV.claude) {
    const dl = await within(capDownloads, 5000);
    if (!dl) { toast('Saving files is not available in this view. Open Longhand in the Claude app or a browser on a computer.'); return false; }
    try { await dl.save({ filename, data: blob }); }
    catch (e) {
      const c = e && e.code;
      if (c === 'declined') return false;
      toast(c === 'rate_limited' ? 'A save prompt is already open. Answer it, then try again.' : c === 'too_large' ? 'This document is too large to save from this view.' : 'This view could not save the file. Open Longhand in a browser on a computer to save.');
      return false;
    }
  } else {
    const a = h('a', { href: URL.createObjectURL(blob), download: filename }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  if (isSave) markSaved(filename, `Downloaded as ${filename}`); else toast(`Downloaded ${filename}`);
  return true;
}
async function writeHandle(hnd) {
  const blob = await buildDocx(); const w = await hnd.createWritable(); await w.write(blob); await w.close();
  S.handle = hnd; S.path = null; adoptName(hnd.name); markSaved(hnd.name);
}
async function deskReady() {
  const d = ENV.desktop; if (!d || !d.fs) return false;
  try { let st = await d.permissions.state('full-access'); if (st === 'prompt') st = (await d.permissions.request(['full-access']))['full-access']; return st === 'granted'; } catch { return false; }
}
async function writeDesk(path) {
  const blob = await buildDocx(); await ENV.desktop.fs.writeFile(path, new Uint8Array(await blob.arrayBuffer()));
  const name = path.split(/[\\/]/).pop(); S.path = path; S.handle = null; adoptName(name); markSaved(name);
}
let saving = false;
async function save(as) {
  if (saving) return false; saving = true;
  try {
    if (NATIVE) {
      const p = (!as && S.path) || await NATIVE.saveDialog(baseName(), 'docx'); if (!p) return false;
      const blob = await buildDocx(); await NATIVE.write(p, new Uint8Array(await blob.arrayBuffer()));
      const name = p.split(/[\\/]/).pop(); S.path = p; S.handle = null; adoptName(name); markSaved(name); return true;
    }
    if (await deskReady()) {
      if (S.path && !as) { await writeDesk(S.path); return true; }
      const p = await fileDialog('save'); if (!p) return false; await writeDesk(p); return true;
    }
    if (S.handle && !as) { await writeHandle(S.handle); return true; }
    if (ENV.fsaSave) {
      let hnd = null;
      try { hnd = await window.showSaveFilePicker({ suggestedName: baseName() + '.docx', types: [{ description: 'Word document', accept: { [DOCX_MIME]: ['.docx'] } }] }); }
      catch (e) { if (e && e.name === 'AbortError') return false; ENV.fsaSave = false; }
      if (hnd) { await writeHandle(hnd); return true; }
    }
    return await download(await buildDocx(), baseName() + '.docx', true);
  } catch (e) { toast((e && e.message) || 'Saving did not work. Try Save as.'); return false; }
  finally { saving = false; }
}
async function exportAs(kind) {
  try {
    if (kind === 'docx') return await download(await buildDocx(), baseName() + '.docx', false);
    if (kind === 'html') return await download(new Blob([buildHtmlFile()], { type: 'text/html' }), baseName() + '.html', false);
    if (kind === 'txt') return await download(new Blob([buildText()], { type: 'text/plain' }), baseName() + '.txt', false);
  } catch (e) { toast((e && e.message) || 'That export did not work.'); }
}

/* ---------- loading ---------- */
function setDocument(fragment, state) {
  applyDocState(state);
  doc.textContent = ''; doc.append(fragment); normalize();
  $('#title').value = S.title; $('#doccss').textContent = docCss('#doc');
  curImg = null; pendingSize = null; closeFind(); hideLinkBubble();
  resetHistory(); paginate(); stage.scrollTop = 0;
  placeCaret(doc.querySelector('p,h1,h2,h3,li,td') || doc, true); queueUI();
}
async function loadFile(file, handle, path) {
  const name = file.name || 'document', ext = (name.split('.').pop() || '').toLowerCase();
  try {
    let res;
    if (ext === 'docx' || file.type === DOCX_MIME) res = await importDocx(await file.arrayBuffer());
    else if (ext === 'html' || ext === 'htm') res = await importHtml(await file.text());
    else if (ext === 'txt' || ext === 'md' || (file.type || '').startsWith('text/')) res = importText(await file.text());
    else if (ext === 'doc') throw new Error('Older .doc files are not supported. Open it in Word, save it as .docx, then open that.');
    else throw new Error('Longhand opens .docx, .html and .txt files.');
    const frag = res.native ? await sanitize(res.html, {}) : res.fragment;
    const st = res.state || defaults(); st.title = name.replace(/\.[^.]+$/, '');
    setDocument(frag, st);
    const own = !!res.native; // only write straight back into files Longhand made, so a Word original is never overwritten silently
    S.handle = own ? handle || null : null; S.path = own ? path || null : null; S.fileName = own ? name : null; S.dirty = false;
    updateSaveState(own ? `Opened ${name}` : `Opened a copy of ${name}`); scheduleDraft();
    if (!own && ext === 'docx') toast('Opened from Word. The first save asks where to keep your version, so the original stays as it was.');
  } catch (e) { toast((e && e.message) || 'That file could not be opened.'); }
}
async function openDoc() {
  if (!(await confirmDiscard())) return;
  if (NATIVE) { let f; try { f = await NATIVE.open(); } catch { toast('That file could not be read.'); return; } if (f) await loadFile(new File([f.data], f.name), null, f.path); return; }
  if (await deskReady()) {
    const p = await fileDialog('open'); if (!p) return;
    if (p === '\u0000pick') { $('#pick-doc').value = ''; $('#pick-doc').click(); return; }
    try { const data = await ENV.desktop.fs.readFile(p); await loadFile(new File([data], p.split(/[\\/]/).pop()), null, p); } catch (e) { toast('That file could not be read.'); }
    return;
  }
  if (ENV.fsaOpen) {
    try {
      const [hnd] = await window.showOpenFilePicker({ types: [{ description: 'Documents', accept: { [DOCX_MIME]: ['.docx'], 'text/html': ['.html', '.htm'], 'text/plain': ['.txt', '.md'] } }] });
      await loadFile(await hnd.getFile(), hnd); return;
    } catch (e) { if (e && e.name === 'AbortError') return; ENV.fsaOpen = false; }
  }
  $('#pick-doc').value = ''; $('#pick-doc').click();
}
$('#pick-doc').addEventListener('change', e => { const f = e.target.files[0]; if (f) loadFile(f); });
$('#pick-img').addEventListener('change', e => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) insertImageFiles(fs); });
async function newDoc() {
  if (!(await confirmDiscard())) return;
  const f = document.createDocumentFragment(); f.append(emptyP());
  setDocument(f, defaults()); S.handle = null; S.path = null; S.fileName = null; S.dirty = false; updateSaveState(''); scheduleDraft(); doc.focus();
}
async function confirmDiscard() {
  if (!S.dirty) return true;
  const r = await dialog({ title: `Save changes to \u201c${S.title}\u201d?`, body: [h('p', { text: 'If you continue without saving, the changes since your last save are lost.' })], buttons: [{ label: 'Cancel', value: 'cancel' }, { label: "Don't save", value: 'drop', danger: true }, { label: 'Save', value: 'save', primary: true }] });
  if (r === 'drop') return true;
  if (r === 'save') return await save(false);
  return false;
}

/* in the installed app there is no system file window, so Longhand shows its own small one */
async function fileDialog(mode) {
  const fs = ENV.desktop.fs; let dir = ENV.dir, chosen = null;
  const list = h('div', { class: 'files' }), pathEl = h('div', { class: 'path' });
  const nameIn = h('input', { type: 'text', id: 'fd-name', value: baseName() + '.docx', spellcheck: 'false' });
  const exts = mode === 'save' ? /\.docx$/i : /\.(docx|html?|txt|md)$/i;
  let done; const result = new Promise(r => done = r);
  const join = (d, n) => d.replace(/[\\/]+$/, '') + '/' + n;
  const show = async d => {
    try {
      const real = await fs.realpath(d); const ents = await fs.readdir(real);
      dir = real; pathEl.textContent = real; list.textContent = '';
      const parent = real.replace(/[\\/][^\\/]+[\\/]?$/, '');
      if (parent && parent !== real) list.append(h('button', { class: 'd', onclick: () => show(parent || '/') }, '\u2191  Up one folder'));
      const dirs = ents.filter(e => e.isDirectory && !e.name.startsWith('.')).sort((a, b) => a.name.localeCompare(b.name));
      const files = ents.filter(e => e.isFile && exts.test(e.name)).sort((a, b) => a.name.localeCompare(b.name));
      for (const e of dirs) list.append(h('button', { class: 'd', onclick: () => show(join(real, e.name)) }, '\u25b8  ' + e.name));
      for (const e of files) list.append(h('button', { onclick: ev => { if (mode === 'open') { close(join(real, e.name)); } else { nameIn.value = e.name; for (const b of list.children) b.classList.remove('on'); ev.currentTarget.classList.add('on'); armed = false; okBtn.textContent = 'Save'; } } }, e.name));
      if (!dirs.length && !files.length) list.append(h('p', { style: { padding: '10px' }, text: mode === 'open' ? 'No documents in this folder.' : 'This folder is empty.' }));
    } catch (e) { toast('That folder could not be opened.'); }
  };
  let armed = false;
  const okBtn = h('button', { class: 'btn primary', text: 'Save', onclick: async () => {
    let n = nameIn.value.trim().replace(/[\\/:*?"<>|]/g, ' '); if (!n) return; if (!/\.docx$/i.test(n)) n += '.docx';
    const full = join(dir, n);
    if (!armed && await fs.exists(full).catch(() => false)) { armed = true; okBtn.textContent = `Replace ${n}`; return; }
    close(full);
  } });
  nameIn.addEventListener('input', () => { armed = false; okBtn.textContent = 'Save'; });
  const scrim = h('div', { class: 'scrim' }, h('div', { class: 'dlg wide', role: 'dialog', 'aria-modal': 'true' },
    h('h3', { text: mode === 'save' ? 'Save document' : 'Open a document' }),
    h('div', { class: 'body' }, pathEl, list, mode === 'save' ? h('label', { class: 'fld' }, h('span', { text: 'File name' }), nameIn) : null),
    h('div', { class: 'foot' }, mode === 'open' ? h('button', { class: 'btn', text: 'Choose a file another way\u2026', onclick: () => close('\u0000pick') }) : null, h('button', { class: 'btn', text: 'Cancel', onclick: () => close(null) }), mode === 'save' ? okBtn : null)));
  const close = v => { scrim.remove(); if (v && v !== '\u0000pick') ENV.dir = dir; done(v); };
  scrim.addEventListener('keydown', e => { if (e.key === 'Escape') close(null); if (e.key === 'Enter' && mode === 'save') okBtn.click(); });
  document.body.append(scrim);
  await show(dir).then(async () => { if (!pathEl.textContent) await show('~'); });
  if (mode === 'save') { nameIn.focus(); nameIn.setSelectionRange(0, nameIn.value.replace(/\.docx$/i, '').length); }
  return result;
}

/* ---------- drafts: the work in progress is kept on this device between visits ---------- */
const DRAFT_KEY = 'longhand.draft.v1';
const idb = () => new Promise((res, rej) => { try { const r = indexedDB.open('longhand', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); } catch (e) { rej(e); } });
async function kvSet(k, v) {
  try { const db = await idb(); await new Promise((res, rej) => { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(v, k); tx.oncomplete = res; tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error); }); db.close(); return true; }
  catch { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } }
}
async function kvGet(k) {
  try { const db = await idb(); const v = await new Promise((res, rej) => { const rq = db.transaction('kv').objectStore('kv').get(k); rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error); }); db.close(); if (v !== undefined) return v; } catch { }
  try { const s = localStorage.getItem(k); return s ? JSON.parse(s) : null; } catch { return null; }
}
const packDraft = () => ({ v: 1, html: serialize(), state: docState(), dirty: S.dirty, fileName: S.fileName, path: S.path, note: savedNote, ui: { ruler: S.ruler, outline: S.outline }, ts: Date.now() });
let draftTimer = 0;
async function saveDraft() {
  clearTimeout(draftTimer); draftTimer = 0;
  if (NATIVE) { try { if (S.dirty) await NATIVE.draftSave(JSON.stringify(packDraft())); else await NATIVE.draftClear(); $('#st-env').textContent = S.dirty ? 'Unsaved work is kept for recovery' : ''; } catch { } return; }
  const ok = await kvSet(DRAFT_KEY, packDraft()); $('#st-env').textContent = ok ? 'Draft kept on this device' : '';
}
const scheduleDraft = () => { clearTimeout(draftTimer); draftTimer = setTimeout(saveDraft, 1200); };
document.addEventListener('visibilitychange', () => { if (document.hidden && draftTimer) saveDraft(); });
window.addEventListener('beforeunload', e => { if (NATIVE) return; if (draftTimer) saveDraft(); if (S.dirty && !ENV.claude) { e.preventDefault(); e.returnValue = ''; } });

/* ---------- printing ---------- */
let reflowHeld = false; // printing always uses real pages, even from web layout
function prePrint() { if (S.reflow) { reflowHeld = true; S.reflow = false; } curImg = null; positionImgBox(); hideLinkBubble(); closePop(); paginate(); }
function postPrint() { if (reflowHeld) { reflowHeld = false; S.reflow = true; paginate(); } }
window.addEventListener('beforeprint', prePrint); window.addEventListener('afterprint', postPrint);
async function doPrint() {
  prePrint();
  try { await doPrintInner(); } finally { postPrint(); }
}
async function doPrintInner() {
  if (NATIVE) { await NATIVE.print(); return; }
  const d = ENV.desktop;
  if (d && d.window && d.window.print) { try { await d.window.print(); } catch { toast('Printing is not ready yet. Click in the page and try again.'); } return; }
  if (ENV.claude) {
    await dialog({ title: 'Print or save as PDF', body: [h('p', { text: 'Printing is switched off inside this preview window.' }), h('p', { text: 'To print or make a PDF, open the standalone Longhand file in Chrome or Edge and press ' + K('Ctrl+P') + ', or install Longhand as an app from the Claude desktop app. You can also save the document and print it from any word processor.' })], buttons: [{ label: 'OK', primary: true, value: 1 }] });
    return;
  }
  window.print();
}

async function exportPdf() {
  prePrint();
  try { const p = await NATIVE.saveDialog(baseName(), 'pdf'); if (!p) return; await NATIVE.pdf(p); toast(`Saved ${p.split(/[\\/]/).pop()}`); } catch { toast('The PDF could not be saved.'); } finally { postPrint(); }
}
if (NATIVE) NATIVE.onCloseRequest(async () => {
  if ($('.scrim')) return; // already asking something
  if (await confirmDiscard()) { clearTimeout(draftTimer); draftTimer = 0; S.dirty = false; try { await NATIVE.draftClear(); } catch { } NATIVE.closeOk(); }
});

const SAMPLE = `<p class="title">Welcome to Longhand</p><p class="subtitle">A sample document. Edit it, or choose File, New for a blank page.</p>
<p>Longhand is a word processor for everyday writing: letters, notes, school work, lists and short reports. What you see on the page is what prints, and every document saves as a standard <b>.docx</b> file that also opens in Word and Google Docs.</p>
<h1>Formatting text</h1>
<p>Select some text and use the toolbar to make it <b>bold</b>, <i>italic</i>, <u>underlined</u> or <span style="background-color:#FFF176">highlighted</span>, change its <span style="color:#1d6b52">color</span>, or pick a different <span style="font-family:Georgia, serif">typeface</span> and size. The style menu on the left sets headings, and the outline panel lists them so you can jump around a longer document.</p>
<h2>Lists and checklists</h2>
<ul><li>Bulleted and numbered lists, with Tab to indent a level</li><li>Line spacing, paragraph spacing and alignment</li><li>Find and replace, word count and zoom</li></ul>
<ul class="checklist"><li data-checked="true">Open this sample</li><li>Type something of your own</li><li>Save it with the Save button</li></ul>
<h2>Tables and pictures</h2>
<p>Use the Insert menu for tables, pictures, links, page breaks and special characters. This table is only an example:</p>
<table><tbody><tr><td><b>Item</b></td><td><b>Where to find it</b></td><td><b>Shortcut</b></td></tr><tr><td>Save</td><td>File menu, or the Save button</td><td>${K('Ctrl+S')}</td></tr><tr><td>Find and replace</td><td>Edit menu</td><td>${K('Ctrl+F')}</td></tr><tr><td>Page break</td><td>Insert menu</td><td>${K('Ctrl+Enter')}</td></tr></tbody></table>
<h2>Pages</h2>
<p>File, Page setup changes the paper size, orientation and margins. Insert, Header, footer and page numbers adds a line of text or a page number to every page. Your work is also kept as a draft on this device, so it is still here if the window closes before you save.</p>`;
