import { layout, surface, tableButton, fit } from './floor-map.js';
import { openFloor } from './floor-editor.js';
import { api } from '../core/api.js';
import { refresh, render } from '../core/navigation.js';
import { $, esc, heading, money, productThumb, toast, skeleton } from '../core/ui.js';
import { openPaymentDialog, openVoidDialog } from './operations.js';
import { openEditor } from './orders.js';
import { state } from '../state.js';

function waiterTable(table) {
  $('#content').innerHTML = `
    <section class="panel waiter-table">
      <header>
        <button type="button" class="secondary" id="back-floor">← Маси</button>
        <h1>Маса ${esc(table.label)}</h1>
        <span>${esc(table.roomName || '')}</span>
      </header>
      <div id="orders" aria-live="polite"></div>
      <footer>
        <div class="table-sum">
          <span>За наплата</span>
          ${table.discountMinor ? `<small>Попуст −${money(table.discountMinor)}</small>` : ''}
          <strong>${money(table.totalMinor)}</strong>
        </div>
        <div class="table-buttons">
          <button type="button" class="pay" id="pay" disabled>Сметка</button>
          <button type="button" class="primary" id="neworder">Нова нарачка</button>
        </div>
      </footer>
    </section>`;
  $('#back-floor').onclick = () => {
    state.selectedId = null;
    render();
  };
  $('#neworder').onclick = openEditor;
  $('#pay').onclick = openPaymentDialog;
}

function itemTable(orders) {
  const rows = orders.flatMap(order => order.items.map(item => {
    const extras = item.addons.reduce((sum, a) => sum + a.unitMinor * a.quantity, 0);
    const total = item.voided ? 0 : (item.unitMinor + extras) * item.quantity;
    return `<tr class="${item.voided ? 'voided-line' : ''}">
      <td>
        <b>${esc(item.name)}</b>
        <small class="item-waiter">${esc(item.waiter || order.waiter)} · #${order.id}</small>
        ${item.addons.map(a => `<small>+ ${a.quantity} × ${esc(a.name)} · ${money(a.unitMinor)}</small>`).join('')}
        ${item.note ? `<small translate="no">${esc(item.note)}</small>` : ''}
        ${item.voided ? '<small>Сторнирано</small>' : ''}
      </td>
      <td>${item.quantity}</td>
      <td>${money(item.unitMinor)}</td>
      <td><b>${money(total)}</b></td>
    </tr>`;
  }));
  return `<table aria-label="Ставки на масата">
    <thead><tr><th>Артикл</th><th>Кол.</th><th>Цена</th><th>Вкупно</th></tr></thead>
    <tbody>${rows.join('')}</tbody>
  </table>`;
}

export function floor() {
  if (state.user.role === 'waiter' && state.selectedId) {
    const table = state.tables.find(t => t.id === state.selectedId);
    if (table) return waiterTable(table);
  }
  const rooms = state.plan?.rooms.map(r=>[r.id,r.name]) || [[1,'Сала']];
  const current = rooms.some(([id])=>id===state.room)?state.room:rooms[0]?.[0];
  const all=layout(state.tables.filter(t=>(t.room??rooms[0]?.[0])===current));
  const marks=(state.plan?.marks||[]).filter(m=>m.room===current);
  const visibleTables=all.filter(t=>state.tableScope==='all'||t.isMine);
  const selected = visibleTables.find((t) => t.id === state.selectedId);
  $('#content').innerHTML =
    `${heading('Маси и нарачки', 'Избери маса за да отвори или продолжи нарачка.')}<div class="panel floor-panel"><div class="table-scope" role="group" aria-label="Приказ на маси"><button type="button" data-table-scope="mine" aria-pressed="${state.tableScope === 'mine'}">Мои маси <span>${state.tables.filter((t) => t.isMine).length}</span></button><button type="button" data-table-scope="all" aria-pressed="${state.tableScope === 'all'}">Сите маси <span>${state.tables.length}</span></button></div><div class="panelhead"><div><h2>Распоред на маси</h2><p>${visibleTables.filter((t) => t.status === 'free').length} слободни · ${visibleTables.filter((t) => t.status === 'occupied').length} зафатени</p></div>${state.user.role==='director'?'<button class="primary edit-floor" id="edit-floor">✎ Уреди распоред</button>':'<span class="badge">Се освежува во живо</span>'}</div>${rooms.length>1?'<div class="work-tabs room-tabs">'+rooms.map(([id,name])=>`<button data-zone="${id}" aria-pressed="${id===current}">${esc(name)}</button>`).join('')+'</div>':''}${!visibleTables.length?'<div class="empty my-tables-empty">Нема маси за овој избор.</div>':''}${surface(all,marks,visibleTables.map(t=>tableButton(t,state.selectedId,money)).join(''))}</div>${selected ? `<section class="panel selected-panel"><div class="panelhead"><div><h2>Маса ${selected.label}</h2>${selected.assigned?'<p>Реон · '+esc(selected.assigned)+'</p>':''}${selected.discountMinor?'<p>Попуст −'+money(selected.discountMinor)+' · За наплата '+money(selected.totalMinor)+'</p>':''}<p>${selected.status === 'free' ? 'Слободна · подготвена за нова нарачка' : 'Активни нарачки на масата'}</p></div><div class="actions">${state.user.role === 'waiter' ? `<button class="primary" id="neworder">${selected.status === 'free' ? 'Нова нарачка' : 'Додади нарачка'}</button>` : ''}${selected.status === 'occupied' && state.user.role !== 'director' ? '<button class="pay" id="pay">Наплати и ослободи маса</button>' : ''}</div></div><div id="orders" class="orders"></div></section>` : ''}`;
  $('#content').querySelectorAll('[data-zone]').forEach(b=>b.onclick=()=>{
    state.room=+b.dataset.zone;
    state.selectedId=null;
    render();
  });
  $('#content')
    .querySelectorAll('[data-table-scope]')
    .forEach(
      (b) =>
        (b.onclick = () => {
          state.tableScope = b.dataset.tableScope;
          try {
            localStorage.setItem('taverna-table-scope:' + state.user.id, state.tableScope);
          } catch {}
          if (
            !state.tables.some(
              (t) => t.id === state.selectedId && (state.tableScope === 'all' || t.isMine),
            )
          )
            state.selectedId = null;
          render();
        }),
    );
  $('#content')
    .querySelectorAll('[data-table]')
    .forEach(
      (b) =>
        (b.onclick = async () => {
          const tableId = +b.dataset.table;
          state.selectedId = tableId;
          state.draft = [];
          render();
          try {
            await api(`/api/tables/${tableId}/select`, {
              method: 'POST',
              body: '{}',
            });
          } catch (e) {
            toast(e.message);
          }
        }),
    );
  $('#edit-floor')?.addEventListener('click',openFloor);
  fit($('#content').querySelector?.('.floor-window'));
  $('#neworder')?.addEventListener('click', () => openEditor());
  $('#pay')?.addEventListener('click', () => openPaymentDialog());
}

export async function loadTableOrders() {
  const tableId = state.selectedId;
  const host = $('#orders');
  if (!host) return;
  if (!host.innerHTML) host.innerHTML = skeleton('Се вчитуваат нарачките…', 'compact');
  const current = () => host === $('#orders') && state.selectedId === tableId;
  try {
    const d = await api(`/api/tables/${tableId}`);
    if (!current()) return;
    const orders = d.table.orders;
    if (state.user.role === 'waiter') {
      host.innerHTML = itemTable(orders);
      $('#pay').disabled = !orders.length ||
        !state.tables.some(t => t.id === tableId && t.status === 'occupied');
      return;
    }
    if (!orders.length) {
      host.innerHTML = '<p class="empty">Нема активни нарачки.</p>';
      return;
    }
    host.innerHTML = orders
      .map(
        (o) =>
          `<article class="saved-order"><header>Нарачка #${o.id}${o.createdAt ? ' · ' + new Date(o.createdAt + 'Z').toLocaleString('mk-MK') : ''}</header>${o.items.map((i) => `<div class="saved-line ${i.voided ? 'voided-line' : ''}">${productThumb(i)}<span>${i.quantity} × <span class="article-code">${i.code}</span> ${esc(i.name)}${i.note ? ' · <span translate="no">' + esc(i.note) + '</span>' : ''}<small class="item-waiter">Додал: ${esc(i.waiter || o.waiter)}</small>${i.addons.map((a) => `<small>+ ${a.quantity} × ${esc(a.name)}</small>`).join('')}${i.voided ? `<small class="voided-label">Сторнирано · ${esc(i.voidReason)} · ${esc(i.voidedBy)}</small>` : ''}</span><div class="saved-line-actions"><b>${money(i.voided ? 0 : (i.unitMinor + i.addons.reduce((s, a) => s + a.unitMinor * a.quantity, 0)) * i.quantity)}</b>${state.user.role === 'manager' && !i.voided ? `<button type="button" class="void-line-button" data-void-item="${i.id}">Сторнирај</button>` : ''}</div></div>`).join('')}<footer>Вкупно <b>${money(o.totalMinor)}</b></footer></article>`,
      )
      .join('');
    host.querySelectorAll('[data-void-item]').forEach(
      (button) =>
        (button.onclick = () => {
          const order = orders.find((o) =>
            o.items.some((i) => i.id === Number(button.dataset.voidItem)),
          );
          const item = order?.items.find((i) => i.id === Number(button.dataset.voidItem));
          if (item) openVoidDialog(item, order);
        }),
    );
  } catch (e) {
    if (!current()) return;
    host.innerHTML = `<div class="empty" role="alert">${esc(e.message)}</div>`;
  }
}
