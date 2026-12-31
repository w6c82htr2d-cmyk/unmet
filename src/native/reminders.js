// Habit reminders as real iPhone notifications, scheduled ahead so they arrive with the app closed.
import { LocalNotifications } from '@capacitor/local-notifications';
import { habitsForDate, todayStr } from '../db.js';
import { addDays } from '../lib/dates.js';
import { t } from '../i18n.js';

const DAYS_AHEAD = 14;
const MAX_PENDING = 60; // iOS keeps at most 64 per app
const TEST_ID = 9999;

let permission = 'default'; // same words as the browser's: 'default' | 'granted' | 'denied'
let queue = Promise.resolve();

const fromNative = (s) => (s === 'granted' ? 'granted' : s === 'denied' ? 'denied' : 'default');

export function nativePermission() { return permission; }

export async function refreshPermission() {
  permission = fromNative((await LocalNotifications.checkPermissions()).display);
  return permission;
}

export async function askPermission() {
  permission = fromNative((await LocalNotifications.requestPermissions()).display);
  return permission;
}

// Which notifications to schedule. Pure apart from its inputs, for tests.
export function upcoming(habitsOn, today, now, lead) {
  const list = [];
  for (let i = 0; i < DAYS_AHEAD; i++) {
    const date = addDays(today, i);
    const [y, m, d] = date.split('-').map(Number);
    habitsOn(date).forEach((h) => {
      if (h.remind === false || !h.resolvedTime || h.history?.[date]) return;
      const [hh, mm] = h.resolvedTime.split(':').map(Number);
      const at = new Date(y, m - 1, d, hh, mm - lead);
      if (at > now) list.push({ name: h.name, time: h.resolvedTime, at });
    });
  }
  return list.sort((a, b) => a.at - b.at).slice(0, MAX_PENDING);
}

export function reschedule(settings) {
  queue = queue.then(async () => {
    const { notifications } = await LocalNotifications.getPending();
    const old = notifications.filter((n) => n.id !== TEST_ID).map(({ id }) => ({ id }));
    if (old.length) await LocalNotifications.cancel({ notifications: old });
    if (!settings.enabled || permission !== 'granted') return;
    const next = upcoming(habitsForDate, todayStr(), new Date(), settings.lead);
    if (!next.length) return;
    await LocalNotifications.schedule({
      notifications: next.map((n, i) => ({
        id: i + 1,
        title: n.name,
        body: settings.lead ? t('reminderBodyLead', { time: n.time, n: settings.lead }) : t('reminderBodyNow', { time: n.time }),
        schedule: { at: n.at },
      })),
    });
  }).catch(() => {});
  return queue;
}

export function sendTest() {
  return LocalNotifications.schedule({
    notifications: [{ id: TEST_ID, title: t('remindersTestTitle'), body: t('remindersTestBody'), schedule: { at: new Date(Date.now() + 3000) } }],
  });
}

export function onReminderTap(fn) {
  LocalNotifications.addListener('localNotificationActionPerformed', fn);
}
