// Page callbacks are registered by application.js to avoid circular feature imports.
import { api } from './api.js';
import { selectNavigation, showPage, signalOrder, welcomeTables } from './motion.js';
import { $, currentBillId } from './ui.js';
import { state } from '../state.js';

const pages = {};
let currentPage;

export function registerPages(handlers) {
  Object.assign(pages, handlers);
}

export function reloadTableOrders() {
  return pages.loadTableOrders();
}

export function navigateApp(path) {
  history.pushState(null, '', path);
  render();
}

export function nav() {
  currentPage = null;
  const n = $('#nav'),
    items = [
      ['♧', 'Маси и нарачки'],
      ...(state.user.role !== 'waiter'
        ? [
            ['▦', 'Преглед'],
            ['☷', 'Ценовник'],
            ['↶', 'Сторнирања'],
          ]
        : []),
      ...(state.user.role === 'manager' ? [['▤', 'Затворање смена'], ['◫', 'Организација']] : []),
      ...(state.user.role === 'director'
        ? [
            ['♙', 'Корисници'],
            ['▥', 'Продадени артикли'],
            ['◷', 'Присуство'],
            ['↗', 'Споредба на цени'],
            ['▦', 'Аналитика'],
            ['◷', 'Плати'],
            ['⊞', 'Простор и изглед'],
          ]
        : []),
      ...(state.user.role !== 'waiter' ? [['▣', 'Магацин']] : []),
    ];
  n.classList?.toggle('nav-many', items.length > 6);
  n.innerHTML = items
    .map(([i, t]) => `<button data-view="${t}"><i class="nav-highlight" aria-hidden="true"></i><b>${i}</b><span class="txt">${t}</span></button>`)
    .join('');
  n.querySelectorAll('[data-view]').forEach(
    (b) =>
      (b.onclick = () => {
        if (state.user.role === 'waiter') state.selectedId = null;
        state.view = b.dataset.view;
        if (location.pathname !== '/') history.pushState(null, '', '/');
        render();
      }),
  );
}

export async function refresh() {
  const data = await api('/api/tables');
  state.tables = data.tables;
  state.plan = data.plan;
  const selected=state.tables.find(t=>t.id===state.selectedId);
  if(selected?.room) state.room=selected.room;
  pages.brand?.(data.brand);
  if (
    state.selectedId &&
    !state.tables.some((t) => t.id === state.selectedId && (state.tableScope === 'all' || t.isMine))
  )
    state.selectedId = null;
}

export function connect() {
  state.events?.close();
  state.events = new EventSource('/api/events');
  const stream = state.events;
  stream.addEventListener('refresh', async (event) => {
    try {
      await refresh();
      if (stream !== state.events || !state.user) return;
      if (
        !currentBillId() &&
        !['Организација','Магацин','Аналитика','Плати','Простор и изглед','Корисници', 'Споредба на цени', 'Присуство', 'Сторнирања', 'Затворање смена'].includes(
          state.view,
        ) &&
        (state.view !== 'Продадени артикли' || !pages.salesFormIsDirty())
      ) {
        render();
        if (state.view === 'Маси и нарачки') signalOrder(event.data);
      }
    } catch {}
  });
}

export function render() {
  if (!state.user) return;
  const billId = currentBillId();
  const key = billId ? 'bill-' + billId : state.view;
  const changing = currentPage && currentPage !== key;
  currentPage = key;
  const ready = billId ? pages.billDetailsPage(billId) : renderPage();
  if (!changing) return ready;
  return Promise.resolve(ready).then(() => {
    if (currentPage !== key || !state.user) return;
    showPage();
    if (key === 'Маси и нарачки') welcomeTables();
  });
}

function renderPage() {
  $('#crumb').textContent = state.view;
  selectNavigation($('#nav'), state.view);
  if (state.view === 'Маси и нарачки') {
    pages.floor();
    if (state.selectedId) void pages.loadTableOrders();
    return;
  }
  if (state.view === 'Ценовник') return pages.catalog();
  if (state.view === 'Корисници') return pages.staff();
  if (state.view === 'Продадени артикли') return pages.salesReportPage();
  if (state.view === 'Присуство') return pages.attendancePage();
  if (state.view === 'Споредба на цени') return pages.priceComparisonPage();
  if (state.view === 'Сторнирања') return pages.voidHistoryPage();
  if (state.view === 'Затворање смена') return pages.shiftPage();
  if (state.view === 'Организација') return pages.team();
  if (state.view === 'Магацин') return pages.stock();
  if (state.view === 'Аналитика') return pages.insights();
  if (state.view === 'Плати') return pages.payroll();
  if (state.view === 'Простор и изглед') return pages.venue();
  return pages.dashboard();
}
