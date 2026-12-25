import { motionEnabled } from '../core/motion.js';

export function loginScene() {
  return `
    <section class="auth-scene" aria-label="Фотографија на сервирано јадење">
      <div class="scene-frame" aria-hidden="true">
        <img src="/assets/taverna.png" alt="" draggable="false" fetchpriority="high">
        <svg class="steam" viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMid slice">
          <g>
            <path d="M411 558 C367 476 473 455 409 371 S449 267 379 177"/>
            <path d="M471 550 C528 467 404 441 487 342 S415 242 497 150"/>
            <path d="M525 565 C475 497 596 453 536 391 S565 295 551 241"/>
          </g>
          <g>
            <path d="M397 551 C428 475 341 454 407 364 S355 217 425 187"/>
            <path d="M464 560 C420 496 543 431 484 368 S506 252 443 204"/>
            <path d="M540 571 C602 466 476 484 547 388 S509 303 579 209"/>
          </g>
        </svg>
      </div>
      <div class="brand-lockup">
        <i data-logo><svg viewBox="0 0 56 52" aria-hidden="true"><use href="#cloche"/></svg></i>
        <span><span data-restaurant>Таверна</span><small>Угостителски систем</small></span>
      </div>
      <div class="scene-hint" aria-hidden="true">
        <svg viewBox="0 0 24 24"><path d="M2 12h20M12 2v20M5 9l-3 3 3 3m14-6 3 3-3 3M9 5l3-3 3 3m-6 14 3 3 3-3"/></svg>
        Држи и повлечи
      </div>
    </section>`;
}

// The workspace is already rendered. Only a fresh sign-in has a photo to animate.
export async function revealWorkspace(auth, app, animate) {
  const transition = animate && auth.getAnimations &&
    auth.querySelector('.scene-frame img')?.naturalWidth > 0;
  if (transition) {
    auth.inert = true;
    app.inert = true;
    auth.classList.add('is-entering');
  }
  app.classList.remove('hidden');
  try {
    if (transition) {
      // Only wait for the overlay fade, never the looping steam in its descendants.
      await Promise.allSettled(auth.getAnimations().map((animation) => animation.finished));
    }
  } finally {
    auth.classList.add('hidden');
    auth.classList.remove('is-entering');
    auth.innerHTML = '';
    auth.inert = false;
    app.inert = false;
  }
}

export async function revealLogin(auth, app) {
  if (!auth.getAnimations) return;
  auth.inert = true;
  app.inert = true;
  auth.classList.add('is-leaving');
  try {
    const animations = auth.getAnimations({ subtree: true })
      .filter((a) => a.effect.getTiming().iterations !== Infinity);
    await Promise.allSettled(animations.map((a) => a.finished));
  } finally {
    auth.classList.remove('is-leaving');
    auth.inert = false;
    app.inert = false;
  }
}

// The frame extends 6% past each edge. Keep the photo and its steam in sync
// and pan by at most 5% of the enlarged frame, even after a resize.
export function bindLoginScene(scene) {
  const frame = scene.querySelector('.scene-frame');
  const clamp = (value) => Math.max(-5, Math.min(5, value));
  let x = 0;
  let y = 0;
  let drag;
  let shownX = 0;
  let shownY = 0;
  let targetX = 0;
  let targetY = 0;
  let pending;

  function position(left, top) {
    shownX = left;
    shownY = top;
    frame.style.transform = `translate3d(${left}%, ${top}%, 0)`;
  }

  // Follow the cursor around the last hand-picked position, without accumulating drift.
  function follow() {
    pending = undefined;
    if (!frame.isConnected) return;
    const dx = targetX - shownX;
    const dy = targetY - shownY;
    if (Math.abs(dx) + Math.abs(dy) < .01) {
      position(targetX, targetY);
      return;
    }
    position(shownX + dx * .16, shownY + dy * .16);
    pending = requestAnimationFrame(follow);
  }

  function aim(dx, dy) {
    targetX = clamp(x + dx);
    targetY = clamp(y + dy);
    if (pending === undefined) pending = requestAnimationFrame(follow);
  }

  scene.addEventListener('pointerleave', (event) => {
    if (!drag && event.pointerType === 'mouse' && motionEnabled()) aim(0, 0);
  });

  scene.addEventListener('pointerdown', (event) => {
    if (drag || !event.isPrimary || event.button !== 0) return;
    scene.setPointerCapture(event.pointerId);
    if (pending !== undefined) cancelAnimationFrame(pending);
    pending = undefined;
    drag = {
      id: event.pointerId,
      left: event.clientX,
      top: event.clientY,
      x: shownX,
      y: shownY,
      width: frame.offsetWidth,
      height: frame.offsetHeight,
    };
    scene.classList.add('dragging');
  });
  scene.addEventListener('pointermove', (event) => {
    if (!drag && event.pointerType === 'mouse' && !event.buttons && motionEnabled()) {
      const bounds = scene.getBoundingClientRect();
      aim((.5 - (event.clientX - bounds.left) / bounds.width) * 2.6,
          (.5 - (event.clientY - bounds.top) / bounds.height) * 2);
      return;
    }
    if (event.pointerId !== drag?.id) return;
    x = clamp(drag.x + ((event.clientX - drag.left) * 100) / drag.width);
    y = clamp(drag.y + ((event.clientY - drag.top) * 100) / drag.height);
    position(x, y);
  });
  // Pointer capture is also released when the browser cancels a touch.
  scene.addEventListener('lostpointercapture', (event) => {
    if (event.pointerId !== drag?.id) return;
    scene.classList.remove('dragging');
    drag = undefined;
  });
}
