import { update } from '../js/store.js';
import { h, button, icon, toast, failed } from '../js/ui.js';
import { newId, putItem, removeItem } from '../js/model.js';
import { itemForm, nameForm, quickAdd } from './packing.js';

let openId = null;
const change = (id, fn) => update(s => { const l = s.lists.find(x => x.id === id); if (!l) throw new Error('List is gone'); fn(l); putItem(s, 'lists', l, Date.now()); });

export function listsView(state) {
  const redraw = () => dispatchEvent(new Event('hashchange'));
  const one = l => {
    const open = l.id === openId;
    return h('section', { class: 'card list' },
      h('button', { type: 'button', class: 'event', id: 't-' + l.id, 'aria-expanded': String(open), onclick: () => { openId = open ? null : l.id; redraw(); } },
        h('span', { class: 'grow' }, h('strong', {}, l.name), h('span', { class: 'muted' }, l.items.length === 1 ? '1 item' : `${l.items.length} items`)), h('span', { class: 'link' }, open ? 'Close' : 'Open')),
      open && [
        l.items.map(x => h('div', { class: 'pack' }, h('span', { class: 'grow plain' }, x.text),
          h('button', { type: 'button', class: 'btn quiet square', 'aria-label': `Edit ${x.text}`, onclick: () => itemForm(x, text => change(l.id, y => { y.items.find(i => i.id === x.id).text = text; }),
            () => change(l.id, y => { y.items = y.items.filter(i => i.id !== x.id); }).catch(failed)) }, icon('edit')))),
        quickAdd(text => change(l.id, y => { y.items.push({ id: newId(), text }); })),
        h('div', { class: 'wrap' }, button('Rename', () => nameForm('Rename list', l.name, name => change(l.id, y => { y.name = name; })), { glyph: 'edit' }),
          button('Delete list', () => update(s => removeItem(s, 'lists', l.id, Date.now())).then(() => toast('List deleted', () => update(s => { putItem(s, 'lists', l, Date.now()); }).catch(failed))).catch(failed), { kind: 'quiet' })),
      ]);
  };
  return {
    content: h('div', { class: 'stack' }, h('p', { class: 'muted' }, 'Reuse these on any trip: open the trip, then Packing, then “Add from a list”. Changing a list here leaves existing trips as they are.'), state.lists.map(one)),
    add: button('New list', () => nameForm('New packing list', '', async name => { const id = newId(); await update(s => { putItem(s, 'lists', { id, name, items: [] }, Date.now()); openId = id; }); }), { kind: 'primary fab', glyph: 'plus' }),
  };
}
