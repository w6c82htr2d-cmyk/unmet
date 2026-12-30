// Friends preview: add, accept, compare, share settings, remove; English + Arabic, light + dark.
// Needs a test build: npx vite build --mode test
import { createRequire } from 'module';
import { mkdirSync } from 'node:fs';
const require = createRequire('/opt/node-tools/node_modules/dummy.js');
const { chromium } = require('playwright');

const PORT = process.env.PORT || 8090;
const BASE = `http://localhost:${PORT}`;
const SHOTS = process.env.SHOTS || '/tmp/friends-shots';
mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass += 1; else { fail += 1; console.log('FAIL', m); } };
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });

// Contrast, tap size, names and sideways overflow of what is on screen now.
const audit = (page) => page.evaluate(() => {
  const issues = [];
  const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgb = (c, under) => { cv.fillStyle = `rgb(${under})`; cv.fillRect(0, 0, 1, 1); cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); return [...cv.getImageData(0, 0, 1, 1).data].slice(0, 3); };
  const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const bgOf = (el) => { const chain = []; for (let e = el; e; e = e.parentElement) chain.unshift(getComputedStyle(e).backgroundColor); return chain.reduce((u, c) => rgb(c, u), [255, 255, 255]); };
  for (const el of document.querySelectorAll('.friends *')) {
    const text = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    const s = getComputedStyle(el), box = el.getBoundingClientRect();
    if (text && box.width) {
      const bg = bgOf(el), a = lum(rgb(s.color, bg)), b = lum(bg);
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      if (ratio < 4.5) issues.push(`contrast ${ratio.toFixed(2)} "${el.textContent.trim().slice(0, 30)}"`);
      if (parseFloat(s.fontSize) < 12) issues.push(`small text "${el.textContent.trim().slice(0, 30)}"`);
    }
    if (el.matches('button, input') && box.height < 44 && !el.matches('.back-row')) issues.push(`target ${Math.round(box.height)}px "${el.textContent.trim().slice(0, 30)}"`);
    if (el.matches('button') && !(el.textContent.trim() || el.getAttribute('aria-label'))) issues.push('unnamed button');
  }
  if (document.documentElement.scrollWidth > innerWidth) issues.push(`overflow ${document.documentElement.scrollWidth} > ${innerWidth}`);
  return issues;
});

async function run(lang, theme, width, empty) {
  const tag = `${lang}-${theme}-${width}`;
  const ctx = await browser.newContext({ viewport: { width, height: 844 }, deviceScaleFactor: 2 });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/seed.html?r=friends&lang=${lang}&theme=${theme}${empty ? '&empty=1' : ''}`);
  await page.waitForSelector('.friends');
  const see = async (name) => { const i = await audit(page); ok(!i.length, `${tag} ${name}: ${i.join('; ')}`); await page.screenshot({ path: `${SHOTS}/${tag}-${name}.png` }); };
  const at = (view) => page.waitForSelector({ 'view=request': '#frAccept', 'view=add': '#frForm', 'view=compare': '.fr-compare', 'view=sharing': '.fr-switches' }[view]);
  const before = await page.evaluate(() => JSON.stringify(localStorage));

  ok(await page.locator('.fr-sample').isVisible(), `${tag} sample label shown`);
  ok(await page.locator('.nav-item.active[data-path="/friends"]').count() === 1, `${tag} nav active`);
  ok(await page.locator('.fr-row').count() === 2, `${tag} two sample friends`);
  await see('1-list');

  await page.click('.fr-request'); await at('view=request'); await see('2-request');
  await page.click('#frAccept'); await page.waitForSelector('.fr-flash');
  ok(await page.locator('.fr-row').count() === 3 && await page.locator('.fr-request').count() === 0, `${tag} accepted`);

  await page.click('.fr-add'); await at('view=add');
  await page.fill('#frCode', 'abc'); await page.click('#frForm button');
  ok(await page.locator('#frCode[aria-invalid]').count() === 1, `${tag} short code refused`);
  await see('3-add');
  await page.fill('#frCode', 'ab12-cd34'); await page.click('#frForm button'); await page.waitForSelector('.fr-sent');
  await page.click('#frCancel');
  ok(await page.locator('.fr-sent').count() === 0, `${tag} request cancelled`);

  await page.click('.fr-row >> nth=0'); await at('view=compare');
  ok(await page.locator('.fr-pair .fr-ring').count() === 6, `${tag} six rings`);
  await see('4-compare');
  await page.goBack(); await page.waitForSelector('.fr-row'); await page.goForward(); await at('view=compare');

  await page.click('.fr-link'); await at('view=sharing');
  ok(await page.getAttribute('#frHabits', 'aria-checked') === 'false', `${tag} habit names off by default`);
  await see('5-sharing');
  await page.click('#frCircles');
  ok(await page.evaluate(() => document.activeElement.id) === 'frCircles', `${tag} focus kept on switch`);
  await page.click('.back-row'); await at('view=compare');
  ok(await page.locator('.fr-pair .fr-arc').count() === 3, `${tag} paused hides their circles`);
  await page.click('.fr-link'); await at('view=sharing');
  await page.click('#frRemove'); await see('6-remove');
  await page.click('#frKeep'); ok(await page.locator('#frRemove').isVisible(), `${tag} keep`);
  await page.click('#frRemove'); await page.click('#frRemoveYes'); await page.waitForSelector('.fr-flash');
  ok(await page.locator('.fr-row').count() === 2, `${tag} removed`);
  ok(await page.evaluate(() => JSON.stringify(localStorage)) === before, `${tag} nothing saved to the device`);
  ok(!errors.length, `${tag} errors: ${errors.join('; ')}`);
  await ctx.close();
}

await Promise.all([run('en', 'light', 390), run('ar', 'light', 390), run('en', 'dark', 390), run('ar', 'dark', 320, true), run('en', 'light', 1280, true)]);
await browser.close();
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
