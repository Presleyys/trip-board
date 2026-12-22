import { update } from '../js/store.js';
import { h, button, bar, icon, dialog, formDialog, toast, failed } from '../js/ui.js';
import { applyList, later, listFromTrip, newId, packed, putItem } from '../js/model.js';
import { deleteItem, saveItem } from './bookings.js';

// "Add an item" box that stays focused so several can be typed in a row.
export const quickAdd = add => h('form', { class: 'quick', onsubmit: async e => {
  e.preventDefault();
  const input = e.target.elements.text, text = input.value.trim();
  if (!text) return;
  input.value = '';
  try { await add(text); } catch (err) { if (!input.value) input.value = text; failed(err); }
} }, h('input', { id: 'quick-text', name: 'text', 'data-draft': '1', 'aria-label': 'New item', placeholder: 'Add an item', autocomplete: 'off', maxLength: 200 }), h('button', { class: 'btn primary', type: 'submit' }, 'Add'));

export const itemForm = (item, save, remove) => formDialog({
  title: 'Edit item', values: { text: item.text }, fields: [{ key: 'text', label: 'Item' }],
  check: v => (v.text ? null : ['text', 'Type a name for this item.']), save: v => save(v.text), remove,
});
export const nameForm = (title, name, save) => formDialog({
  title, values: { name }, fields: [{ key: 'name', label: 'List name' }], check: v => (v.name ? null : ['name', 'Give the list a name.']), save: v => save(v.name),
});

function pickList(trip, lists) {
  const d = dialog('Add from a list', lists.length ? h('div', { class: 'stack' }, lists.map(l => button(`${l.name} (${l.items.length})`, async () => {
    let n = 0;
    try {
      await update(s => { n = applyList(s.trips.find(t => t.id === trip.id), l, Date.now()); });
      d.close();
      toast(n ? `${n} added from ${l.name}` : `Everything in ${l.name} is already here`);
    } catch (e) { failed(e); }
  }, { kind: 'secondary wide' }))) : h('p', {}, 'You have no reusable lists yet. Pack this trip, then choose “Save as reusable list”.'), [button('Close', () => d.close())]);
}

export function packingView(trip, state) {
  const p = packed(trip);
  const row = x => h('div', { class: 'pack' + (x.packed ? ' done' : '') },
    h('label', { class: 'grow' }, h('input', { type: 'checkbox', id: 'p-' + x.id, checked: x.packed, onchange: e => saveItem(trip.id, 'packing', { ...x, packed: e.target.checked }).catch(failed) }), h('span', {}, x.text)),
    h('button', { type: 'button', class: 'btn quiet square', 'aria-label': `Edit ${x.text}`, onclick: () => itemForm(x, text => saveItem(trip.id, 'packing', { ...x, text }), () => deleteItem(trip.id, 'packing', x, 'Item')) }, icon('edit')));
  const group = (title, items) => items.length > 0 && [h('h2', {}, title), h('div', { class: 'card list' }, items.map(row))];
  return {
    content: h('div', { class: 'stack' },
      h('div', { class: 'card' }, h('strong', { class: 'total' }, `${p.done} of ${p.total} packed`), bar(p.done, p.total, `${p.done} of ${p.total} packed`)),
      quickAdd(text => saveItem(trip.id, 'packing', { id: newId(), text, packed: false })),
      h('div', { class: 'wrap' },
        button('Add from a list', () => pickList(trip, state.lists), { glyph: 'list' }),
        p.total > 0 && button('Save as reusable list', () => nameForm('Save as reusable list', trip.name, async name => {
          await update(s => { putItem(s, 'lists', listFromTrip(s.trips.find(t => t.id === trip.id), name), Date.now()); });
          toast(`Saved. Find “${name}” under Lists.`);
        }), { glyph: 'save' }),
        p.done > 0 && button('Untick all', () => {
          const ticked = trip.packing.filter(x => x.packed).map(x => x.id);
          const set = value => update(s => { const t = s.trips.find(x => x.id === trip.id); for (const x of t.packing) if (ticked.includes(x.id)) Object.assign(x, { packed: value, updatedAt: later(Date.now(), x.updatedAt) }); });
          set(false).then(() => toast('All unticked', () => set(true).catch(failed))).catch(failed);
        }, { kind: 'quiet' })),
      group('To pack', trip.packing.filter(x => !x.packed)), group('Packed', trip.packing.filter(x => x.packed))),
  };
}
