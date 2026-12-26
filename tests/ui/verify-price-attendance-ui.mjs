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
      },
      querySelectorAll() {
        return [];
      },
    });
  return nodes.get(key);
};
let failScan = false,
  resolvePrice = null;
const price = {
  referenceDate: '2021-11-29',
  today: '2026-11-29',
  knownCount: 0,
  missingCount: 1,
  products: [
    {
      id: 5,
      code: 501,
      name: 'Еспресо <test>',
      category: 'bar',
      active: true,
      currentMinor: 9000,
      referenceMinor: null,
      referenceSource: null,
      referenceRecordedAt: null,
      differenceMinor: null,
      percentChange: null,
    },
  ],
};
const attendance = {
  people: [
    {
      id: 1,
      name: 'Келнер <test>',
      role: 'waiter',
      active: true,
      cardId: 1,
      cardLabel: 'Тест',
      cardLast: '0001',
    },
  ],
  records: [],
  total: 0,
  limit: 500,
  presentCount: 0,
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
  confirm: () => true,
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
    if (path.startsWith('/api/reports/prices') && resolvePrice)
      return new Promise((resolve) => {
        resolvePrice.resolve = () =>
          resolve({
            ok: true,
            json: async () => price,
          });
      });
    if (path === '/api/attendance/scan')
      return {
        ok: !failScan,
        json: async () =>
          failScan
            ? {
                error: 'Пробна грешка',
              }
            : {
                name: 'Келнер <test>',
                action: 'in',
                at: '2026-11-29T10:00:00Z',
                ignored: false,
              },
      };
    return {
      ok: true,
      json: async () => (path.startsWith('/api/reports/prices') ? price : attendance),
    };
  },
});
await loadFrontend(context);
const run = (source) => vm.runInContext(source, context);
run("user={id:4,name:'Director',role:'director'};view='Споредба на цени';nav();");
const nav = node('#nav').innerHTML;
assert(nav.indexOf('Продадени артикли') < nav.indexOf('Присуство'));
assert(nav.indexOf('Присуство') < nav.indexOf('Споредба на цени'));
await run('priceComparisonPage()');
assert(node('#content').innerHTML.includes('Еспресо &lt;test&gt;'));
assert(node('#content').innerHTML.includes('Нема податок'));
let chart = node('#price-chart-result').innerHTML;
assert(chart.includes('data-price-point="current"'));
assert(!chart.includes('data-price-point="reference"'));
assert(chart.includes('Нема податок'));
price.products[0] = {
  ...price.products[0],
  referenceMinor: 8000,
  referenceSource: 'catalog',
  referenceRecordedAt: '2021-11-29T10:00:00Z',
  differenceMinor: 1000,
  percentChange: 12.5,
};
price.knownCount = 1;
price.missingCount = 0;
await run('priceComparisonPage()');
chart = node('#price-chart-result').innerHTML;
assert(chart.includes('data-price-point="reference"'));
assert(!chart.includes('Нема податок'));
assert(node('#content').innerHTML.includes('Зачуван ценовник'));
resolvePrice = {};
const waiting = run('priceComparisonPage()');
run("view='Присуство'");
node('#content').innerHTML = 'Different screen';
resolvePrice.resolve();
await waiting;
assert.equal(node('#content').innerHTML, 'Different screen');
resolvePrice = null;
await run('attendancePage()');
assert(node('#content').innerHTML.includes('Нема чекирања'));
assert(node('#content').innerHTML.includes('Келнер &lt;test&gt;'));
assert(node('#content').innerHTML.includes('•••• 0001'));
assert(!node('#content').innerHTML.includes('сè уште нема поврзан читач'));
assert(node('#attendance-card-code').focused);
node('#attendance-card-code').value = 'CARD0001';
failScan = true;
const submit = () =>
  node('#attendance-scan-form').onsubmit({
    preventDefault() {},
  });
await submit();
assert.equal(node('#attendance-card-code').value, 'CARD0001');
assert.equal(node('#attendance-scan-button').disabled, false);
assert.equal(node('#attendance-scan-error').textContent, 'Пробна грешка');
await submit();
let scans = requests
  .filter((r) => r.path === '/api/attendance/scan')
  .map((r) => JSON.parse(r.opts.body));
assert.equal(scans[0].requestKey, scans[1].requestKey);
node('#attendance-card-code').value = 'CARD0002';
await submit();
scans = requests
  .filter((r) => r.path === '/api/attendance/scan')
  .map((r) => JSON.parse(r.opts.body));
assert.notEqual(scans[1].requestKey, scans[2].requestKey);
failScan = false;
await submit();
assert(node('#content').innerHTML.includes('Келнер &lt;test&gt; · Влез'));
for (const role of ['manager', 'waiter']) {
  const count = requests.length;
  run(`user={id:3,name:'Other',role:'${role}'};view='Присуство';nav();`);
  await run('attendancePage()');
  run("view='Споредба на цени'");
  await run('priceComparisonPage()');
  assert.equal(requests.length, count);
  assert(!node('#nav').innerHTML.includes('Присуство'));
  assert(!node('#nav').innerHTML.includes('Споредба на цени'));
}
console.log(
  'PASS director UI: menu placement, role guards, honest missing-data chart, comparison points, escaped names, masked cards, empty attendance, scan focus, preserved input/retry keys and stale-response navigation.',
);
