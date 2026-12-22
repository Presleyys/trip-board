import { getState, lastBackup, noteBackup, safetyCopy, update } from '../js/store.js';
import { h, button, ask, dialog, toast, failed } from '../js/ui.js';
import { applyFile, asEdit, backupFile, diffStates, readFile, summaryFile, tripFile } from '../js/model.js';
import { getConfig } from '../js/sync.js';
import { syncCard } from './sync.js';
import { today } from '../js/time.js';

function download(name, data) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  h('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  toast(`${name} is in your downloads`);
}
const slug = s => s.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'trip';

export const exportTrip = id => {
  const trip = getState().trips.find(t => t.id === id);
  download(`trip-${slug(trip.name)}-${today()}.json`, tripFile(trip, Date.now()));
};
async function exportAll() {
  download(`trip-board-backup-${today()}.json`, backupFile(getState(), Date.now()));
  await noteBackup();
  dispatchEvent(new Event('hashchange'));
}

const when = ms => new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(ms);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

async function choose(input) {
  const picked = input.files[0];
  input.value = '';
  if (!picked) return;
  let file;
  try {
    if (picked.size > 20e6) throw new Error('This file is too big to be a Trip Board file.');
    file = readFile(await picked.text());
  } catch (e) {
    const d = dialog('Nothing was imported', h('p', {}, e.message), [button('Close', () => d.close(), { kind: 'primary' })]);
    return;
  }
  preview(file);
}

function preview(file) {
  const state = getState(), now = Date.now();
  const trips = file.kind === 'trip' ? [file.trip] : file.state.trips;
  const exists = file.kind === 'trip' && state.trips.some(t => t.id === file.trip.id);
  const fresh = file.kind === 'trip' && !exists;
  const effect = mode => { const c = diffStates(state, applyFile(state, file, mode, now)); return `${c.added} added, ${c.changed} updated, ${c.removed} removed.`; };
  const made = Date.parse(file.exportedAt);
  const run = async mode => {
    try {
      await update(s => applyFile(s, file, mode, Date.now()), { safetyCopy: true });
      d.close();
      location.hash = file.kind === 'trip' ? `#/trip/${file.trip.id}/overview` : '#/';
      toast('Import finished. You can undo it under Sync.');
    } catch (e) { failed(e); }
  };
  const all = file.kind === 'backup';
  const d = dialog(all ? 'Import backup' : 'Import trip', h('div', { class: 'stack' },
    h('p', {}, h('strong', {}, trips.length ? trips.map(t => t.name).join(', ') : 'No trips'), made ? `, saved ${when(made)}` : ''),
    fresh ? h('p', {}, 'This trip will be added. Your other trips stay as they are.') : [
      h('p', {}, h('strong', {}, 'Merge'), ' combines both copies and keeps the newest version of each entry. ', effect('merge')),
      h('p', {}, h('strong', {}, all ? 'Restore' : 'Replace'), all ? ' swaps everything on this device for the file. ' : ' swaps this one trip for the file. ', effect('replace'))],
    h('p', { class: 'muted' }, `A safety copy is kept first, so you can undo this.${getConfig() ? ' Sync carries the result to your other devices.' : ''}`)),
  [button(fresh ? 'Add trip' : 'Merge', () => run('merge'), { kind: 'primary' }), !fresh && button(all ? 'Restore' : 'Replace', () => run('replace')), button('Cancel', () => d.close(), { kind: 'quiet' })]);
}

export async function dataView(state) {
  const [safe, last] = await Promise.all([safetyCopy(), lastBackup()]);
  const input = h('input', { type: 'file', hidden: true, id: 'import-file', onchange: e => choose(e.target) });
  return {
    content: h('div', { class: 'columns' },
      h('div', { class: 'stack' }, syncCard(),
        h('section', { class: 'card stack' }, h('h2', {}, 'Export'), h('p', {}, `One file with ${plural(state.trips.length, 'trip')} and ${plural(state.lists.length, 'packing list')}.`),
          h('p', { class: 'muted' }, last ? `Last backup from this device: ${when(last)}` : 'No backup made on this device yet. Clearing browser data would erase your trips.'),
          button('Export everything', () => exportAll().catch(failed), { kind: 'primary', glyph: 'save' }),
          h('p', { class: 'muted' }, 'To send one trip, open it and choose “Export trip”.')),
        h('section', { class: 'card stack' }, h('h2', {}, 'Import'), h('p', {}, 'Open a trip or backup file. You see what will change before anything happens.'), input, button('Choose a file', () => input.click()),
          safe && button(`Undo last import (${when(safe.at)})`, async () => {
            if (!await ask('Undo last import?', `Everything goes back to how it was on ${when(safe.at)}. Changes made since then are swapped out, and you can press Undo again to get them back.${getConfig() ? ' This also changes your synced devices.' : ''}`, 'Undo import')) return;
            update(s => asEdit(s, safe.state, Date.now()), { safetyCopy: true }).then(() => toast('Import undone')).catch(failed);
          }, { kind: 'quiet' }))),
      h('div', { class: 'stack' },
        h('section', { class: 'card stack' }, h('h2', {}, 'Move by file instead'),
          h('ol', {}, h('li', {}, 'Export everything here.'), h('li', {}, 'Send the file over your own Wi-Fi or a cable.'), h('li', {}, 'On the other device, choose the file and press Merge.')),
          h('p', { class: 'muted' }, 'Files are not encrypted, so keep passport and card numbers out of your notes.')),
        h('section', { class: 'card stack' }, h('h2', {}, 'Life Hub'), h('p', {}, 'A small file with the next trip, packing progress and budget totals. It leaves out bookings and notes.'),
          button('Save Life Hub file', () => download('trip-board-summary.json', summaryFile(getState(), today(), Date.now())))))),
  };
}
