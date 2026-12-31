// Writes made-up data in the format of the app's own on-phone copy (src/native/mirror.js), so a
// simulator can start with a lived-in app. Usage: node tests/ios/demo-data.mjs <file> [en|ar]
import { writeFileSync } from 'node:fs';
import { installLocalStorage } from '../helpers.mjs';

installLocalStorage();
const [, , out, lang = 'en'] = process.argv;
const T = (en, ar) => (lang === 'ar' ? ar : en);
const db = await import('../../src/db.js');
const { addDays } = await import('../../src/lib/dates.js');
const today = db.todayStr();

db.saveProfile({ firstName: T('Sara', 'سارة'), goalTracks: ['gpa', 'fitness'], onboarded: true });
localStorage.setItem('unmet_lang', lang);
localStorage.setItem('unmet_theme', 'dark');
for (const [title, start, end, days] of [
  [T('Statistics lecture', 'محاضرة الإحصاء'), '09:00', '10:15', [0, 2, 4]],
  [T('Design lab', 'معمل التصميم'), '11:00', '12:30', [1, 3]],
  [T('Family dinner', 'عشاء العائلة'), '20:00', '21:00', [0, 1, 2, 3, 4, 5, 6]],
]) {
  const seriesId = `demo-${start.replace(':', '')}`;
  db.addEvents(days.map((day) => ({ title, start, end, type: 'weekly', dayOfWeek: day, seriesId, source: 'manual' })));
}
const habits = [
  [T('Morning walk', 'مشي الصباح'), '07:30', 20, (i) => i % 7 !== 3],
  [T('Gym', 'النادي'), '17:30', 45, (i) => i % 5 !== 1],
  [T('Read ten pages', 'قراءة عشر صفحات'), '22:00', 15, (i) => i % 4 !== 2],
].map(([name, time, duration, did]) => ({ id: db.addHabit({ name, time, duration }), did }));
const all = db.getHabits();
all.forEach((h, n) => {
  h.createdAt = addDays(today, -29);
  for (let i = 1; i < 30; i++) if (habits[n].did(i)) h.history[addDays(today, -i)] = true;
});
all[0].history[today] = true;
db.saveHabits(all);
db.addPriority(today, T('Finish the statistics assignment', 'إنهاء واجب الإحصاء'));
db.addPriority(today, T('Call grandma', 'الاتصال بجدتي'));
db.setPriorityDone(today, 0, true);

writeFileSync(out, JSON.stringify(Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)]))));
