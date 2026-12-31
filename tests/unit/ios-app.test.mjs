import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { appTranslations } from '../../src/native/appTranslations.js';

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
// The native modules import Capacitor plugins that need a web view, so the pure functions are read out.
const pure = (file, name, deps = '') => {
  const src = read(file);
  const start = src.indexOf(`export function ${name}`);
  return new Function(`${deps}; return ${src.slice(start, src.indexOf('\n}', start) + 2).replace('export ', '')}`)();
};

test('app text: English and Arabic have the same keys and placeholders', () => {
  const { en, ar } = appTranslations;
  assert.deepEqual(Object.keys(en).sort(), Object.keys(ar).sort());
  const slots = (s) => (s.match(/\{\w+\}/g) || []).sort();
  for (const k of Object.keys(en)) assert.deepEqual(slots(en[k]), slots(ar[k]), k);
  assert.ok(!/browser|sync code|متصفح|رمز المزامنة/i.test(JSON.stringify(appTranslations)));
});

test('subscription state: active, cancelled, expired, refunded', () => {
  const currentPlan = pure('src/native/purchases.js', 'currentPlan', "const planOf = (id) => ({ unmet_plus_monthly: 'monthly', unmet_plus_yearly: 'yearly' }[id] || null)");
  const now = Date.parse('2027-01-10T00:00:00Z');
  const p = (o) => ({ productIdentifier: 'unmet_plus_monthly', expirationDate: '2027-02-01T00:00:00Z', willCancel: false, ...o });
  assert.deepEqual(currentPlan([p()], now), { plan: 'monthly', until: '2027-02-01T00:00:00Z', renews: true });
  assert.equal(currentPlan([p({ willCancel: true })], now).renews, false);
  assert.equal(currentPlan([p({ expirationDate: '2027-01-01T00:00:00Z' })], now), null);
  assert.equal(currentPlan([p({ revocationDate: '2027-01-05T00:00:00Z' })], now), null);
  assert.equal(currentPlan([p({ productIdentifier: 'something_else' })], now), null);
  assert.equal(currentPlan([p(), p({ productIdentifier: 'unmet_plus_yearly', expirationDate: '2028-01-01T00:00:00Z' })], now).plan, 'yearly');
});

test('product ids and prices in the StoreKit test file match the app', () => {
  const file = JSON.parse(read('ios/App/UnmetPlus.storekit'));
  const subs = file.subscriptionGroups.flatMap((g) => g.subscriptions);
  assert.deepEqual(Object.fromEntries(subs.map((s) => [s.productID, s.displayPrice])), { unmet_plus_monthly: '21.99', unmet_plus_yearly: '149.99' });
  for (const s of subs) assert.ok(read('src/native/purchases.js').includes(s.productID));
});

test('reminders are planned ahead: future only, not done, not muted, at most 60', async () => {
  const { addDays } = await import('../../src/lib/dates.js');
  const src = read('src/native/reminders.js');
  const start = src.indexOf('export function upcoming');
  const upcoming = new Function('addDays', `const DAYS_AHEAD = 14, MAX_PENDING = 60; return ${src.slice(start, src.indexOf('\n}', start) + 2).replace('export ', '')}`)(addDays);
  const now = new Date(2027, 0, 10, 12, 0);
  const habit = { name: 'Walk', resolvedTime: '11:00', history: { '2027-01-11': true } };
  const list = upcoming(() => [habit, { name: 'Muted', resolvedTime: '18:00', remind: false }, { name: 'No time' }], '2027-01-10', now, 5);
  assert.equal(list.length, 12); // today's time has passed, tomorrow is already done
  assert.equal(list[0].at.getTime(), new Date(2027, 0, 12, 10, 55).getTime());
  assert.equal(upcoming(() => Array(9).fill({ name: 'x', resolvedTime: '20:00' }), '2027-01-10', now, 0).length, 60);
});
