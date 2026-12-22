import { update } from '../js/store.js';
import { h, button, bar, formDialog } from '../js/ui.js';
import { checkTrip, later, newTrip, packed, phase, setCurrency, sortTrips } from '../js/model.js';
import { syncLine } from './sync.js';
import { deviceZone, isZone, showRange, today } from '../js/time.js';
import { CURRENCIES, isCurrency } from '../js/money.js';

export function countdown(trip) {
  const p = phase(trip, today());
  if (p.kind === 'during') return [`Day ${p.day}`, `of ${p.of}`];
  if (p.kind === 'past') return ['Done', ''];
  return [String(p.days), p.days === 1 ? 'day to go' : 'days to go'];
}

export function tripForm(trip) {
  const codes = [...new Set([trip?.currency ?? 'USD', ...CURRENCIES])];
  formDialog({
    title: trip ? 'Edit trip' : 'New trip', saveLabel: trip ? 'Save' : 'Add trip',
    values: trip ?? { name: '', destination: '', start: '', end: '', zone: deviceZone(), currency: 'USD' },
    fields: [
      { key: 'name', label: 'Trip name' }, { key: 'destination', label: 'Destination' },
      { key: 'start', label: 'First day', type: 'date', width: 'half' }, { key: 'end', label: 'Last day', type: 'date', width: 'half' },
      { key: 'zone', label: 'Main time zone there', type: 'zone', hint: 'Used for new plans. Each booking can have its own.' },
      { key: 'currency', label: 'Budget currency', type: 'select', options: codes.map(c => ({ value: c, label: c })), hint: trip ? 'Changing this relabels amounts. It does not convert them.' : '' },
    ],
    check: v => checkTrip(v) ?? (isZone(v.zone) ? null : ['zone', 'Choose a time zone from the list. Try the nearest big city.'])
      ?? (isCurrency(v.currency) ? null : ['currency', 'Choose a currency.']),
    save: async v => {
      const now = Date.now();
      const { name, destination, start, end, zone, currency } = v;
      if (!trip) {
        const made = newTrip({ name, destination, start, end, zone, currency }, now);
        await update(s => { s.trips.push(made); });
        location.hash = `#/trip/${made.id}/overview`;
        return;
      }
      await update(s => {
        const t = s.trips.find(x => x.id === trip.id);
        setCurrency(t, currency);
        Object.assign(t, { name, destination, start, end, zone, updatedAt: later(now, t.updatedAt) });
      });
    },
  });
}

const row = t => h('a', { class: 'card row', href: `#/trip/${t.id}/overview` },
  h('span', { class: 'grow' }, h('strong', {}, t.name), h('span', { class: 'muted' }, showRange(t.start, t.end))),
  h('span', { class: 'muted' }, countdown(t).join(' ')));

export function homeView(state) {
  const { next, upcoming, past } = sortTrips(state.trips, today());
  const section = (title, trips) => trips.length > 0 && [h('h2', {}, title), h('div', { class: 'stack' }, trips.map(row))];
  let hero;
  if (next) {
    const [big, small] = countdown(next), p = packed(next);
    hero = h('a', { class: 'card hero', href: `#/trip/${next.id}/overview` },
      h('span', { class: 'muted' }, phase(next, today()).kind === 'during' ? 'Happening now' : 'Next trip'),
      h('strong', { class: 'hero-name' }, next.name),
      h('span', { class: 'count' }, h('b', {}, big), ' ', small),
      h('span', {}, showRange(next.start, next.end)),
      p.total > 0 && h('span', { class: 'hero-pack' }, bar(p.done, p.total, `${p.done} of ${p.total} packed`), h('span', { class: 'muted' }, `${p.done} of ${p.total} packed`)));
  } else {
    hero = h('div', { class: 'card empty' }, h('h2', {}, 'No trips coming up'), h('p', {}, 'Add your next trip to start the countdown.'));
  }
  return {
    content: h('div', { class: 'columns' }, h('div', {}, hero, syncLine()), h('div', {}, section('Later', upcoming), section('Past trips', past))),
    add: button('Add trip', () => tripForm(), { kind: 'primary fab', glyph: 'plus' }),
  };
}
