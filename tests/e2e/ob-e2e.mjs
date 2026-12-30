// First visit: one screen, then Home with three circles. Habits are optional. Also covers what the
// circles count, the shared day list, and that journals and Home never disagree.
import { createRequire } from 'module';
const require = createRequire('/opt/node-tools/node_modules/dummy.js');
const { chromium } = require('playwright');
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
let pass = 0, fail = 0; const errors = [];
const check = (n, ok, d = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${d ? '  — ' + d : ''}`); };
const today = '2026-10-27';

async function fresh(lang = 'en', setup) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Asia/Riyadh' });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  await p.clock.setFixedTime(new Date(`${today}T18:00:00+03:00`));
  await p.goto('http://localhost:8090/favicon.svg');
  await p.evaluate(({ lang, setup }) => { localStorage.clear(); localStorage.setItem('unmet_lang', lang); if (setup) Object.entries(setup).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v))); }, { lang, setup });
  await p.goto('http://localhost:8090/index.html', { waitUntil: 'networkidle' });
  await p.waitForTimeout(200);
  return { ctx, p };
}
const read = (p, k) => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), k);
const go = async (p, path) => { await p.evaluate((h) => { location.hash = h; }, `#${path}`); await p.waitForTimeout(150); };
const label = (p, k) => p.locator(`.circle.${k}`).getAttribute('aria-label');
const profile = { firstName: 'Old', goalTracks: ['gpa'], onboarded: true };

// ---- New person ----
{
  const { ctx, p } = await fresh();
  await p.click('#startBtn');
  check('An empty name is explained and nothing is saved', (await p.locator('#nameError').isVisible()) && !(await read(p, 'unmet_profile')));
  await p.fill('#nameInput', 'Sam'); await p.click('#langToggle [data-val="ar"]');
  check('Switching language keeps the name', (await p.inputValue('#nameInput')) === 'Sam' && (await p.evaluate(() => document.documentElement.dir)) === 'rtl');
  await p.click('#langToggle [data-val="en"]'); await p.click('#startBtn'); await p.waitForTimeout(250);
  check('One tap after the name: three circles on Home', (await p.locator('.circle').count()) === 3);
  check('Nothing covers the first screen', (await p.locator('.tour-overlay').count()) === 0);
  check('Profile saved in the same shape as before', JSON.stringify(await read(p, 'unmet_profile')) === JSON.stringify({ firstName: 'Sam', goalTracks: [], onboarded: true }));
  check('No invented scores', (await p.locator('.circle.waiting').count()) === 3 && !/%/.test(await p.locator('.circles').textContent()));
  check('Says how long until the others start', (await label(p, 'consistency')).includes('3 days to go') && (await label(p, 'momentum')).includes('7 days to go'));
  check('No habit form or habit nudge', (await p.locator('.habit-form, .guidance-card').count()) === 0 && !(await read(p, 'unmet_habits')));

  for (const x of ['Report', '<b>Walk</b>', 'Call']) { await p.fill('#planInput', x); await p.keyboard.press('Enter'); await p.waitForTimeout(80); }
  check('Up to three priorities, then the input goes away', (await p.locator('.priority-check').count()) === 3 && (await p.locator('#planForm').count()) === 0);
  check('Text is shown as typed, never as HTML', (await p.locator('.priority-check b').count()) === 0 && (await p.locator('#habitList').textContent()).includes('<b>Walk</b>'));
  check('Today starts at 0% once there is a plan', (await label(p, 'today')).includes('0%, 0 of 3'), await label(p, 'today'));
  await p.click('.priority-check >> nth=0'); await p.waitForTimeout(100);
  check('Ticking fills Today', (await label(p, 'today')).includes('33%, 1 of 3'), await label(p, 'today'));
  await p.click('.circle.today'); await p.waitForTimeout(80);
  check('Tapping a circle explains it', (await p.locator('.circle-detail').textContent()).includes('Priorities') && (await p.getAttribute('.circle.today', 'aria-expanded')) === 'true');
  await p.click('.circle.today');

  await go(p, '/journal/evening');
  check('Evening reflection already knows what was ticked', (await p.$$eval('.completion-toggle', (b) => b.map((x) => x.getAttribute('aria-pressed')).join())) === 'true,false,false');
  await p.click('.completion-toggle >> nth=1'); await p.click('#saveBtn'); await p.waitForTimeout(150);
  check('Ticks made in the evening show on Home', (await label(p, 'today')).includes('67%'), await label(p, 'today'));
  await p.click('.priority-check >> nth=1'); await p.waitForTimeout(80);
  check('Unticking on Home updates the saved reflection', (await read(p, 'unmet_evening'))[today].completion.join() === 'true,false,false');
  await go(p, '/journal/morning');
  await p.fill('.priority-text >> nth=2', 'Something new'); await p.click('#saveBtn'); await p.waitForTimeout(150);
  check('Editing the morning keeps ticks on unchanged priorities', (await read(p, 'unmet_morning'))[today].priorities.map((x) => x.done).join() === 'true,false,false');
  await go(p, '/calendar');
  check('Calendar overview lists the same priorities', (await p.locator('.anytime .priority-check').count()) === 3);
  await p.click('.anytime .priority-check >> nth=2'); await go(p, '/');
  check('Ticking there counts too', (await label(p, 'today')).includes('67%'));
  await ctx.close();
}

// ---- Drafts are never lost ----
{
  const { ctx, p } = await fresh('en', { unmet_profile: profile });
  await go(p, '/journal/morning'); await p.fill('.priority-text >> nth=0', 'Half written'); await go(p, '/');
  await p.fill('#planInput', 'From home'); await p.keyboard.press('Enter'); await p.waitForTimeout(80);
  await go(p, '/journal/morning');
  check('A morning draft and a priority from Home are both there', (await p.$$eval('.priority-text', (i) => i.map((x) => x.value).join('|'))) === 'Half written|From home|');
  await go(p, '/journal/evening');
  check('Evening works without finishing the morning', (await p.locator('#obstacleInput').count()) === 1);
  await ctx.close();
}

// ---- Optional extras from Home ----
{
  const { ctx, p } = await fresh('en', { unmet_profile: profile });
  await p.click('#addHabitToggle'); await p.waitForTimeout(100);
  await p.click('.habit-idea >> nth=0');
  check('A habit idea fills the name and length', (await p.inputValue('#addName')) === 'Walk for 10 minutes' && (await p.getAttribute('[data-duration="10"]', 'aria-pressed')) === 'true');
  await p.click('#cancelAddBtn'); await p.waitForTimeout(80);
  check('Cancel closes the form without saving', (await p.locator('#addForm').count()) === 0 && !(await read(p, 'unmet_habits')));
  await p.click('.day-pill[data-date="2026-10-29"]'); await p.click('#addEventChip'); await p.waitForTimeout(250);
  check('Event opens the calendar form on the chosen day', (await p.locator('#eventForm').count()) === 1 && (await p.inputValue('#eventForm input[type=date]')) === '2026-10-29');
  await ctx.close();
}

// ---- Someone who already uses Unmet ----
{
  const history = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [new Date(Date.UTC(2026, 9, 26 - i)).toISOString().slice(0, 10), true]));
  const data = {
    unmet_profile: profile,
    unmet_habits: [{ id: 'h', name: 'Read', scheduleType: 'independent', history, createdAt: '2026-10-07', duration: 20, time: '' }],
    unmet_goals: [{ id: 'g', text: 'Midterm', subtasks: [{ id: 'st0', text: 'Practice', importance: 'hi', urgency: 'hi', done: false, lastTouched: '2026-10-20T10:00:00Z' }] }],
  };
  const { ctx, p } = await fresh('en', data);
  check('No onboarding for existing people; data untouched', (await p.locator('.circle').count()) === 3 && JSON.stringify(await read(p, 'unmet_habits')) === JSON.stringify(data.unmet_habits) && JSON.stringify(await read(p, 'unmet_goals')) === JSON.stringify(data.unmet_goals));
  check('Existing history fills Consistency and Momentum', (await label(p, 'consistency')).includes('100%') && (await label(p, 'momentum')).includes('100%'));
  await p.click('.goal-step'); await p.waitForTimeout(100);
  check('Finishing a goal step on Home counts and stays visible', (await label(p, 'today')).includes('50%, 1 of 2') && (await p.getAttribute('.goal-step', 'aria-pressed')) === 'true');
  await p.click('.circle.consistency');
  check('Consistency shows seven days', (await p.locator('.circle-bars .cb-col').count()) === 7);
  await p.click('.circle.momentum');
  check('Momentum shows its trend and best streak', (await p.locator('.circle-bars .cb-col').count()) === 5 && (await p.locator('.circle-detail').textContent()).includes('20'));
  await go(p, '/help'); await p.click('#restartTourBtn'); await p.waitForTimeout(250);
  check('The tour still runs when asked for, starting at the circles', (await p.locator('.tour-tooltip').textContent()).includes('three circles'));
  for (let i = 0; i < 6; i++) { await p.click('#tourNext'); await p.waitForTimeout(60); }
  check('The tour finishes', (await p.locator('.tour-overlay').count()) === 0);
  await ctx.close();
}

// ---- Arabic ----
{
  const { ctx, p } = await fresh('ar');
  await p.fill('#nameInput', 'سارة'); await p.click('#startBtn'); await p.waitForTimeout(200);
  check('Arabic: right-to-left, Today first on the right', await p.evaluate(() => document.documentElement.dir === 'rtl' && document.querySelector('.circle.today').getBoundingClientRect().left > document.querySelector('.circle.momentum').getBoundingClientRect().left));
  check('Arabic: no English left on Home', !/[A-Za-z]{3,}/.test(await p.locator('#page-root').innerText()), (await p.locator('#page-root').innerText()).match(/[A-Za-z]{3,}/)?.[0]);
  await ctx.close();
}

check('No page errors', errors.length === 0, errors.join(' | '));
console.log(`\n${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
