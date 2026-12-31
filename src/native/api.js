// Unmet's server from the app. The request goes through iOS rather than the web view, because the
// app's pages aren't on getunmet.com. Text is only sent after the person agreed to it once.
import { CapacitorHttp } from '@capacitor/core';
import { t } from '../i18n.js';
import { APP_TRIAL } from './config.js';

const API_ORIGIN = 'https://www.getunmet.com';
const CONSENT_KEY = 'unmet_ai_consent';

function agreed() {
  if (localStorage.getItem(CONSENT_KEY) === 'yes') return true;
  if (!window.confirm(t('aiConsent'))) return false;
  localStorage.setItem(CONSENT_KEY, 'yes');
  return true;
}

// Same shape as the parts of a fetch Response that the callers use.
export async function postJson(path, body) {
  if (!agreed()) return { ok: false, status: 0, declined: true, json: async () => null };
  // A browser only lets the trial call its own address.
  if (APP_TRIAL) return fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const res = await CapacitorHttp.post({
    url: API_ORIGIN + path,
    headers: { 'Content-Type': 'application/json' },
    data: body,
    connectTimeout: 15000,
    readTimeout: 40000,
  });
  const ok = res.status >= 200 && res.status < 300;
  return { ok, status: res.status, json: async () => (typeof res.data === 'string' ? JSON.parse(res.data) : res.data) };
}
