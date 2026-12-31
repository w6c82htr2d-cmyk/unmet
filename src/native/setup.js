// Starts everything that only exists in the iPhone app. main.js calls prepare() before the first
// screen and start() after it.
import { App } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import '@fontsource/space-grotesk/500.css';
import '@fontsource/space-grotesk/600.css';
import '@fontsource/space-grotesk/700.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import '@fontsource/tajawal/800.css';
import './native.css';
import { setLang } from '../i18n.js';
import { getTheme } from '../theme.js';
import { getReminderSettings } from '../lib/reminders.js';
import { restoreIfMissing, startMirror, saveMirrorNow, onDataChange } from './mirror.js';
import { refreshPermission, reschedule, onReminderTap } from './reminders.js';
import { watchPurchases, refreshEntitlement } from './purchases.js';

export async function prepare() {
  if (await restoreIfMissing()) {
    location.reload();
    return new Promise(() => {}); // nothing is drawn before the reload
  }
  // First launch follows the iPhone's language.
  if (localStorage.getItem('unmet_lang') === null && /^ar\b/i.test(navigator.language || '')) setLang('ar');
  await refreshPermission().catch(() => {});
}

const syncStatusBar = () => StatusBar.setStyle({ style: getTheme() === 'dark' ? Style.Dark : Style.Light }).catch(() => {});
const syncReminders = () => reschedule(getReminderSettings());

export function start() {
  startMirror();
  onDataChange(syncReminders);
  syncReminders();
  watchPurchases();
  syncStatusBar();
  new MutationObserver(syncStatusBar).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  onReminderTap(() => { location.hash = '#/'; });
  App.addListener('appStateChange', async ({ isActive }) => {
    if (!isActive) { saveMirrorNow(); return; }
    await refreshPermission().catch(() => {});
    syncReminders();
    refreshEntitlement().catch(() => {});
  });
}
