// Entirely made-up trip. Old timestamps mean any real edit or deletion wins.
import { addDays } from './time.js';
import { emptyState } from './model.js';

export function sampleState(today) {
  const at = 1, d = n => addDays(today, 40 + n);
  const NY = 'America/New_York', PT = 'Europe/Lisbon';
  const item = (id, x) => ({ id: 'sample-' + id, ...x, updatedAt: at });
  const booking = (id, x) => item(id, { from: '', to: '', ref: '', notes: '', ...x });
  const plan = (id, day, time, title, place = '') => item(id, { date: d(day), time, zone: PT, title, place, notes: '' });
  const pack = (id, text, packed = false) => item(id, { text, packed });
  const lines = (prefix, names) => names.map((text, i) => ({ id: `sample-${prefix}${i}`, text }));
  return {
    ...emptyState(),
    trips: [{
      id: 'sample-trip', name: 'Lisbon and Porto (sample)', destination: 'Portugal', start: d(0), end: d(7), zone: PT, currency: 'EUR',
      notes: 'This is a made-up trip to try things out. Delete it whenever you like.', notesAt: at, updatedAt: at, deleted: {},
      bookings: [
        booking('b1', { type: 'flight', title: 'Example Air 101', from: 'New York', to: 'Lisbon', start: { date: d(0), time: '21:30', zone: NY }, end: { date: d(1), time: '09:25', zone: PT }, ref: 'TEST01', notes: 'Seat 14A' }),
        booking('b2', { type: 'hotel', title: 'Sample Hotel Lisbon', from: '1 Example Street', start: { date: d(1), time: '15:00', zone: PT }, end: { date: d(4), time: '11:00', zone: PT }, ref: 'TEST02' }),
        booking('b3', { type: 'train', title: 'Train 123', from: 'Lisbon', to: 'Porto', start: { date: d(4), time: '13:09', zone: PT }, end: { date: d(4), time: '16:14', zone: PT }, ref: 'TEST03', notes: 'Coach 4' }),
        booking('b4', { type: 'hotel', title: 'Sample Guesthouse Porto', from: '2 Example Square', start: { date: d(4), time: '17:00', zone: PT }, end: { date: d(7), time: '10:00', zone: PT }, ref: 'TEST04' }),
        booking('b5', { type: 'flight', title: 'Example Air 202', from: 'Porto', to: 'New York', start: { date: d(7), time: '13:40', zone: PT }, end: { date: d(7), time: '16:55', zone: NY }, ref: 'TEST05' }),
      ],
      plan: [
        plan('p1', 1, '19:30', 'Dinner near the hotel'), plan('p2', 2, '10:00', 'Walk through Alfama', 'Alfama'),
        plan('p3', 2, '', 'Buy transit cards'), plan('p4', 3, '09:30', 'Day trip to Sintra', 'Sintra'),
        plan('p5', 5, '11:00', 'Riverside walk', 'Ribeira'), plan('p6', 6, '15:00', 'Tile workshop'),
      ],
      budget: [
        item('g1', { category: 'Travel', label: 'Flights and trains', planned: 72000 }), item('g2', { category: 'Stay', label: 'Hotels', planned: 81000 }),
        item('g3', { category: 'Food', label: 'Meals', planned: 40000 }), item('g4', { category: 'Activities', label: 'Tours and tickets', planned: 15000 }),
      ],
      expenses: [
        item('e1', { lineId: 'sample-g1', label: 'Both flights', amount: 64500, date: today }), item('e2', { lineId: 'sample-g1', label: 'Train to Porto', amount: 3850, date: today }),
        item('e3', { lineId: 'sample-g2', label: 'Lisbon hotel deposit', amount: 20000, date: today }),
      ],
      packing: [pack('k1', 'Passport', true), pack('k2', 'Phone charger'), pack('k3', 'Plug adapter'), pack('k4', 'Walking shoes'), pack('k5', 'Rain jacket')],
    }],
    lists: [
      { id: 'sample-l1', name: 'Every trip', updatedAt: at, items: lines('i', ['Passport', 'Phone charger', 'Toothbrush', 'Medication', 'Headphones']) },
      { id: 'sample-l2', name: 'Cold weather', updatedAt: at, items: lines('j', ['Warm coat', 'Gloves', 'Hat', 'Thermal layers']) },
    ],
  };
}
