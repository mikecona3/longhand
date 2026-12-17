import puppeteer from 'puppeteer-core';
import path from 'node:path';
import fs from 'node:fs';
export const ROOT = path.resolve(new URL('..', import.meta.url).pathname);
export const FILE = 'file://' + path.join(ROOT, 'dist/standalone/Longhand.html');
export const DL = path.join(ROOT, 'test/downloads');
export async function launch(opts = {}) {
  if (opts.clean) fs.rmSync(DL, { recursive: true, force: true }); fs.mkdirSync(DL, { recursive: true });
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu', '--font-render-hinting=none', '--allow-file-access-from-files'] });
  const page = await browser.newPage();
  await page.setViewport({ width: opts.w || 1440, height: opts.h || 900, deviceScaleFactor: opts.dpr || 1 });
  const errors = [];
  page.on('pageerror', e => errors.push('PAGEERROR ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errors.push('CONSOLE ' + m.text()); });
  await page.evaluateOnNewDocument(() => { window.showSaveFilePicker = undefined; window.showOpenFilePicker = undefined; });
  const cdp = await page.createCDPSession();
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DL, eventsEnabled: true });
  if (opts.dark) await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
  await page.goto(FILE, { waitUntil: 'load' });
  await page.waitForFunction('window.LH_READY === true', { timeout: 15000 });
  await new Promise(r => setTimeout(r, 400));
  return { browser, page, errors, cdp };
}
export const wait = ms => new Promise(r => setTimeout(r, ms));
export async function waitFile(name, ms = 8000) { const p = path.join(DL, name); const t = Date.now(); while (Date.now() - t < ms) { if (fs.existsSync(p) && !fs.existsSync(p + '.crdownload') && fs.statSync(p).size > 0) return p; await wait(100); } throw new Error('no download ' + name + ' have: ' + fs.readdirSync(DL)); }
