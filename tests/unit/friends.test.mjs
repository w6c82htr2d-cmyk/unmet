import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { installLocalStorage } from '../helpers.mjs';
import { sharedCircles, difference, visibleCircles, isPaused, normalizeInvite, formatInvite } from '../../src/lib/friends.js';

let friendsStrings;
before(async () => {
  installLocalStorage();
  globalThis.document = { documentElement: {} };
  ({ friendsStrings } = await import('../../src/friendsTranslations.js'));
});

test('only three percentages can be shared, whatever else is passed in', () => {
  const out = sharedCircles({
    today: { done: 3, total: 5, rate: 0.6, habits: ['Gym'] },
    consistency: { rate: 0.794 },
    momentum: { rate: null },
    journal: 'private text',
  });
  assert.deepEqual(out, { today: 60, consistency: 79, momentum: null });
});

test('no history is never shown as 0, and rates stay within 0 to 100', () => {
  assert.deepEqual(sharedCircles(undefined), { today: null, consistency: null, momentum: null });
  assert.deepEqual(sharedCircles({ today: { rate: 0 }, consistency: { rate: 1.4 }, momentum: { rate: NaN } }), { today: 0, consistency: 100, momentum: null });
});

test('difference needs both sides', () => {
  assert.equal(difference(60, 75), -15);
  assert.equal(difference(0, 0), 0);
  assert.equal(difference(60, null), null);
  assert.equal(difference(null, 60), null);
});

test('pausing by either person hides the circles', () => {
  const circles = { today: 75, consistency: 82, momentum: 64 };
  const none = { today: null, consistency: null, momentum: null };
  assert.deepEqual(visibleCircles({ circles, sharing: { circles: true } }), circles);
  assert.deepEqual(visibleCircles({ circles, sharing: { circles: false } }), none);
  assert.deepEqual(visibleCircles({ circles, sharing: { circles: true }, pausedByThem: true }), none);
  assert.equal(isPaused({ sharing: { circles: true }, pausedByThem: true }), true);
});

test('invite codes accept any case and spacing, and must be complete', () => {
  assert.equal(normalizeInvite(' k7qx-4mrp '), 'K7QX4MRP');
  assert.equal(formatInvite('K7QX4MRP'), 'K7QX-4MRP');
  for (const bad of ['', 'K7QX', 'K7QX-4MRP-9', null]) assert.equal(normalizeInvite(bad), '');
});

test('every string exists in both languages with the same placeholders', () => {
  const { en, ar } = friendsStrings;
  assert.deepEqual(Object.keys(ar).sort(), Object.keys(en).sort());
  const vars = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
  for (const k of Object.keys(en)) if (k !== 'removeBody') assert.equal(vars(ar[k]), vars(en[k]), k);
});
