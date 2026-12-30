// Friends: the rules for what one person can see of another. No storage and no network here; the
// screens use sample people (sampleFriends.js) until accounts and sync exist.
export const CIRCLES = ['today', 'consistency', 'momentum'];

// The only thing that may leave a person's device for a friend: three whole percentages. Built by
// picking known fields, so journals, habit names, counts or anything added to `circles` later can't
// slip through. null = nothing to show yet, never 0.
export function sharedCircles(circles) {
  return Object.fromEntries(CIRCLES.map((k) => {
    const rate = circles?.[k]?.rate;
    return [k, Number.isFinite(rate) ? Math.round(Math.min(1, Math.max(0, rate)) * 100) : null];
  }));
}

// Difference in points, or null when either side has nothing to show.
export function difference(mine, theirs) {
  return mine === null || theirs === null ? null : mine - theirs;
}

// Sharing goes both ways: if either person pauses, neither sees the other.
export function visibleCircles(friend) {
  if (friend.sharing.circles && !friend.pausedByThem) return friend.circles;
  return { today: null, consistency: null, momentum: null };
}

export function isPaused(friend) {
  return !friend.sharing.circles || !!friend.pausedByThem;
}

// Accepts pasted codes in any case, with or without the dash; returns 'K7QX4MRP' or '' if invalid.
export function normalizeInvite(input) {
  const code = String(input || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return code.length === 8 ? code : '';
}

export function formatInvite(code) {
  return code.replace(/^(.{4})(.{4})$/, '$1-$2');
}
