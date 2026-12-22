import { getState, update } from '../js/store.js';
import { h, button, bar, toast, failed } from '../js/ui.js';
import { budgetTotals, nextBooking, packed, putItem, removeItem } from '../js/model.js';
import { showRange } from '../js/time.js';
import { showMoney } from '../js/money.js';
import { countdown, tripForm } from './home.js';
import { bookingCard } from './bookings.js';
import { exportTrip } from './data.js';

let timer, pending;
async function saveNotes() {
  clearTimeout(timer);
  if (!pending) return;
  const { id, text } = pending;
  pending = null;
  try {
    await update(s => { const t = s.trips.find(x => x.id === id); if (t) { t.notes = text; t.notesAt = Date.now(); } }, { quiet: true });
    const status = document.getElementById('notes-status');
    if (status) status.textContent = 'Saved';
  } catch (e) { pending ??= { id, text }; failed(e); }
}
document.addEventListener('visibilitychange', () => { if (document.hidden) saveNotes(); });
addEventListener('pagehide', saveNotes);

async function deleteTrip(trip) {
  await saveNotes();
  const copy = structuredClone(getState().trips.find(t => t.id === trip.id));
  try {
    await update(s => removeItem(s, 'trips', trip.id, Date.now()));
    location.hash = '#/';
    toast('Trip deleted', () => update(s => { putItem(s, 'trips', copy, Date.now()); }).catch(failed));
  } catch (e) { failed(e); }
}

export function overviewView(trip) {
  const [big, small] = countdown(trip), b = budgetTotals(trip), p = packed(trip), next = nextBooking(trip, Date.now());
  const stat = (tab, label, value, meter) => h('a', { class: 'card stat', href: `#/trip/${trip.id}/${tab}` }, h('span', { class: 'muted' }, label), h('strong', {}, value), meter);
  return {
    content: h('div', { class: 'columns' },
      h('div', { class: 'stack' },
        h('div', { class: 'card hero' }, h('span', { class: 'count' }, h('b', {}, big), ' ', small),
          trip.destination && h('span', {}, trip.destination), h('span', { class: 'muted' }, showRange(trip.start, trip.end))),
        next && [h('h2', {}, 'Next booking'), bookingCard(trip, next)]),
      h('div', { class: 'stack' },
        stat('packing', 'Packed', `${p.done} of ${p.total}`, bar(p.done, p.total, `${p.done} of ${p.total} packed`)),
        stat('budget', 'Spent', `${showMoney(b.spent, trip.currency)} of ${showMoney(b.planned, trip.currency)}`, bar(b.spent, b.planned, 'Budget used')),
        h('div', { class: 'card' },
          h('label', { htmlFor: 'trip-notes' }, h('strong', {}, 'Notes')),
          h('textarea', { id: 'trip-notes', 'data-draft': '1', rows: 6, value: pending?.id === trip.id ? pending.text : trip.notes,
            oninput: e => { pending = { id: trip.id, text: e.target.value }; document.getElementById('notes-status').textContent = 'Saving…'; clearTimeout(timer); timer = setTimeout(saveNotes, 600); },
            onblur: saveNotes }),
          h('p', { class: 'hint', id: 'notes-status', role: 'status' }, 'Saves as you type')),
        h('div', { class: 'wrap' }, button('Edit trip', async () => { await saveNotes(); tripForm(getState().trips.find(t => t.id === trip.id)); }, { glyph: 'edit' }),
          button('Export trip', async () => { await saveNotes(); exportTrip(trip.id); }, { glyph: 'save' }),
          button('Delete trip', () => deleteTrip(trip), { kind: 'quiet' })))),
  };
}
