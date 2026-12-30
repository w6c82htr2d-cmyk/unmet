// The three circles: honest numbers for new people, no surprises for existing data.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { installLocalStorage, freezeTime, restoreTime } from '../helpers.mjs';

installLocalStorage();
const db = await import('../../src/db.js');
const { getCircles, dayScore, dailyResults } = await import('../../src/lib/circles.js');

const put = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const day = (n) => db.todayStr(n);
const hist = (...offsets) => Object.fromEntries(offsets.map((o) => [day(o), true]));
const habit = (over) => ({ id: 'h', name: 'Read', scheduleType: 'independent', createdAt: day(-60), history: {}, ...over });

beforeEach(() => { localStorage.clear(); freezeTime('2026-10-24T22:30:00Z'); });
afterEach(restoreTime);

test('a new person has no score at all, not zeros', () => {
  const c = getCircles();
  for (const k of ['today', 'consistency', 'momentum']) { assert.equal(c[k].rate, null); assert.equal(c[k].total, 0); }
  assert.deepEqual([c.consistency.daysNeeded, c.momentum.daysNeeded], [3, 7]);
});

test('priorities alone fill Today, with no habits', () => {
  assert.equal(db.addPriority(day(0), '  Finish report '), 0);
  assert.equal(db.addPriority(day(0), 'Call mum'), 1);
  assert.equal(getCircles().today.rate, 0);
  db.setPriorityDone(day(0), 0, true);
  assert.equal(getCircles().today.rate, 0.5);
  assert.equal(getCircles().consistency.rate, null); // one day isn't a pattern
});

test('three priorities at most, blanks ignored', () => {
  assert.equal(db.addPriority(day(0), '   '), -1);
  ['a', 'b', 'c'].forEach((x, i) => assert.equal(db.addPriority(day(0), x), i));
  assert.equal(db.addPriority(day(0), 'd'), -1);
});

test('days before a habit existed are not misses; open items today are not counted yet', () => {
  put('unmet_habits', [habit({ createdAt: day(-2), history: hist(-2, -1) })]);
  const { consistency, today } = getCircles();
  assert.deepEqual([consistency.done, consistency.total, consistency.daysTracked], [2, 2, 2]);
  assert.equal(consistency.rate, null);
  assert.equal(today.rate, 0);
  db.toggleHabitForDate('h', day(0));
  assert.equal(getCircles().consistency.rate, 1);
});

test('missed days lower Consistency more than Momentum', () => {
  put('unmet_habits', [habit({ history: hist(...Array.from({ length: 26 }, (_, i) => -29 + i)) })]); // stopped 3 days ago
  const { consistency, momentum } = getCircles();
  assert.deepEqual([consistency.done, consistency.total], [3, 6]);
  assert.deepEqual([momentum.done, momentum.total], [26, 29]);
});

test('older entries: evening marks count, never-marked priorities are left out', () => {
  const p = (text) => ({ text, importance: 'medium', minutes: '' });
  put('unmet_morning', { [day(-1)]: { date: day(-1), priorities: [p('x'), p('y'), p('')] }, [day(-2)]: { date: day(-2), priorities: [p('z'), p(''), p('')] } });
  put('unmet_evening', { [day(-1)]: { date: day(-1), completion: [true, false, false], mood: 3 } });
  assert.deepEqual(dayScore(day(-1)), { done: 1, open: 0, missed: 1 });
  assert.deepEqual(dayScore(day(-2)), { done: 0, open: 0, missed: 0 });
});

test('ticking a priority keeps a saved evening reflection in step', () => {
  db.addPriority(day(0), 'x');
  db.saveEveningEntry(day(0), { completion: [false, false, false], obstacle: 'tired', mood: 2 });
  db.setPriorityDone(day(0), 0, true);
  assert.equal(db.getEveningEntry(day(0)).completion[0], true);
  assert.equal(db.getEveningEntry(day(0)).obstacle, 'tired');
});

test('a goal step counts on the local day it was finished, and undoing removes it', () => {
  put('unmet_goals', [{ id: 'g', text: 'G', subtasks: [{ id: 's', text: 'S', importance: 'hi', urgency: 'hi', done: false }] }]);
  db.toggleSubtask('g', 's');
  assert.equal(dayScore(day(0)).done, 1);
  db.updateSubtask('g', 's', { convertedTo: 'habit' }); // later edits don't move the day
  assert.equal(dayScore(day(0)).done, 1);
  db.toggleSubtask('g', 's');
  assert.equal(dayScore(day(0)).done, 0);
});

test('results cover consecutive local days ending today', () => {
  const r = dailyResults(30);
  assert.equal(r.length, 30);
  assert.equal(r[29].date, day(0));
  assert.equal(r[0].date, day(-29));
});
