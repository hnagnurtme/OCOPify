// Run ELK layered layout in headless Chromium (elkjs from CDN).
// Usage: node reports/tools/elk_layout.mjs <graph.json> <out.json>
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
const require = createRequire(process.cwd() + '/package.json');
const { chromium } = require('@playwright/test');
const [, , input, output] = process.argv;
const graph = JSON.parse(readFileSync(input, 'utf8'));
const b = await chromium.launch();
const p = await b.newPage();
await p.setContent('<script src="https://cdn.jsdelivr.net/npm/elkjs@0.9.3/lib/elk.bundled.js"></script>');
await p.waitForFunction(() => typeof ELK !== 'undefined', null, { timeout: 60000 });
const res = await p.evaluate(async (g) => new ELK().layout(g), graph);
writeFileSync(output, JSON.stringify(res));
await b.close();
console.log('layout ok', output);
