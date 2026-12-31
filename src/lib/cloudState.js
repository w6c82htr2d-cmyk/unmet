// What account sync remembers on this device. Two keys, both removed by "Reset all data":
//
//  unmet_cloud         { id, owner, cursors, seen, base, lastSynced }
//    owner    the account this device's data belongs to; another account never mixes with it
//    cursors  newest server time pulled, per table
//    seen     the version of each record the server last had: [fingerprint, edit time], and 1/0 per
//             habit and day. A record that no longer matches has a change to upload.
//    base     full copies of goals and the profile, to merge two devices' edits
//  unmet_cloud_outbox  { 'h:<id>': edit time }, negative for a deletion. Says *when* something
//    changed offline, and which missing records were really deleted. Losing it loses no edits.
//
// Tables: e events, h habits, g goals, c completions ('c:<habit>|<day>'), p profile.
import { setWriteListener, isReplacing } from '../db.js';
import { same } from './cloudMap.js';

const STATE = 'unmet_cloud';
const OUTBOX = 'unmet_cloud_outbox';
const LISTS = { unmet_events: 'e', unmet_habits: 'h', unmet_goals: 'g' };
const PROFILE_KEYS = ['unmet_profile', 'unmet_calendar_view'];

function readJson(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) || fallback;
  } catch {
    return fallback;
  }
}

export function loadState() {
  const s = readJson(STATE, null);
  return s?.owner && s.seen ? s : null;
}

export function saveState(state) {
  localStorage.setItem(STATE, JSON.stringify(state));
}

export function bindDevice(owner) {
  const state = {
    id: Math.random().toString(36).slice(2), owner, cursors: {}, seen: { e: {}, h: {}, g: {}, c: {} }, base: { g: {}, p: null }, lastSynced: null,
  };
  localStorage.removeItem(OUTBOX);
  saveState(state);
  return state;
}

export function unbindDevice() {
  localStorage.removeItem(STATE);
  localStorage.removeItem(OUTBOX);
}

export const loadOutbox = () => readJson(OUTBOX, {});

// Removes entries that have been dealt with, unless the record changed again in the meantime.
export function settle(entries) {
  const box = loadOutbox();
  let changed = false;
  for (const [key, time] of Object.entries(entries)) {
    if (key in box && (time === undefined || box[key] === time)) { delete box[key]; changed = true; }
  }
  if (changed) localStorage.setItem(OUTBOX, JSON.stringify(box));
}

// ---------- Recording ----------
let applying = false;
let onChange = () => {};

// Saves made inside `fn` came from the account, so they aren't changes to send back.
export function applyQuietly(fn) {
  applying = true;
  try {
    return fn();
  } finally {
    applying = false;
  }
}

function note(entries) {
  if (!Object.keys(entries).length) return;
  try {
    localStorage.setItem(OUTBOX, JSON.stringify({ ...loadOutbox(), ...entries }));
  } catch {
    // Storage is full. The change itself is saved, and comparing with `seen` still finds it.
  }
  onChange();
}

const byId = (list) => new Map((Array.isArray(list) ? list : []).map((r) => [r.id, r]));

function record(key, before, after) {
  if (applying || localStorage.getItem(STATE) === null) return;
  const now = Date.now();
  const out = {};
  if (PROFILE_KEYS.includes(key)) out.p = now;
  const table = LISTS[key];
  if (table) {
    const [was, is] = [byId(before), byId(after)];
    for (const [id, rec] of is) {
      const old = was.get(id);
      const { history: h1, ...now1 } = rec;
      const { history: h0, ...old1 } = old || {};
      if (!old || !same(now1, old1)) out[`${table}:${id}`] = now;
      if (table === 'h') {
        for (const day of Object.keys(h1 || {})) if (!!h1[day] !== h0?.[day]) out[`c:${id}|${day}`] = now;
      }
    }
    if (!isReplacing()) for (const id of was.keys()) if (!is.has(id)) out[`${table}:${id}`] = -now;
  }
  note(out);
}

export function startRecording(changed) {
  onChange = changed;
  setWriteListener(record);
  globalThis.addEventListener?.('unmet:preference', () => {
    if (!applying && localStorage.getItem(STATE) !== null) note({ p: Date.now() });
  });
}
