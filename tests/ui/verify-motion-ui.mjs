import assert from 'node:assert/strict';
import {
  captureProduct, passwordError, selectNavigation, showPage, showTotal, signalOrder, welcomeTables,
} from '../../public/js/core/motion.js';
import { revealLogin } from '../../public/js/features/login-scene.js';
import { money } from '../../public/js/core/ui.js';

let reduced = false;
const animations = [];
const animate = (frames, options) => {
  const animation = { frames, options };
  animations.push(animation);
  return animation;
};
const tables = Array.from({ length: 5 }, () => ({ animate }));
const copy = { style: {}, classList: { add() {} }, setAttribute() {}, animate, remove() { this.removed = true; } };
const nodes = {
  '#content': { animate },
  '#results': { getBoundingClientRect: () => ({ top: 5, bottom: 90 }) },
  '#backdrop': { append(child) { assert.equal(child, copy); } },
  '.floor-table.occupied[data-table="42"]': tables[0],
};
globalThis.window = { matchMedia: () => ({ matches: !reduced }) };
globalThis.document = {
  querySelector: (selector) => nodes[selector],
  querySelectorAll: () => tables,
  createElement: () => ({ dataset: {} }),
};

let invalid = false;
const input = {
  parentElement: { animate },
  setAttribute() { invalid = true; },
  removeAttribute() { invalid = false; },
  addEventListener(type, handler) { this[type] = handler; },
  focus() {},
};
passwordError(input);
assert(invalid);
input.input();
assert(!invalid);
assert.equal(animations.pop().frames.at(-1).transform, 'translateX(0px)');

welcomeTables();
assert.deepEqual(animations.map((a) => a.options.delay), [0, 48, 96, 144, 192]);
animations.length = 0;
for (const data of ['connected', '1234567', 'order:99', 'order:0', 'order:42x']) signalOrder(data);
assert.equal(animations.length, 0);
signalOrder('order:42');
assert.equal(animations.length, 1);

const rect = { left: 10, top: 10, width: 90, height: 40, bottom: 50 };
const nav = {
  querySelector: () => ({ getBoundingClientRect: () => rect }),
  querySelectorAll: () => [{
    dataset: { view: 'Маси' },
    classList: { contains: () => false, toggle() {} },
    getBoundingClientRect: () => ({ ...rect, top: 60 }),
    querySelector: () => ({ animate }),
  }],
};
selectNavigation(nav, 'Маси');
assert.match(animations.pop().frames[0].transform, /-50px/);
showPage();
assert.equal(animations.pop().frames[1].opacity, 1);
const source = { animate, cloneNode: () => copy, getBoundingClientRect: () => rect };
const fly = captureProduct(source);
fly({ isConnected: true, getBoundingClientRect: () => ({ ...rect, top: 220 }) });
animations.pop().onfinish();
assert(copy.removed);
const total = { textContent: money(0), replaceChildren(node) { this.digits = node; } };
showTotal(total, 9000);
showTotal(total, 27025);
assert.equal(total.digits.dataset.previous, money(9000));
assert.equal(total.textContent, money(27025));

reduced = true;
animations.length = 0;
welcomeTables();
showPage();
signalOrder('order:42');
passwordError(input);
selectNavigation(nav, 'Маси');
assert(!captureProduct(source));
showTotal(total, 0);
assert.equal(total.textContent, money(0));
assert.equal(animations.length, 0);

const app = {};
const auth = {
  classList: { add() {}, remove() {} },
  getAnimations: () => [
    { effect: { getTiming: () => ({ iterations: Infinity }) }, finished: new Promise(() => {}) },
    { effect: { getTiming: () => ({ iterations: 1 }) }, finished: Promise.resolve() },
  ],
};
const leaving = revealLogin(auth, app);
assert(auth.inert && app.inert);
await leaving;
assert(!auth.inert && !app.inert);
console.log('PASS motion: invalid login, stagger, live updates, navigation, flight, totals, reduced motion, logout.');
