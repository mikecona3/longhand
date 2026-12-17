import { launch, wait, waitFile, DL } from './harness.mjs';
import fs from 'node:fs';
const { browser, page, errors } = await launch({ clean: true });
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const menu = async (m, item) => { await ev(m => [...document.querySelectorAll('.menu-t')].find(b => b.textContent === m).click(), m); await ev(t => [...document.querySelectorAll('.pop .mi')].find(b => b.textContent.startsWith(t)).click(), item); await wait(200); };
const caretEnd = () => ev(() => { const d = document.querySelector('#doc'); const r = document.createRange(); r.selectNodeContents(d.lastElementChild); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); d.focus(); });
// add: page break, numbered list with nesting, image, right-aligned paragraph, 1.5 spacing paragraph, indent
await caretEnd(); await page.keyboard.press('Enter');
await menu('Insert', 'Page break');
await page.keyboard.type('Second page heading');
await page.keyboard.down('Control'); await page.keyboard.down('Alt'); await page.keyboard.press('Digit2'); await page.keyboard.up('Alt'); await page.keyboard.up('Control');
await page.keyboard.press('Enter');
await page.click('#tb-ol'); await page.keyboard.type('Step one'); await page.keyboard.press('Enter'); await page.keyboard.type('Step two'); await page.keyboard.press('Enter'); await page.keyboard.press('Tab'); await page.keyboard.type('Sub step'); await page.keyboard.press('Enter'); await page.keyboard.press('Enter'); await page.keyboard.press('Enter');
await page.keyboard.type('Right aligned line with a tab\there.'); await page.click('#tb-al-right'); await page.keyboard.press('Enter'); await page.click('#tb-al-left');
await page.keyboard.type('This paragraph uses one and a half line spacing so that we can check the spacing value survives a round trip through the Word file format and back again into the editor.');
await page.click('#tb-spacing'); await ev(() => [...document.querySelectorAll('.pop .mi')].find(b => b.textContent.includes('1.5')).click()); await wait(100);
await page.click('#tb-indent');
await page.keyboard.press('Enter'); await page.click('#tb-outdent');
const [chooser] = await Promise.all([page.waitForFileChooser(), page.click('#tb-image')]); await chooser.accept(['test/pic.png']); await wait(600);
await ev(() => { const i = document.querySelector('#doc img'); i.style.width = '300px'; }); 
await page.keyboard.press('Enter'); await page.keyboard.type('Quote block here.'); await page.click('#tb-style'); await ev(() => [...document.querySelectorAll('.pop .mi')].find(b => b.textContent.includes('Quote')).click()); await wait(100);
// header/footer
await menu('Insert', 'Header, footer');
await page.type('#hf-head', 'Longhand test document'); await page.type('#hf-foot', 'Confidential');
await page.select('#hf-where', 'footer'); await page.select('#hf-format', 'n-of-m'); await ev(() => document.querySelectorAll('#hf-num-al button')[2].click());
await ev(() => [...document.querySelectorAll('.scrim .btn')].find(b => b.textContent === 'Apply').click()); await wait(400);
console.log('status', JSON.stringify(await ev(() => document.querySelector('#statusbar').innerText)));
console.log('html', await ev(() => document.querySelector('#doc').innerHTML.slice(-1500)));
await ev(() => document.querySelector('#stage').scrollTop = 900); await wait(200);
await page.screenshot({ path: 'test/shot4.png' });
// rename + save
await ev(() => { const t = document.querySelector('#title'); t.value = 'Round trip'; t.dispatchEvent(new Event('input', { bubbles: true })); });
await page.click('#btn-save');
const f = await waitFile('Round trip.docx'); console.log('saved', f, fs.statSync(f).size, JSON.stringify(await ev(() => document.querySelector('#savestate').innerText)));
fs.writeFileSync('test/state-before.json', JSON.stringify(await ev(() => ({ html: document.querySelector('#doc').innerHTML.replace(/blob:[^"]+/g, 'IMG'), pages: document.querySelectorAll('.pg').length }))));
// txt + html exports
await menu('File', 'Plain text'); const t = await waitFile('Round trip.txt'); console.log(fs.readFileSync(t, 'utf8').slice(0, 600));
await menu('File', 'Web page'); await waitFile('Round trip.html');
// PDF via print path
await page.pdf({ path: 'test/print.pdf', preferCSSPageSize: true, printBackground: true });
console.log(errors.join('\n') || 'no errors');
await browser.close();
