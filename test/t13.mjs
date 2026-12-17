import { launch, wait } from './harness.mjs';
const { browser, page, errors } = await launch();
const i = await page.$('#pick-doc'); await i.uploadFile('test/out/stripped.docx'); await wait(1500);
console.log('checklist after Word-path import:', await page.evaluate(() => { const u = document.querySelector('#doc ul.checklist'); return u ? u.outerHTML : 'NONE ' + document.querySelector('#doc').innerHTML.slice(1100, 1500); }));
console.log(errors.join('\n') || 'no errors'); await browser.close();
