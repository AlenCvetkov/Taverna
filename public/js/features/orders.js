import { ask, translate } from '../core/language.js';
import { api, loadProducts } from '../core/api.js';
import { captureProduct, showTotal } from '../core/motion.js';
import { refresh, reloadTableOrders, render } from '../core/navigation.js';
import { $, $$, esc, money, productThumb, toast, skeleton } from '../core/ui.js';
import { state } from '../state.js';
import { matchesProduct } from '../../../shared/product-utils.mjs';

export async function openEditor() {
  state.draft = [];
  state.addonTarget = null;
  state.activeResult = 0;
  state.query = '';
  state.qty = 1;
  // Some phone browsers only expose randomUUID over HTTPS.
  state.idempotencyKey = crypto.randomUUID?.() ??
    Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
  const tableId = state.selectedId;
  const modal = $('#modalroot');
  modal.innerHTML = `<div class="modal-backdrop editor-loading">
    <section class="order-editor" role="dialog" aria-label="Нова нарачка">
      <header><h2>Нова нарачка</h2><button class="close" id="stop-loading" aria-label="Затвори">×</button></header>
      ${skeleton('Се вчитуваат артиклите…')}
    </section>
  </div>`;
  const cancel = $('#stop-loading');
  cancel.onclick = () => { modal.innerHTML = ''; };
  try {
    await loadProducts();
  } catch (error) {
    if ($('#stop-loading') === cancel) {
      modal.innerHTML = '';
      toast(error.message);
    }
    return;
  }
  if ($('#stop-loading') !== cancel) return;
  const t = state.tables.find((x) => x.id === tableId);
  if (!t || tableId !== state.selectedId) {
    modal.innerHTML = '';
    return;
  }
  $('#modalroot').innerHTML =
    `<div class="modal-backdrop" id="backdrop"><section class="order-editor"><header><div><small>НОВА НАРАЧКА</small><h2>Маса ${t.label}</h2><p>Келнер: ${esc(state.user.name)}</p></div><div class="language-switch" translate="no" role="group" aria-label="English / Македонски"></div><button class="close" id="closeeditor">×</button></header><div class="search-area"><input id="search" placeholder="Пребарај по име или шифра…" autocomplete="off"><div class="qty-control"><button id="qtyminus" aria-label="Намали">−</button><output id="addqty" aria-label="Количина">1</output><button id="qtyplus" aria-label="Зголеми">+</button></div></div><div id="results" class="results"></div><div class="draft-lines" id="draftlines"></div><footer class="editor-footer"><b>Вкупно <span id="drafttotal">0 ден</span></b><div><button class="secondary" id="cancelorder">Откажи</button><button class="primary" id="saveorder">Внеси</button></div></footer></section></div>`;
  $('#closeeditor').onclick = closeEditor;
  $('#backdrop').onclick = (e) => {
    if (e.target.id === 'backdrop') closeEditor();
  };
  $('#cancelorder').onclick = closeEditor;
  // Keep an already open keyboard in place without opening it for tap-only orders.
  const keepSearch = (event) => {
    if (document.activeElement === $('#search') &&
        event.target.closest('[data-add], .qty-control, .line-tools'))
      event.preventDefault();
  };
  $('#backdrop').onpointerdown = keepSearch;
  $('#backdrop').onmousedown = keepSearch;
  $('#results').onclick = (event) => {
    if (!event.target.closest('[data-result]')) $('#search').blur();
  };
  $('#search').oninput = () => {
    state.query = $('#search').value;
    state.activeResult = 0;
    renderResults();
  };
  $('#search').onkeydown = (e) => {
    const list = state.searchResults;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      state.activeResult = Math.min(state.activeResult + 1, Math.max(0, list.length - 1));
      renderResults();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      state.activeResult = Math.max(0, state.activeResult - 1);
      renderResults();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (state.searchResults.length) addProduct(state.searchResults[state.activeResult]);
    }
  };
  $('#qtyminus').onclick = () => setQty(state.qty - 1);
  $('#qtyplus').onclick = () => setQty(state.qty + 1);
  $('#saveorder').onclick = saveOrder;
  renderResults();
  renderDraft();
  $('#search').focus();
}

export function setQty(n) {
  state.qty = Math.max(1, Number.isInteger(n) ? n : 1);
  $('#addqty').textContent = String(state.qty);
}

function orderable(p) {
  return p && p.active !== false && p.available !== false;
}

export function renderResults() {
  const host = $('#results');
  if (!host) return;
  const q = state.query.trim();
  const found = state.products.filter((p) => !q || matchesProduct(p, q) || matchesProduct({ ...p, name: translate(p.name, 'en') }, q));
  state.searchResults = found.filter(orderable);
  const rows = [...state.searchResults, ...found.filter(p => !orderable(p))];
  state.activeResult = Math.max(0, Math.min(state.activeResult, state.searchResults.length - 1));
  host.innerHTML = found.length
    ? rows
        .map(
          (p, i) =>
            !orderable(p)
              ? `<div class="result unavailable-product" role="option" aria-disabled="true">${productThumb(p)}<span class="result-copy"><b>${esc(p.name)}</b><small class="article-code">${p.code}</small></span><strong>${money(p.priceMinor)}</strong><button class="tiny-add" disabled>Недостапно</button></div>`
              : `<div class="result ${i === state.activeResult ? 'active' : ''}" data-result="${i}" role="option" tabindex="0">${productThumb(p)}<span class="result-copy"><b>${esc(p.name)}</b><small class="article-code">${p.code}</small></span><strong>${money(p.priceMinor)}</strong><button class="tiny-add" data-add="${i}">Додади</button></div>`,
        )
        .join('')
    : '<div class="empty">Нема резултати. Провери ја шифрата или името.</div>';
  // A new query must not inherit the scroll position of the previous list.
  if (state.activeResult === 0) host.scrollTop = 0;
  else {
    const row = host.children?.[state.activeResult];
    if (row) {
      const offset = row.getBoundingClientRect().top - host.getBoundingClientRect().top;
      if (offset < 0) host.scrollTop += offset;
      else if (offset + row.offsetHeight > host.clientHeight)
        host.scrollTop += offset + row.offsetHeight - host.clientHeight;
    }
  }
  host.querySelectorAll('[data-result]').forEach(
    (b) =>
      (b.onclick = (e) => {
        if (e.target.closest('[data-add]')) return;
        state.activeResult = +b.dataset.result;
        renderResults();
        $('#search').focus();
      }),
  );
  host.querySelectorAll('[data-add]').forEach(
    (b) =>
      (b.onclick = (e) => {
        e.stopPropagation();
        const source = b.closest('.result').querySelector('.product-thumb');
        addProduct(state.searchResults[+b.dataset.add], source, { keepResults: true });
      }),
  );
}

export function addProduct(p, source = $('.result.active .product-thumb'), { keepResults = false } = {}) {
  if (!orderable(p)) return;
  const fly = captureProduct(source);
  const line = {
    productId: p.id,
    code: p.code,
    name: p.name,
    unitMinor: p.priceMinor,
    imageUrl: p.imageUrl,
    quantity: state.qty,
    note: '',
    addons: [],
  };
  const wasAddon = state.addonTarget !== null;
  let row = state.addonTarget;
  if (wasAddon) {
    state.draft[state.addonTarget].addons.push({
      ...line,
      quantity: state.qty,
    });
    state.addonTarget = null;
  } else {
    const existing = matchingPlainLine(line);
    if (existing >= 0) {
      row = existing;
      state.draft[row].quantity += line.quantity;
    } else {
      row = state.draft.push(line) - 1;
    }
  }
  if (!keepResults || wasAddon) {
    state.query = '';
    state.activeResult = 0;
    $('#search').value = '';
  }
  setQty(1);
  renderDraft();
  const editor = $('#search');
  const land = () => {
    if (editor !== $('#search')) return;
    const item = $('#draftlines').querySelectorAll('.draft-line')[row];
    const target = item?.querySelector(wasAddon ? '.addon-line:last-child' : '.draft-product');
    target?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    fly?.(target);
  };
  if (wasAddon) {
    $('#search').placeholder = 'Пребарај по име или шифра…';
    loadProducts().then(() => {
      if (editor !== $('#search')) return;
      renderResults();
      land();
    }).catch((error) => toast(error.message));
  } else {
    if (!keepResults) renderResults();
    land();
  }
}

function lineTotal(line) {
  return line.quantity * (line.unitMinor +
    line.addons.reduce((sum, a) => sum + a.unitMinor * a.quantity, 0));
}

export function draftTotal() {
  return state.draft.reduce((sum, line) => sum + lineTotal(line), 0);
}

export function setItemNote(line, value) {
  const note = value.trim();
  const index = state.draft.indexOf(line);
  if (index < 0 || note === line.note) return;
  if (note && line.quantity > 1) {
    line.quantity--;
    state.draft.splice(index + 1, 0, {
      ...line, quantity: 1, note, addons: line.addons.map(a => ({ ...a })),
    });
    if (state.addonTarget > index) state.addonTarget++;
  } else {
    line.note = note;
    if (!note) mergePlainLine(index);
  }
  renderDraft();
}

function matchingPlainLine(line) {
  return state.draft.findIndex(l => l !== line && !l.note && !l.addons.length &&
    l.productId === line.productId && l.unitMinor === line.unitMinor && l.quantity + line.quantity <= 999);
}

function mergePlainLine(index) {
  const line = state.draft[index];
  if (line.note || line.addons.length) return;
  const other = state.draft[matchingPlainLine(line)];
  if (!other) return;
  other.quantity += line.quantity;
  const target = state.draft[state.addonTarget];
  state.draft.splice(index, 1);
  if (target) state.addonTarget = state.draft.indexOf(target === line ? other : target);
}

function editNote(line) {
  const dialog = document.createElement('dialog');
  dialog.className = 'item-note';
  dialog.innerHTML = `<form method="dialog">
    <label for="item-note-input">Забелешка за 1 × ${esc(line.name)}</label>
    <input id="item-note-input" class="note-input" maxlength="160" autofocus
      placeholder="На пр. без кромид" value="${esc(line.note)}">
    <div><button type="button" class="secondary">Откажи</button>
      <button type="submit" class="primary">Зачувај</button></div>
  </form>`;
  $('#modalroot').append(dialog);
  dialog.querySelector('.secondary').onclick = () => dialog.close();
  dialog.onclose = () => dialog.remove();
  dialog.querySelector('form').onsubmit = event => {
    event.preventDefault();
    const value = dialog.querySelector('input').value;
    dialog.close();
    setItemNote(line, value);
  };
  dialog.showModal();
}

function draftRow(l, i) {
  return `<article class="draft-line">
    <div class="draft-product">${productThumb(l)}
      <div><b>${esc(l.name)}</b><small>${money(l.unitMinor)} · <span class="article-code">${l.code}</span></small></div>
    </div>
    <div class="line-tools">
      <button data-lminus="${i}" aria-label="Намали">−</button>
      <output data-lqty="${i}" aria-label="Количина">${l.quantity}</output>
      <button data-lplus="${i}" aria-label="Зголеми">+</button>
    </div>
    <strong>${money(lineTotal(l))}</strong>
    <div class="line-options">
      <button class="text-action" data-addon="${i}">+ Додаток</button>
      <button class="text-action" data-note="${i}">Забелешка</button>
      <button class="delete-line" data-delete="${i}">Избриши</button>
    </div>
    ${l.note ? `<small class="line-note" translate="no">${esc(l.note)}</small>` : ''}
    ${l.addons.map((a,j) => `<div class="addon-line">+ ${a.quantity} × ${esc(a.name)} · ${money(a.unitMinor)}
      <button aria-label="Избриши додаток" data-addon-del="${i},${j}">×</button></div>`).join('')}
  </article>`;
}

export function renderDraft() {
  const host = $('#draftlines');
  if (!host) return;
  host.innerHTML = state.draft.length
    ? state.draft.map(draftRow).join('')
    : '<div class="empty">Нарачката е празна.</div>';
  host
    .querySelectorAll('[data-lminus]')
    .forEach((b) => (b.onclick = () => changeLine(+b.dataset.lminus, -1)));
  host
    .querySelectorAll('[data-lplus]')
    .forEach((b) => (b.onclick = () => changeLine(+b.dataset.lplus, 1)));
  host
    .querySelectorAll('[data-note]')
    .forEach((b) => (b.onclick = () => editNote(state.draft[+b.dataset.note])));
  host.querySelectorAll('[data-delete]').forEach(
    (b) =>
      (b.onclick = () => {
        const index = +b.dataset.delete;
        state.draft.splice(index, 1);
        if (state.addonTarget === index) {
          state.addonTarget = null;
          $('#search').placeholder = 'Пребарај по име или шифра…';
          state.products = [];
          renderResults();
          loadProducts().then(renderResults).catch(e => toast(e.message));
        } else if (state.addonTarget > index) state.addonTarget--;
        renderDraft();
      }),
  );
  host
    .querySelectorAll('[data-addon]')
    .forEach((b) => (b.onclick = () => addonSearch(+b.dataset.addon)));
  host.querySelectorAll('[data-addon-del]').forEach(
    (b) =>
      (b.onclick = () => {
        const [i, j] = b.dataset.addonDel.split(',').map(Number);
        state.draft[i].addons.splice(j, 1);
        mergePlainLine(i);
        renderDraft();
      }),
  );
  showTotal($('#drafttotal'), draftTotal());
  $('#saveorder').disabled = !state.draft.length;
}

export function changeLine(i, delta) {
  state.draft[i].quantity = Math.min(999, Math.max(1, state.draft[i].quantity + delta));
  renderDraft();
}

export async function addonSearch(index) {
  state.addonTarget = index;
  state.activeResult = 0;
  state.query = '';
  setQty(1);
  await loadProducts('addon');
  $('#search').value = '';
  $('#search').placeholder = 'Пребарај додатоци по име или шифра…';
  $('#search').oninput = () => {
    state.query = $('#search').value;
    state.activeResult = 0;
    renderResults();
  };
  renderResults();
  $('#search').focus();
}

export function closeEditor() {
  if (state.draft.length && !ask('Отфрли ги незачуваните ставки?')) return;
  $('#modalroot').innerHTML = '';
  loadProducts().catch(() => {});
  refresh().then(render);
}

export async function saveOrder() {
  if (!state.draft.length) return;
  const b = $('#saveorder');
  b.disabled = true;
  try {
    await api('/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        tableId: state.selectedId,
        idempotencyKey: state.idempotencyKey,
        items: state.draft.map((l) => ({
          productId: l.productId,
          quantity: l.quantity,
          note: l.note,
          addons: l.addons.map((a) => ({
            productId: a.productId,
            quantity: a.quantity,
          })),
        })),
      }),
    });
    state.draft = [];
    $('#modalroot').innerHTML = '';
    await refresh();
    render();
    await reloadTableOrders();
    toast('Нарачката е зачувана.');
  } catch (e) {
    b.disabled = false;
    toast(e.message);
  }
}
