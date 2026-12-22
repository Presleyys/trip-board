import { h, button, ask, formDialog, toast, failed } from '../js/ui.js';
import { connect, disconnect, getConfig, getStatus, lookUp, onStatus, sync } from '../js/sync.js';

const when = ms => {
  const d = new Date(ms), sameDay = d.toDateString() === new Date().toDateString();
  return sameDay ? `at ${new Intl.DateTimeFormat(undefined, { timeStyle: 'short' }).format(d)}` : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(d);
};
function words() {
  const s = getStatus(), last = getConfig()?.last;
  const tail = last ? ` Last synced ${when(last)}.` : '';
  switch (s.kind) {
    case 'off': return 'Sync is off. Trips stay on this device only.';
    case 'working': return 'Syncing…';
    case 'pending': return 'Saved here. Syncing in a moment…';
    case 'waiting': return `Offline or busy. Changes are saved here and will sync later.${tail}`;
    case 'error': return s.message;
    default: return last ? `Synced ${when(last)}.` : 'Synced.';
  }
}
onStatus(() => document.querySelectorAll('[data-sync]').forEach(el => { el.textContent = words(); el.classList.toggle('attention', getStatus().kind === 'error'); }));
const live = () => h('span', { 'data-sync': '1', class: getStatus().kind === 'error' ? 'attention' : '' }, words());

export const syncLine = () => h('a', { class: 'sync-line', href: '#/data' }, live());

const NEW_REPO = 'https://github.com/new?name=trip-board-data&visibility=private';
const NEW_KEY = 'https://github.com/settings/personal-access-tokens/new?name=Trip+Board&description=Trip+Board+sync&expires_in=365&contents=write';
const out = (href, text) => h('a', { class: 'link', href, target: '_blank', rel: 'noopener noreferrer' }, text);

function passphraseForm(found) {
  const first = !found.existing;
  formDialog({
    title: first ? 'Choose a passphrase' : 'Enter your passphrase', saveLabel: 'Turn on sync', values: { pass: '', repeat: '' },
    fields: [
      { key: 'pass', label: 'Passphrase', type: 'password', autocomplete: first ? 'new-password' : 'current-password', hint: first ? 'At least 12 characters. Four or more random words work well. It cannot be recovered, so save it in your password manager.' : 'The one you chose on your first device.' },
      first && { key: 'repeat', label: 'Type it again', type: 'password', autocomplete: 'new-password' },
    ].filter(Boolean),
    check: v => (!v.pass ? ['pass', 'Enter your passphrase.'] : !first ? null : v.pass.length < 12 ? ['pass', 'Use at least 12 characters.'] : v.pass !== v.repeat ? ['repeat', 'The two do not match.'] : null),
    save: async v => {
      try { await connect(found, v.pass); } catch (e) { throw Object.assign(e, { field: e.code && 'pass' }); }
      dispatchEvent(new Event('hashchange'));
      if (getStatus().kind === 'ok') toast('Sync is on');
    },
  });
}

function setupForm() {
  const c = getConfig();
  const guess = /^([a-z0-9-]+)\.github\.io$/.exec(location.hostname)?.[1] ?? '';
  let found;
  formDialog({
    title: 'Set up sync', saveLabel: 'Continue',
    intro: h('ol', { class: 'steps' },
      h('li', {}, 'First device only: ', out(NEW_REPO, 'create a private repository'), ' called trip-board-data and leave it empty.'),
      h('li', {}, out(NEW_KEY, 'Create an access key'), ' for this device, and add the device to its name, such as Trip Board phone. Under Repository access choose “Only select repositories” and pick trip-board-data. Contents must be “Read and write”.'),
      h('li', {}, 'Paste the key below. It stays on this device.')),
    values: { owner: c?.owner ?? guess, repo: c?.repo ?? 'trip-board-data', token: '' },
    fields: [
      { key: 'owner', label: 'GitHub username' }, { key: 'repo', label: 'Private repository' },
      { key: 'token', label: 'Access key', type: 'password', autocomplete: 'off' },
    ],
    check: v => (!/^[A-Za-z0-9-]{1,39}$/.test(v.owner) ? ['owner', 'Enter your GitHub username.'] : !/^[\w.-]{1,100}$/.test(v.repo) ? ['repo', 'Enter the repository name only.'] : !/^\w{20,300}$/.test(v.token) ? ['token', 'Paste the whole key. It usually starts with github_pat_.'] : null),
    save: async v => {
      try { found = await lookUp(v); } catch (e) { throw Object.assign(e, { field: e.code && (e.code === 'public' || e.code === 'access' ? 'repo' : 'token') }); }
    },
    after: () => found && passphraseForm(found),
  });
}

export function syncCard() {
  const c = getConfig();
  return h('section', { class: 'card stack' }, h('h2', {}, 'Sync between devices'), h('p', { role: 'status' }, live()),
    c ? [
      h('p', { class: 'muted' }, `Your trips are encrypted on this device, then kept in ${c.owner}/${c.repo}. Trip Board stops if that repository is ever public.`),
      h('div', { class: 'wrap' }, button('Sync now', () => sync(), { kind: 'primary' }), button('Set up again', setupForm),
        button('Turn off here', async () => {
          if (!await ask('Turn off sync here?', 'Your trips stay on this device and in your private repository. Other devices keep syncing.', 'Turn off')) return;
          disconnect().then(() => dispatchEvent(new Event('hashchange'))).catch(failed);
        }, { kind: 'quiet' }))]
      : [h('p', {}, 'See the same trips on every device. They are encrypted here first, then stored in your own private GitHub repository.'), button('Set up sync', setupForm, { kind: 'primary' })]);
}
