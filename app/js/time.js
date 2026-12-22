// Every booking time is stored as what the clock on the wall says there:
// { date: '2027-04-12', time: '10:35', zone: 'Europe/Lisbon' }.
// It is only turned into a real instant for sorting and durations, so moving
// the device to another time zone never changes what is shown.

const DAY = 86400000;
const formatters = new Map();

export function isZone(zone) {
  if (typeof zone !== 'string' || !/^[A-Za-z]/.test(zone)) return false;
  try { new Intl.DateTimeFormat('en', { timeZone: zone }); return true; } catch { return false; }
}

export const allZones = () => Intl.supportedValuesOf('timeZone');
export const deviceZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
export const zoneCity = zone => zone.split('/').pop().replaceAll('_', ' ');

// Accepts "Europe/Lisbon", "lisbon" or "new york". Returns null if unknown.
export function findZone(text) {
  const wanted = String(text ?? '').trim().toLowerCase().replace(/\s+/g, '_');
  if (!wanted) return null;
  const zones = allZones();
  const exact = zones.find(z => z.toLowerCase() === wanted);
  if (exact) return exact;
  const city = zones.filter(z => z.toLowerCase().split('/').pop() === wanted);
  if (city.length === 1) return city[0];
  return wanted.includes('/') && isZone(text.trim()) ? text.trim() : null;
}

export function isDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !isNaN(d) && d.toISOString().slice(0, 10) === s;
}
export const isTime = s => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

const dayMs = date => Date.parse(date + 'T00:00:00Z');
export const addDays = (date, n) => new Date(dayMs(date) + n * DAY).toISOString().slice(0, 10);
export const daysBetween = (a, b) => Math.round((dayMs(b) - dayMs(a)) / DAY);

// Today's calendar date on this device.
export function today(now = new Date()) {
  const p = n => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

export function offsetMinutes(ms, zone) {
  let f = formatters.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric',
      hour: 'numeric', minute: 'numeric', second: 'numeric',
    });
    formatters.set(zone, f);
  }
  const p = Object.fromEntries(f.formatToParts(ms).map(x => [x.type, +x.value]));
  const wall = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((wall - Math.floor(ms / 1000) * 1000) / 60000);
}

// Returns { ms, exists }. `exists` is false for the hour skipped when clocks
// go forward. When clocks go back and a time happens twice, the first is used.
export function resolve({ date, time, zone }) {
  const wall = Date.parse(`${date}T${time}:00Z`);
  const before = offsetMinutes(wall - DAY, zone);
  const after = offsetMinutes(wall + DAY, zone);
  const matches = [before, after]
    .map(off => ({ off, ms: wall - off * 60000 }))
    .filter(c => offsetMinutes(c.ms, zone) === c.off)
    .map(c => c.ms);
  if (matches.length) return { ms: Math.min(...matches), exists: true };
  return { ms: wall - before * 60000, exists: false };
}
export const instant = moment => resolve(moment).ms;

export function zoneLabel(moment) {
  const off = offsetMinutes(instant(moment), moment.zone);
  const abs = Math.abs(off);
  const mins = abs % 60 ? ':' + String(abs % 60).padStart(2, '0') : '';
  const utc = off === 0 ? 'UTC' : `UTC${off < 0 ? '−' : '+'}${Math.floor(abs / 60)}${mins}`;
  return `${zoneCity(moment.zone)} time, ${utc}`;
}

export function duration(start, end) {
  const mins = Math.round((instant(end) - instant(start)) / 60000);
  const h = Math.floor(mins / 60), m = mins % 60;
  return [h && `${h} h`, (m || !h) && `${m} min`].filter(Boolean).join(' ');
}

// Formatting always runs in UTC on the wall-clock digits, never the device zone.
export const showTime = time =>
  new Intl.DateTimeFormat(undefined, { timeZone: 'UTC', timeStyle: 'short' }).format(Date.parse(`2000-01-01T${time}:00Z`));
export const showDate = (date, opts = { weekday: 'short', day: 'numeric', month: 'short' }) =>
  new Intl.DateTimeFormat(undefined, { timeZone: 'UTC', ...opts }).format(dayMs(date));
export const showRange = (a, b) =>
  new Intl.DateTimeFormat(undefined, { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' }).formatRange(dayMs(a), dayMs(b));
