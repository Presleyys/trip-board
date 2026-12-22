import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../app/js/model.js';
import { sampleState } from '../app/js/sample.js';
import { FILE, github, makeKey, newSalt, seal, syncOnce, unseal } from '../app/js/sync-core.js';
import { fakeGitHub } from './fake-github.mjs';

const at = { owner: 'me', repo: 'data', token: 'test-key' };
const salt = newSalt(), key = await makeKey('made up test phrase', salt), wrong = await makeKey('some other phrase', salt);
const sample = () => sampleState('2027-03-01');
const quick = async () => {};
function device(hub, state = sample()) {
  const d = { state, client: github(at, hub.fetch) };
  d.sync = (extra = {}) => syncOnce({ client: d.client, key, salt, pause: quick, merge: r => (d.state = r ? M.mergeState(d.state, r) : d.state), ...extra });
  return d;
}

test('only scrambled data is uploaded, and only the right passphrase opens it', async () => {
  const hub = fakeGitHub(); await device(hub).sync();
  const text = hub.files.get(FILE).text;
  for (const word of ['Lisbon', 'TEST01', 'Passport', 'made up', 'test-key']) assert.ok(!text.includes(word));
  assert.equal(M.stateKey(await unseal(text, key)), M.stateKey(sample()));
  await assert.rejects(unseal(text, wrong), { code: 'passphrase' });
  const e = JSON.parse(text); e.data = (e.data[0] === 'A' ? 'B' : 'A') + e.data.slice(1);
  await assert.rejects(unseal(JSON.stringify(e), key), { code: 'passphrase' });
});
test('a public repository is refused before anything is sent, also later on', async () => {
  const hub = fakeGitHub({ private: false }), d = device(hub);
  await assert.rejects(d.sync(), { code: 'public' });
  assert.equal(hub.files.size, 0); assert.deepEqual(hub.log, ['GET /repos/me/data']);
  hub.private = true; await d.sync(); const { sha } = hub.files.get(FILE);
  hub.private = false; d.state.trips[0].name = 'x'; d.state.trips[0].updatedAt = 99;
  await assert.rejects(d.sync(), { code: 'public' }); assert.equal(hub.files.get(FILE).sha, sha);
});
test('two devices end up the same and then stop uploading', async () => {
  const hub = fakeGitHub(), a = device(hub), b = device(hub, sampleState('2027-03-05'));
  M.putItem(a.state.trips[0], 'packing', { id: 'a1', text: 'Hat', packed: false }, 10);
  M.putItem(b.state.trips[0], 'packing', { id: 'b1', text: 'Map', packed: false }, 11);
  M.removeItem(b.state.trips[0], 'bookings', 'sample-b3', 12);
  await a.sync(); await b.sync(); await a.sync();
  assert.equal(M.stateKey(a.state), M.stateKey(b.state));
  assert.ok(['a1', 'b1'].every(id => a.state.trips[0].packing.some(p => p.id === id)));
  assert.ok(!a.state.trips[0].bookings.some(x => x.id === 'sample-b3'));
  // The sample made on two different days must not be a mix of both dates.
  for (const d of [a, b]) { const t = d.state.trips[0]; assert.equal(t.bookings.find(x => x.id === 'sample-b1').start.date, t.start); }
  const n = hub.uploads;
  assert.deepEqual([await a.sync(), await b.sync(), await a.sync()], ['same', 'same', 'same']); assert.equal(hub.uploads, n);
});
test('an upload that collides with another device is merged and retried', async () => {
  const hub = fakeGitHub(), a = device(hub), b = device(hub); await a.sync();
  M.putItem(a.state.trips[0], 'plan', { ...a.state.trips[0].plan[0], title: 'From A' }, 20);
  M.putItem(b.state.trips[0], 'packing', { id: 'b2', text: 'From B', packed: false }, 21);
  hub.beforeWrite = async () => { hub.beforeWrite = null; await b.sync(); };
  await a.sync(); await b.sync();
  assert.equal(M.stateKey(a.state), M.stateKey(b.state));
  assert.ok(a.state.trips[0].packing.some(p => p.text === 'From B') && b.state.trips[0].plan.some(p => p.title === 'From A'));
});
test('problems are reported and leave trips alone', async () => {
  const hub = fakeGitHub(), d = device(hub), before = M.stateKey(d.state);
  for (const [status, code] of [[401, 'key'], [404, 'access'], [500, 'busy'], [429, 'busy'], [0, 'offline']]) { hub.fail = status; await assert.rejects(d.sync(), { code }); }
  hub.fail = null; await d.sync();
  await assert.rejects(d.sync({ key: wrong }), { code: 'passphrase' });
  hub.readOnly = true; d.state.trips[0].updatedAt = 50; d.state.trips[0].name = 'y'; await assert.rejects(d.sync(), { code: 'access' });
  hub.files.set(FILE, { sha: 'z', text: 'junk' }); await assert.rejects(d.sync(), { code: 'damaged' });
  d.state.trips[0].updatedAt = 1; d.state.trips[0].name = sample().trips[0].name; assert.equal(M.stateKey(d.state), before);
});
test('large files still sync', async () => {
  const hub = fakeGitHub({ bigAfter: 100 }), a = device(hub), b = device(hub, M.emptyState());
  await a.sync(); await b.sync(); assert.equal(M.stateKey(a.state), M.stateKey(b.state));
});
test('restoring an older copy sticks after the next sync', async () => {
  const hub = fakeGitHub(), a = device(hub), b = device(hub), old = structuredClone(a.state);
  M.putItem(a.state.trips[0], 'plan', { ...a.state.trips[0].plan[0], title: 'Changed' }, 30);
  M.putItem(a.state.trips[0], 'packing', { id: 'extra', text: 'Extra', packed: false }, 31);
  M.removeItem(a.state.trips[0], 'bookings', 'sample-b1', 32);
  M.putItem(a.state, 'trips', M.newTrip({ name: 'Second', start: '2027-05-01', end: '2027-05-02', zone: 'Europe/Lisbon' }, 33), 33);
  await a.sync(); await b.sync(); assert.equal(b.state.trips.length, 2);
  a.state = M.asEdit(a.state, old, 40); await a.sync(); await b.sync();
  for (const { state: { trips } } of [a, b]) {
    assert.equal(trips.length, 1); assert.equal(trips[0].plan.find(p => p.id === 'sample-p1').title, 'Dinner near the hotel');
    assert.ok(!trips[0].packing.some(p => p.id === 'extra')); assert.ok(trips[0].bookings.some(x => x.id === 'sample-b1'));
  }
});
test('an edit wins even when this device’s clock is slow', () => {
  const t = sample().trips[0]; M.putItem(t, 'plan', { ...t.plan[0], title: 'one' }, 5000);
  const other = structuredClone(t); M.putItem(t, 'plan', { ...t.plan[0], title: 'two' }, 100);
  assert.equal(M.mergeTrip(other, t).plan.find(p => p.id === 'sample-p1').title, 'two');
  M.removeItem(t, 'plan', 'sample-p1', 100); assert.ok(!M.mergeTrip(other, t).plan.some(p => p.id === 'sample-p1'));
});
