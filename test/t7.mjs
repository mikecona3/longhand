import { launch, wait } from './harness.mjs';
const { browser, page, errors } = await launch();
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const info = () => ev(() => ({ sheetW: document.querySelector('#sheet').style.width, sheetH: document.querySelector('#sheet').style.height, pages: document.querySelectorAll('.pg').length, pad: document.querySelector('#doc').style.padding, blocks: document.querySelector('#doc').children.length, tableRows: document.querySelectorAll('#doc tr').length, zoom: document.querySelector('#zval').textContent, rules: document.querySelector('#pgcss').textContent.split('@media print')[0].length, last: document.querySelector('#doc').lastElementChild.outerHTML.slice(0, 80) }));
console.log(JSON.stringify(await info()));
await ev(() => { document.querySelector('#z-in').click(); document.querySelector('#z-out').click(); }); await wait(300);
console.log(JSON.stringify(await info()));
await browser.close();
