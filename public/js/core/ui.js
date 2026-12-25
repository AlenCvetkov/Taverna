import { state } from '../state.js';
import { defaultImage } from '../../../shared/product-utils.mjs';

export const roles = {
  waiter: 'Келнер',
  manager: 'Менаџер',
  director: 'Директор',
};

export const $ = (s) => document.querySelector(s),
  esc = (s) =>
    String(s ?? '').replace(
      /[&<>"']/g,
      (c) =>
        ({
          '&': '&amp;',
          '<': '&lt;',
          '>': '&gt;',
          '"': '&quot;',
          "'": '&#39;',
        })[c],
    );

export const $$ = (s) => document.querySelectorAll(s);

export function productThumb(p) {
  return `<img class="product-thumb" src="${esc(p.imageUrl || defaultImage(p))}" data-fallback="${esc(defaultImage(p))}" width="48" height="48" alt="" loading="lazy">`;
}

export function currentBillId() {
  const match = location.pathname.match(/^\/bills\/([1-9]\d*)\/?$/);
  return match ? Number(match[1]) : null;
}

export function billDetailsLink(id) {
  return `<a class="bill-details-button" href="/bills/${id}" data-app-link aria-label="Види нарачано за сметка ${id}">Види нарачано <span aria-hidden="true">→</span></a>`;
}

export function billDate(value) {
  return value ? esc(new Date(value + 'Z').toLocaleString('mk-MK')) : '—';
}

export const paymentNames = {
  cash: 'Готово',
  card: 'Картичка',
  unknown: 'Незаведен начин',
};

export function operationKey() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
}

export function operationDate(value) {
  if (!value) return '—';
  const normalized = /Z$|[+-]\d{2}:\d{2}$/.test(value) ? value : value.replace(' ', 'T') + 'Z';
  const f = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Skopje',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    }),
    p = Object.fromEntries(f.formatToParts(new Date(normalized)).map((x) => [x.type, x.value]));
  return `${p.day}.${p.month}.${p.year} ${p.hour}:${p.minute}:${p.second}`;
}

export function directorDate(value) {
  if (!value) return '—';
  const normalized = /Z$|[+-]\d{2}:\d{2}$/.test(value) ? value : value.replace(' ', 'T') + 'Z';
  return new Date(normalized).toLocaleString('mk-MK', {
    timeZone: 'Europe/Skopje',
  });
}

export function directorDay(value) {
  return new Date(value + 'T12:00:00Z').toLocaleDateString('mk-MK', {
    timeZone: 'Europe/Skopje',
  });
}

export function directorDuration(seconds) {
  return `${Math.floor(seconds / 3600)} ч. ${Math.floor((seconds % 3600) / 60)} мин.`;
}

export function periodOptions(value) {
  return `<option value="today" ${value === 'today' ? 'selected' : ''}>Денес</option><option value="month" ${value === 'month' ? 'selected' : ''}>Овој месец</option><option value="all" ${value === 'all' ? 'selected' : ''}>Цела историја</option>`;
}

export const money = (n) =>
  `${new Intl.NumberFormat('mk-MK', {
    minimumFractionDigits: n % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(n / 100)} ден`;

// Each caller replaces its loading state with real results, an empty state or an error.
export function skeleton(label, layout = 'list') {
  const cards = layout === 'summary'
    ? `<div class="skeleton-cards" aria-hidden="true">${'<i></i>'.repeat(4)}</div>`
    : '';
  const row = '<div class="skeleton-row"><i></i><i></i><i></i></div>';
  return `<section class="skeleton skeleton-${layout}" role="status">
    <span class="skeleton-label">${esc(label)}</span>
    ${cards}
    <div class="skeleton-list" aria-hidden="true">${row.repeat(layout === 'compact' ? 2 : 5)}</div>
  </section>`;
}

export function heading(title, sub = '') {
  return `<div class="heading"><div><h1>${esc(title)}</h1><p>${esc(sub)}</p></div><div class="date">${esc(state.user?.name || '')}</div></div>`;
}

export function toast(s) {
  const t = $('#toast');
  t.textContent = s;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2800);
}
