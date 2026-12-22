import { addDays, daysBetween, instant, isDate, isTime, isZone, resolve } from './time.js';
import { digits, isCurrency, rescale } from './money.js';

export const VERSION = 1;
export const COLLECTIONS = ['bookings', 'plan', 'budget', 'expenses', 'packing'];
export const TYPES = ['flight', 'hotel', 'train', 'other'];
export const CATEGORIES = ['Travel', 'Stay', 'Food', 'Activities', 'Shopping', 'Other'];

export const newId = () => crypto.randomUUID();
export const emptyState = () => ({ version: VERSION, trips: [], lists: [], deleted: {} });
export const newTrip = (fields, now) => ({
  id: newId(), name: '', destination: '', start: '', end: '', zone: '', currency: 'USD',
  notes: '', notesAt: now, bookings: [], plan: [], budget: [], expenses: [], packing: [],
  deleted: {}, ...fields, updatedAt: now,
});

// ---- Editing -------------------------------------------------------------

// A new edit always counts as later than what it replaces, even if this
// device's clock runs behind the one that made the earlier edit.
export const later = (now, previous = 0) => Math.max(now, previous + 1);

export function putItem(holder, coll, item, now) {
  const i = holder[coll].findIndex(x => x.id === item.id);
  const next = { ...item, updatedAt: later(now, Math.max(holder[coll][i]?.updatedAt ?? 0, holder.deleted[item.id] ?? 0)) };
  if (i < 0) holder[coll].push(next); else holder[coll][i] = next;
  delete holder.deleted[item.id];
  return next;
}
// Deletions are remembered so a later merge does not bring the item back.
export function removeItem(holder, coll, id, now) {
  const old = holder[coll].find(x => x.id === id);
  holder[coll] = holder[coll].filter(x => x.id !== id);
  holder.deleted[id] = Math.max(now, !old ? 0 : coll === 'trips' ? lastChange(old) : old.updatedAt);
}
export function setCurrency(trip, currency) {
  if (trip.currency === currency) return trip;
  const from = trip.currency;
  if (digits(from) !== digits(currency)) {
    for (const b of trip.budget) b.planned = rescale(b.planned, from, currency);
    for (const e of trip.expenses) e.amount = rescale(e.amount, from, currency);
  }
  trip.currency = currency;
  return trip;
}

// ---- Checks (return an error message, or null) ---------------------------

export function checkTrip(t) {
  if (!t.name) return ['name', 'Give the trip a name.'];
  if (!isDate(t.start)) return ['start', 'Choose a start date.'];
  if (!isDate(t.end)) return ['end', 'Choose an end date.'];
  if (t.end < t.start) return ['end', 'The end date is before the start date.'];
  if (daysBetween(t.start, t.end) > 366) return ['end', 'Trips can be up to a year long.'];
  return null;
}
export function checkBooking(b) {
  if (!b.title) return ['title', 'Add a name for this booking.'];
  for (const [key, side] of [['s', 'start'], ['e', 'end']]) {
    const m = b[side];
    if (!m) continue;
    if (!isDate(m.date)) return [key + 'Date', 'Choose a date.'];
    if (!isTime(m.time)) return [key + 'Time', 'Choose a time.'];
    if (!isZone(m.zone)) return [key + 'Zone', 'Choose a time zone from the list. Try the nearest big city.'];
    if (!resolve(m).exists) return [key + 'Time', 'That time does not exist there: the clocks go forward that night.'];
  }
  if (b.end && instant(b.end) <= instant(b.start)) {
    return ['eTime', 'This ends before it starts, once time zones are counted. Check the dates and zones.'];
  }
  return null;
}

// ---- Views of the data ---------------------------------------------------

export function phase(trip, today) {
  if (today < trip.start) return { kind: 'before', days: daysBetween(today, trip.start) };
  if (today > trip.end) return { kind: 'past' };
  return { kind: 'during', day: daysBetween(trip.start, today) + 1, of: daysBetween(trip.start, trip.end) + 1 };
}
export function sortTrips(trips, today) {
  const byStart = (a, b) => a.start.localeCompare(b.start) || a.name.localeCompare(b.name);
  const current = trips.filter(t => t.end >= today).sort(byStart);
  const past = trips.filter(t => t.end < today).sort((a, b) => byStart(b, a));
  return { next: current[0] ?? null, upcoming: current.slice(1), past };
}
export const sortBookings = trip => [...trip.bookings].sort((a, b) => instant(a.start) - instant(b.start));
export const nextBooking = (trip, nowMs) => sortBookings(trip).find(b => instant(b.start) > nowMs) ?? null;

export function buildDays(trip) {
  const days = new Map();
  const day = date => {
    if (!days.has(date)) days.set(date, { date, outside: date < trip.start || date > trip.end, stays: [], events: [] });
    return days.get(date);
  };
  for (let d = trip.start; d <= trip.end; d = addDays(d, 1)) day(d);

  for (const b of trip.bookings) {
    const oneRow = b.type !== 'hotel' && (!b.end || b.end.date === b.start.date);
    if (oneRow) {
      day(b.start.date).events.push({ kind: 'booking', part: 'whole', item: b, at: b.start, ms: instant(b.start) });
      continue;
    }
    day(b.start.date).events.push({ kind: 'booking', part: 'start', item: b, at: b.start, ms: instant(b.start) });
    if (!b.end) continue;
    day(b.end.date).events.push({ kind: 'booking', part: 'end', item: b, at: b.end, ms: instant(b.end) });
    if (b.type === 'hotel') {
      for (const [date, d] of days) if (date > b.start.date && date < b.end.date) d.stays.push(b);
    }
  }
  for (const p of trip.plan) {
    const at = p.time ? { date: p.date, time: p.time, zone: p.zone } : null;
    day(p.date).events.push({ kind: 'plan', item: p, at, ms: at ? instant(at) : -Infinity });
  }
  // Sorted by the real moment, so a flight across time zones stays in order.
  for (const d of days.values()) d.events.sort((a, b) => (a.ms === b.ms ? 0 : a.ms - b.ms));
  return [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export function budgetTotals(trip) {
  const lines = trip.budget.map(line => ({
    line, spent: trip.expenses.filter(e => e.lineId === line.id).reduce((n, e) => n + e.amount, 0),
  }));
  const known = new Set(trip.budget.map(l => l.id));
  return {
    lines,
    planned: trip.budget.reduce((n, l) => n + l.planned, 0),
    spent: trip.expenses.reduce((n, e) => n + e.amount, 0),
    unplanned: trip.expenses.filter(e => !known.has(e.lineId)).reduce((n, e) => n + e.amount, 0),
  };
}
export const packed = trip => ({ done: trip.packing.filter(p => p.packed).length, total: trip.packing.length });

// ---- Reusable packing lists ----------------------------------------------

const sameText = s => s.trim().toLowerCase();
export function applyList(trip, list, now) {
  const have = new Set(trip.packing.map(p => sameText(p.text)));
  let added = 0;
  for (const item of list.items) {
    if (have.has(sameText(item.text))) continue;
    have.add(sameText(item.text));
    putItem(trip, 'packing', { id: newId(), text: item.text, packed: false }, now);
    added++;
  }
  return added;
}
export const listFromTrip = (trip, name) => ({
  id: newId(), name, items: trip.packing.map(p => ({ id: newId(), text: p.text })),
});

// ---- Merging two copies --------------------------------------------------

// The same text for the same content, whatever order it was stored in.
const canon = v => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x)
  ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
const byId = items => [...items].sort((a, b) => (a.id < b.id ? -1 : 1));
export const stateKey = s => canon({
  deleted: s.deleted, lists: byId(s.lists),
  trips: byId(s.trips).map(t => ({ ...t, ...Object.fromEntries(COLLECTIONS.map(c => [c, byId(t[c])])) })),
});
const ownFields = ({ deleted, notes, notesAt, bookings, plan, budget, expenses, packing, ...own }) => own;

// Newest wins. On an exact tie every device must pick the same one, or two
// devices would keep overwriting each other for ever.
function newest(a, b, at = 'updatedAt', view = x => x) {
  if (a[at] !== b[at]) return b[at] > a[at] ? b : a;
  return canon(view(b)) > canon(view(a)) ? b : a;
}

function mergeDeleted(a, b) {
  const out = { ...a };
  for (const [id, at] of Object.entries(b)) out[id] = Math.max(out[id] ?? 0, at);
  return out;
}
function mergeItems(mine, theirs, deleted) {
  const out = new Map(mine.map(x => [x.id, x]));
  for (const t of theirs) {
    const m = out.get(t.id);
    out.set(t.id, m ? newest(m, t) : t);
  }
  return [...out.values()].filter(x => {
    if ((deleted[x.id] ?? 0) >= x.updatedAt) return false;
    delete deleted[x.id];
    return true;
  });
}
export function mergeTrip(mine, theirs) {
  const a = structuredClone(mine), b = structuredClone(theirs);
  const winner = newest(a, b, 'updatedAt', ownFields);
  const out = { ...winner };
  setCurrency(a, winner.currency); setCurrency(b, winner.currency);
  const noted = newest(a, b, 'notesAt', t => t.notes);
  out.notes = noted.notes; out.notesAt = noted.notesAt;
  out.deleted = mergeDeleted(a.deleted, b.deleted);
  for (const c of COLLECTIONS) out[c] = mergeItems(a[c], b[c], out.deleted);
  return out;
}
export const lastChange = t =>
  Math.max(t.updatedAt, t.notesAt, ...COLLECTIONS.flatMap(c => t[c].map(x => x.updatedAt)), ...Object.values(t.deleted));

export function mergeState(mine, theirs) {
  const deleted = mergeDeleted(mine.deleted, theirs.deleted);
  const trips = new Map(mine.trips.map(t => [t.id, t]));
  for (const t of theirs.trips) trips.set(t.id, trips.has(t.id) ? mergeTrip(trips.get(t.id), t) : structuredClone(t));
  const keep = [...trips.values()].filter(t => {
    if ((deleted[t.id] ?? 0) >= lastChange(t)) return false;
    delete deleted[t.id];
    return true;
  });
  const lists = mergeItems(structuredClone(mine.lists), structuredClone(theirs.lists), deleted);
  return { version: VERSION, trips: keep, lists, deleted };
}

// Turns "swap everything for this older copy" into ordinary edits made now.
// Without this, the next merge would bring the newer entries straight back.
export function asEdit(before, after, now) {
  const out = structuredClone(after);
  const restamp = (prev, next, tomb, view) => {
    if (!prev) return tomb === undefined ? next.updatedAt : later(now, tomb);
    const same = canon({ ...view(prev), updatedAt: 0 }) === canon({ ...view(next), updatedAt: 0 });
    return same ? Math.max(prev.updatedAt, next.updatedAt) : later(now, prev.updatedAt);
  };
  const holder = (prev, next, coll, view = x => x) => {
    const old = new Map(prev[coll].map(x => [x.id, x]));
    for (const x of next[coll]) { x.updatedAt = restamp(old.get(x.id), x, prev.deleted[x.id], view); old.delete(x.id); }
    for (const x of old.values()) next.deleted[x.id] = Math.max(now, coll === 'trips' ? lastChange(x) : x.updatedAt);
    for (const x of next[coll]) delete next.deleted[x.id];
  };
  out.deleted = mergeDeleted(before.deleted, out.deleted);
  for (const t of out.trips) {
    const prev = before.trips.find(x => x.id === t.id);
    if (!prev) continue;
    t.deleted = mergeDeleted(prev.deleted, t.deleted);
    for (const c of COLLECTIONS) holder(prev, t, c);
    t.notesAt = t.notes === prev.notes ? Math.max(prev.notesAt, t.notesAt) : later(now, prev.notesAt);
  }
  holder(before, out, 'trips', ownFields);
  holder(before, out, 'lists');
  return out;
}

// What an import would change, for the preview.
export function diffStates(before, after) {
  const flat = s => {
    const m = new Map();
    for (const l of s.lists) m.set('l' + l.id, JSON.stringify(l));
    for (const t of s.trips) {
      const { deleted, notesAt, updatedAt, bookings, plan, budget, expenses, packing, ...own } = t;
      m.set('t' + t.id, JSON.stringify(Object.entries(own).sort()));
      for (const c of COLLECTIONS) for (const x of t[c]) m.set(t.id + x.id, JSON.stringify(Object.entries(x).sort()));
    }
    return m;
  };
  const a = flat(before), b = flat(after);
  let added = 0, changed = 0, removed = 0;
  for (const [k, v] of b) if (!a.has(k)) added++; else if (a.get(k) !== v) changed++;
  for (const k of a.keys()) if (!b.has(k)) removed++;
  return { added, changed, removed };
}

// ---- Files ---------------------------------------------------------------

export const tripFile = (trip, now) => ({ app: 'trip-board', kind: 'trip', version: VERSION, exportedAt: new Date(now).toISOString(), trip });
export const backupFile = (state, now) => ({ app: 'trip-board', kind: 'backup', version: VERSION, exportedAt: new Date(now).toISOString(), state });

// Small file for the Life Hub overview. No notes, bookings or references.
export function summaryFile(state, today, now) {
  const { next, upcoming } = sortTrips(state.trips, today);
  const brief = t => {
    const b = budgetTotals(t), p = packed(t), unit = 10 ** digits(t.currency);
    return {
      name: t.name, destination: t.destination, startDate: t.start, endDate: t.end,
      packing: { packed: p.done, total: p.total },
      budget: { currency: t.currency, planned: b.planned / unit, spent: b.spent / unit },
    };
  };
  return {
    app: 'trip-board', kind: 'summary', version: VERSION, generatedAt: new Date(now).toISOString(),
    nextTrip: next && brief(next), laterTrips: upcoming.length,
  };
}

// Reading a file: keep only known fields of the right type, refuse the rest.
class BadFile extends Error {}
const bad = msg => { throw new BadFile(msg); };
const text = (v, max = 500) => (typeof v === 'string' ? v.slice(0, max) : '');
const id = v => (typeof v === 'string' && /^[\w-]{1,64}$/.test(v) && v !== '__proto__' ? v : bad('An entry in this file has no valid id.'));
const stamp = v => (Number.isFinite(v) && v >= 0 ? v : 0);
const amount = v => (Number.isSafeInteger(v) && v >= 0 ? v : bad('This file contains an amount that is not valid.'));
const array = v => (v === undefined ? [] : Array.isArray(v) ? v : bad('This file is damaged.'));
const object = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : bad('This file is damaged.'));
const date = v => (isDate(v) ? v : bad('This file contains a date that is not valid.'));
const zone = v => (isZone(v) ? v : bad('This file uses a time zone this device does not know.'));
const moment = v => { object(v); return { date: date(v.date), time: isTime(v.time) ? v.time : bad('This file contains a time that is not valid.'), zone: zone(v.zone) }; };
const tombs = v => Object.fromEntries(Object.entries(object(v ?? {})).map(([k, at]) => [id(k), stamp(at)]));

const readers = {
  bookings: b => ({ type: TYPES.includes(b.type) ? b.type : 'other', title: text(b.title), from: text(b.from), to: text(b.to), start: moment(b.start), end: b.end ? moment(b.end) : null, ref: text(b.ref), notes: text(b.notes, 5000) }),
  plan: p => ({ date: date(p.date), time: isTime(p.time) ? p.time : '', zone: zone(p.zone), title: text(p.title), place: text(p.place), notes: text(p.notes, 5000) }),
  budget: b => ({ category: CATEGORIES.includes(b.category) ? b.category : 'Other', label: text(b.label), planned: amount(b.planned) }),
  expenses: e => ({ lineId: e.lineId ? id(e.lineId) : '', label: text(e.label), amount: amount(e.amount), date: date(e.date) }),
  packing: p => ({ text: text(p.text), packed: p.packed === true }),
};
export function cleanTrip(t) {
  object(t);
  const out = {
    id: id(t.id), name: text(t.name) || 'Untitled trip', destination: text(t.destination),
    start: date(t.start), end: date(t.end), zone: zone(t.zone),
    currency: isCurrency(t.currency) ? t.currency : bad('This file uses a currency this device does not know.'),
    notes: text(t.notes, 100000), notesAt: stamp(t.notesAt), updatedAt: stamp(t.updatedAt), deleted: tombs(t.deleted),
  };
  if (checkTrip(out)) bad('This file contains a trip whose dates do not work.');
  for (const c of COLLECTIONS) {
    out[c] = array(t[c]).map(x => { object(x); return { id: id(x.id), ...readers[c](x), updatedAt: stamp(x.updatedAt) }; });
  }
  return out;
}
export function cleanState(s) {
  object(s);
  return {
    version: VERSION, trips: array(s.trips).map(cleanTrip), deleted: tombs(s.deleted),
    lists: array(s.lists).map(l => {
      object(l);
      return { id: id(l.id), name: text(l.name) || 'Packing list', updatedAt: stamp(l.updatedAt), items: array(l.items).map(i => { object(i); return { id: id(i.id), text: text(i.text) }; }) };
    }),
  };
}
export function readFile(raw) {
  let f;
  try { f = JSON.parse(raw); } catch { bad('This is not a Trip Board file.'); }
  if (!f || f.app !== 'trip-board') bad('This is not a Trip Board file.');
  if (f.kind === 'summary') bad('This is a Life Hub summary. It does not contain your trips, so it cannot be imported.');
  if (!(f.version <= VERSION)) bad('This file comes from a newer Trip Board. Update this device first.');
  const base = { kind: f.kind, exportedAt: text(f.exportedAt, 40) };
  if (f.kind === 'trip') return { ...base, trip: cleanTrip(f.trip) };
  if (f.kind === 'backup') return { ...base, state: cleanState(f.state) };
  bad('This is not a Trip Board file.');
}

// mode: 'merge' or 'replace'. A single trip only ever touches that trip.
export function applyFile(state, file, mode, now) {
  if (file.kind === 'backup') return mode === 'replace' ? asEdit(state, file.state, now) : mergeState(state, file.state);
  const out = structuredClone(state);
  const i = out.trips.findIndex(t => t.id === file.trip.id);
  if (i < 0) {
    const trip = structuredClone(file.trip);
    // Importing a trip you once deleted is a clear wish to have it back.
    if (out.deleted[trip.id]) { trip.updatedAt = later(now, out.deleted[trip.id]); delete out.deleted[trip.id]; }
    out.trips.push(trip);
  } else out.trips[i] = mode === 'replace' ? structuredClone(file.trip) : mergeTrip(out.trips[i], file.trip);
  return mode === 'replace' ? asEdit(state, out, now) : out;
}
