import { t, getLang, setLang } from '../i18n.js';
import { getTheme, setTheme } from '../theme.js';
import { getProfile, saveProfile } from '../db.js';
import { icon } from '../icons.js';
import { escapeHtml } from '../lib/dayRows.js';

// One screen: a name, then straight to Home and its three circles. Everything else (goals, a weekly
// routine, habits) is optional and added later from where it's used.
let firstName = '';

export function renderOnboarding(onComplete) {
  firstName = getProfile()?.firstName || '';
  render(document.getElementById('app'), onComplete);
}

function render(app, onComplete) {
  app.innerHTML = `
    <div class="onboard-wrap">
      ${topControls()}
      <div class="onboard-main">
        <div class="onboard-rings" aria-hidden="true">
          ${['today', 'consistency', 'momentum'].map((k) => `<svg class="${k}" viewBox="0 0 100 100"><circle class="ring-track" cx="50" cy="50" r="42" /><circle class="ring-fill" cx="50" cy="50" r="42" /></svg>`).join('')}
        </div>
        <h1 class="onboard-title font-head">${t('onboardWelcomeTitle')}</h1>
        <p class="onboard-body">${t('onboardWelcomeBody')}</p>
        <form id="nameForm" class="onboard-form" novalidate>
          <label for="nameInput">${t('namePrompt')}</label>
          <input class="field" id="nameInput" placeholder="${escapeHtml(t('namePlaceholder'))}" value="${escapeHtml(firstName)}" maxlength="100" autocomplete="given-name" enterkeyhint="go" />
          <div class="form-error" id="nameError" role="alert" hidden>${t('nameMissing')}</div>
          <button class="btn primary" id="startBtn" type="submit">${t('onboardStart')}</button>
        </form>
      </div>
      <details class="onboard-privacy">
        <summary>${icon.lock}<span>${t('onboardPrivacyShort')}</span></summary>
        <p>${t('onboardHowBody')}</p>
      </details>
    </div>
  `;
  wireTopControls(app, () => render(app, onComplete));
  const input = app.querySelector('#nameInput');
  input.addEventListener('input', () => { firstName = input.value; app.querySelector('#nameError').hidden = true; });
  app.querySelector('#nameForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = input.value.trim();
    if (!name) {
      app.querySelector('#nameError').hidden = false;
      input.focus();
      return;
    }
    const before = getProfile();
    saveProfile({ ...before, firstName: name, goalTracks: before?.goalTracks || [], onboarded: true });
    onComplete();
    window.scrollTo(0, 0);
  });
}

export function topControls() {
  const lang = getLang();
  const theme = getTheme();
  return `
    <div class="row between">
      <div class="toggle-pill" id="themeToggle">
        <button data-val="light" class="${theme === 'light' ? 'active' : ''}" aria-label="${t('modeLight')}" aria-pressed="${theme === 'light'}">${icon.sun}</button>
        <button data-val="dark" class="${theme === 'dark' ? 'active' : ''}" aria-label="${t('modeDark')}" aria-pressed="${theme === 'dark'}">${icon.moon}</button>
      </div>
      <div class="toggle-pill" id="langToggle">
        <button data-val="en" class="${lang === 'en' ? 'active' : ''}" aria-label="${t('english')}" aria-pressed="${lang === 'en'}">EN</button>
        <button data-val="ar" class="${lang === 'ar' ? 'active' : ''}" aria-label="${t('arabic')}" aria-pressed="${lang === 'ar'}">AR</button>
      </div>
    </div>
  `;
}

export function wireTopControls(container, rerender) {
  container.querySelector('#themeToggle').addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    setTheme(btn.dataset.val);
    rerender();
  });
  container.querySelector('#langToggle').addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    setLang(btn.dataset.val);
    rerender();
  });
}
