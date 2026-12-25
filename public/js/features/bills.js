import { api } from '../core/api.js';
import { $, billDate, currentBillId, esc, money, paymentNames, skeleton } from '../core/ui.js';
import { state } from '../state.js';

export async function billDetailsPage(id) {
  const host = $('#content'),
    userId = state.user.id;
  const back = '<a href="/" class="bill-back" data-app-link>← Назад кон прегледот</a>';
  $('#crumb').textContent = 'Детали за сметка';
  $('#nav')
    .querySelectorAll('[data-view]')
    .forEach((button) => button.classList.remove('active'));
  if (!['manager', 'director'].includes(state.user.role)) {
    host.innerHTML = `${back}<section class="panel bill-detail-state" role="alert"><h1>Немаш пристап до сметките</h1><p>Овој преглед е достапен за менаџерот и директорот.</p></section>`;
    return;
  }
  host.innerHTML = `${back}${skeleton('Се вчитува сметката…', 'compact')}`;
  try {
    const { bill } = await api(`/api/bills/${id}`);
    if (state.user?.id !== userId || currentBillId() !== id) return;
    host.innerHTML = `${back}<div class="bill-detail-heading"><div><small>НАПЛАТЕНА СМЕТКА #${bill.id}</small><h1>Маса ${esc(bill.tableLabel)}</h1><p>Артикли и цени од зачуваната сметка.</p></div><span class="badge">Платена</span></div>
   <section class="bill-detail-summary" aria-label="Информации за сметката"><div><small>Отворена</small><b>${billDate(bill.openedAt)}</b></div><div><small>Наплатена</small><b>${billDate(bill.paidAt)}</b></div><div><small>Траење</small><b>${Math.floor(bill.durationSeconds / 60)} мин.</b></div><div><small>Наплатил</small><b>${esc(bill.receivedBy || '—')}</b><small>${esc(paymentNames[bill.paymentMethod] || paymentNames.unknown)}</small></div></section>
   ${!bill.historyComplete ? '<p class="bill-history-notice" role="status">За оваа историска сметка недостигаат дел или сите зачувани ставки. Наплатениот износ е прикажан од евиденцијата за сметката.</p>' : ''}
   <section class="panel"><div class="panelhead"><div><h2>Нарачано на масата</h2><p>Количините на додатоците се по едно парче од главниот артикл.</p></div></div><div class="tabledata-wrap"><table class="tabledata bill-detail-table"><thead><tr><th scope="col">#</th><th scope="col">Артикл</th><th scope="col">Ед. цена</th><th scope="col">Кол.</th><th scope="col">Додатоци</th><th scope="col">Забелешка</th><th scope="col">Келнер</th><th scope="col">Вкупно</th></tr></thead><tbody>
   ${bill.items.length ? bill.items.map((item, index) => `<tr><td>${index + 1}</td><td><b>${esc(item.name)}</b><small class="article-code">${item.code}</small>${item.voided ? `<small class="voided-label">Сторнирано · ${esc(item.voidReason)}</small>` : ''}</td><td class="bill-money">${money(item.unitMinor)}</td><td>${item.quantity}</td><td>${item.addons.length ? item.addons.map((add) => `<div class="bill-detail-addon">${add.quantity} × ${esc(add.name)}<small>${money(add.unitMinor)} / ед.</small></div>`).join('') : '—'}</td><td class="bill-detail-note">${esc(item.note || '—')}</td><td>${esc(item.waiter)}</td><td class="bill-money"><b>${money(item.totalMinor)}</b></td></tr>`).join('') : '<tr><td colspan="8" class="empty">Нема зачувани ставки за оваа сметка.</td></tr>'}
   </tbody><tfoot>${bill.discountMinor ? `<tr><td colspan="7">Попуст · ${esc(bill.reason)}</td><td>−${money(bill.discountMinor)}</td></tr>` : ''}<tr><td colspan="7">Вкупно наплатено</td><td class="bill-money">${money(bill.totalMinor)}</td></tr></tfoot></table></div></section>`;
  } catch (error) {
    if (state.user?.id !== userId || currentBillId() !== id) return;
    host.innerHTML = `${back}<section class="panel bill-detail-state" role="alert"><h1>Сметката не може да се отвори</h1><p>${esc(error.message)}</p><button class="primary" id="retry-bill-details">Обиди се повторно</button></section>`;
    $('#retry-bill-details').onclick = () => billDetailsPage(id);
  }
}
