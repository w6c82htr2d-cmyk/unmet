// The app keeps its data in the web view's storage, which iOS may clear when the phone runs out of
// space. This keeps a second copy in the app's own files (included in iPhone backups) and puts it
// back if the web view's copy is ever gone. Sign-in tokens are never copied.
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';

const PATH = 'unmet-data.json';
const WHERE = { path: PATH, directory: Directory.Library };
const SKIP = new Set(['unmet_auth', 'unmet_probe', 'unmet_sync_code']);
const listeners = new Set();
let timer = null;
let stopped = false;
let queue = Promise.resolve();

const keep = (k) => k.startsWith('unmet_') && !SKIP.has(k);

function snapshot() {
  const data = {};
  Object.keys(localStorage).filter(keep).forEach((k) => { data[k] = localStorage.getItem(k); });
  return data;
}

// Returns true when data was put back (the caller reloads so every module reads it).
export async function restoreIfMissing() {
  if (localStorage.getItem('unmet_profile') !== null) return false;
  try {
    const { data } = await Filesystem.readFile({ ...WHERE, encoding: Encoding.UTF8 });
    const saved = JSON.parse(data);
    if (typeof saved?.unmet_profile !== 'string') return false;
    Object.entries(saved).forEach(([k, v]) => { if (keep(k) && typeof v === 'string') localStorage.setItem(k, v); });
    return true;
  } catch {
    return false; // First launch: there is no copy yet.
  }
}

export function saveMirrorNow() {
  clearTimeout(timer);
  timer = null;
  queue = queue.then(async () => {
    const data = snapshot();
    // Without a profile there is nothing worth keeping, and an emptied store must not replace the copy.
    if (stopped || data.unmet_profile === undefined) return;
    await Filesystem.writeFile({ ...WHERE, data: JSON.stringify(data), encoding: Encoding.UTF8, recursive: true });
  }).catch(() => {});
  return queue;
}

// "Reset all data" must delete the copy too, or the next launch would bring everything back.
export async function clearMirror() {
  stopped = true;
  clearTimeout(timer);
  await queue;
  await Filesystem.deleteFile(WHERE).catch(() => {});
}

export function onDataChange(fn) { listeners.add(fn); }

export function startMirror() {
  const changed = (key) => {
    if (!keep(String(key))) return;
    clearTimeout(timer);
    timer = setTimeout(() => { saveMirrorNow(); listeners.forEach((fn) => fn()); }, 600);
  };
  ['setItem', 'removeItem'].forEach((name) => {
    const original = Storage.prototype[name];
    Storage.prototype[name] = function patched(key, ...rest) {
      original.call(this, key, ...rest);
      if (this === window.localStorage) changed(key);
    };
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveMirrorNow(); });
  saveMirrorNow();
}
