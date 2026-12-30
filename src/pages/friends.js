// Friends (preview only, see lib/features.js): add someone, compare the three circles, choose what
// is shared, remove them. Runs on made-up people until accounts and sync exist.
import '../styles/friends.css';
import { ft } from '../friendsTranslations.js';
import { getLang } from '../i18n.js';
import { icon } from '../icons.js';
import { navigate, currentPath } from '../router.js';
import { consistencyRate } from '../db.js';
import { CIRCLES, sharedCircles, difference, visibleCircles, isPaused, normalizeInvite, formatInvite } from '../lib/friends.js';
import { getState, getFriend, getRequest, acceptRequest, declineRequest, removeFriend, setSharing, setSent } from '../lib/sampleFriends.js';

let flash = '';        // one-line result shown at the top of the list after an action
let confirming = false; // the "Remove …?" question is open

// To switch when the Home circles land: replace the object below with getCircles() from
// lib/circles.js, which has the same shape, so Home and Friends always show the same numbers.
function myCircles() {
  const mine = sharedCircles({ today: consistencyRate(1), consistency: consistencyRate(7), momentum: consistencyRate(30) });
  return CIRCLES.every((k) => mine[k] === null) ? getState().you : mine;
}

export function renderFriends(root) {
  const q = new URLSearchParams(currentPath().split('?')[1] || '');
  const view = q.get('view');
  const friend = getFriend(q.get('id'));
  const request = getRequest(q.get('id'));
  if (view !== 'sharing') confirming = false;

  if (view === 'add') renderAdd(root);
  else if (view === 'request' && request) renderRequest(root, request);
  else if (view === 'compare' && friend) renderCompare(root, friend);
  else if (view === 'sharing' && friend) renderSharing(root, friend);
  else renderList(root);

  root.querySelectorAll('[data-go]').forEach((el) => el.addEventListener('click', () => navigate(el.dataset.go)));
}

function page(body) {
  return `<div class="page friends"><p class="fr-sample">${ft('sample')}</p>${body}</div>`;
}

const url = (view, id) => `/friends?view=${view}${id ? `&id=${encodeURIComponent(id)}` : ''}`;
const nameOf = (p) => escapeHtml(p.name[getLang()] || p.name.en);
const backBtn = (to) => `<button class="back-row" data-go="${to}">${icon.back} ${ft('back')}</button>`;

function ago(min) {
  if (min < 1) return ft('now');
  const rel = new Intl.RelativeTimeFormat(getLang() === 'ar' ? 'ar-u-nu-latn' : 'en', { style: getLang() === 'ar' ? 'long' : 'short' });
  return min < 60 ? rel.format(-min, 'minute') : rel.format(-Math.round(min / 60), 'hour');
}

function ringHtml(key, value, who, size) {
  const label = value === null
    ? ft('ringNone', { who, circle: ft(key) })
    : ft('ringValue', { who, circle: ft(key), n: value });
  const arc = value ? `<circle class="fr-arc" cx="50" cy="50" r="44" pathLength="100" stroke-dasharray="${value} 100"/>` : '';
  return `<span class="fr-ring ${size} ${key}" role="img" aria-label="${label}">
    <svg viewBox="0 0 100 100" aria-hidden="true"><circle class="fr-track" cx="50" cy="50" r="44"/>${arc}</svg>
    <span class="fr-val" dir="ltr" aria-hidden="true">${value === null ? '–' : value + (size === 'sm' ? '' : '%')}</span>
  </span>`;
}

function renderList(root) {
  const { friends, requests, sent } = getState();
  const mine = myCircles();
  const message = flash;
  flash = '';
  root.innerHTML = page(`
    <div class="fr-head">
      <h1 class="screen-title">${ft('title')}</h1>
      <button class="btn primary sm fr-add" data-go="${url('add')}">${icon.plus} ${ft('add')}</button>
    </div>
    ${message ? `<p class="fr-flash" role="status">${message}</p>` : ''}
    ${requests.map((r) => `<button class="fr-request" data-go="${url('request', r.id)}"><span class="grow">${ft('wants', { name: nameOf(r) })}</span><strong>${ft('review')}</strong></button>`).join('')}
    <section class="fr-card" aria-labelledby="frYou">
      <h2 class="fr-h2" id="frYou">${ft('you')}</h2>
      <div class="fr-three">
        ${CIRCLES.map((k) => `<div class="fr-col">${ringHtml(k, mine[k], ft('you'), 'md')}<div class="fr-label">${ft(k)}<span>${ft(`${k}Sub`)}</span></div></div>`).join('')}
      </div>
    </section>
    ${friends.map((f) => {
      const c = visibleCircles(f);
      return `<button class="fr-card fr-row" data-go="${url('compare', f.id)}" aria-label="${ft('openFriend', { name: nameOf(f) })}">
        <span class="grow fr-who">${nameOf(f)}<span>${isPaused(f) ? ft('paused') : ago(f.ago)}</span></span>
        ${CIRCLES.map((k) => ringHtml(k, c[k], nameOf(f), 'sm')).join('')}
      </button>`;
    }).join('')}
    ${sent ? `<div class="fr-sent"><span class="grow">${ft('sentRow')}</span><button class="btn ghost sm" id="frCancel">${ft('cancel')}</button></div>` : ''}
    ${!friends.length && !sent ? `<p class="fr-empty">${ft('empty')}</p>` : ''}
  `);
  root.querySelector('#frCancel')?.addEventListener('click', () => { setSent(false); renderFriends(root); });
}

function renderAdd(root) {
  const code = formatInvite(getState().invite);
  root.innerHTML = page(`
    ${backBtn('/friends')}
    <h1 class="screen-title">${ft('addTitle')}</h1>
    <section class="fr-card col">
      <h2 class="fr-h2">${ft('sendInvite')}</h2>
      <div class="fr-code"><strong dir="ltr">${code}</strong><span>${ft('inviteNote')}</span></div>
      <button class="btn primary" id="frCopy">${icon.copy} <span>${ft('copyInvite')}</span></button>
      <p class="fr-note" id="frCopyMsg" role="status"></p>
    </section>
    <form class="fr-card col" id="frForm" novalidate>
      <label class="fr-h2" for="frCode">${ft('haveCode')}</label>
      <div class="fr-code-row">
        <input class="field" id="frCode" dir="ltr" maxlength="20" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX" aria-describedby="frCodeNote" />
        <button class="btn primary sm" type="submit">${ft('send')}</button>
      </div>
      <p class="fr-note" id="frCodeNote" aria-live="polite">${ft('codeNote')}</p>
    </form>
    <p class="fr-private">${icon.lock}<span>${ft('bothAgree')}</span></p>
  `);
  root.querySelector('#frCopy').addEventListener('click', async () => {
    let ok = true;
    try { await navigator.clipboard.writeText(code); } catch { ok = false; }
    const msg = root.querySelector('#frCopyMsg');
    if (msg) msg.textContent = ft(ok ? 'copied' : 'copyFailed');
  });
  root.querySelector('#frForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = root.querySelector('#frCode');
    if (!normalizeInvite(input.value)) {
      const note = root.querySelector('#frCodeNote');
      note.textContent = ft('codeError');
      note.classList.add('error');
      input.setAttribute('aria-invalid', 'true');
      input.focus();
      return;
    }
    setSent(true);
    flash = ft('sentFlash');
    navigate('/friends');
  });
}

const yes = (key) => `<li class="yes">${icon.check}<span>${ft(key)}</span></li>`;
const no = (key) => `<li>${icon.lock}<span>${ft(key)}</span></li>`;

function renderRequest(root, r) {
  const name = nameOf(r);
  root.innerHTML = page(`
    ${backBtn('/friends')}
    <h1 class="screen-title">${ft('wants', { name })}</h1>
    <section class="fr-card"><h2 class="fr-h2">${ft('bothSee')}</h2><ul class="fr-list">${yes('seeCircles')}${yes('seeName')}</ul></section>
    <section class="fr-card"><h2 class="fr-h2">${ft('alwaysPrivate')}</h2><ul class="fr-list">${no('privJournal')}${no('privPlans')}${no('privHabits')}</ul></section>
    <button class="btn primary" id="frAccept">${ft('accept')}</button>
    <button class="btn secondary" id="frDecline">${ft('notNow')}</button>
    <p class="fr-note center">${ft('notNowNote', { name })}</p>
  `);
  root.querySelector('#frAccept').addEventListener('click', () => { acceptRequest(r.id); flash = ft('accepted', { name }); navigate('/friends'); });
  root.querySelector('#frDecline').addEventListener('click', () => { declineRequest(r.id); navigate('/friends'); });
}

function renderCompare(root, f) {
  const name = nameOf(f);
  const mine = myCircles();
  const theirs = visibleCircles(f);
  const verdict = (k) => {
    if (isPaused(f)) return ft('paused');
    const d = difference(mine[k], theirs[k]);
    if (d === null) return ft('nothing');
    return d === 0 ? ft('even') : ft('ahead', { name: d > 0 ? ft('you') : name, n: Math.abs(d) });
  };
  root.innerHTML = page(`
    <div class="fr-head">${backBtn('/friends')}<button class="btn ghost sm fr-link" data-go="${url('sharing', f.id)}">${ft('sharing')}</button></div>
    <h1 class="screen-title">${ft('compareTitle', { name })}</h1>
    <section class="fr-card fr-compare">
      <div class="fr-pair fr-names"><span>${ft('you')}</span><span></span><span>${name}</span></div>
      ${CIRCLES.map((k) => `<div class="fr-pair">${ringHtml(k, mine[k], ft('you'), 'lg')}
        <div class="fr-label">${ft(k)}<span>${ft(`${k}Sub`)}</span><strong class="${k}">${verdict(k)}</strong></div>
        ${ringHtml(k, theirs[k], name, 'lg')}</div>`).join('')}
    </section>
    <p class="fr-note">${ft('fair')}</p>
  `);
}

function switchHtml(id, on, title, sub) {
  return `<button type="button" class="fr-switch" role="switch" id="${id}" aria-checked="${on}" aria-labelledby="${id}T" aria-describedby="${id}S">
    <span class="grow"><span class="fr-switch-t" id="${id}T">${ft(title)}</span><span class="fr-note" id="${id}S">${ft(sub)}</span></span>
    <span class="fr-track-sw" aria-hidden="true"></span></button>`;
}

function renderSharing(root, f) {
  const name = nameOf(f);
  root.innerHTML = page(`
    ${backBtn(url('compare', f.id))}
    <div><h1 class="screen-title">${ft('sharing')}</h1><p class="fr-note">${ft('sharingIntro', { name })}</p></div>
    <section class="fr-card fr-switches">
      ${switchHtml('frCircles', f.sharing.circles, 'shareCircles', 'shareCirclesSub')}
      ${switchHtml('frHabits', f.sharing.habitNames, 'shareHabits', 'shareHabitsSub')}
    </section>
    <section class="fr-card"><ul class="fr-list">${no('neverJournal')}${no('neverPlans')}</ul></section>
    ${confirming ? `<section class="fr-confirm" aria-labelledby="frRemoveQ">
      <h2 class="fr-h2" id="frRemoveQ" tabindex="-1">${ft('removeQ', { name })}</h2>
      <p>${ft('removeBody', { name })}</p>
      <div class="fr-two"><button class="btn secondary" id="frKeep">${ft('keep')}</button><button class="btn fr-danger" id="frRemoveYes">${ft('removeYes')}</button></div>
    </section>` : `<button class="btn secondary fr-remove" id="frRemove">${ft('remove')}</button>`}
  `);
  const again = (focus) => { renderFriends(root); root.querySelector(focus)?.focus(); };
  root.querySelector('#frCircles').addEventListener('click', () => { setSharing(f.id, 'circles', !f.sharing.circles); again('#frCircles'); });
  root.querySelector('#frHabits').addEventListener('click', () => { setSharing(f.id, 'habitNames', !f.sharing.habitNames); again('#frHabits'); });
  root.querySelector('#frRemove')?.addEventListener('click', () => { confirming = true; again('#frRemoveQ'); });
  root.querySelector('#frKeep')?.addEventListener('click', () => { confirming = false; again('#frRemove'); });
  root.querySelector('#frRemoveYes')?.addEventListener('click', () => { removeFriend(f.id); flash = ft('removed', { name }); navigate('/friends'); });
}

function escapeHtml(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
