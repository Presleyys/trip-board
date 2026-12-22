// Encrypted sync through a private GitHub repository. No screen code here, so
// it can be tested on its own.
import { VERSION, cleanState, stateKey } from './model.js';

export const FILE = 'trips.encrypted.json';
const API = 'https://api.github.com';
const ROUNDS = 600000;
const LABEL = new TextEncoder().encode('trip-board-sync-1');

export class SyncError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

const toB64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s); };
const fromB64 = text => Uint8Array.from(atob(text.replace(/\s/g, '')), c => c.charCodeAt(0));
const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());

export const newSalt = () => toB64(crypto.getRandomValues(new Uint8Array(16)));

// The passphrase itself is never stored. The key made from it cannot be read
// back out of the browser, only used.
export async function makeKey(passphrase, salt) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: fromB64(salt), iterations: ROUNDS }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function seal(state, key, salt) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plain = await through(new TextEncoder().encode(JSON.stringify(state)), new CompressionStream('gzip'));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: LABEL }, key, plain);
  return JSON.stringify({ app: 'trip-board', kind: 'encrypted', version: 1, salt, iv: toB64(iv), data: toB64(new Uint8Array(data)) });
}

export function readEnvelope(text) {
  let e;
  try { e = JSON.parse(text); } catch { /* handled below */ }
  if (e?.app !== 'trip-board' || e.kind !== 'encrypted' || typeof e.salt !== 'string') throw new SyncError('damaged', 'The synced file is not a Trip Board file. Nothing on this device was changed.');
  if (e.version !== 1) throw new SyncError('version', 'Another device uses a newer Trip Board. Close and reopen the app here to update it.');
  return e;
}

export async function unseal(text, key) {
  const e = readEnvelope(text);
  let plain;
  try {
    plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(e.iv), additionalData: LABEL }, key, fromB64(e.data));
  } catch { throw new SyncError('passphrase', 'That passphrase does not open your synced trips.'); }
  const state = JSON.parse(new TextDecoder().decode(await through(new Uint8Array(plain), new DecompressionStream('gzip'))));
  if (!(state.version <= VERSION)) throw new SyncError('version', 'Another device uses a newer Trip Board. Close and reopen the app here to update it.');
  return cleanState(state);
}

export function github({ owner, repo, token }, fetcher = (...a) => fetch(...a)) {
  const call = async (path, init = {}) => {
    let res;
    try {
      res = await fetcher(API + path, {
        ...init, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(20000),
        headers: { Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28', ...(init.body && { 'Content-Type': 'application/json' }) },
      });
    } catch { throw new SyncError('offline', 'GitHub cannot be reached right now.'); }
    if (res.status === 401) throw new SyncError('key', 'GitHub no longer accepts this device’s access key. It may have expired. Set up sync again with a new key.');
    if (res.status === 429 || res.status >= 500 || (res.status === 403 && (res.headers.get('x-ratelimit-remaining') === '0' || res.headers.get('retry-after')))) throw new SyncError('busy', 'GitHub is busy. Trip Board will try again later.');
    return res;
  };
  const root = `/repos/${owner}/${repo}`;
  return {
    // Must pass before anything is read or uploaded.
    async mustBePrivate() {
      const res = await call(root);
      if (!res.ok) throw new SyncError('access', `This key cannot open ${owner}/${repo}. Check the names, and that the key was given that repository.`);
      if ((await res.json()).private !== true) throw new SyncError('public', `${owner}/${repo} is public, so sync has stopped and nothing new was uploaded. Make it private on GitHub first.`);
    },
    async read() {
      const res = await call(`${root}/contents/${FILE}`);
      if (res.status === 404) return null;
      if (!res.ok) throw new SyncError('access', 'This key cannot read the repository. It needs Contents: Read and write.');
      let file = await res.json();
      const { sha } = file;
      if (file.encoding !== 'base64') { // GitHub sends files over 1 MB this way
        const blob = await call(`${root}/git/blobs/${sha}`);
        if (!blob.ok) throw new SyncError('busy', 'GitHub could not send the synced file. Trip Board will try again later.');
        file = await blob.json();
      }
      return { sha, text: new TextDecoder().decode(fromB64(file.content)) };
    },
    // Returns false if another device uploaded in the meantime.
    async write(text, sha) {
      const res = await call(`${root}/contents/${FILE}`, { method: 'PUT', body: JSON.stringify({ message: 'Sync', content: toB64(new TextEncoder().encode(text)), sha }) });
      if (res.ok) return true;
      if (res.status === 409 || res.status === 422) return false;
      throw new SyncError('access', 'This key cannot save to the repository. It needs Contents: Read and write.');
    },
  };
}

// merge(remoteState) must combine it with this device's trips, save the result
// here and return it. Nothing remote is ever overwritten without merging first.
export async function syncOnce({ client, key, salt, merge, pause = ms => new Promise(r => setTimeout(r, ms)) }) {
  for (let attempt = 0; attempt < 5; attempt++) {
    await client.mustBePrivate();
    const file = await client.read();
    const remote = file ? await unseal(file.text, key) : null;
    const merged = await merge(remote);
    if (remote && stateKey(cleanState(merged)) === stateKey(remote)) return 'same';
    if (await client.write(await seal(merged, key, salt), file?.sha)) return 'uploaded';
    await pause(400 * 2 ** attempt * (1 + Math.random()));
  }
  throw new SyncError('busy', 'Another device is syncing too. Trip Board will try again shortly.');
}
