// Wire feature pages and application-wide events once at startup.
import { team } from './features/team.js';
import { stock } from './features/stock.js';
import { insights, payroll } from './features/insights.js';
import { brand, fullscreen, venue } from './features/venue.js';
import { api } from './core/api.js';
import { navigateApp, registerPages, render } from './core/navigation.js';
import { $, toast } from './core/ui.js';
import { attendancePage } from './features/attendance.js';
import { authScreen, setup } from './features/auth.js';
import { billDetailsPage } from './features/bills.js';
import { catalog } from './features/catalog.js';
import { dashboard } from './features/dashboard.js';
import { shiftPage, voidHistoryPage } from './features/operations.js';
import { priceComparisonPage, salesFormIsDirty, salesReportPage } from './features/reports.js';
import { staff } from './features/staff.js';
import { floor, loadTableOrders } from './features/tables.js';
import { state } from './state.js';
export function initializeApplication({ autoLogin = true } = {}) {
  fullscreen();
  registerPages({
    team, stock, insights, payroll, brand, venue,
    billDetailsPage,
    floor,
    loadTableOrders,
    catalog,
    staff,
    salesReportPage,
    attendancePage,
    priceComparisonPage,
    voidHistoryPage,
    shiftPage,
    dashboard,
    salesFormIsDirty,
  });
  document.addEventListener(
    'error',
    (e) => {
      const image = e.target;
      if (image.matches?.('.product-thumb') && image.dataset.fallback) {
        const fallback = image.dataset.fallback;
        delete image.dataset.fallback;
        image.src = fallback;
      }
    },
    true,
  );
  document.addEventListener('click', (event) => {
    const link = event.target.closest?.('a[data-app-link]');
    if (
      !link ||
      event.defaultPrevented ||
      event.button !== 0 ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey ||
      link.target
    )
      return;
    event.preventDefault();
    navigateApp(link.pathname);
  });
  window.addEventListener('popstate', () => {
    if (state.user) render();
  });
  $('#account-menu-button').onclick = (e) => {
    e.stopPropagation();
    const m = $('#account-menu');
    m.hidden = !m.hidden;
    e.currentTarget.setAttribute('aria-expanded', String(!m.hidden));
  };
  $('#menu-logout').onclick = async () => {
    const logout = $('#menu-logout');
    if (logout.disabled) return;
    logout.disabled = true;
    try {
      await api('/api/logout', {
        method: 'POST',
        body: '{}',
      });
      $('#account-menu').hidden = true;
      $('#account-menu-button').setAttribute('aria-expanded', 'false');
      state.events?.close();
      state.user = null;
      state.selectedId = null;
      state.draft = [];
      state.addonTarget = null;
      await authScreen(false, true);
    } catch (error) {
      toast(error.message);
    } finally {
      logout.disabled = false;
    }
  };
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.account-menu-wrap')) $('#account-menu').hidden = true;
  });
  if (autoLogin) setup();
}
