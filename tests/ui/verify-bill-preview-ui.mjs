import assert from 'node:assert/strict';
import vm from 'node:vm';
import { loadFrontend } from '../helpers/frontend.mjs';

const nodes = new Map(),
  requests = [];
const node = (key) => {
  if (!nodes.has(key))
    nodes.set(key, {
      innerHTML: '',
      textContent: '',
      value: '',
      disabled: false,
      focus() {},
      classList: { add() {}, remove() {}, toggle() {} },
      querySelectorAll: () => [],
    });
  return nodes.get(key);
};
const preview = {
  tableId: 1,
  tableLabel: 'O1',
  billId: 9,
  paid: false,
  fiscal: false,
  totalMinor: 82000,
  items: [
    {
      id: 4,
      code: 801,
      name: 'Бургер <test>',
      quantity: 2,
      unitMinor: 35000,
      totalMinor: 82000,
      note: 'без кромид <note>',
      addons: [{ name: 'Сирење <addon>', quantity: 1, unitMinor: 6000 }],
    },
  ],
};
let fail = false,
  pending = null,
  printCalls = 0,
  throwPrint = false;
const context = vm.createContext({
  console,
  Date,
  Intl,
  location: { pathname: '/' },
  history: { pushState() {} },
  window: {
    addEventListener() {},
    print() {
      if (throwPrint) throw Error('Unavailable');
      printCalls++;
    },
  },
  document: {
    querySelector(key) {
      if (
        key === '#bill-preview-dialog' &&
        !node('#modalroot').innerHTML.includes('id="bill-preview-dialog"')
      )
        return null;
      return node(key);
    },
    querySelectorAll: () => [],
    addEventListener() {},
  },
  fetch: async (path, options = {}) => {
    requests.push({ path, options });
    assert.match(path, /^\/api\/tables\/1\/preview$/);
    assert.equal(options.method ?? 'GET', 'GET');
    if (pending)
      return new Promise((resolve) => {
        pending.resolve = resolve;
      });
    return { ok: !fail, json: async () => (fail ? { error: 'Нема активна сметка' } : { preview }) };
  },
});
const { state } = await loadFrontend(context);
state.user = { id: 1, name: 'Kelner 1', role: 'waiter' };
state.selectedId = 1;
state.tables = [{ id: 1, label: 'O1', status: 'occupied', billId: 9, totalMinor: 82000 }];
const stateBefore = JSON.stringify(state.tables);
node('#pay').setAttribute = () => {};
const choices = ['card','cash'].map(method => ({dataset:{method}, focus(){}, setAttribute(){}}));
node('#payment-method-form').querySelectorAll = () => choices;
context.openPaymentDialog();
assert.match(node('#payment-slot').innerHTML, /Картичка.*Готово/s);
assert.equal(node('#modalroot').innerHTML, '');
choices[0].onclick();
assert.equal(requests.length, 0);
node('.payment-dismiss').onclick();
assert.equal(node('#payment-slot').innerHTML, '');
state.user.role = 'manager';
context.openPaymentDialog();
assert(node('#modalroot').innerHTML.includes('Готовина — преглед'));
assert(node('#modalroot').innerHTML.includes('Потврди вистинска наплата'));
assert.equal(requests.length, 0);
await node('#payment-preview').onclick();
let markup = node('#bill-preview-content').innerHTML;
assert(markup.includes('ПРЕГЛЕД НА СМЕТКА'));
assert(markup.includes('НЕ Е ФИСКАЛНА СМЕТКА'));
assert(markup.includes('Нема евидентирана наплата'));
assert(markup.includes('Бургер &lt;test&gt;'));
assert(markup.includes('без кромид &lt;note&gt;'));
assert(markup.includes('Сирење &lt;addon&gt;'));
assert(!markup.includes('<test>'));
assert.equal(node('#bill-preview-print').disabled, false);
node('#bill-preview-print').onclick();
node('#bill-preview-print').onclick();
assert.equal(printCalls, 2);
assert.equal(requests.length, 1, 'Print/reprint never sends a payment request');
assert.equal(JSON.stringify(state.tables), stateBefore);
throwPrint = true;
node('#bill-preview-print').onclick();
assert(node('#bill-preview-error').textContent.includes('Не успеа'));
throwPrint = false;
fail = true;
await node('#bill-preview-refresh').onclick();
assert.equal(node('#bill-preview-print').disabled, true);
assert.equal(node('#bill-preview-content').innerHTML, '');
assert.equal(node('#bill-preview-error').textContent, 'Нема активна сметка');
node('#bill-preview-print').onclick();
assert.equal(printCalls, 2);
fail = false;
await node('#bill-preview-refresh').onclick();
assert.equal(node('#bill-preview-print').disabled, false);
node('#bill-preview-close').onclick();
assert.equal(node('#modalroot').innerHTML, '');

pending = {};
const closing = context.openBillPreview();
assert.equal(node('#bill-preview-print').disabled, true);
node('#bill-preview-close').onclick();
pending.resolve({ ok: true, json: async () => ({ preview }) });
await closing;
assert.equal(node('#modalroot').innerHTML, '', 'Delayed response cannot reopen a closed preview');
pending = {};
const loggedOut = context.openBillPreview();
state.user = null;
node('#modalroot').innerHTML = '';
pending.resolve({ ok: true, json: async () => ({ preview }) });
await loggedOut;
assert.equal(
  node('#modalroot').innerHTML,
  '',
  'Delayed response cannot restore receipt after logout',
);
assert.equal(JSON.stringify(state.tables), stateBefore);
console.log(
  'PASS bill preview UI: dedicated cash-preview action, escaped receipt, print/reprint/cancel without payments, errors/retry, preserved table state and stale-response/logout protection.',
);
