import fs from 'node:fs';
import { start } from './td1.mjs';
const wait = ms => new Promise(r => setTimeout(r, ms));
// 1. open a file passed on the command line (double-click / "Open with"), fonts, close prompt
fs.copyFileSync('test/downloads/Round trip.docx', '/tmp/lh-arg.docx');
const a = await start(['/tmp/lh-arg.docx']); const { page } = a; const errors = []; page.on('pageerror', e => errors.push('PAGEERROR ' + e.message)); page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE ' + m.text()); });
const ev = (fn, ...x) => page.evaluate(fn, ...x);
console.log('opened by argument', JSON.stringify(await ev(() => ({ title: document.querySelector('#title').value, state: document.querySelector('#savestate').innerText, pages: document.querySelectorAll('.pg').length, first: document.querySelector('#doc').firstElementChild.textContent }))));
// fonts: Calibri is not on this Linux box, so the bundled stand-in must load
await ev(() => { const p = document.querySelector('#doc p:not(.title):not(.subtitle)'); const r = document.createRange(); r.selectNodeContents(p); getSelection().removeAllRanges(); getSelection().addRange(r); document.querySelector('#doc').focus(); });
for (const f of ['Calibri', 'Cambria', 'Garamond']) { await page.click('#tb-font'); await ev(f => [...document.querySelectorAll('.pop .mi')].find(b => b.textContent === f).click(), f); await wait(700); }
console.log('fonts loaded', JSON.stringify(await ev(() => [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family.replace(/"/g, '')).filter((v, i, a) => a.indexOf(v) === i))));
// Ctrl+S goes straight back into the same file
const m1 = fs.statSync('/tmp/lh-arg.docx').mtimeMs; await page.keyboard.down('Control'); await page.keyboard.press('s'); await page.keyboard.up('Control'); await wait(1500);
console.log('saved back to the opened file', fs.statSync('/tmp/lh-arg.docx').mtimeMs > m1, JSON.stringify(await ev(() => document.querySelector('#savestate').innerText)));
// dirty close -> asks; "Don't save" closes
await page.click('#doc'); await page.keyboard.type('zzz'); await wait(300);
const cdp = await page.createCDPSession(); 
console.log('dirty flag in page', await ev(() => document.querySelector('#savestate').className)); await ev(() => window.lhNative.closeWindow()).catch(() => { }); await wait(1000);
const asked = await ev(() => { const s = document.querySelector('.scrim h3'); return s ? s.textContent : null; }).catch(() => 'WINDOW GONE');
console.log('close with unsaved changes asks:', asked);
if (asked && asked !== 'WINDOW GONE') { await ev(() => [...document.querySelectorAll('.scrim .btn')].find(b => b.textContent.startsWith("Don't")).click()).catch(() => { }); await wait(1200); }
console.log('windows left', (await a.pages().catch(() => [])).length, 'drafts left', fs.readdirSync('/tmp/lh-profile/drafts').length);
console.log(errors.join('\n') || 'no errors');
await a.stop();
