import { launch, wait } from './harness.mjs';
const { browser, page, errors } = await launch({ w: 1280, h: 800 });
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const menu = async (m, item) => { await ev(m => [...document.querySelectorAll('.menu-t')].find(b => b.textContent === m).click(), m); await ev(t => [...document.querySelectorAll('.pop .mi')].find(b => b.textContent.startsWith(t)).click(), item); await wait(250); };
// make sure we are on the sample
await menu('File', 'New'); if (await page.$('.scrim')) { await ev(() => [...document.querySelectorAll('.scrim .btn')].find(b => b.textContent.startsWith("Don't")).click()); await wait(300); }
await page.click('#doc'); await page.keyboard.type('The garden club meets on the first Saturday. The club welcomes new members, and the club keeps a seed library.');
await page.keyboard.down('Control'); await page.keyboard.press('f'); await page.keyboard.up('Control'); await wait(200);
await page.type('#find-q', 'club'); await wait(400);
await page.screenshot({ path: 'test/shot10-find.png' });
await page.keyboard.press('Escape');
await menu('Insert', 'Header, footer'); await page.screenshot({ path: 'test/shot10-hf.png' }); await page.keyboard.press('Escape');
await menu('File', 'Page setup'); await page.screenshot({ path: 'test/shot10-setup.png' }); await page.keyboard.press('Escape');
await ev(() => [...document.querySelectorAll('.menu-t')].find(b => b.textContent === 'Insert').click()); await wait(150); await page.screenshot({ path: 'test/shot10-menu.png' });
console.log(errors.join('\n') || 'no errors'); await browser.close();
