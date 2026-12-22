import { allZones, findZone, zoneCity } from './time.js';

// Text always goes in as text, never as HTML, so imported files are safe.
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k in el && k !== 'list' && !k.includes('-')) el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat(9).filter(c => c !== null && c !== undefined && c !== false));
  return el;
}

const PATHS = {
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', back: 'M15 5l-7 7 7 7', plus: 'M12 5v14M5 12h14',
  ticket: 'M4 7h16v3a2 2 0 000 4v3H4v-3a2 2 0 000-4zM14 7v10', days: 'M5 6h14v14H5zM5 10h14M9 3v4M15 3v4',
  budget: 'M4 7h14a2 2 0 012 2v8a2 2 0 01-2 2H4zM4 7l11-3v3M16 13h.01', bag: 'M6 8h12v12H6zM9 8V5h6v3M9 12v4M15 12v4',
  save: 'M12 4v10M8 10l4 4 4-4M5 19h14', list: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
  flight: 'M3 13l18-8-6 16-3-7z', hotel: 'M4 19V6M4 15h16v4M20 15v-3a3 3 0 00-3-3H10v6M7 11h.01',
  train: 'M7 4h10v12H7zM7 10h10M10 13h.01M14 13h.01M9 16l-2 4M15 16l2 4', other: 'M12 21s6-6 6-11a6 6 0 10-12 0c0 5 6 11 6 11zM12 10h.01',
  edit: 'M5 19l1-4L16 5l3 3L9 18z',
};
export function icon(name) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('class', 'icon'); svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', PATHS[name]); svg.append(p);
  return svg;
}

export const button = (label, onclick, { kind = 'secondary', glyph, ...rest } = {}) =>
  h('button', { type: 'button', class: `btn ${kind}`, onclick, ...rest }, glyph && icon(glyph), label);

export function bar(value, max, label) {
  const fill = h('span', { class: value > max ? 'fill over' : 'fill' });
  fill.style.width = `${max > 0 ? Math.min(100, (value / max) * 100) : value > 0 ? 100 : 0}%`;
  return h('span', { class: 'bar', role: 'img', 'aria-label': label }, fill);
}

let toastTimer;
export function toast(message, undo) {
  const box = document.getElementById('toast');
  clearTimeout(toastTimer);
  const hide = () => box.replaceChildren();
  box.replaceChildren(h('div', { class: 'toast' },
    undo && button('Undo', () => { hide(); undo(); }, { kind: 'on-dark' }), h('span', {}, message)));
  toastTimer = setTimeout(hide, undo ? 9000 : 5000);
}
export const failed = e => { console.error(e); toast('That could not be saved. Your earlier data is unchanged.'); };

export function dialog(title, body, actions) {
  const d = h('dialog', { 'aria-label': title }, h('div', { class: 'sheet' },
    h('h2', {}, title), h('div', { class: 'sheet-body' }, body), h('div', { class: 'actions' }, actions)));
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal();
  return d;
}

export function ask(title, message, yes) {
  return new Promise(done => {
    const d = dialog(title, h('p', {}, message), [
      button(yes, () => { done(true); d.close(); }, { kind: 'primary' }), button('Cancel', () => d.close())]);
    d.addEventListener('close', () => done(false));
  });
}

let zoneList;
function zoneOptions() {
  if (!zoneList) {
    zoneList = h('datalist', { id: 'zones' }, allZones().map(z => h('option', { value: z }, zoneCity(z))));
    document.body.append(zoneList);
  }
}

// fields: array, or a function of the current values returning one.
// check(values) returns null or [fieldKey, message]. save(values) may be async.
export function formDialog({ title, fields, values, check, save, remove, after, intro, saveLabel = 'Save' }) {
  let current = { ...values };
  let dirty = false, saving = false;
  const holder = h('div', { class: 'fields' });
  const list = () => (typeof fields === 'function' ? fields(current) : fields);

  const read = () => {
    for (const f of list()) {
      if (f.type === 'choice') { current[f.key] = holder.querySelector(`input[name="${f.key}"]:checked`)?.value ?? current[f.key]; continue; }
      const el = holder.querySelector(`[name="${f.key}"]`);
      if (el) current[f.key] = el.value.trim();
    }
  };
  const control = f => {
    const id = 'f-' + f.key, v = current[f.key] ?? '';
    const common = { id, name: f.key, 'aria-describedby': id + '-hint' };
    if (f.type === 'textarea') return h('textarea', { ...common, rows: 3, value: v, maxLength: 5000 });
    if (f.type === 'select') return h('select', common, f.options.map(o => h('option', { value: o.value, selected: o.value === v }, o.label)));
    if (f.type === 'zone') {
      zoneOptions();
      return h('input', { ...common, value: v, list: 'zones', autocomplete: 'off', placeholder: 'City, e.g. Lisbon', onchange: e => { e.target.value = findZone(e.target.value) ?? e.target.value; } });
    }
    if (f.type === 'money') return h('input', { ...common, value: v, inputMode: 'decimal', autocomplete: 'off' });
    return h('input', { ...common, type: f.type ?? 'text', value: v, autocomplete: f.autocomplete ?? 'off', maxLength: f.type ? undefined : 200 });
  };
  const draw = () => holder.replaceChildren(...list().map(f => {
    if (f.type === 'choice') {
      return h('fieldset', { class: 'choice' }, h('legend', {}, f.label), f.options.map(o => h('label', {},
        h('input', { type: 'radio', name: f.key, value: o.value, checked: current[f.key] === o.value, onchange: () => { read(); draw(); holder.querySelector(`input[name="${f.key}"]:checked`).focus(); } }),
        h('span', {}, icon(o.value), o.label))));
    }
    return h('div', { class: 'field ' + (f.width ?? '') },
      h('label', { htmlFor: 'f-' + f.key }, f.label), control(f), h('p', { class: 'hint', id: `f-${f.key}-hint` }, f.hint ?? ''));
  }));
  draw();

  const point = ([key, msg]) => {
    const el = holder.querySelector(`[name="${key}"]`), hint = holder.querySelector(`#f-${key}-hint`);
    hint.textContent = msg; hint.classList.add('error');
    el.setAttribute('aria-invalid', 'true'); el.focus(); el.scrollIntoView({ block: 'center' });
  };
  const submit = async e => {
    e.preventDefault();
    if (saving) return;
    read();
    holder.querySelectorAll('[aria-invalid]').forEach(el => el.removeAttribute('aria-invalid'));
    holder.querySelectorAll('.hint.error').forEach(el => { el.classList.remove('error'); el.textContent = ''; });
    const zones = list().filter(f => f.type === 'zone');
    for (const f of zones) current[f.key] = findZone(current[f.key]) ?? current[f.key];
    const problem = check?.(current);
    if (problem) { point(problem); return; }
    saving = true;
    submitter.textContent = 'Please wait…';
    // An error can name the field it belongs to; anything else is a failed save.
    try { await save(current); d.close(); after?.(); } catch (err) { if (err.field) point([err.field, err.message]); else failed(err); } finally { saving = false; submitter.textContent = saveLabel; }
  };
  const submitter = h('button', { type: 'submit', class: 'btn primary' }, saveLabel);
  const d = h('dialog', { 'aria-label': title }, h('form', { class: 'sheet', noValidate: true, onsubmit: submit, oninput: () => { dirty = true; } },
    h('h2', {}, title), h('div', { class: 'sheet-body' }, intro, holder),
    h('div', { class: 'actions' },
      submitter,
      button('Cancel', () => leave()),
      remove && button('Delete', async () => { d.close(); await remove(); }, { kind: 'quiet end' }))));
  const leave = async () => { if (!dirty || await ask('Discard changes?', 'What you typed here has not been saved.', 'Discard')) d.close(); };
  d.addEventListener('cancel', e => { if (dirty && e.cancelable) { e.preventDefault(); leave(); } });
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal();
  return d;
}
