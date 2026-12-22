import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import * as T from '../app/js/time.js';
import * as M from '../app/js/model.js';
import { parseMoney } from '../app/js/money.js';
import { sampleState } from '../app/js/sample.js';

const at = (date, time, zone) => ({ date, time, zone });
const sample = () => sampleState('2027-03-01');

test('flight duration counts time zones and date line', () => {
  assert.equal(T.duration(at('2027-06-01', '21:30', 'America/New_York'), at('2027-06-02', '09:25', 'Europe/Lisbon')), '6 h 55 min');
  // Lands "before" it left on the local clock.
  assert.equal(T.duration(at('2027-06-01', '17:00', 'Asia/Tokyo'), at('2027-06-01', '11:00', 'America/Los_Angeles')), '10 h');
});
test('clock changes', () => {
  assert.equal(T.duration(at('2027-03-27', '23:00', 'Europe/London'), at('2027-03-28', '03:00', 'Europe/London')), '3 h');
  assert.equal(T.resolve(at('2027-03-28', '01:30', 'Europe/London')).exists, false);
  assert.equal(T.resolve(at('2027-10-31', '01:30', 'Europe/London')).ms, Date.parse('2027-10-31T00:30Z'));
  assert.match(T.zoneLabel(at('2027-01-05', '10:00', 'Asia/Kolkata')), /UTC\+5:30$/);
});
test('shown and stored times do not depend on the device time zone', () => {
  const code = `import * as T from './app/js/time.js'; import * as M from './app/js/model.js'; import {sampleState} from './app/js/sample.js';
    const t = sampleState('2027-03-01').trips[0];
    console.log(JSON.stringify([M.buildDays(t), t.bookings.map(b => [T.showTime(b.start.time), T.showDate(b.start.date), T.zoneLabel(b.start), T.duration(b.start, b.end)])]));`;
  const run = TZ => execFileSync(process.execPath, ['--input-type=module', '-e', code], { env: { ...process.env, TZ }, encoding: 'utf8' });
  const base = run('UTC');
  assert.ok(base.includes('sample-b1'));
  for (const tz of ['Pacific/Kiritimati', 'America/Los_Angeles', 'Asia/Kolkata']) assert.equal(run(tz), base);
});
test('finding a zone by city', () => {
  assert.equal(T.findZone('new york'), 'America/New_York');
  assert.equal(T.findZone('Europe/Lisbon'), 'Europe/Lisbon');
  assert.equal(T.findZone('nowhere'), null);
});
test('booking checks', () => {
  const b = { title: 'x', start: at('2027-06-01', '17:00', 'Asia/Tokyo'), end: at('2027-06-01', '11:00', 'America/Los_Angeles') };
  assert.equal(M.checkBooking(b), null);
  assert.equal(M.checkBooking({ ...b, end: at('2027-06-01', '11:00', 'Asia/Tokyo') })[0], 'eTime');
});
test('countdown', () => {
  const t = { start: '2027-03-30', end: '2027-04-02' };
  assert.deepEqual(M.phase(t, '2027-03-27'), { kind: 'before', days: 3 });
  assert.deepEqual(M.phase(t, '2027-03-30'), { kind: 'during', day: 1, of: 4 });
  assert.equal(M.phase(t, '2027-04-03').kind, 'past');
});
test('day plan: overnight flight, hotel nights, order, items outside the dates', () => {
  const { trips: [t] } = sample();
  let days = M.buildDays(t);
  assert.equal(days.length, 8);
  assert.deepEqual(days[1].events.map(e => e.item.id + (e.part ?? '')), ['sample-b1end', 'sample-b2start', 'sample-p1']);
  assert.deepEqual(days[2].stays.map(s => s.id), ['sample-b2']);
  assert.equal(days[2].events[0].item.time, '');
  assert.deepEqual(days[4].events.map(e => e.item.id), ['sample-b2', 'sample-b3', 'sample-b4']);
  t.end = T.addDays(t.end, -1);
  days = M.buildDays(t);
  assert.equal(days.at(-1).outside, true);
  assert.ok(days.at(-1).events.length);
});
test('money', () => {
  for (const [s, c, n] of [['1,234.50', 'EUR', 123450], ['1.234,50', 'EUR', 123450], ['12,50', 'EUR', 1250], ['1,234', 'USD', 123400], ['1500', 'JPY', 1500], ['19.99', 'USD', 1999]]) assert.equal(parseMoney(s, c), n, s);
  for (const s of ['', '-5', 'abc', '1.2.3', '5.999']) assert.equal(parseMoney(s, 'EUR'), null, s);
  assert.equal(parseMoney('5.5', 'JPY'), null);
  const { trips: [t] } = sample();
  M.setCurrency(t, 'JPY');
  assert.equal(t.budget[0].planned, 720);
  const b = M.budgetTotals(sample().trips[0]);
  assert.deepEqual([b.planned, b.spent, b.lines[0].spent, b.unplanned], [208000, 88350, 68350, 0]);
});
test('reusable list skips what is already there', () => {
  const s = sample();
  assert.equal(M.applyList(s.trips[0], s.lists[0], 5), 3);
  assert.equal(M.applyList(s.trips[0], s.lists[0], 6), 0);
});
test('merge keeps separate edits, newest wins, deletions stick', () => {
  const pc = sample(), phone = sample();
  const [a] = pc.trips, [b] = phone.trips;
  M.putItem(a, 'packing', { id: 'new-a', text: 'Hat', packed: false }, 10);
  M.putItem(b, 'packing', { ...b.packing[1], packed: true }, 11);
  M.putItem(a, 'plan', { ...a.plan[0], title: 'Old' }, 12);
  M.putItem(b, 'plan', { ...b.plan[0], title: 'Newer' }, 13);
  M.removeItem(a, 'bookings', 'sample-b3', 14);
  b.notes = 'phone notes'; b.notesAt = 15;
  a.name = 'Renamed'; a.updatedAt = 16;
  for (const m of [M.mergeState(pc, phone), M.mergeState(phone, pc)]) {
    const [t] = m.trips;
    assert.ok(t.packing.some(p => p.id === 'new-a'));
    assert.equal(t.packing.find(p => p.id === 'sample-k2').packed, true);
    assert.equal(t.plan.find(p => p.id === 'sample-p1').title, 'Newer');
    assert.ok(!t.bookings.some(x => x.id === 'sample-b3'));
    assert.equal(t.notes, 'phone notes');
    assert.equal(t.name, 'Renamed');
    assert.deepEqual(M.diffStates(m, M.mergeState(m, phone)), { added: 0, changed: 0, removed: 0 });
  }
});
test('merge: deleted trip stays deleted unless changed later', () => {
  const pc = sample(), phone = sample();
  M.removeItem(pc, 'trips', 'sample-trip', 20);
  assert.equal(M.mergeState(phone, pc).trips.length, 0);
  M.putItem(phone.trips[0], 'packing', { id: 'late', text: 'x', packed: false }, 21);
  assert.equal(M.mergeState(pc, phone).trips.length, 1);
});
test('merge across a currency change keeps face values', () => {
  const a = sample().trips[0], b = sample().trips[0];
  M.setCurrency(a, 'JPY'); a.updatedAt = 9;
  assert.equal(M.mergeTrip(b, a).budget[0].planned, 720);
  assert.equal(M.mergeTrip(a, b).budget[0].planned, 720);
});
test('files round-trip exactly and can restore', () => {
  const s = sample();
  const backup = M.readFile(JSON.stringify(M.backupFile(s, 1)));
  assert.deepEqual(M.applyFile(M.emptyState(), backup, 'replace', 1), s);
  const one = M.readFile(JSON.stringify(M.tripFile(s.trips[0], 1)));
  assert.deepEqual(M.applyFile(M.emptyState(), one, 'merge', 1).trips, s.trips);
  const gone = sample(); M.removeItem(gone, 'trips', 'sample-trip', 50);
  assert.equal(M.applyFile(gone, one, 'merge', 60).trips.length, 1);
});
test('bad files are refused', () => {
  const file = change => { const f = JSON.parse(JSON.stringify(M.tripFile(sample().trips[0], 1))); change(f); return JSON.stringify(f); };
  for (const raw of ['hello', '{}', 'null', JSON.stringify(M.summaryFile(sample(), '2027-03-01', 1)),
    file(f => { f.version = 2; }), file(f => { f.trip.start = '2027-02-31'; }), file(f => { f.trip.bookings[0].start.zone = 'Mars/Base'; }),
    file(f => { f.trip.budget[0].planned = 'lots'; }), file(f => { f.trip.id = '<img>'; })]) assert.throws(() => M.readFile(raw));
  assert.equal(M.readFile(file(f => { f.trip.evil = 1; })).trip.evil, undefined);
});
test('Life Hub summary leaves out private details', () => {
  const s = JSON.stringify(M.summaryFile(sample(), '2027-03-01', 1));
  assert.ok(s.includes('"planned":2080'));
  for (const word of ['TEST01', 'made-up trip', 'Sample Hotel', 'Passport']) assert.ok(!s.includes(word));
});
