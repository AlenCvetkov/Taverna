import { loadFrontend } from '../helpers/frontend.mjs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { matchesProduct, defaultImage } from '../../shared/product-utils.mjs';
let content = '',
  results = '',
  navMarkup = '',
  requests = 0,
  reset = false,
  focused = false,
  failCreation = false;
const control = {
  required: true,
  disabled: false,
  value: '',
  type: 'text',
  classList: {
    remove() {},
  },
  setAttribute() {},
  focus() {},
};
const employeeForm = {
  values: {
    name: 'Draft',
    salary: '35000',
    phone: '070000000',
  },
  reset() {
    reset = true;
  },
  querySelector: () => control,
};
const salesForm = {
  values: {
    period: 'today',
    kind: 'all',
    q: '',
  },
  querySelector(selector) {
    const name = selector.match(/name="([^"]+)"/)[1];
    return {
      value: this.values[name],
    };
  },
};
const creation = {
  open: false,
};
const nodes = {
  '#content': {
    get innerHTML() {
      return content;
    },
    set innerHTML(v) {
      content = v;
    },
    querySelectorAll: () => [],
  },
  '#sales-report-results': {
    get innerHTML() {
      return results;
    },
    set innerHTML(v) {
      results = v;
    },
  },
  '#sales-filter-form': salesForm,
  '#nav': {
    get innerHTML() {
      return navMarkup;
    },
    set innerHTML(v) {
      navMarkup = v;
    },
    querySelectorAll: () => [],
  },
  '#crumb': {},
  '#account-menu-button': {},
  '#menu-logout': {},
  '#userform': employeeForm,
  '#cancel-new-staff': {},
  '#create-staff': {},
  '#new-staff-error': {},
  '#staff-create': creation,
  '#staff-create > summary': {
    focus() {
      focused = true;
    },
  },
};
const response = {
  range: {
    period: 'today',
  },
  summary: {
    productCount: 1,
    mainQuantity: 5,
    addonQuantity: 0,
    totalMinor: 45000,
  },
  incompleteBillCount: 0,
  products: [
    {
      id: 5,
      code: 501,
      name: 'Еспресо <test>',
      category: 'bar',
      active: true,
      quantity: 5,
      totalMinor: 45000,
      billCount: 2,
    },
  ],
};
const context = vm.createContext({
  Intl,
  Date,
  console,
  URLSearchParams,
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
  FormData: class {
    constructor(form) {
      return Object.entries(form.values);
    }
  },
  document: {
    querySelector: (selector) => nodes[selector] || null,
    querySelectorAll: () => [],
    addEventListener() {},
  },
  fetch: async (path, options = {}) => {
    requests++;
    if (path === '/api/users' && options.method === 'POST' && failCreation)
      return {
        ok: false,
        json: async () => ({
          error: 'Корисничкото име веќе постои.',
        }),
      };
    return {
      ok: true,
      json: async () =>
        path === '/api/users'
          ? {
              users: [],
            }
          : response,
    };
  },
});
await loadFrontend(context);
vm.runInContext(
  "user={id:4,name:'Director',role:'director'};view='Продадени артикли';nav();",
  context,
);
assert(navMarkup.indexOf('Корисници') < navMarkup.indexOf('Продадени артикли'));
await vm.runInContext('salesReportPage()', context);
assert(content.includes('Денес'));
assert(content.includes('Овој месец'));
assert(content.includes('Цела историја'));
assert(results.includes('Еспресо &lt;test&gt;'));
assert(results.includes('sales-table'));
assert(results.includes('Продадени додатоци'));
assert(results.includes('Промет'));
assert.equal(vm.runInContext('salesFormIsDirty()', context), false);
salesForm.values.period = 'month';
assert.equal(vm.runInContext('salesFormIsDirty()', context), true);
response.products = [];
response.summary = {
  productCount: 0,
  mainQuantity: 0,
  addonQuantity: 0,
  totalMinor: 0,
};
await vm.runInContext('salesReportPage()', context);
assert(results.includes('Нема продадени артикли'));
const before = requests;
vm.runInContext("user={id:3,name:'Manager',role:'manager'};nav();", context);
assert(!navMarkup.includes('Продадени артикли'));
await vm.runInContext('salesReportPage()', context);
assert.equal(requests, before);
vm.runInContext("user={id:4,name:'Director',role:'director'};view='Корисници';", context);
await vm.runInContext('staff()', context);
assert(content.includes('<details class="panel staff-create" id="staff-create">'));
assert(!/<details[^>]*\bopen\b/.test(content));
assert(content.includes('Отвори / затвори'));
assert(content.includes('id="cancel-new-staff"'));
creation.open = true;
nodes['#new-staff-error'].textContent = 'Old error';
control.disabled = true;
control.type = 'text';
const previous = requests;
vm.runInContext('cancelNewStaff()', context);
assert(reset);
assert.equal(creation.open, false);
assert(focused);
assert.equal(control.type, 'password');
assert.equal(control.required, true);
assert.equal(control.disabled, false);
assert.equal(nodes['#new-staff-error'].textContent, '');
assert.equal(requests, previous);
creation.open = true;
reset = false;
failCreation = true;
await employeeForm.onsubmit({
  preventDefault() {},
  currentTarget: employeeForm,
});
assert.equal(creation.open, true);
assert.equal(reset, false);
assert.equal(nodes['#create-staff'].disabled, false);
assert.equal(nodes['#cancel-new-staff'].disabled, false);
assert(nodes['#new-staff-error'].textContent.includes('веќе постои'));
console.log(
  'PASS UI: report under Users for director only, all periods, product table/empty state, escaped names, draft filter protection, collapsed employee form, cancel/reset/focus and preserved draft on failure.',
);
