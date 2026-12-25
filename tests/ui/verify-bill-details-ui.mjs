import { loadFrontend } from '../helpers/frontend.mjs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { matchesProduct, defaultImage } from '../../shared/product-utils.mjs';
let markup = '';
const events = {},
  windowEvents = {},
  location = {
    pathname: '/',
  },
  nodes = {};
const content = {
  get innerHTML() {
    return markup;
  },
  set innerHTML(value) {
    markup = value;
  },
};
nodes['#content'] = content;
nodes['#crumb'] = {};
nodes['#nav'] = {
  querySelectorAll: () => [],
};
nodes['#account-menu-button'] = {};
nodes['#menu-logout'] = {};
nodes['#account-menu'] = {};
const bill = {
  id: 11,
  tableLabel: 'K1',
  openedAt: '2026-11-29 10:00:00',
  paidAt: '2026-11-29 10:30:00',
  durationSeconds: 1800,
  receivedBy: 'Menadzer',
  totalMinor: 82000,
  historyComplete: true,
  items: [
    {
      id: 1,
      code: 801,
      name: 'Таверна бургер',
      quantity: 2,
      unitMinor: 35000,
      totalMinor: 82000,
      note: 'без кромид <test>',
      waiter: 'Kelner 1',
      addons: [
        {
          name: 'Кашкавал',
          quantity: 1,
          unitMinor: 6000,
        },
      ],
    },
  ],
};
const responses = {
  '/api/overview': {
    salesToday: {
      total: 82000,
      count: 1,
    },
    open: {
      total: 9000,
      count: 1,
    },
    totalStaff: 4,
  },
  '/api/overview/recent': {
    recent: [
      {
        billId: 11,
        tableLabel: 'K1',
        name: 'Menadzer',
        amountMinor: 82000,
        paidAt: bill.paidAt,
      },
    ],
  },
  '/api/bills': {
    bills: [
      {
        ...bill,
        paid: true,
      },
      {
        id: 12,
        tableLabel: 'K1',
        openedAt: bill.openedAt,
        paid: false,
        durationSeconds: 60,
        totalMinor: 9000,
      },
    ],
  },
  '/api/bills/11': {
    bill,
  },
};
let detailFetches = 0;
const context = vm.createContext({
  Intl,
  Date,
  console,
  matchesProduct,
  defaultImage,
  location,
  history: {
    pushState(_state, _title, path) {
      location.pathname = path;
    },
  },
  window: {
    addEventListener(name, callback) {
      windowEvents[name] = callback;
    },
  },
  document: {
    querySelector: (s) => nodes[s] || null,
    querySelectorAll: () => [],
    addEventListener(name, callback) {
      (events[name] ??= []).push(callback);
    },
  },
  fetch: async (path) => {
    if (path === '/api/bills/11') detailFetches++;
    return {
      ok: true,
      json: async () => responses[path],
    };
  },
});
await loadFrontend(context);
vm.runInContext("user={id:4,name:'Director',role:'director'};view='Преглед';tables=[];", context);
await vm.runInContext('dashboard()', context);
assert.equal((markup.match(/href="\/bills\/11"/g) || []).length, 2);
assert(!markup.includes('href="/bills/12"'));
const link = {
  pathname: '/bills/11',
  target: '',
};
let prevented = false;
for (const handler of events.click)
  handler({
    button: 0,
    target: {
      closest: (selector) => (selector === 'a[data-app-link]' ? link : null),
    },
    preventDefault() {
      prevented = true;
    },
  });
await new Promise((resolve) => setImmediate(resolve));
assert(prevented);
assert.equal(location.pathname, '/bills/11');
assert.equal(detailFetches, 1);
assert(markup.includes('Нарачано на масата'));
assert(markup.includes('Таверна бургер'));
assert(markup.includes('Кашкавал'));
assert(markup.includes('Kelner 1'));
assert(markup.includes('без кромид &lt;test&gt;'));
assert(!markup.includes('без кромид <test>'));
assert(markup.includes('href="/"'));
location.pathname = '/';
windowEvents.popstate();
await new Promise((resolve) => setImmediate(resolve));
assert(markup.includes('Последни наплати'));
location.pathname = '/bills/11';
vm.runInContext("user={id:1,name:'Waiter',role:'waiter'};render();", context);
assert(markup.includes('Немаш пристап'));
assert.equal(detailFetches, 1);
console.log(
  'PASS paid receipt UI: action in each paid row, unpaid row excluded, separate URL, detail table, escaped notes, Back navigation and waiter denial.',
);
