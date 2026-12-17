import { launch, wait } from './harness.mjs';
const { browser, page, errors } = await launch();
const mod = 'Control';
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const log = (k, v) => console.log(k.padEnd(28), JSON.stringify(v));
// New blank document via File > New
await page.click('#menubar .menu-t'); await page.evaluate(() => [...document.querySelectorAll('.pop .mi')].find(b => b.textContent.startsWith('New')).click());
await wait(300);
await page.click('#doc');
await page.keyboard.type('My heading');
await page.keyboard.down(mod); await page.keyboard.down('Alt'); await page.keyboard.press('Digit1'); await page.keyboard.up('Alt'); await page.keyboard.up(mod);
await page.keyboard.press('Enter');
log('after heading+enter', await ev(() => [...document.querySelector('#doc').children].map(e => e.tagName + ':' + e.textContent)));
await page.keyboard.type('Plain ');
await page.keyboard.down(mod); await page.keyboard.press('b'); await page.keyboard.up(mod);
await page.keyboard.type('bold');
await page.keyboard.down(mod); await page.keyboard.press('b'); await page.keyboard.up(mod);
await page.keyboard.type(' and ');
await page.keyboard.down(mod); await page.keyboard.press('i'); await page.keyboard.up(mod);
await page.keyboard.type('italic');
await page.keyboard.down(mod); await page.keyboard.press('i'); await page.keyboard.up(mod);
await page.keyboard.type(' text.');
log('inline html', await ev(() => document.querySelector('#doc').lastElementChild.innerHTML));
// font size: select word "Plain" and set 18
await ev(() => { const p = document.querySelector('#doc p'); const r = document.createRange(); r.setStart(p.firstChild, 0); r.setEnd(p.firstChild, 5); const s = getSelection(); s.removeAllRanges(); s.addRange(r); });
await wait(100);
await page.click('#fsize'); await page.keyboard.type('18'); await page.keyboard.press('Enter'); await wait(200);
log('size html', await ev(() => document.querySelector('#doc p').innerHTML));
// font + color via toolbar popovers
await page.click('#tb-font'); await ev(() => [...document.querySelectorAll('.pop .mi')].find(b => b.textContent === 'Georgia').click()); await wait(100);
await page.click('#tb-color'); await ev(() => document.querySelectorAll('.pop .sw button')[10].click()); await wait(100);
await page.click('#tb-hilite'); await ev(() => document.querySelectorAll('.pop .sw button')[22].click()); await wait(100);
log('styled html', await ev(() => document.querySelector('#doc p').innerHTML));
// undo x3 then redo x3
for (let i = 0; i < 3; i++) await page.click('#tb-undo');
log('after 3 undo', await ev(() => document.querySelector('#doc p').innerHTML));
for (let i = 0; i < 3; i++) await page.click('#tb-redo');
log('after 3 redo', await ev(() => document.querySelector('#doc p').innerHTML));
// lists
await ev(() => { const p = document.querySelector('#doc p'); const r = document.createRange(); r.selectNodeContents(p); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); });
await page.keyboard.press('Enter');
await page.click('#tb-ul'); await page.keyboard.type('one'); await page.keyboard.press('Enter'); await page.keyboard.type('two'); await page.keyboard.press('Enter'); await page.keyboard.press('Tab'); await page.keyboard.type('nested'); await page.keyboard.press('Enter'); await page.keyboard.press('Enter'); await page.keyboard.press('Enter'); await page.keyboard.press('Enter');
await page.click('#tb-ol'); await page.keyboard.type('first'); await page.keyboard.press('Enter'); await page.keyboard.type('second'); await page.keyboard.press('Enter'); await page.keyboard.press('Enter');
await page.click('#tb-check'); await page.keyboard.type('todo a'); await page.keyboard.press('Enter'); await page.keyboard.type('todo b'); await page.keyboard.press('Enter'); await page.keyboard.press('Enter');
log('lists', await ev(() => [...document.querySelector('#doc').children].map(e => e.outerHTML.slice(0, 160))));
// toggle a checkbox by clicking the box
const box = await ev(() => { const li = document.querySelector('#doc ul.checklist li'); const r = li.getBoundingClientRect(); return { x: r.left - 15, y: r.top + 10 }; });
await page.mouse.click(box.x, box.y); await wait(100);
log('checked', await ev(() => document.querySelector('#doc ul.checklist').innerHTML));
// table from toolbar grid
await ev(() => { const d = document.querySelector('#doc'); const r = document.createRange(); r.selectNodeContents(d.lastElementChild); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); d.focus(); });
await page.click('#tb-table'); await ev(() => document.querySelector('.pop .tgrid i[data-r="2"][data-c="3"]').click()); await wait(200);
await page.keyboard.type('a1'); await page.keyboard.press('Tab'); await page.keyboard.type('b1'); await page.keyboard.press('Tab'); await page.keyboard.type('c1'); await page.keyboard.press('Tab'); await page.keyboard.type('a2'); await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await page.keyboard.type('c2'); await page.keyboard.press('Tab'); await page.keyboard.type('a3 new row');
log('table', await ev(() => document.querySelector('#doc table').outerHTML));
// Table menu: insert column right
await ev(() => [...document.querySelectorAll('.menu-t')].find(b => b.textContent === 'Table').click()); await ev(() => [...document.querySelectorAll('.pop .mi')].find(b => b.textContent === 'Insert column right').click()); await wait(100);
log('table cols', await ev(() => [...document.querySelector('#doc table').rows].map(r => r.cells.length)));
// link
await ev(() => { const d = document.querySelector('#doc'); const r = document.createRange(); r.selectNodeContents(d.lastElementChild); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); d.focus(); });
await page.keyboard.type('See ');
await page.keyboard.down(mod); await page.keyboard.press('k'); await page.keyboard.up(mod); await wait(200);
await page.type('#lk-text', 'the site'); await page.type('#lk-url', 'example.com/page'); await page.keyboard.press('Enter'); await wait(200);
log('link', await ev(() => document.querySelector('#doc').lastElementChild.innerHTML));
// image
const [chooser] = await Promise.all([page.waitForFileChooser(), page.click('#tb-image')]);
await chooser.accept(['test/pic.png']); await wait(600);
log('img', await ev(() => { const i = document.querySelector('#doc img'); return i ? { w: i.offsetWidth, h: i.offsetHeight, src: i.src.slice(0, 12), style: i.getAttribute('style') } : null; }));
await ev(() => document.querySelector('#doc img').click()); await wait(100);
const hb = await ev(() => { const r = document.querySelector('#imgbox b').getBoundingClientRect(); return { x: r.left + 6, y: r.top + 6, shown: document.querySelector('#imgbox').style.display }; });
await page.mouse.move(hb.x, hb.y); await page.mouse.down(); await page.mouse.move(hb.x - 120, hb.y - 60, { steps: 5 }); await page.mouse.up(); await wait(200);
log('img resized', await ev(() => { const i = document.querySelector('#doc img'); return { w: i.offsetWidth, h: i.offsetHeight, box: document.querySelector('#imgbox').style.display }; }));
// find & replace
await page.keyboard.down(mod); await page.keyboard.press('f'); await page.keyboard.up(mod); await wait(150);
await page.type('#find-q', 'o'); await wait(300);
log('find count', await ev(() => document.querySelector('#find-cnt').textContent));
await ev(() => { document.querySelector('#find-q').value = 'todo'; document.querySelector('#find-q').dispatchEvent(new Event('input')); }); await wait(200);
await page.type('#find-r', 'task'); await ev(() => [...document.querySelectorAll('#findbar .btn')].find(b => b.textContent === 'All').click()); await wait(300);
log('replaced', await ev(() => document.querySelector('#doc ul.checklist').textContent));
await page.keyboard.press('Escape');
await page.screenshot({ path: 'test/shot2.png' });
log('status', await ev(() => document.querySelector('#statusbar').innerText));
console.log(errors.join('\n') || 'no errors');
await browser.close();
