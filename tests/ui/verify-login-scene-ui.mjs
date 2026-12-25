import assert from 'node:assert/strict';
import { skeleton } from '../../public/js/core/ui.js';
import { bindLoginScene, revealWorkspace } from '../../public/js/features/login-scene.js';

const frame = { style: {}, offsetWidth: 1000, offsetHeight: 500 };
const events = {};
const classes = new Set();
let capture;
bindLoginScene({
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 500 }),
  querySelector: () => frame,
  addEventListener: (name, handler) => { events[name] = handler; },
  setPointerCapture: (pointerId) => { capture = pointerId; },
  classList: { add: (name) => classes.add(name), remove: (name) => classes.delete(name) },
});
const pointer = { pointerId: 1, button: 0, isPrimary: true, clientX: 200, clientY: 100 };
events.pointerdown({ ...pointer, button: 2 });
events.pointerdown({ ...pointer, isPrimary: false });
assert.equal(capture, undefined);
events.pointerdown(pointer);
assert.equal(capture, 1);
assert(classes.has('dragging'));
events.pointermove({ ...pointer, pointerId: 2, clientX: 0 });
assert.equal(frame.style.transform, undefined);
events.pointermove({ ...pointer, clientX: 220, clientY: 95 });
assert.equal(frame.style.transform, 'translate3d(2%, -1%, 0)');
events.pointermove({ ...pointer, clientX: 4000, clientY: -200 });
assert.equal(frame.style.transform, 'translate3d(5%, -5%, 0)');
events.lostpointercapture(pointer);
assert(!classes.has('dragging'));
events.pointermove(pointer);
assert.equal(frame.style.transform, 'translate3d(5%, -5%, 0)');

// Re-grabbing continues from the previous position without a jump.
events.pointerdown(pointer);
events.pointermove({ ...pointer, clientX: 190, clientY: 110 });
assert.equal(frame.style.transform, 'translate3d(4%, -3%, 0)');
console.log('PASS login photo: primary pointer, drag bounds, release and re-grab.');
events.lostpointercapture(pointer);
frame.isConnected = true;
let next;
globalThis.window = { matchMedia: () => ({ matches: true }) };
globalThis.requestAnimationFrame = (callback) => { next = callback; return 1; };
function settle() {
  for (let i = 0; next && i < 100; i++) {
    const step = next;
    next = null;
    step();
  }
  assert(!next);
}
const mouse = { ...pointer, pointerType: 'mouse' };
events.pointermove(mouse);
settle();
assert.notEqual(frame.style.transform, 'translate3d(4%, -3%, 0)');
events.pointerleave(mouse);
settle();
assert.equal(frame.style.transform, 'translate3d(4%, -3%, 0)');
events.pointermove({ ...pointer, pointerType: 'touch' });
assert(!next);
window.matchMedia = () => ({ matches: false });
events.pointermove(mouse);
assert(!next);
delete globalThis.window;
delete globalThis.requestAnimationFrame;

const loading = skeleton('<loading>', 'summary');
assert.match(loading, /role="status"/);
assert.match(loading, /&lt;loading&gt;/);
assert.match(loading, /skeleton-cards/);
assert.equal(skeleton('Loading', 'compact').match(/skeleton-row/g).length, 2);
console.log('PASS cursor motion, reduced motion and loading placeholders.');

function panel(hidden = false) {
  const classes = new Set(hidden ? ['hidden'] : []);
  return {
    classList: { add: (name) => classes.add(name), remove: (name) => classes.delete(name) },
    classes,
  };
}

for (const outcome of ['finish', 'cancel', 'restored', 'reduced', 'missing-photo']) {
  const auth = panel();
  const app = panel(true);
  let finish;
  const finished = new Promise((resolve, reject) => {
    finish = outcome === 'cancel' ? reject : resolve;
  });
  auth.querySelector = () => ({ naturalWidth: outcome === 'missing-photo' ? 0 : 1000 });
  auth.getAnimations = () => {
    assert.notEqual(outcome, 'restored');
    assert.notEqual(outcome, 'missing-photo');
    return outcome === 'reduced' ? [] : [{ finished }];
  };
  const ready = revealWorkspace(auth, app, outcome !== 'restored');
  if (outcome === 'finish' || outcome === 'cancel') {
    assert(auth.classes.has('is-entering') && !app.classes.has('hidden'));
    assert(auth.inert && app.inert);
    finish();
  }
  await ready;
  assert(auth.classes.has('hidden') && !auth.classes.has('is-entering'));
  assert(!app.classes.has('hidden') && !app.inert && !auth.inert);
}
console.log('PASS login reveal: completion, cancellation, session restore, reduced motion and missing photo.');
