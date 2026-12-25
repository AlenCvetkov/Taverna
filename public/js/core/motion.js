import { $, money } from './ui.js';

export function motionEnabled() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: no-preference)').matches;
}

export function passwordError(input) {
  input.setAttribute('aria-invalid', 'true');
  input.addEventListener('input', () => input.removeAttribute('aria-invalid'), { once: true });
  input.focus();
  if (motionEnabled()) {
    input.parentElement.animate?.(
      [0, -6, 5, -3, 2, 0].map((x) => ({ transform: `translateX(${x}px)` })),
      { duration: 300, easing: 'ease-out' },
    );
  }
}

// Only the gold highlight moves. The labels and click targets stay put.
export function selectNavigation(nav, view) {
  const previous = motionEnabled() && nav.querySelector('.active .nav-highlight')?.getBoundingClientRect();
  nav.querySelectorAll('[data-view]').forEach((button) => {
    const active = button.dataset.view === view;
    const changed = active && !button.classList.contains('active');
    button.classList.toggle('active', active);
    if (!changed || !previous?.width) return;
    const rect = button.getBoundingClientRect();
    if (!rect.width) return;
    const dx = previous.left - rect.left;
    const dy = previous.top - rect.top;
    button.querySelector('.nav-highlight').animate?.([
      { transform: `translate(${dx}px,${dy}px) scale(${previous.width / rect.width},${previous.height / rect.height})` },
      { transform: 'none' },
    ], { duration: 245, easing: 'cubic-bezier(.2,.75,.25,1)' });
  });
}

export function showPage() {
  if (!motionEnabled()) return;
  $('#content').animate?.([
    { opacity: .35, transform: 'translateY(7px)' },
    { opacity: 1, transform: 'none' },
  ], { duration: 195, easing: 'ease-out' });
}

export function welcomeTables() {
  if (!motionEnabled()) return;
  document.querySelectorAll('.floor-table').forEach((button, index) => {
    button.animate?.([
      { opacity: 0, translate: '0 12px', scale: '.94' },
      { opacity: 1, translate: '0 0', scale: '1' },
    ], { duration: 235, delay: Math.min(index * 48, 240), easing: 'ease-out', fill: 'backwards' });
  });
}

export function signalOrder(data) {
  const tableId = /^order:([1-9]\d*)$/.exec(data)?.[1];
  if (!tableId || !motionEnabled()) return;
  const button = $(`.floor-table.occupied[data-table="${tableId}"]`);
  button?.animate?.([
    { boxShadow: '0 0 0 0 #f5a62700' },
    { boxShadow: '0 0 0 5px #f5c827, 0 0 24px 7px #f5a627aa', offset: .28 },
    { boxShadow: '0 0 0 12px #f5a62700' },
  ], { duration: 900, easing: 'ease-out' });
}

// Snapshot the thumbnail before rebuilding search results, then aim at the new row.
export function captureProduct(image) {
  if (!image || !motionEnabled() || !image.animate) return;
  const start = image.getBoundingClientRect();
  const results = $('#results').getBoundingClientRect();
  if (!start.width || start.bottom <= results.top || start.top >= results.bottom) return;
  const copy = image.cloneNode();
  copy.loading = 'eager';
  copy.classList.add('flying-product');
  copy.setAttribute('aria-hidden', 'true');
  Object.assign(copy.style, {
    left: start.left + 'px', top: start.top + 'px',
    width: start.width + 'px', height: start.height + 'px',
  });
  return (target) => {
    if (!target?.isConnected) return;
    const end = target.getBoundingClientRect();
    const x = end.left + Math.min(end.width, 48) / 2 - start.left - start.width / 2;
    const y = end.top + end.height / 2 - start.top - start.height / 2;
    $('#backdrop').append(copy);
    const flight = copy.animate([
      { transform: 'none', opacity: 1 },
      { transform: `translate(${x * .52 + 25}px, ${y * .35}px) scale(1.08)`, offset: .4 },
      { transform: `translate(${x}px, ${y}px) scale(.75)`, opacity: 0 },
    ], { duration: 315, easing: 'cubic-bezier(.28,.06,.32,1)' });
    flight.onfinish = flight.oncancel = () => copy.remove();
  };
}

export function showTotal(host, minor) {
  const before = host.textContent;
  const next = money(minor);
  if (before === next) return;
  host.textContent = next;
  if (!before || !motionEnabled()) return;
  // Keep the real amount in the DOM immediately, even during rapid edits.
  const digits = document.createElement('span');
  digits.dataset.previous = before;
  digits.textContent = next;
  host.replaceChildren(digits);
}
