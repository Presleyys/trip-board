import { h, button, bar, formDialog } from '../js/ui.js';
import { budgetTotals, CATEGORIES, newId } from '../js/model.js';
import { isDate, showDate, today } from '../js/time.js';
import { parseMoney, showMoney, toInput } from '../js/money.js';
import { deleteItem, saveItem } from './bookings.js';

const amountHint = ['amount', 'Enter an amount, such as 24.50.'];

function lineForm(trip, line) {
  formDialog({
    title: line ? 'Edit planned cost' : 'New planned cost',
    values: line ? { ...line, amount: toInput(line.planned, trip.currency) } : { label: '', category: 'Travel', amount: '' },
    fields: [
      { key: 'label', label: 'What is it for?' }, { key: 'category', label: 'Category', type: 'select', options: CATEGORIES.map(c => ({ value: c, label: c })) },
      { key: 'amount', label: `Planned amount (${trip.currency})`, type: 'money' },
    ],
    check: v => (!v.label ? ['label', 'Say what this is for.'] : parseMoney(v.amount, trip.currency) === null ? amountHint : null),
    save: v => saveItem(trip.id, 'budget', { id: line?.id ?? newId(), label: v.label, category: v.category, planned: parseMoney(v.amount, trip.currency) }),
    remove: line && (() => deleteItem(trip.id, 'budget', line, 'Planned cost')),
  });
}
function spendForm(trip, expense, lineId) {
  const known = trip.budget.some(l => l.id === expense?.lineId);
  formDialog({
    title: expense ? 'Edit spending' : 'New spending',
    values: expense ? { ...expense, lineId: known ? expense.lineId : '', amount: toInput(expense.amount, trip.currency) } : { label: '', amount: '', date: today(), lineId: lineId ?? trip.budget[0]?.id ?? '' },
    fields: [
      { key: 'amount', label: `Amount (${trip.currency})`, type: 'money' }, { key: 'label', label: 'What was it?' },
      { key: 'lineId', label: 'Count it against', type: 'select', options: [...trip.budget.map(l => ({ value: l.id, label: l.label })), { value: '', label: 'Not planned' }] },
      { key: 'date', label: 'Date', type: 'date' },
    ],
    check: v => (parseMoney(v.amount, trip.currency) === null ? amountHint : !v.label ? ['label', 'Say what this was.'] : !isDate(v.date) ? ['date', 'Choose a date.'] : null),
    save: v => saveItem(trip.id, 'expenses', { id: expense?.id ?? newId(), label: v.label, amount: parseMoney(v.amount, trip.currency), lineId: v.lineId, date: v.date }),
    remove: expense && (() => deleteItem(trip.id, 'expenses', expense, 'Spending')),
  });
}

export function budgetView(trip) {
  const b = budgetTotals(trip), money = n => showMoney(n, trip.currency);
  const left = b.planned - b.spent;
  const names = new Map(trip.budget.map(l => [l.id, l.label]));
  const spending = [...trip.expenses].sort((x, y) => y.date.localeCompare(x.date) || y.updatedAt - x.updatedAt);
  return {
    content: h('div', { class: 'columns' },
      h('div', { class: 'stack' },
        h('div', { class: 'card' }, h('span', { class: 'muted' }, left >= 0 ? 'Left to spend' : 'Over budget by'), h('strong', { class: 'total' }, money(Math.abs(left))),
          bar(b.spent, b.planned, 'Budget used'), h('div', { class: 'split' }, h('span', {}, h('span', { class: 'muted' }, 'Spent '), money(b.spent)), h('span', {}, h('span', { class: 'muted' }, 'Planned '), money(b.planned)))),
        h('h2', {}, 'Planned'),
        b.lines.map(({ line, spent }) => h('button', { type: 'button', class: 'card line', id: 'l-' + line.id, onclick: () => lineForm(trip, line) },
          h('span', { class: 'split' }, h('strong', {}, line.label), h('span', { class: 'muted' }, line.category)),
          bar(spent, line.planned, `${money(spent)} of ${money(line.planned)}`),
          h('span', { class: 'split' }, h('span', {}, `${money(spent)} of ${money(line.planned)}`), spent > line.planned && h('strong', {}, `Over by ${money(spent - line.planned)}`)))),
        b.unplanned > 0 && h('div', { class: 'card split' }, h('strong', {}, 'Not planned'), money(b.unplanned)),
        h('div', {}, button('Add planned cost', () => lineForm(trip), { glyph: 'plus' }))),
      h('div', { class: 'stack' }, h('h2', {}, 'Spending'),
        spending.length ? h('div', { class: 'card list' }, spending.map(e => h('button', { type: 'button', class: 'event', id: 'x-' + e.id, onclick: () => spendForm(trip, e) },
          h('span', { class: 'grow' }, h('strong', {}, e.label), h('span', { class: 'muted small' }, `${showDate(e.date)}, ${names.get(e.lineId) ?? 'Not planned'}`)), h('span', {}, money(e.amount)))))
          : h('p', { class: 'muted' }, 'Nothing spent yet.'))),
    add: button('Add spending', () => spendForm(trip), { kind: 'primary fab', glyph: 'plus' }),
  };
}
