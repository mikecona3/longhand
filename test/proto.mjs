import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage(); await p.setViewport({ width: 500, height: 700 }); await p.goto('file:///tmp/proto.html');
const lines = () => p.evaluate(() => { const e = document.getElementById('p'); const r = document.createRange(); r.selectNodeContents(e); const ys = [...new Set([...r.getClientRects()].map(x => Math.round(x.top)))]; return { top: Math.round(e.getBoundingClientRect().top), h: Math.round(e.getBoundingClientRect().height), ys, q: Math.round(document.getElementById('q').getBoundingClientRect().top) }; });
console.log('plain', JSON.stringify(await lines()));
await p.evaluate(() => document.getElementById('p').classList.add('split'));
console.log('split', JSON.stringify(await lines()));
await p.screenshot({ path: '/tmp/proto.png' });

await b.close();
