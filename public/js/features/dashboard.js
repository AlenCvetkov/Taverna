import { api } from '../core/api.js';
import { $, billDetailsLink, currentBillId, esc, heading, money, toast, skeleton } from '../core/ui.js';
import { state } from '../state.js';

export async function dashboard() {
  const user = state.user;
  const host = $('#content');
  // Leave the current figures visible during background updates.
  if (!host.querySelector?.('.stats')) {
    host.innerHTML = heading('Преглед') + skeleton('Се вчитува прегледот…', 'summary');
  }
  try {
    const d = await api('/api/overview'),
      r = await api('/api/overview/recent'),
      billData = await api('/api/bills');
    if (state.user !== user || state.view !== 'Преглед' || currentBillId()) return;
    $('#content').innerHTML =
      `${heading('Преглед', 'Тековни суми и наплати од базата.')}<div class="stats"><div class="stat"><small>Наплатено денес</small><strong>${money(d.salesToday.total)}</strong><em>${d.salesToday.count} наплати</em></div><div class="stat"><small>Активни нарачки</small><strong>${money(d.open.total)}</strong><em>${d.open.count} нарачки</em></div><div class="stat"><small>Активни маси</small><strong>${state.tables.filter((t) => t.status === 'occupied').length}</strong><em>сега</em></div><div class="stat"><small>Вработени</small><strong>${d.totalStaff}</strong><em>активни сметки</em></div></div><section class="panel"><div class="panelhead"><div><h2>Последни наплати</h2><p>Келнерот што ја евидентирал наплатата</p></div></div><div class="tabledata-wrap"><table class="tabledata"><thead><tr><th>Маса</th><th>Вработен</th><th>Износ</th><th>Време</th><th>Детали</th></tr></thead><tbody>${r.recent.map((x) => `<tr><td>${x.tableLabel}</td><td>${esc(x.name)}</td><td>${money(x.amountMinor)}</td><td>${new Date(x.paidAt + 'Z').toLocaleString('mk-MK')}</td><td>${billDetailsLink(x.billId)}</td></tr>`).join('') || '<tr><td colspan="5">Нема наплати.</td></tr>'}</tbody></table></div></section><section class="panel bill-panel"><div class="panelhead"><div><h2>Сметки</h2><p>Маса, датум, време и времетраење · последни 100 сметки</p></div></div><div class="tabledata-wrap"><table class="tabledata"><thead><tr><th>Сметка</th><th>Маса</th><th>Статус</th><th>Отворена</th><th>Наплатена</th><th>Траење</th><th>Вкупно</th><th>Детали</th></tr></thead><tbody>${billData.bills.map((b) => `<tr><td>#${b.id}</td><td>${esc(b.tableLabel)}</td><td>${b.cancelled ? 'Откажана' : b.paid ? 'Платена' : 'Отворена'}</td><td>${new Date(b.openedAt + 'Z').toLocaleString('mk-MK')}</td><td>${b.paidAt ? new Date(b.paidAt + 'Z').toLocaleString('mk-MK') : '—'}</td><td>${Math.floor(b.durationSeconds / 60)} мин.</td><td>${money(b.totalMinor)}</td><td>${b.paid ? billDetailsLink(b.id) : '—'}</td></tr>`).join('') || '<tr><td colspan="8">Нема сметки.</td></tr>'}</tbody></table></div></section>`;
  } catch (e) {
    if (state.user !== user || state.view !== 'Преглед' || currentBillId()) return;
    if (host.querySelector?.('.stats')) return toast(e.message);
    host.innerHTML = heading('Преглед') +
      `<section class="panel director-loading" role="alert"><p>${esc(e.message)}</p><button class="primary" id="retry-overview">Обиди се повторно</button></section>`;
    $('#retry-overview').onclick = dashboard;
  }
}
