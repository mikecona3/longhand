import { launch, wait } from './harness.mjs';
import fs from 'node:fs';
const { browser, page, errors } = await launch();
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const open = async f => { const i = await page.$('#pick-doc'); await i.uploadFile(f); await wait(1200); };
const snap = () => ev(() => ({ html: document.querySelector('#doc').innerHTML.replace(/blob:[^"]+/g, 'IMG'), pages: document.querySelectorAll('.pg').length, title: document.querySelector('#title').value, save: document.querySelector('#savestate').innerText, toast: document.querySelector('#toast').textContent, hf: [...document.querySelectorAll('.pg-h span,.pg-f span')].map(s => s.textContent).filter(Boolean) }));
const before = JSON.parse(fs.readFileSync('test/state-before.json', 'utf8'));
await open('test/downloads/Round trip.docx'); let a = await snap();
console.log('NATIVE identical html:', a.html === before.html, 'pages', a.pages, before.pages, a.title, '|', a.save, '|', a.hf.join(' / '));
if (a.html !== before.html) { for (let i = 0; i < a.html.length; i++) if (a.html[i] !== before.html[i]) { console.log('diff at', i, '\nA:', a.html.slice(i - 80, i + 160), '\nB:', before.html.slice(i - 80, i + 160)); break; } }
await open('test/out/word-style.docx'); a = await snap();
console.log('WORD pages', a.pages, '|', a.title, '|', a.hf.join(' / ')); console.log(a.html.slice(-330));
await page.screenshot({ path: 'test/shot5b.png' });
console.log(errors.join('\n') || 'no errors');
await browser.close();
