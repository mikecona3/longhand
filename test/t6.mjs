import { launch, wait } from './harness.mjs';
import fs from 'node:fs';
const { browser, page, errors } = await launch();
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const menu = async (m, item) => { await ev(m => [...document.querySelectorAll('.menu-t')].find(b => b.textContent === m).click(), m); await ev(t => [...document.querySelectorAll('.pop .mi')].find(b => b.textContent.startsWith(t)).click(), item); await wait(250); };
await menu('File', 'New');
// paste a long HTML document through the real paste path, including hostile markup
const lorem = 'The quick brown fox jumps over the lazy dog near the riverbank while the afternoon sun settles behind the hills. ';
let html = '<h1>Long document</h1><script>window.__pwned=1</script><img src="x" onerror="window.__pwned=2"><a href="javascript:window.__pwned=3">bad link</a><p onclick="window.__pwned=4" style="position:fixed;top:0;color:red;font-size:13pt">styled para</p>';
for (let i = 0; i < 46; i++) html += `<p>${i + 1}. ${lorem.repeat(1 + (i * 7) % 6)}</p>` + (i % 9 === 4 ? '<h2>Section ' + i + '</h2>' : '') + (i % 12 === 6 ? '<ul><li>alpha</li><li>beta<ul><li>inner one</li><li>inner two</li></ul></li><li>gamma</li></ul>' : '');
html += '<table>' + Array.from({ length: 70 }, (_, r) => `<tr><td>Row ${r + 1}</td><td>${r % 5 === 0 ? lorem : 'value'}</td><td>${r * 3}</td></tr>`).join('') + '</table><p>After the table.</p>';
await page.click('#doc');
await ev(h => { const dt = new DataTransfer(); dt.setData('text/html', h); dt.setData('text/plain', 'x'); document.querySelector('#doc').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); }, html);
await wait(1500);
const r = await ev(() => {
  const d = document.querySelector('#doc'), H = 1056, GAP = 22, step = H + GAP, top0 = d.getBoundingClientRect().top;
  const bad = []; let n = 0; const tw = document.createTreeWalker(d, NodeFilter.SHOW_TEXT); const rg = document.createRange(); const perPage = {};
  while (tw.nextNode()) { rg.selectNodeContents(tw.currentNode); for (const rc of rg.getClientRects()) { if (!rc.height) continue; n++; const t = rc.top - top0, b = rc.bottom - top0, k = Math.floor(t / step); perPage[k] = Math.max(perPage[k] || 0, b - k * step); if (t < k * step + 96 - 1 || b > k * step + H - 96 + 1) bad.push([Math.round(t - k * step), Math.round(b - k * step), tw.currentNode.nodeValue.slice(0, 18)]); } }
  const splits = (document.querySelector('#pgcss').textContent.split('@media print')[0].match(/::before/g) || []).length;
  return { pwned: window.__pwned, pages: document.querySelectorAll('.pg').length, lineRects: n, bad: bad.slice(0, 8), badCount: bad.length, splits, lastLineBottomPerPage: Object.values(perPage).map(Math.round).join(','), status: document.querySelector('#st-page').textContent, hasScript: !!d.querySelector('script,[onclick],[onerror]'), links: [...d.querySelectorAll('a')].map(a => a.href) };
});
console.log(JSON.stringify(r, null, 1));
const t0 = Date.now(); await ev(() => { for (let i = 0; i < 5; i++) document.querySelector('#title').dispatchEvent(new Event('x')); }); 
console.log('paginate ms', await ev(() => { const t = performance.now(); document.querySelector('#z-in').click(); document.querySelector('#z-out').click(); return 0; }));
// time typing responsiveness
await ev(() => { const d = document.querySelector('#doc'); const p = d.querySelectorAll('p')[3]; const r = document.createRange(); r.selectNodeContents(p); r.collapse(false); getSelection().removeAllRanges(); getSelection().addRange(r); d.focus(); });
const tt = Date.now(); await page.keyboard.type(' Typing some more words here to time it.'); await wait(400); console.log('typed 40 chars in ms', Date.now() - tt - 400);
await page.pdf({ path: 'test/long.pdf', preferCSSPageSize: true, printBackground: true });
await ev(() => document.querySelector('#stage').scrollTop = 3 * 1078 - 500); await wait(200);
await page.screenshot({ path: 'test/shot6a.png' });
// page setup: A4 landscape with 2cm margins
await menu('File', 'Page setup');
await page.select('#ps-size', 'a4'); await ev(() => document.querySelectorAll('#ps-orient button')[1].click());
for (const id of ['ps-mt', 'ps-mb', 'ps-ml', 'ps-mr']) await ev(id => { const i = document.getElementById(id); i.value = '2'; }, id);
await ev(() => [...document.querySelectorAll('.scrim .btn')].find(b => b.textContent === 'Apply').click()); await wait(600);
console.log('A4 landscape', JSON.stringify(await ev(() => ({ sheetW: document.querySelector('#sheet').style.width, pages: document.querySelectorAll('.pg').length, pad: document.querySelector('#doc').style.padding, rulerNums: [...document.querySelectorAll('#ruler text')].slice(0, 6).map(t => t.textContent).join(',') }))));
await page.pdf({ path: 'test/a4.pdf', preferCSSPageSize: true });
await ev(() => document.querySelector('#stage').scrollTop = 0); await wait(100);
await page.screenshot({ path: 'test/shot6b.png' });
await wait(1500);
// reload: the draft should come back
page.on('dialog', d => d.accept()); await page.reload({ waitUntil: 'load' }); await page.waitForFunction('window.LH_READY === true'); await wait(500);
console.log('after reload', JSON.stringify(await ev(() => ({ sheetW: document.querySelector('#sheet').style.width, pages: document.querySelectorAll('.pg').length, h1: document.querySelector('#doc h1').textContent, save: document.querySelector('#savestate').innerText, env: document.querySelector('#st-env').textContent }))));
console.log(errors.join('\n') || 'no errors');
await browser.close();
