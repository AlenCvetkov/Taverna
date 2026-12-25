import { download } from './export.js';
import { api } from '../core/api.js';
import {
  $,
  currentBillId,
  directorDate,
  directorDay,
  esc,
  heading,
  money,
  productThumb,
  skeleton,
} from '../core/ui.js';
import { state } from '../state.js';

export function priceDifference(product) {
  return product.differenceMinor === null
    ? 'Нема податок'
    : (product.differenceMinor > 0 ? '+' : '') + money(product.differenceMinor);
}

export function priceChart(product, referenceDate, today) {
  if (!product) return '<p class="empty">Нема артикли за приказ.</p>';
  const old = product.referenceMinor,
    current = product.currentMinor,
    max = Math.ceil(Math.max(old ?? 0, current, 100) * 1.2),
    y = (value) => 250 - (value / max) * 205;
  const ticks = Array.from(
    {
      length: 5,
    },
    (_, i) => {
      const value = Math.round((max * i) / 4),
        level = y(value);
      return `<line x1="95" y1="${level}" x2="700" y2="${level}" stroke="var(--line)"/><text x="83" y="${level + 4}" text-anchor="end">${esc(money(value))}</text>`;
    },
  ).join('');
  return `<svg class="price-chart" viewBox="0 0 760 330" role="img" aria-label="Споредба на цената за ${esc(product.name)}"><title>${esc(product.name)}: ${esc(directorDay(referenceDate))} и сега</title><text x="95" y="22">Цена (MKD)</text>${ticks}<line x1="95" y1="250" x2="700" y2="250" stroke="var(--muted)"/>${old === null ? '<text x="170" y="130" text-anchor="middle" class="price-no-data">Нема податок</text>' : `<line x1="170" y1="${y(old)}" x2="620" y2="${y(current)}" stroke="var(--amber)" stroke-width="3"/><circle data-price-point="reference" cx="170" cy="${y(old)}" r="6" fill="var(--brown)"/><text x="170" y="${y(old) - 13}" text-anchor="middle">${esc(money(old))}</text>`}<circle data-price-point="current" cx="620" cy="${y(current)}" r="6" fill="var(--gold)" stroke="var(--brown)"/><text x="620" y="${y(current) - 13}" text-anchor="middle">${esc(money(current))}</text><text x="170" y="282" text-anchor="middle">${esc(directorDay(referenceDate))}</text><text x="620" y="282" text-anchor="middle">${esc(directorDay(today))}</text><text x="170" y="304" text-anchor="middle">Избран датум</text><text x="620" y="304" text-anchor="middle">Сега</text></svg>`;
}

export async function priceComparisonPage() {
  if (state.user?.role !== 'director' || state.view !== 'Споредба на цени' || currentBillId())
    return;
  const directorId = state.user.id,
    request = ++state.priceRequest,
    host = $('#content');
  host.innerHTML = `${heading('Споредба на цени', 'Цени од пред 5 години и сега · само зачувани податоци.')}${skeleton('Се вчитуваат цените…', 'summary')}`;
  try {
    const params = new URLSearchParams();
    if (state.priceFilters.date) params.set('date', state.priceFilters.date);
    if (state.priceFilters.q) params.set('q', state.priceFilters.q);
    const data = await api('/api/reports/prices?' + params);
    if (
      state.user?.id !== directorId ||
      state.user.role !== 'director' ||
      state.view !== 'Споредба на цени' ||
      currentBillId() ||
      request !== state.priceRequest
    )
      return;
    if (!data.products.some((p) => p.id === state.priceSelectedId))
      state.priceSelectedId =
        data.products.find((p) => p.code === 501)?.id ?? data.products[0]?.id ?? null;
    host.innerHTML = `${heading('Споредба на цени', 'Износите се во денари. Почетната споредба е со истиот датум пред 5 години.')}<form class="panel director-filter" id="price-comparison-form"><div class="field"><label>Спореди со датум</label><input type="date" name="date" value="${esc(data.referenceDate)}" max="${esc(data.today)}" required></div><div class="field"><label>Пребарај артикл</label><input type="search" name="q" value="${esc(state.priceFilters.q)}" maxlength="100" placeholder="Еспресо или espreso…"></div><button class="primary">Прикажи</button></form><p class="director-help">${data.knownCount} артикли со позната стара цена · ${data.missingCount} без податок. За старите нарачки се прикажува последната зачувана цена на избраниот датум.</p><section class="panel price-chart-panel"><div class="panelhead"><div><h2>X–Y споредба</h2><p>Две познати состојби; недостигот на стара цена не се прикажува како нула.</p></div></div><label class="chart-product-label">Артикл <select id="price-chart-product">${data.products.map((p) => `<option value="${p.id}" ${p.id === state.priceSelectedId ? 'selected' : ''}>${esc(p.name)} (${p.code})</option>`).join('')}</select></label><div id="price-chart-result"></div></section><section class="panel price-comparison-table"><div class="tabledata-wrap"><table class="tabledata"><thead><tr><th>Артикл</th><th>${esc(directorDay(data.referenceDate))}</th><th>Сега</th><th>Разлика</th><th>Промена %</th><th>Извор на старата цена</th></tr></thead><tbody>${
      data.products
        .map(
          (p) =>
            `<tr><td><div class="sales-product">${productThumb(p)}<div><b>${esc(p.name)}</b><small class="article-code">${p.code}${p.active ? '' : ' · Неактивен'}</small></div></div></td><td>${p.referenceMinor === null ? 'Нема податок' : money(p.referenceMinor)}</td><td>${money(p.currentMinor)}</td><td>${priceDifference(p)}</td><td>${
              p.percentChange === null
                ? '—'
                : new Intl.NumberFormat('mk-MK', {
                    maximumFractionDigits: 1,
                  }).format(p.percentChange) + '%'
            }</td><td>${p.referenceSource === 'order' ? 'Зачувана нарачка' : p.referenceSource ? 'Зачуван ценовник' : '—'}${p.referenceRecordedAt ? `<small class="price-source-date">${esc(directorDate(p.referenceRecordedAt))}</small>` : ''}</td></tr>`,
        )
        .join('') ||
      '<tr><td colspan="6" class="empty">Нема артикли за избраното пребарување.</td></tr>'
    }</tbody></table></div></section>`;
    const draw = () => {
      $('#price-chart-result').innerHTML = priceChart(
        data.products.find((p) => p.id === state.priceSelectedId),
        data.referenceDate,
        data.today,
      );
    };
    draw();
    $('#price-chart-product').onchange = (event) => {
      state.priceSelectedId = Number(event.target.value);
      draw();
    };
    $('#price-comparison-form').onsubmit = (event) => {
      event.preventDefault();
      const f = new FormData(event.currentTarget);
      state.priceFilters = {
        date: f.get('date'),
        q: String(f.get('q') || '').trim(),
      };
      void priceComparisonPage();
    };
  } catch (error) {
    if (
      state.user?.id !== directorId ||
      state.user.role !== 'director' ||
      state.view !== 'Споредба на цени' ||
      currentBillId() ||
      request !== state.priceRequest
    )
      return;
    host.innerHTML = `${heading('Споредба на цени')}<section class="panel director-loading" role="alert"><p>${esc(error.message)}</p><button class="primary" id="retry-price-comparison">Обиди се повторно</button></section>`;
    $('#retry-price-comparison').onclick = () => priceComparisonPage();
  }
}

export function salesFormIsDirty() {
  const form = $('#sales-filter-form');
  return (
    !!form &&
    ['period', 'kind', 'q'].some(
      (name) => form.querySelector(`[name="${name}"]`).value !== state.salesFilters[name],
    )
  );
}

export function salesReportFilters() {
  return `<form class="sales-filter-form panel" id="sales-filter-form"><div class="field"><label>Период</label><select name="period"><option value="today" ${state.salesFilters.period === 'today' ? 'selected' : ''}>Денес</option><option value="month" ${state.salesFilters.period === 'month' ? 'selected' : ''}>Овој месец</option><option value="all" ${state.salesFilters.period === 'all' ? 'selected' : ''}>Цела историја</option></select></div><div class="field"><label>Категорија</label><select name="kind"><option value="all" ${state.salesFilters.kind === 'all' ? 'selected' : ''}>Сите</option><option value="kitchen" ${state.salesFilters.kind === 'kitchen' ? 'selected' : ''}>Кујна</option><option value="bar" ${state.salesFilters.kind === 'bar' ? 'selected' : ''}>Шанк</option><option value="addon" ${state.salesFilters.kind === 'addon' ? 'selected' : ''}>Додатоци</option></select></div><div class="field sales-search"><label>Пребарај артикл</label><input name="q" type="search" maxlength="100" value="${esc(state.salesFilters.q)}" placeholder="Еспресо, espreso или шифра…"></div><button class="primary" type="submit">Прикажи</button></form>`;
}

export async function salesReportPage() {
  if (state.user?.role !== 'director') return;
  const directorId = state.user.id,
    request = ++state.salesRequest,
    host = $('#content');
  host.innerHTML = `${heading('Продадени артикли', 'Количини и промет од наплатени сметки.')}${salesReportFilters()}<div id="sales-report-results">${skeleton('Се вчитува извештајот…', 'summary')}</div>`;
  $('#sales-filter-form').onsubmit = (event) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    state.salesFilters = {
      period: values.period,
      kind: values.kind,
      q: values.q.trim(),
    };
    void salesReportPage();
  };
  try {
    const data = await api('/api/reports/products?' + new URLSearchParams(state.salesFilters));
    if (
      state.user?.id !== directorId ||
      state.user.role !== 'director' ||
      state.view !== 'Продадени артикли' ||
      currentBillId() ||
      request !== state.salesRequest
    )
      return;
    const target = $('#sales-report-results');
    if (!target) return;
    const label = {
      today: 'Денес',
      month: 'Овој месец',
      all: 'Цела историја',
    }[data.range.period];
    target.innerHTML = `<div class="work-tabs"><button id="sales-xlsx">↓ Excel</button><button id="print-report">Печати / PDF</button></div><div class="stats sales-stats"><div class="stat"><small>Продадени артикли</small><strong>${data.summary.mainQuantity}</strong><em>Јадења и пијалаци</em></div><div class="stat"><small>Продадени додатоци</small><strong>${data.summary.addonQuantity}</strong><em>Количина со главниот артикл</em></div><div class="stat"><small>Промет пред попусти</small><strong>${money(data.summary.totalMinor)}</strong><em>${esc(label)}</em></div></div>${data.incompleteBillCount ? '<p class="bill-history-notice" role="status">За дел од старите наплати нема целосни ставки. Извештајот ги прикажува зачуваните продадени артикли.</p>' : ''}<section class="panel"><div class="panelhead"><div><h2>${esc(label)}</h2><p>Според датумот на наплата · ${data.summary.productCount} различни артикли. Додатоците се прикажани одделно.</p></div></div><div class="tabledata-wrap"><table class="tabledata sales-table"><thead><tr><th>Артикл</th><th>Тип</th><th>Продадена количина</th><th>Пред попусти</th><th>Сметки</th></tr></thead><tbody>${data.products.length ? data.products.map((product) => `<tr><td><div class="sales-product">${productThumb(product)}<div><b>${esc(product.name)}</b><small class="article-code">${product.code}${product.active ? '' : ' · Неактивен'}</small></div></div></td><td>${product.category === 'kitchen' ? 'Кујна' : product.category === 'bar' ? 'Шанк' : 'Додаток'}</td><td class="sales-number">${product.quantity}</td><td class="bill-money">${money(product.totalMinor)}</td><td>${product.billCount}</td></tr>`).join('') : '<tr><td colspan="5" class="empty">Нема продадени артикли за избраниот период и филтри.</td></tr>'}</tbody><tfoot><tr><td colspan="3">Вкупен промет за прикажаните артикли</td><td class="bill-money">${money(data.summary.totalMinor)}</td><td></td></tr></tfoot></table></div></section>`;
    target.querySelector?.('#sales-xlsx')?.addEventListener('click',()=>download([
      [label,data.range.fromDate||'',data.range.toDate||''],
      ['Шифра','Артикл','Количина','Пред попусти MKD','Сметки'],
      ...data.products.map(p=>[p.code,p.name,p.quantity,p.totalMinor/100,p.billCount]),
    ],'Taverna-sales-'+data.range.period));
    target.querySelector?.('#print-report')?.addEventListener('click',()=>window.print());
  } catch (error) {
    if (
      state.user?.id !== directorId ||
      state.user.role !== 'director' ||
      state.view !== 'Продадени артикли' ||
      currentBillId() ||
      request !== state.salesRequest
    )
      return;
    const target = $('#sales-report-results');
    if (!target) return;
    target.innerHTML = `<section class="panel sales-state" role="alert"><p>${esc(error.message)}</p><button type="button" class="primary" id="retry-sales-report">Обиди се повторно</button></section>`;
    $('#retry-sales-report').onclick = () => salesReportPage();
  }
}
