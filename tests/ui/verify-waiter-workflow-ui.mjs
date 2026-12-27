import assert from 'node:assert/strict';
import vm from 'node:vm';
import { randomUUID } from 'node:crypto';
import { loadFrontend } from '../helpers/frontend.mjs';

// Exercise the real linked modules across authentication, table selection, orders and logout.
const nodes = new Map();
const get = (selector) => {
  if (!nodes.has(selector))
    nodes.set(selector, {
      innerHTML: '',
      textContent: '',
      value: '',
      hidden: true,
      dataset: {},
      classList: { add() {}, remove() {}, toggle() {} },
      querySelectorAll: () => [],
      addEventListener() {},
      setAttribute() {},
      focus() {
        this.focused = true;
      },
    });
  return nodes.get(selector);
};
const coffee = { id: 1, code: 501, name: 'Еспресо', priceMinor: 9000, category: 'drink' };
const burger = { id: 2, code: 801, name: 'Бургер', priceMinor: 35000, category: 'food' };
const cheese = { id: 3, code: 200, name: 'Кашкавал', priceMinor: 6000, category: 'addon' };
let occupied = false,
  failSave = true,
  submissions = [],
  streamClosed = false;
const context = vm.createContext({
  console,
  Intl,
  Date,
  URL,
  crypto: { randomUUID },
  setTimeout: () => 0,
  confirm: () => false,
  location: { pathname: '/' },
  history: { pushState() {} },
  window: { addEventListener() {} },
  localStorage: { getItem: () => 'all' },
  document: { querySelector: get, querySelectorAll: () => [], addEventListener() {} },
  EventSource: class {
    addEventListener() {}
    close() {
      streamClosed = true;
    }
  },
  fetch: async (path, options = {}) => {
    let data,
      ok = true;
    if (path === '/api/tables')
      data = {
        tables: [
          {
            id: 1,
            label: 'O1',
            status: occupied ? 'occupied' : 'free',
            totalMinor: 0,
            isMine: true,
          },
        ],
      };
    else if (path.startsWith('/api/products'))
      data = { products: path.includes('addon') ? [cheese] : [coffee, burger] };
    else if (path === '/api/tables/1') data = { table: { orders: [] } };
    else if (path === '/api/orders') {
      submissions.push(JSON.parse(options.body));
      ok = !failSave;
      data = ok ? {} : { error: 'Пробна грешка' };
      if (ok) occupied = true;
    } else if (path === '/api/logout') data = {};
    else throw Error(`Unexpected request: ${path}`);
    return { ok, json: async () => data };
  },
});
const { state } = await loadFrontend(context);
await context.enter({ id: 1, role: 'waiter', name: 'Kelner 1', email: 'kelner1' });
assert.equal(state.view, 'Маси и нарачки');
assert.match(get('#content').innerHTML, /O1/);
assert(!get('#nav').innerHTML.includes('Корисници'));
state.selectedId = 1;
await context.openEditor();
assert.match(get('#modalroot').innerHTML, /Маса O1/);
assert.match(get('#modalroot').innerHTML, /Kelner 1/);
const unavailable = { ...coffee, active: false, name: 'Soldout', id: 999 };
state.products.unshift(unavailable);
get('#search').value = 'Soldout';
get('#search').oninput();
assert.match(get('#results').innerHTML, /aria-disabled="true"/);
assert.equal(state.searchResults.length, 0);
get('#search').onkeydown({ key: 'Enter', preventDefault() {} });
context.addProduct(unavailable);
assert.equal(state.draft.length, 0);
state.products.shift();
get('#search').value = 'espreso';
get('#search').oninput();
assert.equal(state.searchResults.length, 1);
assert.match(get('#modalroot').innerHTML, /<output id="addqty"/);
get('#qtyplus').onclick();
assert.equal(get('#addqty').textContent, '2');
get('#search').onkeydown({ key: 'Enter', preventDefault() {} });
assert.match(get('#draftlines').innerHTML, /<output data-lqty="0"[^>]*>2<\/output>/);
assert.equal(state.draft[0].productId, coffee.id);
assert.equal(state.draft[0].quantity, 2);
assert.equal(get('#search').value, '');
assert.equal(state.qty, 1);
assert(get('#search').focused);
context.addProduct(coffee);
assert.equal(state.draft.length, 1);
assert.equal(state.draft[0].quantity, 3);
context.setItemNote(state.draft[0], 'без шеќер');
assert.equal(state.draft[0].quantity, 2);
assert.equal(state.draft[0].note, '');
assert.equal(state.draft[1].quantity, 1);
assert.equal(state.draft[1].note, 'без шеќер');
assert.equal(context.draftTotal(), 27000);
context.setItemNote(state.draft[1], '');
assert.equal(state.draft.length, 1);
assert.equal(state.draft[0].quantity, 3);
context.changeLine(0, -1);
context.addProduct(burger);
await context.addonSearch(1);
context.addProduct(cheese);
await new Promise((resolve) => setImmediate(resolve));
state.draft[1].note = 'без кромид';
context.addProduct(burger);
assert.equal(state.draft.length, 3, 'Different customizations remain separate rows');
assert.equal(context.draftTotal(), 94000);
context.changeLine(1, 1);
assert.equal(context.draftTotal(), 135000);
const retryKey = state.idempotencyKey;
context.closeEditor();
assert.notEqual(get('#modalroot').innerHTML, '', 'Rejected cancellation preserves draft');
await context.saveOrder();
assert.equal(state.draft.length, 3, 'Failed request preserves all lines');
assert.equal(get('#saveorder').disabled, false);
assert.equal(state.idempotencyKey, retryKey);
failSave = false;
await context.saveOrder();
assert.equal(state.draft.length, 0);
assert.equal(get('#modalroot').innerHTML, '');
assert.equal(state.tables[0].status, 'occupied');
assert.deepEqual(submissions[0], submissions[1], 'Retry uses the same request and key');
assert.equal(submissions[1].items[1].addons[0].productId, cheese.id);
assert.equal(submissions[1].items[1].note, 'без кромид');
assert(!('waiterId' in submissions[1]), 'Identity is taken from the server session');
await get('#menu-logout').onclick();
assert.equal(state.user, null);
assert(streamClosed);
assert.match(get('#auth').innerHTML, /data-password-toggle/);
console.log(
  'PASS waiter workflow: linked modules, session entry, tables, Latin search, keyboard entry, separate lines/addons/quantities/totals, cancellation, save failure/retry, refresh and logout.',
);
