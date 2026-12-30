// Made-up people for the Friends preview. Kept in memory only: nothing is saved or sent, and a
// reload starts again. Replaced by real friends once accounts and sync are live.
const FRESH = () => ({
  invite: 'K7QX4MRP',
  you: { today: 60, consistency: 79, momentum: 71 }, // used only when this device has no history
  friends: [
    { id: 'noura', name: { en: 'Noura', ar: 'نورة' }, ago: 12, circles: { today: 75, consistency: 82, momentum: 64 }, sharing: { circles: true, habitNames: false } },
    { id: 'faisal', name: { en: 'Faisal', ar: 'فيصل' }, ago: 120, circles: { today: null, consistency: 71, momentum: 77 }, sharing: { circles: true, habitNames: false } },
  ],
  requests: [
    { id: 'reem', name: { en: 'Reem', ar: 'ريم' }, ago: 0, circles: { today: 100, consistency: 79, momentum: 58 }, sharing: { circles: true, habitNames: false } },
  ],
  sent: false,
});

let state = FRESH();

export const getState = () => state;
export const getFriend = (id) => state.friends.find((f) => f.id === id) || null;
export const getRequest = (id) => state.requests.find((r) => r.id === id) || null;

export function acceptRequest(id) {
  const r = getRequest(id);
  if (!r) return;
  state.requests = state.requests.filter((x) => x.id !== id);
  state.friends.push(r);
}

export function declineRequest(id) {
  state.requests = state.requests.filter((x) => x.id !== id);
}

export function removeFriend(id) {
  state.friends = state.friends.filter((f) => f.id !== id);
}

export function setSharing(id, key, on) {
  const f = getFriend(id);
  if (f) f.sharing[key] = on;
}

export function setSent(on) {
  state.sent = on;
}

export function resetSamples() {
  state = FRESH();
}
