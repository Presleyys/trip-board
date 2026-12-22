import * as store from './store.js';
import { start as startSync } from './sync.js';
import { h, icon, toast, failed } from './ui.js';
import { today } from './time.js';
import { homeView } from '../views/home.js';
import { overviewView } from '../views/overview.js';
import { bookingsView } from '../views/bookings.js';
import { daysView } from '../views/days.js';
import { budgetView } from '../views/budget.js';
import { packingView } from '../views/packing.js';
import { listsView } from '../views/lists.js';
import { dataView } from '../views/data.js';

const TABS = [['overview', 'Overview', 'home', overviewView], ['bookings', 'Bookings', 'ticket', bookingsView], ['days', 'Days', 'days', daysView], ['budget', 'Budget', 'budget', budgetView], ['packing', 'Packing', 'bag', packingView]];
const MAIN = [['', 'Trips', 'home', homeView], ['lists', 'Lists', 'list', listsView], ['data', 'Sync', 'save', dataView]];

const app = document.getElementById('app');
let shown = null, drawing = 0;

const nav = (items, base, active) => h('nav', { class: 'nav', 'aria-label': 'Sections' }, items.map(([key, label, glyph]) =>
  h('a', { href: base + key, 'aria-current': key === active ? 'page' : undefined }, icon(glyph), h('span', {}, label))));

async function render() {
  const mine = ++drawing;
  const [, a = '', id, tab = 'overview'] = location.hash.split('/');
  const state = store.getState();
  let title, side, view, back;
  if (a === 'trip') {
    const trip = state.trips.find(t => t.id === id);
    if (!trip) { location.replace('#/'); return; }
    const entry = TABS.find(t => t[0] === tab) ?? TABS[0];
    title = trip.name; back = true;
    side = nav(TABS, `#/trip/${id}/`, entry[0]);
    view = await entry[3](trip, state);
  } else {
    const entry = MAIN.find(m => m[0] === a) ?? MAIN[0];
    title = entry[0] === '' ? 'Trip Board' : entry[0] === 'lists' ? 'Packing lists' : 'Sync and backup';
    side = nav(MAIN, '#/', entry[0]);
    view = await entry[3](state);
  }
  if (mine !== drawing) return;

  // Keep focus, half-typed text and scroll position when redrawing the same page.
  const same = shown === location.hash;
  const focus = same && app.contains(document.activeElement) ? document.activeElement.id : null;
  const draft = focus && document.activeElement.dataset.draft ? document.activeElement.value : null;
  const caret = draft !== null ? document.activeElement.selectionStart : 0;
  const y = scrollY;
  document.title = title === 'Trip Board' ? title : `${title} – Trip Board`;
  app.replaceChildren(
    h('header', { class: 'top' }, back && h('a', { class: 'back', href: '#/' }, icon('back'), 'Trips'), h('h1', {}, title)),
    side, h('main', { id: 'main' }, view.content), view.add ?? '');
  scrollTo(0, same ? y : 0);
  if (focus) {
    const el = document.getElementById(focus);
    if (el && draft !== null) el.value = draft;
    el?.focus({ preventScroll: true });
    if (el && draft !== null) el.setSelectionRange(caret, caret);
  }
  shown = location.hash;
}
const draw = () => render().catch(failed);

try {
  await store.open();
  store.onChange(draw);
  addEventListener('hashchange', draw);
  // The countdown must be right when the app is reopened the next day.
  let day = today();
  const newDay = () => { if (!document.hidden && today() !== day) { day = today(); draw(); } };
  document.addEventListener('visibilitychange', newDay);
  setInterval(newDay, 60000);
  await render();
  await startSync();
  navigator.storage?.persist?.();
} catch (e) {
  console.error(e);
  app.replaceChildren(h('main', {}, h('div', { class: 'card' }, h('h1', {}, 'Trip Board could not open its storage'),
    h('p', {}, 'Close private browsing if it is on, check that the device has free space, then open the app again.'))));
}

if ('serviceWorker' in navigator) {
  const hadOne = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadOne) toast('Trip Board was updated. The new version shows next time you open it.'); });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(e => console.warn('Offline copy not available', e));
}
