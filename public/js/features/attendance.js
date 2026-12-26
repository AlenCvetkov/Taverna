import { ask } from '../core/language.js';
import { api } from '../core/api.js';
import {
  $,
  $$,
  currentBillId,
  directorDate,
  directorDuration,
  esc,
  heading,
  periodOptions,
  roles,
  toast,
  skeleton,
} from '../core/ui.js';
import { state } from '../state.js';

export function attendanceKey() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
}

export async function attendancePage() {
  if (state.user?.role !== 'director' || state.view !== 'Присуство' || currentBillId()) return;
  const directorId = state.user.id,
    request = ++state.attendanceRequest,
    host = $('#content');
  host.innerHTML = `${heading('Присуство', 'Влез и излез на вработени со картичка.')}${skeleton('Се вчитува евиденцијата…', 'summary')}`;
  try {
    const data = await api('/api/attendance?' + new URLSearchParams(state.attendanceFilters));
    if (
      state.user?.id !== directorId ||
      state.user.role !== 'director' ||
      state.view !== 'Присуство' ||
      currentBillId() ||
      request !== state.attendanceRequest
    )
      return;
    const feedback = state.attendanceFeedback;
    host.innerHTML = `${heading('Присуство', 'Пробно чекирање во директорскиот екран · сè уште нема поврзан читач.')}<section class="panel attendance-scan"><h2>Чекирање со картичка</h2><p>Прв внес: влез. Следен внес: излез. Повторен внес во рок од 3 секунди се игнорира.</p><form id="attendance-scan-form"><label for="attendance-card-code">Број/код на картичката</label><div><input id="attendance-card-code" name="cardCode" autocomplete="off" spellcheck="false" minlength="3" maxlength="128" placeholder="На пример CARD0001" required><button class="primary" id="attendance-scan-button">Чекирај</button></div></form><p class="staff-form-error" id="attendance-scan-error" role="alert"></p>${feedback ? `<p class="attendance-feedback" role="status">${esc(feedback.name)} · ${feedback.action === 'in' ? 'Влез' : 'Излез'} · ${esc(directorDate(feedback.at))}${feedback.ignored ? ' · Веќе евидентирано, без ново чекирање.' : ''}</p>` : ''}</section><form class="panel director-filter" id="attendance-filter-form"><div class="field"><label>Период</label><select name="period">${periodOptions(state.attendanceFilters.period)}</select></div><div class="field"><label>Вработен</label><select name="personId"><option value="">Сите вработени</option>${data.people.map((p) => `<option value="${p.id}" ${String(p.id) === state.attendanceFilters.personId ? 'selected' : ''}>${esc(p.name)}${p.active ? '' : ' · Неактивен'}</option>`).join('')}</select></div><button class="primary">Прикажи</button></form><p class="director-help">Присутни сега (сите): <b>${data.presentCount}</b> · Евиденции во избраниот период: <b>${data.total}</b>.${data.total > data.records.length ? ' Прикажани се последните ' + data.limit + '.' : ''}</p><section class="panel"><div class="tabledata-wrap"><table class="tabledata attendance-table"><thead><tr><th>Вработен</th><th>Позиција</th><th>Влез</th><th>Излез</th><th>Траење на евиденција</th><th>Состојба</th></tr></thead><tbody>${data.records.map((p) => `<tr><td>${esc(p.name)}</td><td>${roles[p.role]}</td><td>${esc(directorDate(p.enteredAt))}</td><td>${p.exitedAt ? esc(directorDate(p.exitedAt)) : '—'}</td><td>${directorDuration(p.durationSeconds)}</td><td>${p.onSite ? 'Присутен' : 'Излезен'}</td></tr>`).join('') || '<tr><td colspan="6" class="empty">Нема чекирања за избраниот период.</td></tr>'}</tbody></table></div></section><details class="panel staff-create attendance-cards"><summary><span>Картички за вработени</span><small>Додели / деактивирај</small></summary><div class="attendance-card-body"><form id="attendance-card-form" class="director-filter"><div class="field"><label>Вработен</label><select name="personId" required><option value="">Избери вработен</option>${data.people
      .filter((p) => p.active)
      .map((p) => `<option value="${p.id}">${esc(p.name)}</option>`)
      .join(
        '',
      )}</select></div><div class="field"><label>Број/код на картичката</label><input name="cardCode" minlength="3" maxlength="128" autocomplete="off" spellcheck="false" required></div><div class="field"><label>Ознака (незадолжително)</label><input name="label" maxlength="80" placeholder="Картичка 001"></div><button class="primary" id="assign-card-button">Поврзи картичка</button></form><p class="staff-form-error" id="assign-card-error" role="alert"></p><div class="tabledata-wrap"><table class="tabledata"><thead><tr><th>Вработен</th><th>Картичка</th><th>Код</th><th></th></tr></thead><tbody>${
      data.people
        .filter((p) => p.cardId)
        .map(
          (p) =>
            `<tr><td>${esc(p.name)}</td><td>${esc(p.cardLabel)}</td><td>•••• ${esc(p.cardLast)}</td><td><button class="action-link" type="button" data-revoke-card="${p.cardId}">Деактивирај</button></td></tr>`,
        )
        .join('') || '<tr><td colspan="4" class="empty">Нема доделени картички.</td></tr>'
    }</tbody></table></div></div></details>`;
    let key = attendanceKey(),
      attemptedCode = null;
    $('#attendance-scan-form').onsubmit = async (event) => {
      event.preventDefault();
      const input = $('#attendance-card-code');
      const normalized = input.value.trim().toUpperCase();
      if (attemptedCode !== null && attemptedCode !== normalized) key = attendanceKey();
      attemptedCode = normalized;
      const button = $('#attendance-scan-button'),
        error = $('#attendance-scan-error');
      if (button.disabled) return;
      button.disabled = true;
      input.disabled = true;
      error.textContent = '';
      try {
        const result = await api('/api/attendance/scan', {
          method: 'POST',
          body: JSON.stringify({
            cardCode: input.value,
            requestKey: key,
          }),
        });
        if (state.user?.id !== directorId || state.user.role !== 'director') return;
        state.attendanceFeedback = result;
        await attendancePage();
      } catch (e) {
        if (state.user?.id !== directorId || state.user.role !== 'director') return;
        error.textContent = e.message;
        button.disabled = false;
        input.disabled = false;
        input.focus();
      }
    };
    $('#attendance-filter-form').onsubmit = (event) => {
      event.preventDefault();
      const f = new FormData(event.currentTarget);
      state.attendanceFilters = {
        period: f.get('period'),
        personId: f.get('personId'),
      };
      void attendancePage();
    };
    $('#attendance-card-form').onsubmit = async (event) => {
      event.preventDefault();
      const form = event.currentTarget,
        button = $('#assign-card-button'),
        error = $('#assign-card-error');
      button.disabled = true;
      error.textContent = '';
      try {
        await api('/api/attendance/cards', {
          method: 'POST',
          body: JSON.stringify(Object.fromEntries(new FormData(form))),
        });
        if (state.user?.id !== directorId || state.user.role !== 'director') return;
        await attendancePage();
        toast('Картичката е поврзана.');
      } catch (e) {
        if (state.user?.id !== directorId || state.user.role !== 'director') return;
        error.textContent = e.message;
        button.disabled = false;
      }
    };
    $$('[data-revoke-card]').forEach(
      (button) =>
        (button.onclick = async () => {
          if (!ask('Деактивирај ја картичката?')) return;
          button.disabled = true;
          try {
            await api(`/api/attendance/cards/${button.dataset.revokeCard}`, {
              method: 'DELETE',
            });
            if (state.user?.id === directorId && state.user.role === 'director')
              await attendancePage();
          } catch (e) {
            button.disabled = false;
            toast(e.message);
          }
        }),
    );
    $('#attendance-card-code').focus();
  } catch (error) {
    if (
      state.user?.id !== directorId ||
      state.user.role !== 'director' ||
      state.view !== 'Присуство' ||
      currentBillId() ||
      request !== state.attendanceRequest
    )
      return;
    host.innerHTML = `${heading('Присуство')}<section class="panel director-loading" role="alert"><p>${esc(error.message)}</p><button class="primary" id="retry-attendance">Обиди се повторно</button></section>`;
    $('#retry-attendance').onclick = () => attendancePage();
  }
}
