import { loadFrontend } from '../helpers/frontend.mjs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { matchesProduct, defaultImage } from '../../shared/product-utils.mjs';
let markup = '',
  modal = '',
  requests = 0,
  pendingResolve;
const classes = {
  add() {},
  remove() {},
};
const controls = new Map();
const form = {
  querySelector(selector) {
    if (!controls.has(selector))
      controls.set(selector, {
        value: 'waiter',
        required: true,
        focus() {},
      });
    return controls.get(selector);
  },
};
const host = {
  get innerHTML() {
    return markup;
  },
  set innerHTML(value) {
    markup = value;
  },
  querySelectorAll: () => [],
};
const modalRoot = {
  get innerHTML() {
    return modal;
  },
  set innerHTML(value) {
    modal = value;
  },
};
const nodes = {
  '#content': host,
  '#modalroot': modalRoot,
  '#userform': form,
  '#app': {
    classList: classes,
  },
  '#auth': {
    classList: classes,
    querySelectorAll: () => [],
  },
  '#authform': {},
  '#account-menu-button': {},
  '#menu-logout': {},
  '#close-staff-profile': {},
  '#cancel-staff-profile': {},
  '#staff-profile-form': form,
  '#cancel-new-staff': {},
};
const people = [
  {
    id: 1,
    name: 'Employee <test>',
    username: 'worker1',
    role: 'waiter',
    staffCode: '001',
    salaryMinor: 3500050,
    contactEmail: 'private@outlook.example',
    phone: '070 000 111',
  },
  {
    id: 2,
    name: 'Old account',
    username: 'worker2',
    role: 'waiter',
    staffCode: '002',
    salaryMinor: null,
    contactEmail: null,
    phone: null,
  },
];
const context = vm.createContext({
  Intl,
  Date,
  console,
  matchesProduct,
  defaultImage,
  location: {
    pathname: '/',
  },
  window: {
    addEventListener() {},
  },
  history: {
    pushState() {},
  },
  document: {
    querySelector: (s) => nodes[s] || null,
    querySelectorAll: () => [],
    addEventListener() {},
  },
  fetch: async () => {
    requests++;
    if (pendingResolve === true)
      return new Promise(
        (resolve) =>
          (pendingResolve = () =>
            resolve({
              ok: true,
              json: async () => ({
                users: people,
              }),
            })),
      );
    return {
      ok: true,
      json: async () => ({
        users: people,
      }),
    };
  },
});
await loadFrontend(context);
vm.runInContext("user={id:4,role:'director',name:'Director'};view='Корисници';", context);
await vm.runInContext('staff()', context);
assert(markup.includes('private@outlook.example'));
assert(markup.includes('070 000 111'));
assert(markup.includes('Месечна плата'));
assert(markup.includes('Измени податоци'));
assert(markup.includes('Пополни плата и телефон'));
assert(markup.includes('Employee &lt;test&gt;'));
assert(!markup.includes('Employee <test>'));
const fields = vm.runInContext(
  "staffProfileFields({salaryMinor:3500050,contactEmail:'',phone:'070 000 111'})",
  context,
);
assert(fields.includes('value="35000.50"'));
assert(fields.includes('name="phone" type="tel"'));
assert(fields.includes('name="contactEmail" type="email"'));
assert(fields.includes('name="salary"'));
vm.runInContext(
  "editStaffProfile({id:1,name:'Employee',username:'worker1',salaryMinor:3500050,contactEmail:'private@outlook.example',phone:'070 000 111'})",
  context,
);
assert(modal.includes('value="35000.50"'));
assert(modal.includes('private@outlook.example'));
assert(modal.includes('Зачувај податоци'));
vm.runInContext('user=null;authScreen(false);', context);
assert.equal(markup, '');
assert.equal(modal, '');
const before = requests;
vm.runInContext("user={id:3,role:'manager',name:'Manager'};view='Корисници';", context);
await vm.runInContext('staff()', context);
assert.equal(requests, before);
assert.equal(markup, '');
vm.runInContext("user={id:4,role:'director',name:'Director'};", context);
pendingResolve = true;
const stale = vm.runInContext('staff()', context);
vm.runInContext("user={id:3,role:'manager',name:'Manager'};view='Преглед';", context);
pendingResolve();
await stale;
assert(!markup.includes('private@outlook.example'));
assert(!markup.includes('070 000 111'));
console.log(
  'PASS staff UI: director fields/list/edit, exact salary input, legacy placeholders, escaped values, no manager fetch, logout cleanup and stale-response privacy.',
);
