// Render .drawio -> .png (2x) using draw.io viewer in headless Chromium.
// Usage: node reports/tools/render.mjs <in.drawio> <out.png>
import { createRequire } from 'node:module'; const require = createRequire(process.cwd() + '/package.json'); const { chromium } = require('@playwright/test');
import { readFileSync } from 'node:fs';
const [, , input, output] = process.argv;
const xml = readFileSync(input, 'utf8');
const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 2, viewport: { width: 7000, height: 1000 } });
const cfg = JSON.stringify({ xml, lightbox: false, nav: false, toolbar: '', resize: false, zoom: 1, 'auto-fit': false, border: 24 }).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');
await page.setContent(`<!doctype html><html><body style="margin:0;background:#fff">
<div id="g" class="mxgraph" data-mxgraph="${cfg}"></div><script src="https://viewer.diagrams.net/js/viewer-static.min.js"></script></body></html>`);
await page.waitForFunction(() => typeof GraphViewer !== 'undefined', null, { timeout: 60000 });
await page.waitForSelector('#g svg', { timeout: 60000 });
await page.waitForTimeout(1500);
const box = await page.evaluate(() => { const s = document.querySelector('#g svg'); const r = s.getBoundingClientRect(); return { w: Math.ceil(r.width), h: Math.ceil(r.height) }; });
await page.setViewportSize({ width: box.w + 20, height: box.h + 20 });
await page.waitForTimeout(500);
await (await page.$('#g svg')).screenshot({ path: output, omitBackground: false });
await browser.close();
console.log('ok', output, box);
