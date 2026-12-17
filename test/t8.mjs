import puppeteer from 'puppeteer-core';
import { FILE, wait } from './harness.mjs';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
async function open(setup, vp = { width: 1440, height: 900 }, dark) {
  const page = await browser.newPage(); await page.setViewport(vp); const errors = [];
  page.on('pageerror', e => errors.push('PAGEERROR ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errors.push('CONSOLE ' + m.text()); });
  if (dark) await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
  await page.evaluateOnNewDocument(setup);
  await page.goto(FILE, { waitUntil: 'load' }); await page.waitForFunction('window.LH_READY === true'); await wait(500);
  return { page, errors };
}
// 1. inside Claude (downloads capability, install offer)
{
  const { page, errors } = await open(() => {
    window.showSaveFilePicker = undefined; window.showOpenFilePicker = undefined; window.__saved = [];
    window.claude = { use: async n => n === 'downloads' ? { save: async ({ filename, data }) => { window.__saved.push([filename, data.size || data.length]); return { status: 'saved' }; } } : n === 'desktop' ? { install: { state: async () => 'available', request: async () => 'installed' } } : null };
  });
  await page.click('#btn-save'); await wait(1200);
  await page.evaluate(() => [...document.querySelectorAll('.menu-t')].find(b => b.textContent === 'File').click()); await page.evaluate(() => [...document.querySelectorAll('.pop .mi')].find(b => b.textContent.startsWith('Print')).click()); await wait(300);
  console.log('CLAUDE', JSON.stringify(await page.evaluate(() => ({ saved: window.__saved, state: document.querySelector('#savestate').innerText, install: !document.querySelector('#btn-install').hidden && document.querySelector('#btn-install').textContent, printDlg: document.querySelector('.scrim h3') && document.querySelector('.scrim h3').textContent }))), errors.join('|'));
  await page.close();
}
// 2. installed desktop app with disk access (in-memory fake disk)
{
  const { page, errors } = await open(() => {
    window.showSaveFilePicker = undefined; window.showOpenFilePicker = undefined;
    const files = { '/Users/me/Documents/Old letter.docx': new Uint8Array([1]), '/Users/me/Documents/notes.txt': new TextEncoder().encode('Line one\n\nLine two') }; const dirs = new Set(['/Users/me', '/Users/me/Documents', '/Users/me/Documents/School']);
    const real = p => p.replace(/^~/, '/Users/me').replace(/\/+$/, '') || '/';
    window.__disk = files; window.__printed = 0; window.__icon = null;
    const fs = { realpath: async p => { p = real(p); if (!dirs.has(p)) throw new Error('ENOENT'); return p; }, readdir: async p => { p = real(p); const out = []; for (const d of dirs) if (d !== p && d.startsWith(p + '/') && !d.slice(p.length + 1).includes('/')) out.push({ name: d.slice(p.length + 1), isDirectory: true, isFile: false }); for (const f in files) if (f.startsWith(p + '/') && !f.slice(p.length + 1).includes('/')) out.push({ name: f.slice(p.length + 1), isDirectory: false, isFile: true }); return out; }, exists: async p => real(p) in files, writeFile: async (p, d) => { files[real(p)] = d; }, readFile: async p => { if (!(real(p) in files)) throw new Error('ENOENT'); return files[real(p)]; } };
    window.claude = { use: async n => n === 'desktop' ? { install: { state: async () => 'installed' }, permissions: { state: async () => 'prompt', request: async () => ({ 'full-access': 'granted' }) }, window: { print: async () => { window.__printed++; return true; } }, app: { dock: { setIcon: async u => { window.__icon = u.slice(0, 22); return { written: true }; } } }, fs } : null };
  });
  await page.evaluate(() => { const t = document.querySelector('#title'); t.value = 'My letter'; t.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.click('#btn-save'); await wait(600);
  console.log('DESK dialog', JSON.stringify(await page.evaluate(() => ({ title: document.querySelector('.scrim h3').textContent, path: document.querySelector('.scrim .path').textContent, items: [...document.querySelectorAll('.files button')].map(b => b.textContent), name: document.querySelector('#fd-name').value }))));
  await page.screenshot({ path: 'test/shot8-filedialog.png' });
  await page.evaluate(() => [...document.querySelectorAll('.files button')].find(b => b.textContent.includes('School')).click()); await wait(200);
  await page.evaluate(() => document.querySelector('.scrim .btn.primary').click()); await wait(1200);
  console.log('DESK saved', JSON.stringify(await page.evaluate(() => ({ files: Object.keys(window.__disk).map(k => [k, window.__disk[k].length]), state: document.querySelector('#savestate').innerText, icon: window.__icon }))));
  // edit then Ctrl+S writes straight back
  await page.click('#doc'); await page.keyboard.type('X'); await wait(100);
  await page.keyboard.down('Control'); await page.keyboard.press('s'); await page.keyboard.up('Control'); await wait(1200);
  console.log('DESK resave', JSON.stringify(await page.evaluate(() => ({ dialog: !!document.querySelector('.scrim'), state: document.querySelector('#savestate').innerText }))));
  // open the txt via the dialog
  await page.click('#btn-open'); await wait(500);
  await page.evaluate(() => [...document.querySelectorAll('.files button')].find(b => b.textContent.includes('Up one')).click()); await wait(200);
  await page.evaluate(() => [...document.querySelectorAll('.files button')].find(b => b.textContent === 'notes.txt').click()); await wait(800);
  console.log('DESK open txt', JSON.stringify(await page.evaluate(() => ({ html: document.querySelector('#doc').innerHTML, title: document.querySelector('#title').value, state: document.querySelector('#savestate').innerText }))));
  // reopen our docx
  await page.click('#btn-open'); await wait(500);
  await page.evaluate(() => [...document.querySelectorAll('.files button')].find(b => b.textContent.includes('School')).click()); await wait(200);
  await page.evaluate(() => [...document.querySelectorAll('.files button')].find(b => b.textContent === 'My letter.docx').click()); await wait(1200);
  console.log('DESK reopen', JSON.stringify(await page.evaluate(() => ({ first: document.querySelector('#doc').firstElementChild.textContent.slice(0, 30), state: document.querySelector('#savestate').innerText }))));
  await page.click('#tb-print'); await wait(300); console.log('DESK printed', await page.evaluate(() => window.__printed), errors.join('|'));
  await page.close();
}
// 3. dark theme and phone width
{
  const { page, errors } = await open(() => { }, { width: 1440, height: 900 }, true);
  await page.click('#tb-font'); await wait(150);
  await page.screenshot({ path: 'test/shot8-dark.png' }); console.log('DARK', errors.join('|') || 'ok'); await page.close();
  const m = await open(() => { }, { width: 390, height: 780, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await m.page.screenshot({ path: 'test/shot8-phone.png' }); console.log('PHONE zoom', await m.page.evaluate(() => document.querySelector('#zval').textContent), 'scrollW', await m.page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]), m.errors.join('|') || 'ok'); await m.page.close();
}
await browser.close();
