import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
const wait = ms => new Promise(r => setTimeout(r, ms));
const PROFILE = '/tmp/lh-profile'; const OUT = '/tmp/lh-out'; 
if (!process.env.KEEP) fs.rmSync(PROFILE, { recursive: true, force: true }); fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
export async function start(extraArgs = [], env = {}) {
  const child = spawn('xvfb-run', ['-a', '-s', '-screen 0 1440x960x24', 'node_modules/electron/dist/electron', 'dist/app', '--no-sandbox', '--remote-debugging-port=9333', '--user-data-dir=' + PROFILE, ...extraArgs], { env: { ...process.env, LH_TEST: '1', LH_TEST_SAVE: OUT + '/My doc.docx', ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; child.stderr.on('data', d => log += d); child.stdout.on('data', d => log += d);
  let browser; for (let i = 0; i < 40; i++) { try { browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9333', defaultViewport: null }); break; } catch { await wait(300); } }
  if (!browser) throw new Error('electron did not start\n' + log);
  const pages = async () => { const ps = await browser.pages(); return ps.filter(p => p.url().includes('index.html')); };
  let page; for (let i = 0; i < 40; i++) { page = (await pages())[0]; if (page) break; await wait(200); }
  await page.waitForFunction('window.LH_READY === true', { timeout: 15000 }); await wait(400);
  return { child, browser, page, pages, log: () => log, stop: async () => { try { browser.disconnect(); } catch { } child.kill('SIGKILL'); spawn('pkill', ['-9', '-f', 'dist/electron dist/app']); spawn('pkill', ['-9', '-f', 'Xvfb :99']); await wait(1500); } };
}
if (process.argv[1].endsWith('td1.mjs')) {
  const a = await start();
  const { page } = a; const errors = []; page.on('pageerror', e => errors.push('PAGEERROR ' + e.message)); page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE ' + m.text()); });
  const ev = (fn, ...x) => page.evaluate(fn, ...x);
  console.log('first run', JSON.stringify(await ev(() => ({ native: !!window.lhNative, title: document.title, docTitle: document.querySelector('#title').value, fonts: [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family).filter((v, i, a) => a.indexOf(v) === i), uiFont: getComputedStyle(document.body).fontFamily.slice(0, 30), libs: [!!window.docx, !!window.JSZip], menu: null }))));
  console.log('shot...'); await Promise.race([page.screenshot({ path: 'test/desk1.png' }), wait(8000)]); console.log('shot done');
  // type, save through the (stubbed) native dialog
  await page.click('#doc'); await page.keyboard.type('Desktop test. ');
  await page.click('#btn-save'); await wait(1500);
  console.log('saved', fs.readdirSync(OUT), JSON.stringify(await ev(() => document.querySelector('#savestate').innerText)), fs.existsSync(OUT + '/My doc.docx') && fs.statSync(OUT + '/My doc.docx').size);
  // edit + Ctrl+S saves in place with no dialog
  await page.keyboard.type('More. '); const m1 = fs.statSync(OUT + '/My doc.docx').mtimeMs; await page.keyboard.down('Control'); await page.keyboard.press('s'); await page.keyboard.up('Control'); await wait(1200);
  console.log('resave in place', fs.statSync(OUT + '/My doc.docx').mtimeMs > m1, JSON.stringify(await ev(() => document.querySelector('#savestate').innerText)));
  // PDF export + txt copy
  const menu = async (m, item) => { await ev(m => [...document.querySelectorAll('.menu-t')].find(b => b.textContent === m).click(), m); await ev(t => [...document.querySelectorAll('.pop .mi')].find(b => b.textContent.startsWith(t)).click(), item); await wait(300); };
  await menu('File', 'Export as PDF'); await wait(2500); await menu('File', 'Plain text'); await wait(800);
  console.log('exports', fs.readdirSync(OUT).map(f => f + ':' + fs.statSync(OUT + '/' + f).size).join(' '));
  // paste from the Edit menu
  await ev(() => navigator.clipboard.writeText('PASTED-FROM-MENU')).catch(() => { });
  await page.click('#doc'); await menu('Edit', 'Paste'); await wait(500);
  console.log('paste', await ev(() => document.querySelector('#doc').innerText.includes('PASTED-FROM-MENU')));
  // new window
  await menu('File', 'New window'); await wait(2500); console.log('windows', (await a.pages()).length, 'title', await ev(() => document.title));
  // dirty + kill = recovery on next start
  await page.bringToFront(); await page.click('#doc'); await page.keyboard.type('UNSAVED-RECOVER-ME '); await wait(2000);
  console.log('drafts on disk', fs.readdirSync(PROFILE + '/drafts'));
  console.log(errors.join('\n') || 'no errors');
  await a.stop();
  const b = await start([], {}); await wait(800);
  const ps = await b.pages(); const texts = []; for (const p of ps) texts.push(await p.evaluate(() => [document.querySelector('#doc').innerText.includes('UNSAVED-RECOVER-ME'), document.querySelector('#savestate').innerText, document.querySelector('#toast').textContent]));
  console.log('after restart: windows', ps.length, JSON.stringify(texts));
  await b.stop();
}
