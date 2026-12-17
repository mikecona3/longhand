'use strict';
const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const fsp = fs.promises;

const TEST = process.env.LH_TEST === '1';            // automated tests answer the file windows from env vars
const wins = new Map();                               // webContents id -> { win, key, dirty, force, allowed:Set, file }
let draftDir, statePath;
const DOC_EXT = ['docx', 'html', 'htm', 'txt', 'md'];
const isDoc = p => typeof p === 'string' && DOC_EXT.includes(path.extname(p).slice(1).toLowerCase());
const newKey = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const fileArg = argv => argv.slice(1).find(a => !a.startsWith('-') && isDoc(a) && fs.existsSync(a)) || null;

function createWindow(opts = {}) {
  const win = new BrowserWindow({
    width: 1320, height: 900, minWidth: 520, minHeight: 420, show: false, backgroundColor: '#cbd3cd', title: 'Longhand',
    icon: path.join(__dirname, 'icon.png'), autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: true },
  });
  const id = win.webContents.id;
  const st = { win, key: opts.key || newKey(), dirty: false, force: false, allowed: new Set(), file: opts.file || null, recovered: !!opts.key };
  if (st.file) st.allowed.add(path.resolve(st.file));
  wins.set(id, st);
  const offset = (wins.size - 1) * 28; if (offset) { const [x, y] = win.getPosition(); win.setPosition(x + offset, y + offset); }
  win.once('ready-to-show', () => win.show());
  win.on('close', e => { if (!st.force && st.dirty) { e.preventDefault(); win.show(); win.focus(); win.webContents.send('lh:closeRequest'); } });
  win.on('closed', () => { wins.delete(id); if (!st.keepDraft) fsp.rm(path.join(draftDir, st.key + '.json'), { force: true }).catch(() => { }); });
  // the page never navigates away; web links open in the normal browser
  const external = url => { if (/^(https?:|mailto:)/i.test(url)) shell.openExternal(url); };
  win.webContents.setWindowOpenHandler(({ url }) => { external(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { e.preventDefault(); external(url); });
  win.loadFile(path.join(__dirname, 'index.html'));
  return win;
}
const ctx = e => wins.get(e.sender.id);
const allow = (st, p) => { st.allowed.add(path.resolve(p)); return p; };
const check = (st, p) => { if (!st || typeof p !== 'string' || !st.allowed.has(path.resolve(p))) throw new Error('That file was not chosen in a file window.'); return path.resolve(p); };

ipcMain.handle('lh:init', async e => {
  const st = ctx(e); const out = { firstRun: false, draft: null, file: null, platform: process.platform };
  if (st.recovered) { try { out.draft = await fsp.readFile(path.join(draftDir, st.key + '.json'), 'utf8'); const p = JSON.parse(out.draft).path; if (p) allow(st, p); } catch { } }
  else if (st.file) { try { out.file = { path: st.file, name: path.basename(st.file), data: await fsp.readFile(st.file) }; } catch { } }
  else { try { await fsp.access(statePath); } catch { out.firstRun = true; fsp.writeFile(statePath, JSON.stringify({ firstRun: Date.now() })).catch(() => { }); } }
  return out;
});
ipcMain.handle('lh:open', async e => {
  const st = ctx(e); let p;
  if (TEST) p = process.env.LH_TEST_OPEN || null;
  else { const r = await dialog.showOpenDialog(st.win, { title: 'Open a document', properties: ['openFile'], filters: [{ name: 'Documents', extensions: DOC_EXT }, { name: 'All files', extensions: ['*'] }] }); p = r.canceled ? null : r.filePaths[0]; }
  if (!p) return null; allow(st, p);
  return { path: p, name: path.basename(p), data: await fsp.readFile(p) };
});
ipcMain.handle('lh:saveDialog', async (e, name, ext) => {
  const st = ctx(e); ext = ['docx', 'html', 'txt', 'pdf'].includes(ext) ? ext : 'docx';
  const names = { docx: 'Word document', html: 'Web page', txt: 'Plain text', pdf: 'PDF' };
  const safe = String(name || 'Untitled document').replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').slice(0, 150);
  let p;
  if (TEST) p = process.env.LH_TEST_SAVE ? process.env.LH_TEST_SAVE.replace(/\.docx$/, '.' + ext) : null;
  else { const r = await dialog.showSaveDialog(st.win, { title: 'Save document', defaultPath: path.join(app.getPath('documents'), safe + '.' + ext), filters: [{ name: names[ext], extensions: [ext] }] }); p = r.canceled ? null : r.filePath; }
  if (!p) return null; if (!path.extname(p)) p += '.' + ext;
  return allow(st, p);
});
ipcMain.handle('lh:write', async (e, p, data) => { const st = ctx(e); p = check(st, p); const tmp = p + '.lh-tmp'; await fsp.writeFile(tmp, Buffer.from(data)); await fsp.rename(tmp, p); return true; });
ipcMain.handle('lh:print', e => new Promise(res => ctx(e).win.webContents.print({ printBackground: true }, ok => res(ok))));
ipcMain.handle('lh:pdf', async (e, p) => { const st = ctx(e); p = check(st, p); const buf = await st.win.webContents.printToPDF({ preferCSSPageSize: true, printBackground: true }); await fsp.writeFile(p, buf); return true; });
ipcMain.handle('lh:paste', e => { ctx(e).win.webContents.paste(); return true; });
ipcMain.handle('lh:new', () => { createWindow(); return true; });
ipcMain.handle('lh:draftSave', async (e, json) => { const st = ctx(e); if (typeof json !== 'string' || json.length > 60e6) return false; const f = path.join(draftDir, st.key + '.json'); await fsp.writeFile(f + '.tmp', json); await fsp.rename(f + '.tmp', f); return true; });
ipcMain.handle('lh:draftClear', async e => { const st = ctx(e); await fsp.rm(path.join(draftDir, st.key + '.json'), { force: true }); return true; });
ipcMain.on('lh:state', (e, s) => { const st = ctx(e); if (!st) return; st.dirty = !!(s && s.dirty); st.win.setTitle(((s && s.dirty) ? '\u25cf ' : '') + String((s && s.title) || 'Untitled document').slice(0, 120) + ' \u2013 Longhand'); if (process.platform === 'darwin') st.win.setDocumentEdited(st.dirty); });
ipcMain.on('lh:close', e => { const st = ctx(e); if (st) st.win.close(); });
ipcMain.on('lh:closeOk', e => { const st = ctx(e); if (st) { st.force = true; st.win.close(); } });

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', (_e, argv) => { const f = fileArg(argv); createWindow(f ? { file: f } : {}); });
  app.whenReady().then(async () => {
    draftDir = path.join(app.getPath('userData'), 'drafts'); statePath = path.join(app.getPath('userData'), 'state.json');
    await fsp.mkdir(draftDir, { recursive: true });
    if (process.platform === 'darwin') Menu.setApplicationMenu(Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }])); else Menu.setApplicationMenu(null);
    let opened = 0; const f = fileArg(process.argv);
    // work that was never saved or discarded (a crash, a power cut) comes back in its own window
    for (const name of (await fsp.readdir(draftDir).catch(() => [])).filter(n => n.endsWith('.json')).slice(0, 8)) { createWindow({ key: name.slice(0, -5) }); opened++; }
    if (f) { createWindow({ file: f }); opened++; }
    if (!opened) createWindow();
    app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
  });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
}
