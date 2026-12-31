// Account sync. The copy on this device stays the working copy: every change is saved here first and
// works offline, then goes to the account and to the person's other devices.
//
// One run: pull what changed since last time, then upload what changed here. The newer edit of the
// same record wins; goals merge step by step and the profile field by field; habit check-offs are one
// row per day. Journals, drafts and reminder settings are never sent.
import {
  getEvents, saveEvents, getHabits, saveHabits, getGoals, saveGoals, getProfile, saveProfile,
  getCalendarView, setCalendarView,
} from '../db.js';
import { getTheme, setTheme } from '../theme.js';
import { getLang, setLang } from '../i18n.js';
import { isDateStr } from './dates.js';
import { loadState, saveState, loadOutbox, settle, applyQuietly } from './cloudState.js';
import {
  eventToRow, eventFromRow, habitToRow, habitFromRow, goalToRow, goalFromRow,
  PROFILE_COLUMNS, fingerprint, same, mergeFields, mergeGoals,
} from './cloudMap.js';

const PAGE = 500;   // more than one upload batch, which shares a single server time
const BATCH = 200;
const OVERLAP_MS = 2 * 60 * 1000; // re-read a little: writes can become visible slightly out of order
const MAX_REFUSED = 5;

const RECORDS = {
  e: { table: 'events', read: getEvents, save: saveEvents, toRow: eventToRow, fromRow: eventFromRow },
  h: { table: 'habits', read: getHabits, save: saveHabits, toRow: habitToRow, fromRow: habitFromRow, before: (a, b) => (a.createdAt || '') < (b.createdAt || '') },
  g: { table: 'goals', read: getGoals, save: saveGoals, toRow: goalToRow, fromRow: goalFromRow, before: (a, b) => (a.createdAt || '') > (b.createdAt || '') },
};

export class CloudError extends Error {
  constructor(kind) {
    super(kind);
    this.name = 'CloudError';
    this.kind = kind; // offline | server | unavailable | auth | stopped | rejected
  }
}

const clone = (v) => JSON.parse(JSON.stringify(v));
const iso = (ms) => new Date(ms).toISOString();
const chunks = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));

function classify({ error, status }) {
  const code = error?.code || '';
  if (!status || /fetch|network|load failed/i.test(error?.message || '')) return 'offline';
  if (/^2[23]/.test(code)) return 'rejected';
  if (code === 'PGRST205' || code === '42P01') return 'unavailable';
  if (status === 401 || status === 403) return 'auth';
  return 'server';
}

// Runs one full sync for `userId`. Returns { changed, langChanged, refused }: whether anything on this
// device changed, and how many records the database wouldn't take.
export async function syncOnce(client, userId, isCurrent = () => true) {
  const S = loadState();
  if (!S || S.owner !== userId) throw new CloudError('stopped');
  const result = { changed: false, langChanged: false, refused: 0 };
  const alive = () => isCurrent() && loadState()?.id === S.id; // signed out or reset meanwhile
  const persist = () => { if (!alive()) throw new CloudError('stopped'); saveState(S); };

  async function ask(query) {
    const res = await query;
    if (!alive()) throw new CloudError('stopped');
    if (res.error) throw new CloudError(classify(res));
    return res.data || [];
  }

  // ---------- Pull ----------
  async function pages(table, cursor, tieBreak, onRows, narrow = (q) => q) {
    let from = cursor && iso(Date.parse(cursor) - OVERLAP_MS);
    let last = cursor;
    for (;;) {
      let q = client.from(table).select('*').eq('user_id', userId);
      if (from) q = q.gte('server_updated_at', from);
      q = narrow(q).order('server_updated_at');
      for (const col of tieBreak) q = q.order(col);
      const rows = await ask(q.limit(PAGE));
      onRows(rows);
      if (rows.length) last = rows[rows.length - 1].server_updated_at;
      if (rows.length < PAGE || last === from) return last;
      from = last;
    }
  }

  function forget(t, id) {
    delete S.seen[t][id];
    if (t === 'h') delete S.seen.c[id];
    if (t === 'g') delete S.base.g[id];
  }

  function applyRows(t, rows) {
    const def = RECORDS[t];
    const list = def.read();
    const box = loadOutbox();
    const done = {};
    const appeared = [];
    let changed = false;
    for (const r of rows) {
      const key = `${t}:${r.id}`;
      const at = list.findIndex((x) => x.id === r.id);
      const local = at === -1 ? null : list[at];
      const remote = r.deleted_at ? null : def.fromRow(r, local?.history || {});
      if (!remote && !r.deleted_at) continue; // unreadable: leave this device's copy alone
      const time = Date.parse(r.client_updated_at);
      const remoteHash = remote ? fingerprint(def.toRow(remote)) : '';
      const seen = S.seen[t][r.id];
      const edit = box[key];
      const remember = () => {
        S.seen[t][r.id] = [remoteHash, time];
        if (t === 'g') S.base.g[r.id] = { goal: remote, server: r.server_updated_at };
      };
      if (seen && (local || edit < 0) && (time < seen[1] || (time === seen[1] && remoteHash === seen[0]))) {
        if (t === 'g' && S.base.g[r.id]) S.base.g[r.id].server = r.server_updated_at;
        continue; // nothing new
      }
      if (!remote && !local) { forget(t, r.id); done[key] = edit; continue; }
      const localHash = local ? fingerprint(def.toRow(local)) : '';
      if (remote && localHash === remoteHash) { remember(); done[key] = edit; continue; }

      if (local ? localHash !== seen?.[0] : edit < 0) { // changed here too
        // No recorded time: an unrecorded edit of something synced counts as now; data that was on
        // this device before it joined the account counts as oldest.
        const localTime = edit ? Math.abs(edit) : seen ? Date.now() : 0;
        if (t === 'g' && local && remote) {
          const merged = mergeGoals(S.base.g[r.id]?.goal, local, remote, localTime >= time);
          remember();
          if (!same(merged, local)) { list[at] = merged; changed = true; }
          if (fingerprint(def.toRow(merged)) === remoteHash) done[key] = edit;
          continue;
        }
        if (localTime >= time) { remember(); continue; } // ours is newer and gets uploaded
      }

      done[key] = edit;
      changed = true;
      if (!remote) {
        list.splice(at, 1);
        forget(t, r.id);
      } else {
        remember();
        if (local) list[at] = remote;
        else {
          const next = def.before ? list.findIndex((x) => def.before(remote, x)) : -1;
          list.splice(next === -1 ? list.length : next, 0, remote);
          appeared.push(r.id);
        }
      }
    }
    if (changed) { applyQuietly(() => def.save(list)); result.changed = true; }
    persist();
    settle(done);
    return appeared;
  }

  function applyCompletions(rows, force = false) {
    const habits = getHabits();
    const byId = new Map(habits.map((h) => [h.id, h]));
    const box = loadOutbox();
    const done = {};
    let changed = false;
    for (const r of rows) {
      const habit = byId.get(r.habit_id);
      if (!habit || !isDateStr(r.day)) continue;
      habit.history ||= {};
      const key = `c:${r.habit_id}|${r.day}`;
      const seenDays = (S.seen.c[r.habit_id] ||= {});
      const seen = seenDays[r.day];
      const remote = r.done ? 1 : 0;
      const local = r.day in habit.history ? (habit.history[r.day] ? 1 : 0) : undefined;
      if (local !== undefined && seen === remote && !force) continue;
      seenDays[r.day] = remote;
      if (local !== remote) {
        const localTime = box[key] || (seen === undefined ? 0 : Date.now());
        if (!force && local !== undefined && local !== seen && localTime >= Date.parse(r.client_updated_at)) continue;
        habit.history[r.day] = r.done;
        changed = true;
      }
      done[key] = box[key];
    }
    if (changed) { applyQuietly(() => saveHabits(habits)); result.changed = true; }
    persist();
    settle(done);
  }

  // Records missing here that nobody deleted (a backup or file replaced this device's data): forget
  // we had them, so they come back from the account instead of being treated as deleted.
  function findLost() {
    const box = loadOutbox();
    const refetch = new Set();
    for (const [t, def] of Object.entries(RECORDS)) {
      const here = new Set(def.read().map((r) => r.id));
      for (const id of Object.keys(S.seen[t])) {
        if (!here.has(id) && !(box[`${t}:${id}`] < 0)) { forget(t, id); S.cursors[t] = null; }
      }
    }
    for (const h of getHabits()) {
      const days = Object.keys(S.seen.c[h.id] || {});
      if (days.some((d) => !(d in (h.history || {})))) { delete S.seen.c[h.id]; refetch.add(h.id); }
    }
    return refetch;
  }

  async function pull() {
    const refetch = findLost();
    for (const t of ['e', 'h', 'g']) {
      S.cursors[t] = await pages(RECORDS[t].table, S.cursors[t], ['id'], (rows) => {
        const appeared = applyRows(t, rows);
        if (t === 'h') appeared.forEach((id) => refetch.add(id));
      });
    }
    const whole = !S.cursors.c;
    S.cursors.c = await pages('habit_completions', S.cursors.c, ['habit_id', 'day'], (rows) => applyCompletions(rows));
    // A habit new to this device needs all of its history, not only what changed lately.
    if (!whole) {
      for (const ids of chunks([...refetch], 50)) {
        await pages('habit_completions', null, ['habit_id', 'day'], (rows) => applyCompletions(rows), (q) => q.in('habit_id', ids));
      }
    }
    persist();
  }

  // ---------- Upload ----------
  // Sends rows; if the database refuses a batch, finds the row it can't take so the rest still go.
  async function send(rows, request) {
    try {
      return await ask(request(rows));
    } catch (err) {
      if (err.kind !== 'rejected') throw err;
      if (rows.length === 1) {
        result.refused += 1;
        if (result.refused > MAX_REFUSED) throw new CloudError('server');
        return null;
      }
      const half = Math.ceil(rows.length / 2);
      const a = await send(rows.slice(0, half), request);
      const b = await send(rows.slice(half), request);
      return [...(a || []), ...(b || [])];
    }
  }

  async function refetchById(t, ids) {
    const rows = await ask(client.from(RECORDS[t].table).select('*').eq('user_id', userId).in('id', ids));
    applyRows(t, rows);
    return new Set(rows.map((r) => r.id));
  }

  async function pushRecords(t) {
    const def = RECORDS[t];
    const box = loadOutbox();
    const here = new Set();
    const out = [];
    const done = {};
    for (const rec of def.read()) {
      here.add(rec.id);
      const key = `${t}:${rec.id}`;
      const row = def.toRow(rec);
      const hash = fingerprint(row);
      const seen = S.seen[t][rec.id];
      if (seen?.[0] === hash) { done[key] = box[key]; continue; }
      const time = Math.max(Math.abs(box[key]) || Date.now(), seen ? seen[1] + 1 : 0);
      out.push({ key, edit: box[key], hash, rec, row: { ...row, user_id: userId, deleted_at: null, client_updated_at: iso(time) } });
    }

    const deletions = new Map(); // edit time -> ids
    for (const [key, edit] of Object.entries(box)) {
      if (!key.startsWith(`${t}:`)) continue;
      const id = key.slice(2);
      if (here.has(id)) continue;
      if (edit > 0) { done[key] = edit; continue; }
      const time = Math.max(-edit, S.seen[t][id] ? S.seen[t][id][1] + 1 : 0);
      deletions.set(time, [...(deletions.get(time) || []), id]);
    }
    settle(done);

    const accept = (item, saved) => {
      S.seen[t][item.rec.id] = [item.hash, Date.parse(saved.client_updated_at)];
      if (t === 'g') S.base.g[item.rec.id] = { goal: clone(item.rec), server: saved.server_updated_at };
      persist();
      settle({ [item.key]: item.edit });
    };
    const COLUMNS = 'id,client_updated_at,server_updated_at';
    let conflict = false;

    if (t === 'g') {
      // Only replaces the version this device last saw; otherwise merge with the newer one and retry.
      for (const item of out) {
        const base = S.base.g[item.rec.id];
        const saved = await send([item], () => (base
          ? client.from(def.table).update(item.row).eq('user_id', userId).eq('id', item.rec.id).eq('server_updated_at', base.server).select(COLUMNS)
          : client.from(def.table).upsert([item.row], { onConflict: 'user_id,id', ignoreDuplicates: true }).select(COLUMNS)));
        if (saved?.length) accept(item, saved[0]);
        else if (saved) {
          conflict = true;
          if (!(await refetchById(t, [item.rec.id])).size) forget(t, item.rec.id);
        }
      }
    } else {
      for (const part of chunks(out, BATCH)) {
        const refusedBefore = result.refused;
        const saved = await send(part, (items) => client.from(def.table).upsert(items.map((i) => i.row), { onConflict: 'user_id,id' }).select(COLUMNS));
        const byId = new Map((saved || []).map((r) => [r.id, r]));
        part.forEach((item) => { if (byId.has(item.rec.id)) accept(item, byId.get(item.rec.id)); });
        // Skipped because the account has a newer version: take that one.
        const skipped = part.filter((i) => !byId.has(i.rec.id)).map((i) => i.rec.id);
        if (skipped.length && (result.refused === refusedBefore || skipped.length > 1)) {
          await refetchById(t, skipped);
          conflict = true;
        }
      }
    }

    for (const [time, ids] of deletions) {
      for (const part of chunks(ids, 100)) {
        const saved = await ask(client.from(def.table).update({ deleted_at: iso(time), client_updated_at: iso(time) })
          .eq('user_id', userId).in('id', part).select(COLUMNS));
        const gone = new Set(saved.map((r) => r.id));
        const missing = part.filter((id) => !gone.has(id));
        if (missing.length) {
          const kept = await refetchById(t, missing); // a newer edit elsewhere brings it back
          missing.filter((id) => !kept.has(id)).forEach((id) => gone.add(id)); // never reached the account
        }
        gone.forEach((id) => forget(t, id));
        persist();
        settle(Object.fromEntries([...gone].map((id) => [`${t}:${id}`, box[`${t}:${id}`]])));
      }
    }
    return conflict;
  }

  async function pushCompletions() {
    const box = loadOutbox();
    const out = [];
    for (const h of getHabits()) {
      if (!S.seen.h[h.id]) continue; // the habit itself hasn't been accepted yet
      for (const [day, value] of Object.entries(h.history || {})) {
        if ((value ? 1 : 0) === S.seen.c[h.id]?.[day]) continue;
        const key = `c:${h.id}|${day}`;
        out.push({ key, edit: box[key], row: { user_id: userId, habit_id: h.id, day, done: !!value, client_updated_at: iso(box[key] || Date.now()) } });
      }
    }
    for (const part of chunks(out, BATCH)) {
      const saved = await send(part, (items) => client.from('habit_completions')
        .upsert(items.map((i) => i.row), { onConflict: 'user_id,habit_id,day' }).select('habit_id,day,done'));
      const got = new Set((saved || []).map((r) => `c:${r.habit_id}|${r.day}`));
      const done = {};
      for (const item of part) {
        if (!got.has(item.key)) continue;
        (S.seen.c[item.row.habit_id] ||= {})[item.row.day] = item.row.done ? 1 : 0;
        done[item.key] = item.edit;
      }
      persist();
      settle(done);
      const skipped = part.filter((i) => !got.has(i.key));
      for (const id of new Set(skipped.map((i) => i.row.habit_id))) {
        const days = skipped.filter((i) => i.row.habit_id === id).map((i) => i.row.day);
        applyCompletions(await ask(client.from('habit_completions').select('*').eq('user_id', userId).eq('habit_id', id).in('day', days)), true);
      }
    }
  }

  // ---------- Profile and preferences ----------
  function localProfile() {
    const p = getProfile();
    return {
      first_name: p?.firstName || null, goal_tracks: p?.goalTracks || [], onboarded: !!p?.onboarded,
      theme: getTheme(), lang: getLang(), calendar_view: getCalendarView(),
    };
  }

  function applyProfile(next) {
    const now = localProfile();
    applyQuietly(() => {
      if (next.first_name && !same([next.first_name, next.goal_tracks, next.onboarded], [now.first_name, now.goal_tracks, now.onboarded])) {
        saveProfile({ ...getProfile(), firstName: next.first_name, goalTracks: next.goal_tracks || [], onboarded: next.onboarded });
        result.changed = true;
      }
      if (next.theme && next.theme !== now.theme) setTheme(next.theme);
      if (next.calendar_view && next.calendar_view !== now.calendar_view) { setCalendarView(next.calendar_view); result.changed = true; }
      if (next.lang && next.lang !== now.lang) { setLang(next.lang); result.langChanged = true; }
    });
  }

  async function syncProfile() {
    const [row] = await ask(client.from('profiles').select([...PROFILE_COLUMNS, 'client_updated_at'].join(',')).eq('user_id', userId));
    const edit = loadOutbox().p;
    const local = localProfile();
    const remote = row && Object.fromEntries(PROFILE_COLUMNS.map((c) => [c, row[c]]));
    const time = row ? Date.parse(row.client_updated_at) : 0;
    let next = local;
    if (remote && S.base.p) next = mergeFields(S.base.p, local, remote, (edit || Date.now()) >= time);
    else if (remote?.onboarded) next = Object.fromEntries(PROFILE_COLUMNS.map((c) => [c, remote[c] ?? local[c]]));
    if (!same(next, local)) applyProfile(next);
    if (remote) S.base.p = remote;
    persist();
    if (!next.onboarded || (remote && same(next, remote))) { settle({ p: edit }); return; }
    const saved = await send([next], () => client.from('profiles')
      .upsert([{ ...next, user_id: userId, client_updated_at: iso(Math.max(edit || Date.now(), time + 1)) }], { onConflict: 'user_id' }).select('user_id'));
    if (saved?.length) {
      S.base.p = next;
      persist();
      settle({ p: edit });
    }
  }

  await syncProfile();
  for (let round = 0; round < 3; round++) {
    await pull();
    result.refused = 0;
    let conflict = await pushRecords('e');
    conflict = (await pushRecords('h')) || conflict;
    await pushCompletions();
    conflict = (await pushRecords('g')) || conflict;
    if (!conflict) break;
  }
  if (!result.refused && !hasPending()) S.lastSynced = new Date().toISOString();
  persist();
  return result;
}

// Is there anything on this device the account hasn't confirmed?
export function hasPending() {
  const S = loadState();
  if (!S) return false;
  if (Object.keys(loadOutbox()).length) return true;
  for (const [t, def] of Object.entries(RECORDS)) {
    if (def.read().some((r) => S.seen[t][r.id]?.[0] !== fingerprint(def.toRow(r)))) return true;
  }
  return getHabits().some((h) => Object.entries(h.history || {}).some(([d, v]) => S.seen.c[h.id]?.[d] !== (v ? 1 : 0)));
}
