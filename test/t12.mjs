import { launch, wait } from './harness.mjs';
import fs from 'node:fs';
const { browser, page, errors } = await launch();
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const menu = async (m, item) => { await ev(m => [...document.querySelectorAll('.menu-t')].find(b => b.textContent === m).click(), m); await ev(t => [...document.querySelectorAll('.pop .mi')].find(b => b.textContent.startsWith(t)).click(), item); await wait(250); };
await menu('File', 'New'); if (await page.$('.scrim')) { await ev(() => [...document.querySelectorAll('.scrim .btn')].find(b => b.textContent.startsWith("Don't")).click()); await wait(300); }
const words = 'alpha bravo charlie delta echo foxtrot golf hotel india juliet kilo lima mike november oscar papa quebec romeo sierra tango uniform victor whiskey xray yankee zulu'.split(' ');
let n = 0; const sent = k => Array.from({ length: k }, () => words[n % 26] + (n++)).join(' ') + '.';
let html = '<h1>Split test</h1>';
for (let i = 0; i < 30; i++) html += `<p${i % 5 === 2 ? ' style="text-align:justify"' : ''}>${sent(40 + (i * 37) % 120)}</p>` + (i === 7 ? '<h2>Heading near a page end</h2>' : '') + (i === 12 ? '<ul><li>' + sent(90) + '</li><li>' + sent(140) + '</li></ul>' : '') + (i === 20 ? '<blockquote>' + sent(170) + '</blockquote>' : '');
html += '<p>' + sent(900) + '</p><p>THE-END.</p>';
html += '<table>' + Array.from({ length: 64 }, (_, r) => `<tr><td>Row ${r + 1}</td><td>${r % 7 === 0 ? sent(22) : 'value'}</td><td>${r * 3}</td></tr>`).join('') + '</table><p>After the table.</p>';
await page.click('#doc');
await ev(h => { const dt = new DataTransfer(); dt.setData('text/html', h); document.querySelector('#doc').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); }, html);
await wait(1500);
const scr = await ev(() => {
  const d = document.querySelector('#doc'), H = 1056, step = H + 22, top0 = d.getBoundingClientRect().top; const pages = {}; let bad = 0;
  const tw = document.createTreeWalker(d, NodeFilter.SHOW_TEXT); const rg = document.createRange();
  while (tw.nextNode()) { const node = tw.currentNode; const re = /\S+/g; let m; while ((m = re.exec(node.nodeValue))) { rg.setStart(node, m.index); rg.setEnd(node, m.index + m[0].length); const rc = rg.getClientRects()[0]; if (!rc) continue; const t = rc.top - top0, k = Math.floor(t / step); if (t < k * step + 95 || rc.bottom - top0 > k * step + H - 95) bad++; (pages[k] = pages[k] || []).push(m[0]); } }
  return { n: document.querySelectorAll('.pg').length, bad, pages: Object.keys(pages).map(k => [pages[k][0], pages[k][pages[k].length - 1], pages[k].length]), splits: (document.querySelector('#pgcss').textContent.split('@media print')[0].match(/::before/g) || []).length, masks: [...document.querySelectorAll('.ov .m-g')].filter(e => e.style.display !== 'none').length };
});
await page.pdf({ path: 'test/split.pdf', preferCSSPageSize: true, printBackground: true });
fs.writeFileSync('test/split-screen.json', JSON.stringify(scr));
console.log('screen pages', scr.n, 'words outside page area', scr.bad, 'splits', scr.splits, 'gap masks', scr.masks);
// screenshots: a split point, the tall table crossing
const yOf = async txt => ev(t => { const tw = document.createTreeWalker(document.querySelector('#doc'), NodeFilter.SHOW_TEXT); while (tw.nextNode()) if (tw.currentNode.nodeValue.includes(t)) { const r = document.createRange(); r.selectNodeContents(tw.currentNode); return r.getBoundingClientRect().top + document.querySelector('#stage').scrollTop; } return 0; }, txt);
await ev(() => document.querySelector('#stage').scrollTop = 1056 - 500); await wait(200); await page.screenshot({ path: 'test/split-a.png' });
const yt = await yOf('Row 30'); await ev(y => document.querySelector('#stage').scrollTop = y - 300, yt); await wait(200);
const ys = await ev(() => { const o = [...document.querySelectorAll('.ov .m-g')].find(e => e.style.display !== 'none'); return o ? o.getBoundingClientRect().top + document.querySelector('#stage').scrollTop : 0; });
if (ys) { await ev(y => document.querySelector('#stage').scrollTop = y - 450, ys); await wait(200); } await page.screenshot({ path: 'test/split-b.png' });
// web layout on/off
await menu('View', 'Web layout'); await wait(400); const web = await ev(() => ({ w: document.querySelector('#sheet').style.width, st: document.querySelector('#st-page').textContent, rules: document.querySelector('#pgcss').textContent.length, ov: document.querySelectorAll('.ov').length }));
await page.pdf({ path: 'test/split-web.pdf', preferCSSPageSize: true });
await menu('View', 'Page layout'); await wait(400);
console.log('web layout', JSON.stringify(web), 'back to pages', await ev(() => document.querySelectorAll('.pg').length));
console.log(errors.join('\n') || 'no errors');
await browser.close();
