import { ask } from '../core/language.js';
import { api } from '../core/api.js';
import { refresh, render } from '../core/navigation.js';
import {
  $,
  $$,
  billDetailsLink,
  currentBillId,
  esc,
  heading,
  money,
  operationDate,
  operationKey,
  paymentNames,
  periodOptions,
  toast,
  skeleton,
} from '../core/ui.js';
import { state } from '../state.js';
import { openBillPreview } from './bill-preview.js';

export function operationDialog(markup) {
  $('#modalroot').innerHTML =
    `<div class="modal-backdrop" id="operation-backdrop"><section class="operation-dialog" role="dialog" aria-modal="true" aria-labelledby="operation-title">${markup}</section></div>`;
  $('#operation-cancel').onclick = () => {
    $('#modalroot').innerHTML = '';
  };
}

export function openVoidDialog(item, order) {
  if (state.user?.role !== 'manager' || item.voided) return;
  const managerId = state.user.id;
  const amount =
    (item.unitMinor + item.addons.reduce((s, a) => s + a.unitMinor * a.quantity, 0)) *
    item.quantity;
  operationDialog(
    `<h2 id="operation-title">Сторнирај ставка</h2><p><b>${item.quantity} × ${esc(item.name)}</b> · ${money(amount)}</p><p>Келнер: ${esc(item.waiter || order.waiter)}. Ќе се сторнира целиот ред со сите негови додатоци. Записот останува во историјата.</p><form id="void-item-form"><label for="void-item-reason">Причина за сторнирање</label><textarea id="void-item-reason" name="reason" minlength="3" maxlength="300" rows="3" required></textarea><p class="operation-error" id="void-item-error" role="alert"></p><div class="operation-actions"><button type="button" class="secondary" id="operation-cancel">Откажи</button><button class="danger-action" id="void-item-submit">Сторнирај ставка</button></div></form>`,
  );
  let key = operationKey(),
    attemptedReason = null;
  $('#void-item-form').onsubmit = async (event) => {
    event.preventDefault();
    const reason = $('#void-item-reason').value.trim(),
      button = $('#void-item-submit'),
      error = $('#void-item-error');
    if (button.disabled) return;
    if (attemptedReason !== null && attemptedReason !== reason) key = operationKey();
    attemptedReason = reason;
    button.disabled = true;
    $('#operation-cancel').disabled = true;
    error.textContent = '';
    try {
      await api(`/api/order-items/${item.id}/void`, {
        method: 'POST',
        body: JSON.stringify({
          reason,
          requestKey: key,
        }),
      });
      if (state.user?.id !== managerId || state.user.role !== 'manager') return;
      $('#modalroot').innerHTML = '';
      await refresh();
      render();
      toast('Ставката е сторнирана.');
    } catch (e) {
      if (state.user?.id !== managerId || state.user.role !== 'manager') return;
      error.textContent = e.message;
      button.disabled = false;
      $('#operation-cancel').disabled = false;
    }
  };
  $('#void-item-reason').focus();
}

export function openPaymentDialog() {
  if (!['waiter', 'manager'].includes(state.user?.role)) return;
  const personId = state.user.id,
    table = state.tables.find((t) => t.id === state.selectedId);
  if (!table || table.status !== 'occupied') return;
  if (state.user.role === 'waiter') {
    const slot = $('#payment-slot'), trigger = $('#pay');
    if (!slot || !trigger || slot.firstElementChild) return;
    $('#toast')?.classList.remove('show');
    slot.innerHTML = `
      <div class="payment-dismiss"></div>
      <form class="payment-menu" id="payment-method-form">
        <button type="button" data-method="card" aria-pressed="false">Картичка</button>
        <button type="button" data-method="cash" aria-pressed="false">Готово</button>
        <button class="primary" id="payment-method-submit" hidden disabled>Наплати</button>
        <div id="payment-method-error" role="alert"></div>
      </form>`;
    trigger.setAttribute('aria-expanded', 'true');
    const form = $('#payment-method-form'), submit = $('#payment-method-submit');
    const choices = form.querySelectorAll('[data-method]');
    const close = () => {
      if (form.ariaBusy === 'true') return;
      slot.innerHTML = '';
      trigger.setAttribute('aria-expanded', 'false');
      trigger.focus();
    };
    $('.payment-dismiss').onclick = close;
    form.onkeydown = event => {
      if (event.key === 'Escape') close();
    };
    let method;
    choices.forEach(choice => {
      choice.onclick = () => {
        method = choice.dataset.method;
        choices.forEach(b => b.setAttribute('aria-pressed', String(b === choice)));
        submit.hidden = submit.disabled = false;
      };
    });
    form.onsubmit = event => {
      event.preventDefault();
      if (method) return pay(method, [submit, ...choices]);
    };
    choices[0].focus({preventScroll:true});
  } else {
    operationDialog(
      `<h2 id="operation-title">Сметка / наплата · маса ${esc(table.label)}</h2><p>${table.discountMinor ? `Попуст −${money(table.discountMinor)} · ` : ''}Тековна сума: <b>${money(table.totalMinor)}</b></p><section class="payment-preview-option"><button type="button" class="secondary" id="payment-preview">Готовина — преглед</button><p>Ливче со артиклите и цената. Не е фискална сметка, не е наплата и не влегува во наплатениот промет.</p></section><form id="payment-method-form"><h3>Потврди вистинска наплата</h3><label for="payment-method">Начин на наплата</label><select id="payment-method" name="paymentMethod" required><option value="">Избери начин</option><option value="cash">Готово — потврдена наплата</option><option value="card">Картичка — потврдена наплата</option></select><p class="operation-error" id="payment-method-error" role="alert"></p><div class="operation-actions"><button type="button" class="secondary" id="operation-cancel">Откажи</button><button class="primary" id="payment-method-submit">Наплати и ослободи</button></div></form>`,
    );
    $('#payment-preview').onclick = () => openBillPreview(table.id);
    $('#payment-method-form').onsubmit = event => {
      event.preventDefault();
      return pay($('#payment-method').value, [$('#payment-method-submit'), $('#operation-cancel'), $('#payment-preview')]);
    };
    $('#payment-method').focus();
  }

  async function pay(method, controls) {
    if (controls[0].disabled || !['card', 'cash'].includes(method)) return;
    const error = $('#payment-method-error'), form = $('#payment-method-form');
    form.ariaBusy = 'true';
    controls.forEach(b => b.disabled = true);
    error.textContent = '';
    try {
      const d = await api(`/api/tables/${table.id}/pay`, {
        method: 'POST',
        body: JSON.stringify({
          paymentMethod: method,
          expectedMinor: table.totalMinor,
          expectedBillId: table.billId,
        }),
      });
      if (state.user?.id !== personId) return;
      if (form === $('#payment-method-form')) form.closest('#payment-slot, #modalroot').innerHTML = '';
      if (state.user.role === 'waiter' && state.selectedId === table.id) state.selectedId = null;
      toast(`Наплатено: ${money(d.paidMinor)}`);
      await refresh();
      render();
    } catch (e) {
      if (state.user?.id !== personId) return;
      error.textContent = e.message;
      form.ariaBusy = 'false';
      controls.forEach(b => b.disabled = false);
    }
  }
}

export async function voidHistoryPage() {
  if (
    !['manager', 'director'].includes(state.user?.role) ||
    state.view !== 'Сторнирања' ||
    currentBillId()
  )
    return;
  const id = state.user.id,
    request = ++state.voidPageRequest,
    host = $('#content');
  host.innerHTML = `${heading('Сторнирања')}${skeleton('Се вчитува…', 'summary')}`;
  try {
    const data = await api('/api/voids?' + new URLSearchParams(state.voidFilters));
    if (
      state.user?.id !== id ||
      !['manager', 'director'].includes(state.user.role) ||
      state.view !== 'Сторнирања' ||
      request !== state.voidPageRequest ||
      currentBillId()
    )
      return;
    host.innerHTML = `${heading('Сторнирања')}<form class="panel director-filter" id="void-filter-form"><div class="field"><label for="void-period">Период</label><select id="void-period" name="period">${periodOptions(state.voidFilters.period)}</select></div><div class="field"><label for="void-query">Пребарај историја</label><input id="void-query" name="q" value="${esc(state.voidFilters.q)}" maxlength="100" placeholder="Артикл, келнер, причина…"></div><button class="primary">Прикажи</button></form><p class="director-help">${data.records.length} сторнирања · Вкупна сторнирана вредност: <b>${money(data.totalMinor)}</b>. Оваа вредност не е наплатен промет.</p><section class="panel"><div class="tabledata-wrap"><table class="tabledata operations-table"><thead><tr><th>Маса / сметка</th><th>Артикл</th><th>Келнер</th><th>Причина</th><th>Сторнирал</th><th>Време</th><th>Вредност</th></tr></thead><tbody>${data.records.map((r) => `<tr><td>${esc(r.tableLabel)} · #${r.billId}</td><td>${r.quantity} × ${esc(r.name)}<small class="article-code">${r.code}</small></td><td>${esc(r.waiter)}</td><td class="operation-reason">${esc(r.reason)}</td><td>${esc(r.manager)}</td><td>${esc(operationDate(r.at))}</td><td>${money(r.amountMinor)}</td></tr>`).join('') || '<tr><td colspan="7" class="empty">Нема сторнирања за избраниот период.</td></tr>'}</tbody></table></div></section>`;
    $('#void-filter-form').onsubmit = (event) => {
      event.preventDefault();
      const f = new FormData(event.currentTarget);
      state.voidFilters = {
        period: f.get('period'),
        q: String(f.get('q') || '').trim(),
      };
      voidHistoryPage();
    };
  } catch (e) {
    if (state.user?.id !== id || state.view !== 'Сторнирања' || request !== state.voidPageRequest)
      return;
    host.innerHTML = `${heading('Сторнирања')}<section class="panel director-loading" role="alert"><p>${esc(e.message)}</p><button class="primary" id="retry-void-history">Обиди се повторно</button></section>`;
    $('#retry-void-history').onclick = () => voidHistoryPage();
  }
}

export function shiftFilterMarkup(range = state.shiftFilters) {
  return `<form class="panel director-filter" id="shift-filter-form"><div class="field"><label for="shift-from">Почеток · Europe/Skopje</label><input id="shift-from" type="datetime-local" name="fromLocal" value="${esc(range.fromLocal)}" step="1" required></div><div class="field"><label for="shift-to">Крај · Europe/Skopje</label><input id="shift-to" type="datetime-local" name="toLocal" value="${esc(range.toLocal)}" step="1" required></div><button class="primary">Прикажи / освежи</button></form>`;
}

export function shiftReportMarkup(report, saved) {
  const t = report.totals;
  return `<p class="director-help">Период: <b>${esc(operationDate(report.range.fromUtc))}</b> до <b>${esc(operationDate(report.range.toUtc))}</b>. Почетокот е вклучен, крајот е исклучен. Прометот по келнер е според авторот на ставката, со нејзините додатоци.</p><div class="stats operation-stats"><div class="stat"><small>Готово</small><strong>${money(t.cashMinor)}</strong></div><div class="stat"><small>Картичка</small><strong>${money(t.cardMinor)}</strong></div><div class="stat"><small>Незаведен начин</small><strong>${money(t.unknownMinor)}</strong></div><div class="stat"><small>Вкупно наплатено</small><strong>${money(t.totalMinor)}</strong><em>${t.paymentCount} наплати</em></div></div><section class="panel"><div class="panelhead"><div><h2>Промет и сторнирања по келнер</h2></div></div><div class="tabledata-wrap"><table class="tabledata operations-table"><thead><tr><th>Келнер</th><th>Готово</th><th>Картичка</th><th>Незаведен начин</th><th>Наплатен промет</th><th>Артикли</th><th>Сторнирана вредност</th><th>Сторнирани артикли</th></tr></thead><tbody>${report.byWaiter.map((r) => `<tr><td><b>${esc(r.name)}</b><small class="article-code">${esc(r.code || '')}</small></td><td>${money(r.cashMinor)}</td><td>${money(r.cardMinor)}</td><td>${money(r.unknownMinor)}</td><td><b>${money(r.totalMinor)}</b></td><td>${r.quantity}</td><td>${money(r.voidMinor)}</td><td>${r.voidQuantity}</td></tr>`).join('') || '<tr><td colspan="8" class="empty">Нема наплати или сторнирања за овој период.</td></tr>'}</tbody></table></div></section><section class="panel operation-section"><div class="panelhead"><div><h2>Наплати</h2></div></div><div class="tabledata-wrap"><table class="tabledata operations-table"><thead><tr><th>Сметка / маса</th><th>Наплатил</th><th>Начин</th><th>Време</th><th>Износ</th></tr></thead><tbody>${report.payments.map((p) => `<tr><td>${billDetailsLink(p.billId)}<small>#${p.billId} · ${esc(p.tableLabel)}</small></td><td>${esc(p.receivedBy)}</td><td>${paymentNames[p.method]}</td><td>${esc(operationDate(p.at))}</td><td>${money(p.amountMinor)}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">Нема наплати.</td></tr>'}</tbody></table></div></section><section class="panel operation-section"><div class="panelhead"><div><h2>Сторнирања во периодот</h2><p>${t.voidCount} ставки · ${money(t.voidMinor)}</p></div></div><div class="tabledata-wrap"><table class="tabledata operations-table"><thead><tr><th>Маса / артикл</th><th>Келнер</th><th>Причина</th><th>Сторнирал</th><th>Време</th><th>Вредност</th></tr></thead><tbody>${report.voids.map((v) => `<tr><td>${esc(v.tableLabel)} · ${v.quantity} × ${esc(v.name)}</td><td>${esc(v.waiter)}</td><td class="operation-reason">${esc(v.reason)}</td><td>${esc(v.manager)}</td><td>${esc(operationDate(v.at))}</td><td>${money(v.amountMinor)}</td></tr>`).join('') || '<tr><td colspan="6" class="empty">Нема сторнирања.</td></tr>'}</tbody></table></div></section><section class="panel operation-section"><div class="panelhead"><div><h2>Отворени маси ${saved ? 'при затворањето' : 'сега'}</h2></div></div><div class="tabledata-wrap"><table class="tabledata"><thead><tr><th>Маса</th><th>Келнери</th><th>Ненаплатено</th></tr></thead><tbody>${report.openTables.map((o) => `<tr><td>${esc(o.label)}</td><td>${o.waiters.map(esc).join(', ')}</td><td>${money(o.totalMinor)}</td></tr>`).join('') || '<tr><td colspan="3" class="empty">Нема отворени маси.</td></tr>'}</tbody></table></div></section>`;
}

export async function shiftPage(savedId = state.shiftSavedId) {
  if (state.user?.role !== 'manager' || state.view !== 'Затворање смена' || currentBillId()) return;
  state.shiftSavedId = savedId;
  const id = state.user.id,
    request = ++state.shiftPageRequest,
    host = $('#content');
  host.innerHTML = `${heading('Затворање смена')}${skeleton('Се вчитува…', 'summary')}`;
  const current = () =>
    state.user?.id === id &&
    state.user.role === 'manager' &&
    state.view === 'Затворање смена' &&
    !currentBillId() &&
    request === state.shiftPageRequest;
  try {
    const [data, history] = await Promise.all([
      api(
        savedId
          ? '/api/shifts/' + savedId
          : '/api/shifts/preview?' + new URLSearchParams(state.shiftFilters),
      ),
      api('/api/shifts'),
    ]);
    if (!current()) return;
    const report = data.report;
    if (!savedId)
      state.shiftFilters = {
        fromLocal: report.range.fromLocal,
        toLocal: report.range.toLocal,
      };
    host.innerHTML = `${heading(savedId ? 'Затворена смена #' + savedId : 'Затворање смена')}${savedId ? `<section class="panel director-loading"><b>Зачувана смена #${savedId}</b> · ${esc(data.closedBy)} · ${esc(operationDate(data.closedAt))}<p>Овој извештај е зачуван и не се пресметува повторно.</p><button class="primary" id="new-shift-preview">Нов преглед</button></section>` : shiftFilterMarkup(report.range)}<p class="operation-error" id="shift-error" role="alert"></p>${shiftReportMarkup(report, Boolean(savedId))}${!savedId ? `<section class="panel shift-close-panel"><p>${report.overlaps.length ? 'Периодот се преклопува со затворена смена: ' + report.overlaps.map((s) => '#' + s.id).join(', ') + '. Избери друг период или отвори зачуван извештај.' : !report.payments.length && !report.voids.length ? 'Нема наплати или сторнирања за затворање.' : 'Провери ги податоците пред потврда. Отворените маси ќе останат отворени.'}</p><button class="primary" id="close-shift" ${report.overlaps.length || (!report.payments.length && !report.voids.length) ? 'disabled' : ''}>Затвори смена</button></section>` : ''}<section class="panel operation-section"><div class="panelhead"><div><h2>Зачувани смени</h2></div></div><div class="tabledata-wrap"><table class="tabledata operations-table"><thead><tr><th>Смена</th><th>Почеток</th><th>Крај</th><th>Затворил</th><th></th></tr></thead><tbody>${history.shifts.map((s) => `<tr><td>#${s.id}</td><td>${esc(operationDate(s.fromUtc))}</td><td>${esc(operationDate(s.toUtc))}</td><td>${esc(s.closedBy)}</td><td><button type="button" class="bill-details-button" data-open-shift="${s.id}">Отвори извештај</button></td></tr>`).join('') || '<tr><td colspan="5" class="empty">Нема затворени смени.</td></tr>'}</tbody></table></div></section>`;
    if (savedId)
      $('#new-shift-preview').onclick = () => {
        state.shiftFilters = {
          fromLocal: '',
          toLocal: '',
        };
        shiftPage(null);
      };
    else {
      bindShiftFilter();
      const button = $('#close-shift');
      let key = operationKey();
      button.onclick = async () => {
        if (button.disabled) return;
        if (
          !ask(
            `Затвори смена за избраниот период? Наплатено: ${money(report.totals.totalMinor)}. Отворени маси што остануваат: ${report.openTables.length}.`,
          )
        )
          return;
        button.disabled = true;
        $('#shift-error').textContent = '';
        try {
          const saved = await api('/api/shifts', {
            method: 'POST',
            body: JSON.stringify({
              ...state.shiftFilters,
              requestKey: key,
              previewToken: report.previewToken,
            }),
          });
          if (current()) await shiftPage(saved.id);
        } catch (e) {
          if (current()) {
            $('#shift-error').textContent = e.message;
            button.disabled = false;
          }
        }
      };
    }
    $$('[data-open-shift]').forEach(
      (button) => (button.onclick = () => shiftPage(Number(button.dataset.openShift))),
    );
  } catch (e) {
    if (!current()) return;
    host.innerHTML = `${heading('Затворање смена')}${shiftFilterMarkup()}<section class="panel director-loading" role="alert">${esc(e.message)}</section>`;
    bindShiftFilter();
  }
}

export function bindShiftFilter() {
  const form = $('#shift-filter-form');
  form.onsubmit = (event) => {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    state.shiftFilters = {
      fromLocal: f.get('fromLocal'),
      toLocal: f.get('toLocal'),
    };
    shiftPage(null);
  };
  form.oninput = () => {
    const button = $('#close-shift');
    if (button) button.disabled = true;
    const error = $('#shift-error');
    if (error) error.textContent = 'Периодот е сменет. Притисни „Прикажи / освежи“ пред затворање.';
  };
}
