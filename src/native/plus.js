// The Unmet+ screen: plans, Apple's purchase, restore, manage.
import { t, getLang } from '../i18n.js';
import { icon } from '../icons.js';
import { navigate, currentPath } from '../router.js';
import { escapeHtml } from '../lib/dayRows.js';
import { loadPlans, buy, restore, manage, getEntitlement, onEntitlementChange } from './purchases.js';
import { APP_BETA, APP_TRIAL, PRIVACY_URL, TERMS_URL } from './config.js';

let plans = null; // null = loading, {} = unavailable
let chosen = 'yearly';
let busy = false;
let message = '';
let root = null;

const onScreen = () => root && currentPath().split('?')[0] === '/plus';
const draw = () => { if (onScreen()) render(); };
onEntitlementChange(draw);

function load() {
  plans = null;
  draw();
  loadPlans().catch(() => ({})).then((p) => {
    plans = p;
    if (!p[chosen]) chosen = Object.keys(p)[0] || 'yearly';
    draw();
  });
}

const day = (iso) => new Date(iso).toLocaleDateString(getLang() === 'ar' ? 'ar-SA-u-ca-gregory' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

export function savings(p) {
  if (!p?.monthly?.price || !p?.yearly?.price) return 0;
  return Math.floor((1 - p.yearly.price / (p.monthly.price * 12)) * 100);
}

function planHtml(kind) {
  const p = plans[kind];
  if (!p) return '';
  const off = kind === 'yearly' ? savings(plans) : 0;
  return `
    <button type="button" class="plus-plan ${chosen === kind ? 'on' : ''}" role="radio" aria-checked="${chosen === kind}" data-plan="${kind}" ${busy ? 'disabled' : ''}>
      <span class="plus-plan-name">${t(kind === 'yearly' ? 'plusYearly' : 'plusMonthly')}${off > 0 ? ` <span class="chip solid">${t('plusSave', { n: off })}</span>` : ''}</span>
      <span class="plus-plan-price">${t(kind === 'yearly' ? 'plusPerYear' : 'plusPerMonth', { price: `<bdi>${escapeHtml(p.label)}</bdi>` })}</span>
    </button>`;
}

function plansHtml() {
  if (plans === null) return `<p class="form-note center-text" role="status">${t('plusLoading')}</p>`;
  if (!Object.keys(plans).length) {
    return `<div class="card col"><p class="form-note" role="alert">${t('plusUnavailable')}</p><button class="btn secondary" id="plusRetry">${t('plusRetry')}</button></div>`;
  }
  return `
    <div class="plus-plans" role="radiogroup" aria-label="${t('plusTitle')}">${planHtml('yearly')}${planHtml('monthly')}</div>
    <button class="btn primary" id="plusBuy" ${busy ? 'disabled' : ''}>${t(busy ? 'plusWorking' : 'plusSubscribe')}</button>`;
}

function activeHtml(e) {
  const text = e.until ? t(e.renews ? 'plusActiveRenews' : 'plusActiveEnds', { plan: t(e.plan === 'yearly' ? 'plusYearly' : 'plusMonthly'), date: day(e.until) }) : '';
  return `
    <div class="card col plus-active">
      <strong>${t('plusActiveTitle')}</strong>
      <span class="form-note">${text}</span>
      <button class="btn secondary" id="plusManage">${t('plusManage')}</button>
    </div>`;
}

function render() {
  const active = getEntitlement();
  root.innerHTML = `
    <div class="page plus-page">
      <button class="back-row" id="backBtn">${icon.back} ${t('back')}</button>
      <div class="plus-hero">
        <div class="label-sm">${t('plusTitle')}</div>
        <h2 class="screen-title">${t('plusHeadline')}</h2>
        <p>${t('plusSub')}</p>
      </div>
      <ul class="plus-list">${['plusF1', 'plusF2', 'plusF3', 'plusF4'].map((k) => `<li>${t(k)}</li>`).join('')}</ul>
      ${APP_BETA ? `<p class="form-note plus-beta">${t(APP_TRIAL ? 'plusTrial' : 'plusBeta')}</p>` : ''}
      ${message ? `<p class="auth-notice" role="status" id="plusMessage">${t(message)}</p>` : ''}
      ${active ? activeHtml(active) : plansHtml()}
      <button class="btn ghost" id="plusRestore" ${busy ? 'disabled' : ''}>${t('plusRestore')}</button>
      <p class="auth-fine">${t('plusRenewal')}</p>
      <p class="auth-fine plus-links"><a href="${TERMS_URL}" target="_blank" rel="noopener">${t('plusTerms')}</a>${PRIVACY_URL ? ` <a href="${PRIVACY_URL}" target="_blank" rel="noopener">${t('plusPrivacy')}</a>` : ''}</p>
    </div>`;
  const on = (id, fn) => root.querySelector(id)?.addEventListener('click', fn);
  const run = async (task) => {
    if (busy) return;
    busy = true; message = ''; draw();
    try { message = (await task()) || ''; } catch { message = 'plusFailed'; }
    busy = false; draw();
  };
  on('#backBtn', () => navigate('/settings'));
  on('#plusRetry', load);
  root.querySelectorAll('[data-plan]').forEach((b) => b.addEventListener('click', () => { chosen = b.dataset.plan; draw(); }));
  on('#plusBuy', () => run(async () => ({ active: 'plusThanks', pending: 'plusPending', cancelled: '' }[await buy(chosen)])));
  on('#plusRestore', () => run(async () => {
    try { return (await restore()) ? 'plusRestored' : 'plusNothing'; } catch { return 'plusNothing'; }
  }));
  on('#plusManage', () => manage().catch(() => {}));
}

export function renderPlus(el) {
  root = el;
  message = '';
  if (!plans || !Object.keys(plans).length) load();
  render();
}
