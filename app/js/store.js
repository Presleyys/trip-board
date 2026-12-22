// Everything lives in this browser's own storage (IndexedDB) on this device.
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
export async function update(fn, { quiet = false, safetyCopy = false } = {}) {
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
  if (!quiet) announce('here');
}

const get = key => wrap(db.transaction('data').objectStore('data').get(key));
export const safetyCopy = () => get('safety');
export const lastBackup = () => get('lastBackup');
export async function noteBackup() {
  const tx = db.transaction('data', 'readwrite');
  tx.objectStore('data').put(Date.now(), 'lastBackup');
  await finished(tx);
}
