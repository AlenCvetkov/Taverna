import { requestText } from '../core/language.js';
import { api, loadProducts } from '../core/api.js';
import { $, $$, currentBillId, esc, heading, money, productThumb, toast, skeleton } from '../core/ui.js';
import { state } from '../state.js';

export async function catalog() {
  const user = state.user;
  const host = $('#content');
  if (!$('#prodform')) host.innerHTML = heading('Ценовник') + skeleton('Се вчитуваат артиклите…');
  try {
    await loadProducts('all');
  } catch (error) {
    if (state.user !== user || state.view !== 'Ценовник' || currentBillId()) return;
    if ($('#prodform')) return toast(error.message);
    host.innerHTML = heading('Ценовник') +
      `<section class="panel director-loading" role="alert"><p>${esc(error.message)}</p><button class="primary" id="retry-catalog">Обиди се повторно</button></section>`;
    $('#retry-catalog').onclick = catalog;
    return;
  }
  if (state.user !== user || state.view !== 'Ценовник' || currentBillId()) return;
  $('#content').innerHTML =
    `${heading('Ценовник')}<section class="panel"><div class="panelhead"><div><h2>Додај артикл</h2><p>Кујна 800–899 · Шанк 501–599 · Додатоци 200–299</p></div></div><form class="data-form" id="prodform"><div class="field"><label>Шифра</label><input name="code" type="number" required></div><div class="field"><label>Име</label><input name="name" required></div><div class="field"><label>Категорија</label><select name="category"><option value="kitchen">Кујна</option><option value="bar">Шанк</option><option value="addon">Додаток</option></select></div><div class="field"><label>Цена (денари)</label><input name="price" type="number" min="0" step="0.01" required></div><button class="primary">Додај</button></form><div class="tabledata-wrap"><table class="tabledata"><thead><tr><th>Слика</th><th>Шифра</th><th>Име</th><th>Тип</th><th>Цена</th><th></th></tr></thead><tbody>${state.products.map((p) => `<tr class="${p.active === false || p.available === false ? 'unavailable-product' : ''}"><td><div class="catalog-photo">${productThumb(p)}<button type="button" class="photo-action" data-change-photo="${p.id}">Смени слика</button><input class="hidden" type="file" data-product-photo="${p.id}" accept="image/png,image/jpeg,image/webp,image/gif">${p.hasCustomImage ? `<button type="button" class="photo-action" data-remove-photo="${p.id}">Врати илустрација</button>` : ''}</div></td><td class="article-code">${p.code}</td><td><b>${esc(p.name)}</b></td><td>${p.category === 'kitchen' ? 'Кујна' : p.category === 'bar' ? 'Шанк' : 'Додаток'}</td><td>${money(p.priceMinor)}</td><td><button class="action-link" data-edit="${p.id}">Промени</button><button class="action-link" data-toggle-product="${p.id}" data-active="${p.active !== false}">${p.active === false ? 'Активирај' : 'Деактивирај'}</button></td></tr>`).join('')}</tbody></table></div></section>`;
  $('#prodform').onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    try {
      await api('/api/products', {
        method: 'POST',
        body: JSON.stringify({
          code: +f.get('code'),
          name: f.get('name'),
          category: f.get('category'),
          priceMinor: Math.round(+f.get('price') * 100),
        }),
      });
      await catalog();
    } catch (x) {
      toast(x.message);
    }
  };
  $$('[data-edit]').forEach(
    (b) =>
      (b.onclick = async () => {
        const p = state.products.find((x) => x.id === +b.dataset.edit),
          name = requestText('Име на артиклот', p.name);
        if (name === null) return;
        const price = requestText('Цена во денари', p.priceMinor / 100);
        if (price === null) return;
        try {
          await api(`/api/products/${p.id}`, {
            method: 'PATCH',
            body: JSON.stringify({
              name,
              priceMinor: Math.round(+price * 100),
            }),
          });
          await catalog();
        } catch (e) {
          toast(e.message);
        }
      }),
  );
  $$('[data-toggle-product]').forEach(
    (b) =>
      (b.onclick = async () => {
        try {
          await api(`/api/products/${b.dataset.toggleProduct}`, {
            method: 'PATCH',
            body: JSON.stringify({
              active: b.dataset.active !== 'true',
            }),
          });
          await catalog();
        } catch (e) {
          toast(e.message);
        }
      }),
  );
  $$('[data-change-photo]').forEach(
    (b) =>
      (b.onclick = () =>
        document.querySelector(`[data-product-photo="${b.dataset.changePhoto}"]`).click()),
  );
  $$('[data-product-photo]').forEach(
    (input) =>
      (input.onchange = async () => {
        const file = input.files?.[0];
        if (!file) return;
        try {
          if (
            !['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type) ||
            file.size > 1024 * 1024
          )
            throw Error('Избери PNG, JPEG, WebP или GIF слика до 1 MB.');
          const imageData = await new Promise((resolve, reject) => {
            const r = new FileReader();
            r.onload = () => resolve(r.result);
            r.onerror = () => reject(Error('Сликата не може да се прочита.'));
            r.readAsDataURL(file);
          });
          input.disabled = true;
          await api(`/api/products/${input.dataset.productPhoto}/image`, {
            method: 'PATCH',
            body: JSON.stringify({
              imageData,
            }),
          });
          await catalog();
          toast('Сликата е зачувана.');
        } catch (e) {
          input.disabled = false;
          input.value = '';
          toast(e.message);
        }
      }),
  );
  $$('[data-remove-photo]').forEach(
    (b) =>
      (b.onclick = async () => {
        try {
          await api(`/api/products/${b.dataset.removePhoto}/image`, {
            method: 'PATCH',
            body: JSON.stringify({
              imageData: null,
            }),
          });
          await catalog();
        } catch (e) {
          toast(e.message);
        }
      }),
  );
}
