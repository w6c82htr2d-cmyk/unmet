// The three circles on Home. Everything that shows or shares them (Home, friends) uses these numbers.
//   Today        what's done out of what was planned for today
//   Consistency  the last 7 days
//   Momentum     the last 30 days
// What counts: scheduled habits, the day's written priorities, and goal steps on the day they were
// finished. Calendar events don't count, because nobody ticks off a class.
// Rules that keep the numbers honest:
//  - a habit never counts as missed on days before it was created,
//  - whatever is still open today doesn't pull Consistency or Momentum down,
//  - a past priority nobody ever marked is unknown, so it is left out instead of guessed,
//  - with too little history the rate is null, and the screen says how many days are left.
import { getHabits, habitOccursOnDate, getGoals, getMorningEntry, priorityDone, todayStr } from '../db.js';
import { addDays, localDateStr } from './dates.js';

export const DAYS_NEEDED = { consistency: 3, momentum: 7 };

const emptyScore = () => ({ done: 0, open: 0, missed: 0 });

// Local date a goal step was finished, or null. Steps ticked before doneAt existed use lastTouched.
export function stepDoneDate(step) {
  if (!step?.done) return null;
  const at = new Date(step.doneAt || step.lastTouched);
  return Number.isNaN(at.getTime()) ? null : localDateStr(at);
}

// { habits, priorities, steps }, each { done, open, missed } for one day.
export function dayBreakdown(date, habits = getHabits(), goals = getGoals()) {
  const today = todayStr();
  const out = { habits: emptyScore(), priorities: emptyScore(), steps: emptyScore() };
  const unfinished = date < today ? 'missed' : 'open';
  habits.forEach((h) => {
    if (h.history?.[date]) { if (habitOccursOnDate(h, date)) out.habits.done += 1; return; }
    if (h.createdAt && date < h.createdAt) return;
    if (habitOccursOnDate(h, date)) out.habits[unfinished] += 1;
  });
  (getMorningEntry(date)?.priorities || []).forEach((p, i) => {
    if (!p?.text?.trim()) return;
    const done = priorityDone(date, i);
    if (done) out.priorities.done += 1;
    else if (done === false || date >= today) out.priorities[unfinished] += 1;
  });
  goals.forEach((g) => (g.subtasks || []).forEach((s) => { if (stepDoneDate(s) === date) out.steps.done += 1; }));
  return out;
}

export function dayScore(date, habits, goals) {
  const parts = Object.values(dayBreakdown(date, habits, goals));
  return parts.reduce((sum, p) => ({ done: sum.done + p.done, open: sum.open + p.open, missed: sum.missed + p.missed }), emptyScore());
}

// Settled results (done or missed) per day, oldest first, ending today.
export function dailyResults(days) {
  const habits = getHabits();
  const goals = getGoals();
  const today = todayStr();
  return Array.from({ length: days }, (_, i) => {
    const date = addDays(today, i - days + 1);
    const { done, missed } = dayScore(date, habits, goals);
    const total = done + missed;
    return { date, done, total, rate: total ? done / total : null };
  });
}

function windowCircle(results, daysNeeded) {
  const done = results.reduce((n, d) => n + d.done, 0);
  const total = results.reduce((n, d) => n + d.total, 0);
  const daysTracked = results.filter((d) => d.total > 0).length;
  return { done, total, daysTracked, daysNeeded, rate: daysTracked >= daysNeeded ? done / total : null };
}

// rate is 0–1, or null when there isn't enough to show an honest number yet.
export function getCircles() {
  const { done, open } = dayScore(todayStr());
  const total = done + open;
  const month = dailyResults(30);
  return {
    today: { done, total, daysTracked: total ? 1 : 0, daysNeeded: 1, rate: total ? done / total : null },
    consistency: windowCircle(month.slice(-7), DAYS_NEEDED.consistency),
    momentum: windowCircle(month, DAYS_NEEDED.momentum),
  };
}
