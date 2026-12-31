// Device records <-> account database rows (supabase/migrations). Pure functions, no storage and no
// network. Journals have no mapping on purpose: they are never uploaded.
import { isDateStr } from './dates.js';
import { validHabit, validEvent, validGoal } from './backup.js';

const isInt = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
const time = (v) => (v ? String(v).slice(0, 5) : null);
const present = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null));

// Fields without a column (or with a value the column can't hold) travel in `extra`, so nothing a
// device stores is lost.
function extras(record, known, unusual = {}) {
  const out = {};
  for (const [k, v] of Object.entries(record)) if (!known.includes(k) && v !== undefined) out[k] = v;
  for (const [k, v] of Object.entries(unusual)) if (v !== undefined && v !== null) out[k] = v;
  return out;
}

const EVENT_FIELDS = ['id', 'seriesId', 'title', 'type', 'date', 'dayOfWeek', 'startDate', 'endDate', 'excludeDates', 'start', 'end', 'source'];

export function eventToRow(e) {
  return {
    id: e.id,
    series_id: e.seriesId || e.id,
    title: e.title,
    type: e.type,
    date: e.date || null,
    day_of_week: e.dayOfWeek ?? null,
    start_date: e.startDate || null,
    end_date: e.endDate || null,
    exclude_dates: [...new Set(e.excludeDates || [])].sort(),
    start_time: time(e.start),
    end_time: time(e.end),
    source: e.source || 'manual',
    extra: extras(e, EVENT_FIELDS),
  };
}

export function eventFromRow(r) {
  const e = present({
    ...r.extra,
    id: r.id, seriesId: r.series_id, title: r.title, type: r.type, date: r.date, dayOfWeek: r.day_of_week,
    startDate: r.start_date, endDate: r.end_date, excludeDates: r.exclude_dates?.length ? r.exclude_dates : undefined,
    start: time(r.start_time), end: time(r.end_time), source: r.source,
  });
  return validEvent(e) ? e : null;
}

const HABIT_FIELDS = ['id', 'name', 'scheduleType', 'days', 'time', 'duration', 'stackEventIds', 'offsetMinutes', 'stackPosition', 'stackAfter', 'createdAt', 'history'];

export function habitToRow(h) {
  const durationOk = isInt(h.duration, 1, 600);
  const offsetOk = isInt(h.offsetMinutes, -720, 720);
  const createdOk = isDateStr(h.createdAt);
  return {
    id: h.id,
    name: h.name,
    schedule_type: h.scheduleType || 'independent',
    days: h.days?.length ? [...new Set(h.days)].sort() : null,
    time: time(h.time),
    duration_min: durationOk ? h.duration : null,
    stack_event_ids: h.stackEventIds || [],
    offset_minutes: offsetOk ? h.offsetMinutes : null,
    stack_position: h.stackPosition === 'before' ? 'before' : null,
    stack_after: h.stackAfter || null,
    created_on: createdOk ? h.createdAt : null,
    extra: extras(h, HABIT_FIELDS, {
      duration: durationOk ? null : h.duration, offsetMinutes: offsetOk ? null : h.offsetMinutes, createdAt: createdOk ? null : h.createdAt,
    }),
  };
}

// `history` (completions) lives in its own table, so the caller passes in what this device has.
export function habitFromRow(r, history = {}) {
  const stacked = r.schedule_type === 'stacked';
  const h = {
    ...present({
      ...r.extra,
      id: r.id, name: r.name, scheduleType: r.schedule_type, days: r.days?.length ? r.days : undefined,
      duration: r.duration_min ?? r.extra?.duration, offsetMinutes: r.offset_minutes ?? r.extra?.offsetMinutes,
      stackEventIds: stacked || r.stack_event_ids?.length ? r.stack_event_ids : undefined,
      stackPosition: r.stack_position, createdAt: r.created_on ?? r.extra?.createdAt,
    }),
    time: time(r.time) || '',
    stackAfter: r.stack_after || '',
    history,
  };
  return validHabit(h) ? h : null;
}

const GOAL_FIELDS = ['id', 'text', 'subtasks', 'createdAt'];

export function goalToRow(g) {
  const created = g.createdAt ? new Date(g.createdAt) : null;
  const ok = created && !Number.isNaN(created.getTime());
  return {
    id: g.id,
    text: g.text,
    subtasks: g.subtasks || [],
    created_at: ok ? created.toISOString() : null,
    extra: extras(g, GOAL_FIELDS, { createdAt: ok ? null : g.createdAt }),
  };
}

export function goalFromRow(r) {
  const g = present({
    ...r.extra, id: r.id, text: r.text, subtasks: r.subtasks,
    createdAt: r.created_at ? new Date(r.created_at).toISOString() : r.extra?.createdAt,
  });
  return validGoal(g) ? g : null;
}

export const PROFILE_COLUMNS = ['first_name', 'goal_tracks', 'onboarded', 'theme', 'lang', 'calendar_view'];

// ---------- Comparing ----------
function sorted(v) {
  if (Array.isArray(v)) return v.map(sorted);
  if (v === null || typeof v !== 'object') return v;
  return Object.fromEntries(Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => [k, sorted(v[k])]));
}

export const same = (a, b) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));

// Short fingerprint of a row (cyrb53). The database reorders JSON keys, so they're sorted first.
export function fingerprint(row) {
  const s = JSON.stringify(sorted(row));
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

// ---------- Merging two devices' changes ----------
// Field by field against the last version both sides shared: a field changed on one side only keeps
// that change; changed on both, the later edit wins.
export function mergeFields(base, local, remote, localIsLater) {
  const out = {};
  for (const k of new Set([...Object.keys(remote), ...Object.keys(local)])) {
    if (same(local[k], remote[k]) || same(local[k], base?.[k])) out[k] = remote[k];
    else if (same(remote[k], base?.[k])) out[k] = local[k];
    else out[k] = localIsLater ? local[k] : remote[k];
    if (out[k] === undefined) delete out[k];
  }
  return out;
}

// A goal merges step by step, so ticking different steps on two devices keeps both.
export function mergeGoals(base, local, remote, localIsLater) {
  const merged = mergeFields({ ...base, subtasks: null }, { ...local, subtasks: null }, { ...remote, subtasks: null }, localIsLater);
  const byId = (g) => new Map((g?.subtasks || []).map((s) => [s.id, s]));
  const [b, l, r] = [byId(base), byId(local), byId(remote)];
  const pick = (id) => {
    const [bs, ls, rs] = [b.get(id), l.get(id), r.get(id)];
    if (!ls) return bs && same(rs, bs) ? null : rs; // removed here: stays removed unless edited there
    if (!rs) return bs && same(ls, bs) ? null : ls;
    if (same(ls, rs) || same(ls, bs)) return rs;
    if (same(rs, bs)) return ls;
    return (ls.lastTouched || '') >= (rs.lastTouched || '') ? ls : rs;
  };
  merged.subtasks = [...new Set([...r.keys(), ...l.keys()])].map(pick).filter(Boolean);
  return merged;
}
