// Login in the app build, against a simulated Supabase (nothing leaves this computer). Usage:
//   VITE_SUPABASE_URL=https://demo.supabase.co VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_demo npx vite build --mode ios --outDir /tmp/dl
//   npx vite preview --outDir /tmp/dl --port 8092   then   node tests/ios/login-e2e.mjs
import { createRequire } from 'module'; const require = createRequire('/opt/node-tools/node_modules/dummy.js');
const { chromium, devices } = require('playwright');
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
let fail = 0; const check = (n, ok) => { console.log(ok ? 'PASS' : 'FAIL', n); if (!ok) fail++; };
await Promise.all(['en', 'ar'].map(async (lang) => {
  const c = await b.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined, locale: lang === 'ar' ? 'ar-SA' : 'en-US' });
  const p = await c.newPage(); p.on('pageerror', e => check('page error ' + e.message, false));
  const calls = []; let rpcOk = false;
  const user = { id: '00000000-0000-4000-8000-000000000001', email: 'sara@example.test', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
  const jwt = [{ alg: 'HS256' }, { sub: user.id, exp: 4102444800 }, 'x'].map(x => Buffer.from(JSON.stringify(x)).toString('base64url')).join('.');
  await p.route('https://demo.supabase.co/**', (r) => {
    const u = new URL(r.request().url()).pathname; const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 200, headers: h });
    calls.push(u);
    if (u.endsWith('/otp')) return r.fulfill({ json: {}, headers: h });
    if (u.endsWith('/verify')) return r.request().postDataJSON().token === '123456' ? r.fulfill({ json: { access_token: jwt, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, user }, headers: h }) : r.fulfill({ status: 403, json: { code: 'otp_expired', msg: 'bad' }, headers: h });
    if (u.endsWith('delete_my_account')) return rpcOk ? r.fulfill({ status: 204, headers: h }) : r.fulfill({ status: 500, json: { message: 'x' }, headers: h });
    return r.fulfill({ status: 204, headers: h });
  });
  const T = (n) => `[${lang}] ${n}`; let dialogs = []; p.on('dialog', d => { dialogs.push(d.message()); d.accept(); });
  await p.goto('http://localhost:8092/');
  await p.click('#authCreate'); await p.fill('#authEmail', 'sara@example.test');
  if (lang === 'ar') check(T('Arabic iPhone starts in Arabic'), await p.evaluate(() => document.documentElement.dir) === 'rtl');
  await p.click('#authEmailForm button'); await p.waitForSelector('.auth-error');
  check(T('no code is sent before the consent box is ticked'), !calls.length);
  await p.check('#authConsent'); await p.screenshot({ path: `/tmp/login-${lang}.png` });
  await p.click('#authEmailForm button'); await p.waitForSelector('#authCode');
  await p.fill('#authCode', '000000'); await p.waitForSelector('.auth-error'); check(T('wrong code is refused'), true);
  await p.fill('#authCode', '123456'); await p.waitForSelector('#nameInput'); check(T('right code signs in'), true);
  await p.fill('#nameInput', 'Sara'); await p.click('#startBtn'); await p.waitForSelector('.circles');
  await p.evaluate(() => location.hash = '#/account'); await p.waitForSelector('#signOutBtn'); check(T('signed-in account page goes to Settings'), true);
  await p.screenshot({ path: `/tmp/account-${lang}.png` });
  await p.click('#deleteAccountBtn'); await p.waitForSelector('[role=status]');
  check(T('failed deletion keeps the person signed in'), await p.locator('#signOutBtn').count() === 1);
  await p.click('#signOutBtn'); await p.waitForSelector('#soSignIn'); await p.screenshot({ path: `/tmp/out-${lang}.png` });
  await p.reload(); await p.waitForSelector('#soSignIn'); check(T('still signed out after reopening'), await p.evaluate(() => localStorage.getItem('unmet_auth')) === null);
  await p.click('#soSignIn'); await p.fill('#authEmail', 'sara@example.test'); await p.check('#authConsent'); await p.click('#authEmailForm button');
  await p.fill('#authCode', '123456'); await p.waitForSelector('.circles');
  await p.evaluate(() => location.hash = '#/settings'); rpcOk = true;
  await p.click('#deleteAccountBtn'); await p.waitForSelector('#accountSignInBtn');
  check(T('account deleted, habits kept on the phone'), await p.evaluate(() => !!localStorage.getItem('unmet_profile') && !localStorage.getItem('unmet_auth')));
}));
await b.close(); process.exit(fail ? 1 : 0);
