import { launch, wait } from './harness.mjs';
const { browser, page, errors } = await launch();
await page.screenshot({ path: 'test/shot1.png' });
const info = await page.evaluate(() => ({ pages: document.querySelectorAll('.pg').length, status: document.querySelector('#statusbar').innerText, blocks: document.querySelector('#doc').children.length, sheetH: document.querySelector('#sheet').style.height, libs: [!!window.docx, !!window.JSZip] }));
console.log(JSON.stringify(info)); console.log(errors.join('\n') || 'no errors');
await browser.close();
