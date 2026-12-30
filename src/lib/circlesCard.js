// The three circles at the top of Home. Tapping one explains it and shows the days behind it.
import { t, getLang } from '../i18n.js';
import { getHabits, longestHabitStreak, dayOfWeek, todayStr } from '../db.js';
import { getCircles, dailyResults, dayBreakdown } from './circles.js';
import { dateForDisplay } from './dates.js';
import { escapeHtml } from './dayRows.js';

const KINDS = ['today', 'consistency', 'momentum'];
const R = 42;
const LENGTH = 2 * Math.PI * R;

let openKind = null;
let shown = {}; // last drawn fill per circle, so a change animates from where it was

const pct = (rate) => Math.round(rate * 100);
const plural = (key, n) => t(n === 1 ? `${key}One` : key, { n });

function caption(kind, c) {
  if (c.rate === null) return kind === 'today' ? t('circleTodayEmpty') : plural('circleDaysToGo', c.daysNeeded - c.daysTracked);
  if (kind === 'today') return t('circleDoneOf', { done: c.done, total: c.total });
  return t(kind === 'consistency' ? 'circleLast7' : 'circleLast30');
}

function circleHtml(kind, c) {
  const label = t(`circle_${kind}`);
  const known = c.rate !== null;
  const from = shown[kind] ?? 0;
  const to = known ? c.rate : 0;
  const offset = (f) => (LENGTH * (1 - f)).toFixed(2);
  return `
    <button type="button" class="circle ${kind} ${known ? '' : 'waiting'}" data-circle="${kind}" aria-expanded="${openKind === kind}" aria-controls="circleDetail"
      aria-label="${escapeHtml(`${label}: ${known ? `${pct(c.rate)}%, ` : ''}${caption(kind, c)}`)}">
      <span class="circle-ring">
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <circle class="ring-track" cx="50" cy="50" r="${R}" />
          <circle class="ring-fill" cx="50" cy="50" r="${R}" stroke-dasharray="${LENGTH.toFixed(2)}" stroke-dashoffset="${offset(from)}" data-to="${offset(to)}" ${to > 0 || from > 0 ? '' : 'style="opacity:0"'} />
        </svg>
        <span class="circle-value" dir="ltr">${known ? `${pct(c.rate)}<small>%</small>` : '–'}</span>
      </span>
      <span class="circle-label">${label}</span>
      <span class="circle-sub">${caption(kind, c)}</span>
    </button>
  `;
}

function bars(items) {
  return `<div class="circle-bars">${items.map((b) => `
    <div class="cb-col ${b.now ? 'now' : ''}" title="${escapeHtml(b.title)}">
      <div class="cb-track">${b.rate === null ? '<div class="cb-none"></div>' : `<div class="cb-fill" style="height:${Math.max(4, pct(b.rate))}%"></div>`}</div>
      <div class="cb-label">${b.label}</div>
    </div>`).join('')}</div>`;
}

const locale = () => (getLang() === 'ar' ? 'ar' : 'en-US');
const shortDate = (d) => dateForDisplay(d).toLocaleDateString(locale(), { month: 'short', day: 'numeric' });
const resultText = (d) => (d.total ? t('circleDoneOf', { done: d.done, total: d.total }) : t('nothingScheduled'));

function detailHtml(kind, c) {
  let body = '';
  if (kind === 'today') {
    const b = dayBreakdown(todayStr());
    const lines = [['circlePartPriorities', b.priorities], ['circlePartHabits', b.habits], ['circlePartSteps', b.steps]]
      .filter(([, p]) => p.done + p.open > 0)
      .map(([key, p]) => `<li><span>${t(key)}</span><strong>${t('circleDoneOf', { done: p.done, total: p.done + p.open })}</strong></li>`);
    if (lines.length) body = `<ul class="circle-parts">${lines.join('')}</ul>`;
  } else if (c.daysTracked) {
    if (kind === 'consistency') {
      const letters = getLang() === 'ar' ? ['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س'] : ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
      body = bars(dailyResults(7).map((d) => ({ rate: d.rate, label: letters[dayOfWeek(d.date)], now: d.date === todayStr(), title: `${shortDate(d.date)}: ${resultText(d)}` })));
    } else {
      const days = dailyResults(30);
      body = bars([0, 1, 2, 3, 4].map((i) => {
        const part = days.slice(i * 6, i * 6 + 6);
        const done = part.reduce((n, d) => n + d.done, 0);
        const total = part.reduce((n, d) => n + d.total, 0);
        return { rate: total ? done / total : null, label: shortDate(part[0].date), now: i === 4, title: `${shortDate(part[0].date)} – ${shortDate(part[5].date)}: ${resultText({ done, total })}` };
      }));
      const longest = Math.max(0, ...getHabits().map(longestHabitStreak));
      if (longest >= 2) body += `<p class="circle-note">${t('bestStreakLabel')}: <strong>${longest}</strong></p>`;
    }
  }
  return `
    <div class="circle-detail ${kind}">
      <p>${t(`circleExplain_${kind}`)}</p>
      ${body}
      ${kind !== 'today' && c.rate !== null ? `<p class="circle-note">${t('circleCounted', { done: c.done, total: c.total })}</p>` : ''}
    </div>
  `;
}

export function circlesHtml() {
  const circles = getCircles();
  const brandNew = KINDS.every((k) => circles[k].total === 0);
  return `
    <section class="circles-card" aria-label="${escapeHtml(t('circlesHeading'))}">
      <div class="circles">${KINDS.map((k) => circleHtml(k, circles[k])).join('')}</div>
      <div id="circleDetail">${openKind ? detailHtml(openKind, circles[openKind]) : ''}</div>
      ${brandNew && !openKind ? `<p class="circles-hint">${t('circlesHintNew')}</p>` : ''}
    </section>
  `;
}

export function wireCircles(root, rerender) {
  root.querySelectorAll('.circle').forEach((b) => b.addEventListener('click', () => {
    openKind = openKind === b.dataset.circle ? null : b.dataset.circle;
    rerender();
    root.querySelector(`.circle[data-circle="${b.dataset.circle}"]`)?.focus({ preventScroll: true });
  }));
  const circles = getCircles();
  shown = Object.fromEntries(KINDS.map((k) => [k, circles[k].rate ?? 0]));
  // Two frames, so the starting fill is painted before it moves.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    root.querySelectorAll('.ring-fill').forEach((el) => { el.style.strokeDashoffset = el.dataset.to; });
  }));
}
