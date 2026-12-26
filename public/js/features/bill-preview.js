import { api } from '../core/api.js';
import { $, esc, money, skeleton } from '../core/ui.js';
import { state } from '../state.js';

let previewRequest = 0;

export function billPreviewMarkup(preview) {
  return `<article id="bill-preview-paper" class="bill-preview-paper">
    <header><b>${esc(state.brand?.name || 'Таверна')}</b><h3>ПРЕГЛЕД НА СМЕТКА</h3><p>Маса ${esc(preview.tableLabel)} · Сметка #${esc(preview.billId)}</p></header>
    <p class="preview-notice">НЕ Е ФИСКАЛНА СМЕТКА<br>Нема евидентирана наплата</p>
    <table class="bill-preview-items"><thead><tr><th>Артикл</th><th>Кол.</th><th>Цена</th><th>Износ</th></tr></thead>
    ${preview.items
      .map(
        (
          item,
        ) => `<tbody><tr><td>${esc(item.name)}</td><td>${item.quantity}</td><td>${money(item.unitMinor)}</td><td>${money(item.totalMinor)}</td></tr>
      ${item.addons.map((addon) => `<tr class="preview-detail"><td colspan="4">+ ${esc(addon.name)} · ${addon.quantity} × ${money(addon.unitMinor)} по артикл</td></tr>`).join('')}
      ${item.note ? `<tr class="preview-detail"><td colspan="4" translate="no">${esc(item.note)}</td></tr>` : ''}</tbody>`,
      )
      .join('')}
    </table>${preview.discountMinor ? `<p>Попуст −${money(preview.discountMinor)}</p>` : ''}<p class="bill-preview-total"><span>Вкупно</span><strong>${money(preview.totalMinor)}</strong></p>
    <footer>Информативен преглед на тековните нарачки.<br>Масата останува отворена.</footer>
  </article>`;
}

export async function openBillPreview(tableId = state.selectedId) {
  if (!state.user || !['waiter', 'manager', 'director'].includes(state.user.role)) return;
  const personId = state.user.id,
    request = ++previewRequest;
  $('#modalroot').innerHTML =
    `<div class="modal-backdrop bill-preview-backdrop"><section id="bill-preview-dialog" class="operation-dialog bill-preview-dialog" role="dialog" aria-modal="true" aria-labelledby="bill-preview-title">
    <h2 id="bill-preview-title">Готовина — преглед</h2>
    <p class="preview-screen-help">Ова е ливче за преглед. Печатењето не е наплата и не ја ослободува масата.</p>
    <p id="bill-preview-error" class="operation-error" role="alert"></p>
    <div id="bill-preview-content" aria-live="polite"></div>
    <div class="operation-actions preview-actions"><button type="button" class="secondary" id="bill-preview-close">Затвори</button><button type="button" class="secondary" id="bill-preview-refresh">Освежи</button><button type="button" class="primary" id="bill-preview-print" disabled>Печати ливче</button></div>
  </section></div>`;
  const dialog = $('#bill-preview-dialog');
  const current = () =>
    state.user?.id === personId &&
    request === previewRequest &&
    $('#bill-preview-dialog') === dialog;
  let loadRequest = 0;
  const load = async () => {
    const loading = ++loadRequest;
    $('#bill-preview-print').disabled = true;
    $('#bill-preview-refresh').disabled = true;
    $('#bill-preview-error').textContent = '';
    $('#bill-preview-content').innerHTML =
      skeleton('Се вчитува сметката…', 'compact');
    try {
      const { preview } = await api(`/api/tables/${tableId}/preview`);
      if (!current() || loading !== loadRequest) return;
      $('#bill-preview-content').innerHTML = billPreviewMarkup(preview);
      $('#bill-preview-print').disabled = false;
    } catch (error) {
      if (!current() || loading !== loadRequest) return;
      $('#bill-preview-content').innerHTML = '';
      $('#bill-preview-error').textContent = error.message;
    } finally {
      if (current() && loading === loadRequest) $('#bill-preview-refresh').disabled = false;
    }
  };
  $('#bill-preview-close').onclick = () => {
    if (!current()) return;
    ++previewRequest;
    $('#modalroot').innerHTML = '';
  };
  $('#bill-preview-refresh').onclick = load;
  $('#bill-preview-print').onclick = () => {
    if (!current() || $('#bill-preview-print').disabled) return;
    try {
      window.print();
    } catch {
      $('#bill-preview-error').textContent =
        'Не успеа отворањето на печатењето. Обиди се повторно.';
    }
  };
  await load();
}
