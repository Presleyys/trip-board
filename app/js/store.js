// Everything lives in this browser's own storage (IndexedDB) on this device.
// If the user turns sync on, sync.js also keeps an encrypted copy elsewhere.
import { today } from './time.js';
import { sampleState } from './sample.js';

let db;
let state;
const listeners = new Set();
const channel = 'BroadcastChannel' in globalThis ? new BroadcastChannel('trip-board') : null;

const wrap = req => new Promise((ok, no) => { req.onsuccess = () => ok(req.result); req.onerror = () => no(req.error); });
const finished = tx => new Promise((ok, no) => { tx.oncomplete = ok; tx.onabort = tx.onerror = () => no(tx.error ?? new Error('Not saved')); });

export const getState = () => state;
export const onChange = fn => listeners.add(fn);
const savers = new Set();
export const onSaved = fn => savers.add(fn);
const announce = source => listeners.forEach(fn => fn(source));

export async function open() {
  const req = indexedDB.open('trip-board', 1);
  req.onupgradeneeded = () => req.result.createObjectStore('data');
  db = await wrap(req);
  const tx = db.transaction('data', 'readwrite');
  const done = finished(tx);
  const s = tx.objectStore('data');
  state = await wrap(s.get('state'));
  if (!state) { state = sampleState(today()); s.put(state, 'state'); }
  await done;
  channel?.addEventListener('message', async () => {
    state = await wrap(db.transaction('data').objectStore('data').get('state'));
    announce('other-tab');
  });
}

// Reads the latest copy, changes it and writes it back in one transaction, so
// two open windows cannot overwrite each other. `fn` may return a new state.
export async function update(fn, { quiet = false, safetyCopy = false, fromSync = false } = {}) {
  const tx = db.transaction('data', 'readwrite');
  const done = finished(tx);
  done.catch(() => {});
  const s = tx.objectStore('data');
  const latest = await wrap(s.get('state'));
  let next;
  try {
    if (safetyCopy) s.put({ at: Date.now(), state: latest }, 'safety');
    next = fn(latest) ?? latest;
    s.put(next, 'state');
  } catch (e) { tx.abort(); throw e; }
  await done;
  state = next;
  channel?.postMessage('changed');
  if (!quiet) announce(fromSync ? 'sync' : 'here');
  if (!fromSync) savers.forEach(fn => fn());
}

const get = key => wrap(db.transaction('data').objectStore('data').get(key));
export const safetyCopy = () => get('safety');
export const lastBackup = () => get('lastBackup');
export const getValue = get;
export async function setValue(key, value) {
  const tx = db.transaction('data', 'readwrite');
  const s = tx.objectStore('data');
  if (value === undefined) s.delete(key); else s.put(value, key);
  await finished(tx);
}
export const noteBackup = () => setValue('lastBackup', Date.now());
