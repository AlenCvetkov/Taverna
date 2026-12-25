import { loadFrontend } from '../helpers/frontend.mjs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';
import { matchesProduct, defaultImage } from '../../shared/product-utils.mjs';
const nodes = new Map(),
  requests = [];
const node = (key) => {
  if (!nodes.has(key))
    nodes.set(key, {
      innerHTML: '',
      textContent: '',
      value: '',
      disabled: false,
      focus() {
        this.focused = true;
      },
      classList: {
        toggle() {},
        add() {},
        remove() {},
      },
      querySelectorAll() {
        return [];
      },
    });
  return nodes.get(key);
};
let failVoid = true,
  failPayment = true,
  failClose = true,
  confirmResult = true,
  pendingShift = null;
const report = {
  range: {
    fromUtc: '2026-11-20T09:00:00Z',
    toUtc: '2026-11-20T11:00:00Z',
    fromLocal: '2026-11-20T10:00:00',
    toLocal: '2026-11-20T12:00:00',
  },
  totals: {
    cashMinor: 18000,
    cardMinor: 44000,
    unknownMinor: 9000,
    totalMinor: 71000,
    paymentCount: 3,
    voidMinor: 82000,
    voidCount: 1,
  },
  byWaiter: [
    {
      waiterId: 1,
      name: 'Kelner <1>',
      code: '001',
      cashMinor: 18000,
      cardMinor: 9000,
      unknownMinor: 0,
      totalMinor: 27000,
      quantity: 3,
      voidMinor: 82000,
      voidQuantity: 2,
    },
  ],
  payments: [
    {
      id: 1,
      billId: 1,
      amountMinor: 18000,
      method: 'cash',
      at: '2026-11-20T09:00:00Z',
      receivedBy: 'Manager <1>',
      tableLabel: 'K1',
    },
  ],
  voids: [
    {
      id: 1,
      tableLabel: 'K1',
      name: 'Бургер',
      quantity: 2,
      waiter: 'Kelner <1>',
      manager: 'Manager <1>',
      reason: 'Грешка <reason>',
      at: '2026-11-20T10:00:00Z',
      amountMinor: 82000,
    },
  ],
  openTables: [
    {
      id: 1,
      label: 'K2',
      totalMinor: 9000,
      waiters: ['Kelner <1>'],
    },
  ],
  overlaps: [],
  previewToken: 'abc',
};
const context = vm.createContext({
  Intl,
  Date,
  console,
  URLSearchParams,
  Uint8Array,
  crypto: webcrypto,
  matchesProduct,
  defaultImage,
  location: {
    pathname: '/',
  },
  history: {
    pushState() {},
  },
  window: {
    addEventListener() {},
  },
  confirm: () => confirmResult,
  setTimeout() {},
  FormData: class {
    constructor(form) {
      this.entries = Object.entries(form.values);
    }
    get(key) {
      return this.entries.find(([k]) => k === key)?.[1];
    }
    [Symbol.iterator]() {
      return this.entries[Symbol.iterator]();
    }
  },
  document: {
    querySelector: node,
    querySelectorAll: () => [],
    addEventListener() {},
  },
  fetch: async (path, opts = {}) => {
    requests.push({
      path,
      opts,
    });
    if (path.startsWith('/api/shifts/preview') && pendingShift)
      return new Promise((resolve) => {
        pendingShift.resolve = () =>
          resolve({
            ok: true,
            json: async () => ({
              report,
            }),
          });
      });
    if (path.endsWith('/void'))
      return {
        ok: !failVoid,
        json: async () =>
          failVoid
            ? {
                error: 'Пробна грешка',
              }
            : {
                voidId: 1,
              },
      };
    if (path.endsWith('/pay'))
      return {
        ok: !failPayment,
        json: async () =>
          failPayment
            ? {
                error: 'Променета сума',
              }
            : {
                paidMinor: 18000,
              },
      };
    if (path === '/api/shifts' && opts.method === 'POST')
      return {
        ok: !failClose,
        json: async () =>
          failClose
            ? {
                error: 'Освежи го прегледот',
              }
            : {
                id: 1,
                report,
              },
      };
    const data =
      path === '/api/tables'
        ? {
            tables: [],
          }
        : path.startsWith('/api/shifts/preview')
          ? {
              report,
            }
          : path === '/api/shifts'
            ? {
                shifts: [],
              }
            : path === '/api/shifts/1'
              ? {
                  id: 1,
                  closedBy: 'Manager <1>',
                  closedAt: '2026-11-20T13:00:00Z',
                  report,
                }
              : path.startsWith('/api/voids')
                ? {
                    records: report.voids,
                    totalMinor: 82000,
                  }
                : {};
    return {
      ok: true,
      json: async () => data,
    };
  },
});
await loadFrontend(context);
const run = (source) => vm.runInContext(source, context);
for (const role of ['manager', 'director', 'waiter']) {
  run(`user={id:3,role:'${role}',name:'Test'};nav();`);
  const nav = node('#nav').innerHTML;
  assert.equal(nav.includes('Затворање смена'), role === 'manager');
  assert.equal(nav.includes('Сторнирања'), role !== 'waiter');
  if (role !== 'manager') {
    const count = requests.length;
    run("view='Затворање смена'");
    await run('shiftPage()');
    run('openVoidDialog({id:1,voided:false},{})');
    assert.equal(requests.length, count);
  }
}
run("user={id:3,role:'manager',name:'Manager'};view='Маси и нарачки';");
const item = {
  id: 4,
  name: 'Бургер <test>',
  unitMinor: 35000,
  quantity: 2,
  waiter: 'Kelner <1>',
  addons: [
    {
      unitMinor: 6000,
      quantity: 1,
    },
  ],
};
context.testItem = item;
run('openVoidDialog(testItem,{waiter:"Other"})');
assert(node('#modalroot').innerHTML.includes('Бургер &lt;test&gt;'));
assert(node('#modalroot').innerHTML.includes('целиот ред'));
node('#void-item-reason').value = 'Грешка <reason>';
const submitVoid = () =>
  node('#void-item-form').onsubmit({
    preventDefault() {},
  });
await submitVoid();
assert.equal(node('#void-item-reason').value, 'Грешка <reason>');
assert.equal(node('#void-item-submit').disabled, false);
assert.equal(node('#void-item-error').textContent, 'Пробна грешка');
await submitVoid();
const voidRequests = requests.filter((r) => r.path.includes('/void'));
assert.equal(
  JSON.parse(voidRequests[0].opts.body).requestKey,
  JSON.parse(voidRequests[1].opts.body).requestKey,
);
run(
  "tables=[{id:2,label:'K2',status:'occupied',totalMinor:18000,billId:7}];selectedId=2;openPaymentDialog();",
);
assert(node('#modalroot').innerHTML.includes('Готово'));
assert(node('#modalroot').innerHTML.includes('Картичка'));
assert(node('#modalroot').innerHTML.includes('Избери начин'));
node('#payment-method').value = 'card';
await node('#payment-method-form').onsubmit({
  preventDefault() {},
});
const pay = JSON.parse(requests.find((r) => r.path.endsWith('/pay')).opts.body);
assert.equal(pay.paymentMethod, 'card');
assert.equal(pay.expectedMinor, 18000);
assert.equal(pay.expectedBillId, 7);
assert.equal(node('#payment-method-error').textContent, 'Променета сума');
assert.equal(node('#payment-method-submit').disabled, false);
run("view='Затворање смена'");
await run('shiftPage(null)');
let content = node('#content').innerHTML;
assert(content.includes('datetime-local'));
assert(content.includes('Незаведен начин'));
assert(content.includes('Kelner &lt;1&gt;'));
assert(content.includes('Грешка &lt;reason&gt;'));
assert(content.includes('Отворени маси сега'));
assert(content.includes('Преклоп') === false);
node('#shift-filter-form').oninput();
assert(node('#close-shift').disabled);
assert(node('#shift-error').textContent.includes('Периодот е сменет'));
await run('shiftPage(null)');
node('#close-shift').disabled = false;
confirmResult = false;
const count = requests.length;
await node('#close-shift').onclick();
assert.equal(requests.length, count);
confirmResult = true;
await node('#close-shift').onclick();
assert.equal(node('#shift-error').textContent, 'Освежи го прегледот');
assert.equal(node('#close-shift').disabled, false);
const close = JSON.parse(
  requests.find((r) => r.path === '/api/shifts' && r.opts.method === 'POST').opts.body,
);
assert.equal(close.previewToken, 'abc');
assert.equal(close.fromLocal, '2026-11-20T10:00:00');
await run('shiftPage(1)');
content = node('#content').innerHTML;
assert(content.includes('Зачувана смена #1'));
assert(content.includes('Отворени маси при затворањето'));
assert(!content.includes('id="close-shift"'));
report.overlaps = [
  {
    id: 1,
  },
];
await run('shiftPage(null)');
assert(node('#content').innerHTML.includes('се преклопува'));
assert(/id="close-shift" disabled/.test(node('#content').innerHTML));
report.overlaps = [];
pendingShift = {};
const wait = run('shiftPage(null)');
run("view='Сторнирања'");
node('#content').innerHTML = 'Different view';
pendingShift.resolve();
await wait;
assert.equal(node('#content').innerHTML, 'Different view');
pendingShift = null;
run("view='Сторнирања';user={id:4,role:'director',name:'Director'}");
await run('voidHistoryPage()');
assert(node('#content').innerHTML.includes('Грешка &lt;reason&gt;'));
assert(node('#content').innerHTML.includes('Сторнирал'));
run("user={id:1,role:'waiter'}");
const before = requests.length;
await run('voidHistoryPage()');
assert.equal(requests.length, before);
console.log(
  'PASS operations UI: role menus/guards, whole-line void confirmation, escaped reasons, retry preservation, payment-method selection, manual shift dates, preview invalidation, cancel confirmation, snapshot display, overlap state and stale-response protection.',
);
