import { h, button, icon, formDialog } from '../js/ui.js';
import { buildDays, newId } from '../js/model.js';
import { isDate, isTime, isZone, resolve, showDate, showTime, today, zoneLabel } from '../js/time.js';
import { bookingForm, deleteItem, saveItem, words } from './bookings.js';

function planForm(trip, plan, date) {
  const now = today();
  const start = date ?? (now >= trip.start && now <= trip.end ? now : trip.start);
  formDialog({
    title: plan ? 'Edit plan' : 'New plan', values: plan ?? { title: '', date: start, time: '', zone: trip.zone, place: '', notes: '' },
    fields: [
      { key: 'title', label: 'What are you doing?' }, { key: 'date', label: 'Day', type: 'date', width: 'half' },
      { key: 'time', label: 'Local time (optional)', type: 'time', width: 'half' }, { key: 'place', label: 'Place' },
      { key: 'zone', label: 'Time zone there', type: 'zone' }, { key: 'notes', label: 'Notes', type: 'textarea' },
    ],
    check: v => {
      if (!v.title) return ['title', 'Say what you are doing.'];
      if (!isDate(v.date)) return ['date', 'Choose a day.'];
      if (!isZone(v.zone)) return ['zone', 'Choose a time zone from the list. Try the nearest big city.'];
      if (isTime(v.time) && !resolve(v).exists) return ['time', 'That time does not exist there: the clocks go forward that night.'];
      return null;
    },
    save: v => saveItem(trip.id, 'plan', { id: plan?.id ?? newId(), title: v.title, date: v.date, time: v.time, zone: v.zone, place: v.place, notes: v.notes }),
    remove: plan && (() => deleteItem(trip.id, 'plan', plan, 'Plan')),
  });
}

function eventRow(trip, e) {
  const x = e.item;
  let label = x.title, detail = x.place, time = e.at && showTime(e.at.time);
  if (e.kind === 'booking') {
    const w = words(x.type);
    const route = x.to ? [x.from, x.to].filter(Boolean).join(' to ') : x.from;
    if (e.part === 'whole') { detail = route; if (x.end) time += ` – ${showTime(x.end.time)}`; }
    else { label = `${w[e.part]}: ${x.title}`; detail = route; }
  }
  // Name the zone whenever it differs from the trip's main one.
  const zones = [e.at, e.part === 'whole' && x.end].filter(Boolean);
  const names = [...new Set(zones.filter(() => zones.some(z => z.zone !== trip.zone)).map(zoneLabel))].join(' to ');
  return h('button', { type: 'button', class: 'event', id: `e-${x.id}-${e.part ?? ''}`, onclick: () => (e.kind === 'plan' ? planForm(trip, x) : bookingForm(trip, x)) },
    h('span', { class: 'event-time' }, time ?? 'Any time'),
    h('span', { class: 'grow' }, h('strong', {}, label), detail && h('span', { class: 'muted' }, detail), names && h('span', { class: 'muted small' }, names), e.kind === 'plan' && x.notes && h('span', { class: 'muted pre' }, x.notes)),
    e.kind === 'booking' && icon(x.type));
}

export function daysView(trip) {
  const now = today();
  return {
    content: h('div', { class: 'stack' }, buildDays(trip).map(d => h('section', { class: 'card day' + (d.date === now ? ' today' : '') },
      h('div', { class: 'day-head' },
        h('h2', {}, showDate(d.date, { weekday: 'long', day: 'numeric', month: 'long' })), d.date === now && h('span', { class: 'tag' }, 'Today'), d.outside && h('span', { class: 'muted small' }, 'Outside the trip dates')),
      d.stays.map(s => h('p', { class: 'muted stay' }, icon('hotel'), `Staying at ${s.title}`)),
      d.events.map(e => eventRow(trip, e)),
      button('Add to this day', () => planForm(trip, null, d.date), { kind: 'quiet', glyph: 'plus', 'aria-label': `Add to ${showDate(d.date)}` })))),
    add: button('Add plan', () => planForm(trip), { kind: 'primary fab', glyph: 'plus' }),
  };
}
