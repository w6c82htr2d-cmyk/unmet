// Imported/AI plan content can't add markup or crash the page; sync says plainly when it's not available.
import { createRequire } from 'module';
const require = createRequire('/opt/node-tools/node_modules/dummy.js');
const { chromium } = require('playwright');
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
let pass = 0, fail = 0; const errors = [];
const check = (n, ok, d = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${d ? '  — ' + d : ''}`); };
const B = 'http://localhost:8090';
const p = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
p.on('pageerror', (e) => errors.push(e.message));
await p.goto(`${B}/seed.html?r=&theme=dark`, { waitUntil: 'networkidle' });
await p.evaluate(() => localStorage.setItem('unmet_freeform', JSON.stringify([{ id: 'f1', text: 'x', createdAt: new Date().toISOString(), plan: { goals: [
  { id: '"><b class="inj">', text: 'Odd id', importance: '<b class="inj">', firstStep: { type: 'stack', label: 'L' } },
  { id: 7, text: 'No first step', importance: 'high' },
] } }])));
await p.goto(`${B}/index.html#/journal/freeform`); await p.reload({ waitUntil: 'networkidle' });
await p.click('.open-plan'); await p.waitForTimeout(150);
check('Both goals render, no injected markup', (await p.locator('.plan-goal-card').count()) === 2 && (await p.locator('.inj').count()) === 0);
await p.click('.goal-action >> nth=0'); await p.waitForTimeout(100);
check('The button still works for an unusual id', await p.evaluate(() => JSON.parse(localStorage.unmet_habits).some((h) => h.name === 'Odd id')));

let reply = { status: 503, code: 'unavailable' };
await p.route('**/api/sync', (r) => r.fulfill({ status: reply.status, contentType: 'application/json', body: JSON.stringify({ error: 'x', code: reply.code }) }));
await p.evaluate(() => { location.hash = '#/settings'; }); await p.waitForTimeout(200);
await p.click('#getCodeBtn'); await p.waitForTimeout(200);
check('Sync not configured: says so and points to Export/Import', (await p.locator('#page-root').textContent()).includes("Sync isn't available right now"));
check('No code is kept when the upload failed', (await p.evaluate(() => localStorage.getItem('unmet_sync_code'))) === null);
await p.evaluate(() => localStorage.setItem('unmet_sync_code', 'ABCD2345')); await p.reload({ waitUntil: 'networkidle' });
reply = { status: 400, code: 'code_too_short' };
await p.click('#pushBtn'); await p.waitForTimeout(200);
check('Expired old code: explains how to get a new one', (await p.locator('#page-root').textContent()).includes('has expired'));
check('No page errors', errors.length === 0, errors.join(' | '));
console.log(`\n${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
