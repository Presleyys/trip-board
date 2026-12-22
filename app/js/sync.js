// Decides when to sync, and remembers this device's sync settings.
import * as store from './store.js';
import { mergeState } from './model.js';
import { SyncError, github, makeKey, newSalt, readEnvelope, syncOnce, unseal } from './sync-core.js';

let config = null, running = null, again = false, timer;
let status = { kind: 'off' };
const listeners = new Set();
export const onStatus = fn => listeners.add(fn);
export const getStatus = () => status;
export const getConfig = () => config;
const set = next => { status = next; listeners.forEach(fn => fn()); };

async function once() {
  const using = config;
  const merge = async remote => {
    if (remote) await store.update(s => mergeState(s, remote), { fromSync: true });
    return store.getState();
  };
  await syncOnce({ client: github(using), key: using.key, salt: using.salt, merge });
  if (config !== using) return;
  config = { ...using, last: Date.now() };
  await store.setValue('sync', config);
}

export function sync() {
  clearTimeout(timer);
  if (!config) return Promise.resolve();
  if (running) { again = true; return running; }
  running = (async () => {
    do {
      again = false;
      set({ kind: 'working' });
      try {
        // One window at a time, if the app is open twice on this device.
        await (navigator.locks ? navigator.locks.request('trip-board-sync', once) : once());
        set(config ? { kind: 'ok' } : { kind: 'off' });
      } catch (e) {
        if (!(e instanceof SyncError)) console.error(e);
        const soon = e.code === 'offline' || e.code === 'busy';
        set(!config ? { kind: 'off' } : { kind: soon ? 'waiting' : 'error', message: e instanceof SyncError ? e.message : 'Sync did not finish. Your trips on this device are safe.' });
        if (soon && config) timer = setTimeout(sync, 60000);
      }
    } while (again && config);
    running = null;
  })();
  return running;
}

// Step 1 of setup: check the key and that the repository is private.
export async function lookUp({ owner, repo, token }) {
  const client = github({ owner, repo, token });
  await client.mustBePrivate();
  const file = await client.read();
  return { owner, repo, token, existing: file?.text ?? null };
}
// Step 2: make the key from the passphrase, prove it opens existing data, start.
export async function connect({ owner, repo, token, existing }, passphrase) {
  const salt = existing ? readEnvelope(existing).salt : newSalt();
  const key = await makeKey(passphrase, salt);
  if (existing) await unseal(existing, key);
  const next = { owner, repo, token, key, salt, last: null };
  await store.setValue('sync', next);
  config = next;
  await sync();
}
export async function disconnect() {
  clearTimeout(timer);
  await store.setValue('sync', undefined);
  config = null;
  set({ kind: 'off' });
}

export async function start() {
  config = (await store.getValue('sync')) ?? null;
  store.onSaved(() => { if (config) { clearTimeout(timer); timer = setTimeout(sync, 3000); set({ kind: 'pending' }); } });
  addEventListener('online', sync);
  document.addEventListener('visibilitychange', () => { if (!document.hidden || status.kind === 'pending') sync(); });
  setInterval(() => { if (!document.hidden && !running) sync(); }, 120000);
  if (config) sync();
}
