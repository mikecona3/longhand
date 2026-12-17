import { launch, wait } from './harness.mjs';
const { browser, page, errors } = await launch({ dpr: 2 });
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const menu = async (m, item) => { await ev(m => [...document.querySelectorAll('.menu-t')].find(b => b.textContent === m).click(), m); await ev(t => [...document.querySelectorAll('.pop .mi')].find(b => b.textContent.startsWith(t)).click(), item); await wait(250); };
await menu('File', 'New'); await page.click('#doc');
await page.keyboard.type('Title here'); await page.click('#tb-style'); await ev(() => [...document.querySelectorAll('.pop .mi')].find(b => b.textContent.includes('Title')).click()); await wait(100);
await page.keyboard.press('Enter'); await page.keyboard.type('Body after title');
await page.keyboard.press('Enter'); await page.click('#tb-check'); await page.keyboard.type('one'); 
const box = await ev(() => { const li = document.querySelector('#doc ul.checklist li'); const r = li.getBoundingClientRect(); return { x: r.left - 15, y: r.top + 10 }; }); await page.mouse.click(box.x, box.y); await wait(100);
await ev(() => { const li = document.querySelector('#doc ul.checklist li'); const r = document.createRange(); r.selectNodeContents(li); r.collapse(false); getSelection().removeAllRanges(); getSelection().addRange(r); });
await page.keyboard.press('Enter'); await page.keyboard.type('two'); await page.keyboard.press('Enter'); await page.keyboard.press('Enter');
console.log('structure', JSON.stringify(await ev(() => [...document.querySelector('#doc').children].map(e => e.outerHTML))));
await page.click('#tb-table'); await ev(() => document.querySelector('.pop .tgrid i[data-r="2"][data-c="2"]').click()); await wait(200);
const n1 = await ev(() => document.querySelectorAll('#doc table').length); await page.click('#tb-undo'); const n2 = await ev(() => document.querySelectorAll('#doc table').length); await page.click('#tb-redo'); const n3 = await ev(() => document.querySelectorAll('#doc table').length);
console.log('table undo/redo', n1, n2, n3);
await page.keyboard.type('cell'); await menu('Table', 'Delete table'); console.log('after delete table', await ev(() => document.querySelectorAll('#doc table').length));
// keyboard undo across typing
await page.keyboard.type('Hello world'); await wait(700); await page.keyboard.type(' again'); await wait(700);
await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control');
console.log('ctrl+z', JSON.stringify(await ev(() => [...document.querySelector('#doc').children].map(e => e.textContent))));
// select-all + heading style inside list should not break; bold state reflects
await ev(() => { const p = document.querySelectorAll('#doc p')[1]; const r = document.createRange(); r.selectNodeContents(p); getSelection().removeAllRanges(); getSelection().addRange(r); });
await page.click('#tb-bold'); await wait(150); console.log('bold on', await ev(() => document.querySelector('#tb-bold').classList.contains('on')), await ev(() => document.querySelectorAll('#doc p')[1].innerHTML));
await page.click('#tb-al-center'); await wait(100); console.log('center', await ev(() => document.querySelectorAll('#doc p')[1].getAttribute('style')));
console.log(errors.join('\n') || 'no errors');
await browser.close();
