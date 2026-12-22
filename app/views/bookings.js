import { update } from '../js/store.js';
import { h, button, icon, formDialog, toast, failed } from '../js/ui.js';
import { checkBooking, newId, putItem, removeItem, sortBookings } from '../js/model.js';
import { duration, showDate, showTime, zoneLabel } from '../js/time.js';

// Save or delete one entry of a trip. Used by every trip page.
export const saveItem = (tripId, coll, item) =>
  update(s => { const t = s.trips.find(x => x.id === tripId); if (!t) throw new Error('Trip is gone'); putItem(t, coll, item, Date.now()); });
export async function deleteItem(tripId, coll, item, label) {
  try {
    await update(s => { const t = s.trips.find(x => x.id === tripId); if (t) removeItem(t, coll, item.id, Date.now()); });
    toast(`${label} deleted`, () => saveItem(tripId, coll, item).catch(failed));
  } catch (e) { failed(e); }
}

const WORDS = {
  flight: { title: 'Airline and flight number', from: 'From', to: 'To', start: 'Departs', end: 'Arrives' },
  train: { title: 'Train', from: 'From', to: 'To', start: 'Departs', end: 'Arrives' },
  hotel: { title: 'Hotel name', from: 'Address', start: 'Check in', end: 'Check out' },
  other: { title: 'What is it?', from: 'Place', start: 'Starts', end: 'Ends' },
};
export const words = type => WORDS[type];
const travels = type => type === 'flight' || type === 'train';

export function bookingForm(trip, booking) {
  const b = booking;
  const values = {
    type: b?.type ?? 'flight', title: b?.title, from: b?.from, to: b?.to, ref: b?.ref, notes: b?.notes,
    sDate: b?.start.date ?? trip.start, sTime: b?.start.time, sZone: b?.start.zone ?? '',
    eDate: b?.end?.date ?? (b ? '' : trip.start), eTime: b?.end?.time, eZone: b?.end?.zone ?? '',
  };
  const build = v => {
    const oneZone = !travels(v.type);
    const zone = v.sZone || (oneZone ? trip.zone : '');
    const skipEnd = v.type === 'other' && !v.eTime;
    return {
      id: b?.id ?? newId(), type: v.type, title: v.title ?? '', from: v.from ?? '', to: travels(v.type) ? v.to ?? '' : '',
      start: { date: v.sDate, time: v.sTime, zone },
      end: skipEnd ? null : { date: v.eDate, time: v.eTime, zone: oneZone ? zone : v.eZone },
      ref: v.ref ?? '', notes: v.notes ?? '',
    };
  };
  formDialog({
    title: b ? 'Edit booking' : 'New booking', values,
    fields: v => {
      const w = WORDS[v.type], two = travels(v.type), optional = v.type === 'other' ? ' (optional)' : '';
      return [
        { key: 'type', label: 'Type', type: 'choice', options: [['flight', 'Flight'], ['hotel', 'Hotel'], ['train', 'Train'], ['other', 'Other']].map(([value, label]) => ({ value, label })) },
        { key: 'title', label: w.title },
        { key: 'from', label: w.from, width: two ? 'half' : '' }, two && { key: 'to', label: w.to, width: 'half' },
        { key: 'sDate', label: `${w.start}: date`, type: 'date', width: 'half' }, { key: 'sTime', label: 'Local time', type: 'time', width: 'half' },
        two && { key: 'sZone', label: 'Time zone there', type: 'zone' },
        { key: 'eDate', label: `${w.end}: date${optional}`, type: 'date', width: 'half' }, { key: 'eTime', label: `Local time${optional}`, type: 'time', width: 'half' },
        two && { key: 'eZone', label: 'Time zone there', type: 'zone' },
        !two && { key: 'sZone', label: 'Time zone there', type: 'zone', hint: `Leave empty for the trip’s zone, ${trip.zone}.` },
        { key: 'ref', label: 'Booking reference' }, { key: 'notes', label: 'Notes', type: 'textarea' },
      ].filter(Boolean);
    },
    check: v => {
      const p = checkBooking(build(v));
      return p?.[0] === 'eZone' && !travels(v.type) ? ['sZone', p[1]] : p;
    },
    save: v => saveItem(trip.id, 'bookings', build(v)),
    remove: b && (() => deleteItem(trip.id, 'bookings', b, 'Booking')),
  });
}

const moment = (label, m, place) => h('div', { class: 'moment' },
  h('span', { class: 'muted' }, label), h('span', {}, showDate(m.date)), h('strong', { class: 'time' }, showTime(m.time)),
  place && h('span', {}, place), h('span', { class: 'muted small' }, zoneLabel(m)));

export function bookingCard(trip, b) {
  const w = WORDS[b.type], two = travels(b.type);
  return h('button', { type: 'button', class: 'card booking', id: 'b-' + b.id, onclick: () => bookingForm(trip, b) },
    h('span', { class: 'booking-head' }, icon(b.type), h('strong', { class: 'grow' }, b.title), two && h('span', { class: 'muted' }, duration(b.start, b.end))),
    !two && b.from && h('span', {}, b.from),
    h('span', { class: 'moments' }, moment(w.start, b.start, two && b.from), b.end && moment(w.end, b.end, two && b.to)),
    b.ref && h('span', {}, h('span', { class: 'muted' }, 'Reference '), h('strong', { class: 'ref' }, b.ref)),
    b.notes && h('span', { class: 'muted pre' }, b.notes));
}

export function bookingsView(trip) {
  const all = sortBookings(trip);
  return {
    content: all.length ? h('div', { class: 'stack' }, all.map(b => bookingCard(trip, b)))
      : h('div', { class: 'card empty' }, h('h2', {}, 'No bookings yet'), h('p', {}, 'Add flights, hotels and trains. They also appear in your day plan.')),
    add: button('Add booking', () => bookingForm(trip), { kind: 'primary fab', glyph: 'plus' }),
  };
}
