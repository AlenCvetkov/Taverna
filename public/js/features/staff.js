import { api } from '../core/api.js';
import { $, $$, currentBillId, esc, heading, money, roles, toast, skeleton } from '../core/ui.js';
import { bindPasswordToggles } from './auth.js';
import { state } from '../state.js';

export function staffProfileFields(person = {}) {
  const salary =
    person.salaryMinor === null || person.salaryMinor === undefined
      ? ''
      : Math.floor(person.salaryMinor / 100) +
        '.' +
        String(person.salaryMinor % 100).padStart(2, '0');
  return `<div class="field"><label>Месечна плата (MKD) *</label><input name="salary" inputmode="decimal" value="${esc(salary)}" placeholder="35000.00" required maxlength="32"><small>Износ во денари, до две децимали.</small></div><div class="field"><label>Е-пошта (незадолжително)</label><input name="contactEmail" type="email" value="${esc(person.contactEmail || '')}" maxlength="254" placeholder="ime@example.com"></div><div class="field"><label>Телефонски број *</label><input name="phone" type="tel" value="${esc(person.phone || '')}" maxlength="40" placeholder="070 123 456" required></div>`;
}

export function closeStaffProfile() {
  const root = $('#modalroot');
  if (root) root.innerHTML = '';
}

export function editStaffProfile(person) {
  if (state.user?.role !== 'director') return;
  const directorId = state.user.id;
  $('#modalroot').innerHTML =
    `<div class="modal-backdrop" id="staff-profile-backdrop"><section class="staff-profile-editor" role="dialog" aria-modal="true" aria-labelledby="staff-profile-title"><header><div><small>ПОДАТОЦИ ЗА ВРАБОТЕН</small><h2 id="staff-profile-title">${esc(person.name)}</h2><p>${esc(person.username)}</p></div><button class="close" type="button" id="close-staff-profile" aria-label="Затвори">×</button></header><form id="staff-profile-form"><div class="staff-profile-fields">${staffProfileFields(person)}</div><p class="staff-form-error" id="staff-profile-error" role="alert"></p><footer><button type="button" class="staff-cancel" id="cancel-staff-profile">Откажи</button><button type="submit" class="primary" id="save-staff-profile">Зачувај податоци</button></footer></form></section></div>`;
  $('#close-staff-profile').onclick = closeStaffProfile;
  $('#cancel-staff-profile').onclick = closeStaffProfile;
  $('#staff-profile-form').onsubmit = async (event) => {
    event.preventDefault();
    if (state.user?.id !== directorId || state.user.role !== 'director') return;
    const form = event.currentTarget,
      button = $('#save-staff-profile'),
      error = $('#staff-profile-error');
    const payload = Object.fromEntries(new FormData(form));
    button.disabled = true;
    error.textContent = '';
    try {
      await api(`/api/users/${person.id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      if (state.user?.id !== directorId || state.user.role !== 'director') return;
      closeStaffProfile();
      if (state.view === 'Корисници' && !currentBillId()) await staff();
      toast('Податоците се зачувани.');
    } catch (e) {
      if (state.user?.id !== directorId || state.user.role !== 'director') return;
      error.textContent = e.message;
      button.disabled = false;
    }
  };
  $('#staff-profile-form').querySelector('[name="salary"]').focus();
}

export function cancelNewStaff() {
  const form = $('#userform');
  if (!form) return;
  form.reset();
  const code = form.querySelector('[name="staffCode"]');
  code.required = true;
  code.disabled = false;
  const password = form.querySelector('[name="password"]');
  password.type = 'password';
  const toggle = form.querySelector('[data-password-toggle]');
  if (toggle) {
    toggle.classList.remove('is-visible');
    toggle.setAttribute('aria-pressed', 'false');
    toggle.setAttribute('aria-label', 'Прикажи лозинка');
    toggle.title = 'Прикажи лозинка';
  }
  $('#new-staff-error').textContent = '';
  $('#staff-create').open = false;
  document.querySelector('#staff-create > summary')?.focus();
}

export async function staff() {
  if (state.user?.role !== 'director') return;
  const directorId = state.user.id,
    host = $('#content');
  host.innerHTML = `${heading('Корисници', 'Податоци за вработените · достапни само за директорот.')}${skeleton('Се вчитуваат вработените…', 'list')}`;
  try {
    const d = await api('/api/users');
    if (
      state.user?.id !== directorId ||
      state.user.role !== 'director' ||
      state.view !== 'Корисници' ||
      currentBillId()
    )
      return;
    host.innerHTML = `${heading('Корисници', 'Платата и контактите се видливи само за директорот.')}<details class="panel staff-create" id="staff-create"><summary><span>Додај вработен</span><small>Отвори / затвори</small></summary><div class="staff-create-body"><p class="staff-create-help">Платата е месечна во денари. Полињата со * се задолжителни.</p><form class="data-form staff-form" id="userform"><div class="field"><label>Име *</label><input name="name" required></div><div class="field"><label>Корисничко име *</label><input name="username" autocomplete="off" required></div><div class="field"><label>Улога *</label><select name="role"><option value="waiter">Келнер</option><option value="manager">Менаџер</option><option value="director">Директор</option></select></div><div class="field"><label>Шифра келнер (001–099)</label><input name="staffCode" pattern="0(?!00)[0-9]{2}" required></div><div class="field"><label for="new-password">Лозинка *</label><div class="password-wrap"><input id="new-password" name="password" type="password" autocomplete="new-password" required><button class="password-toggle" type="button" data-password-toggle="new-password" aria-label="Прикажи лозинка" aria-pressed="false" title="Прикажи лозинка"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"></path><circle cx="12" cy="12" r="3"></circle><path class="slash" d="m4 4 16 16"></path></svg></button></div></div>${staffProfileFields()}<div class="staff-form-actions"><p class="staff-form-error" id="new-staff-error" role="alert"></p><button class="staff-cancel" type="button" id="cancel-new-staff">Откажи</button><button class="primary" id="create-staff">Креирај вработен</button></div></form></div></details><section class="panel staff-list"><div class="panelhead"><div><h2>Вработени</h2><p>За постоечките лица пополни ги платата и телефонот преку „Измени податоци“.</p></div></div><div class="tabledata-wrap"><table class="tabledata staff-table"><thead><tr><th>Шифра</th><th>Име</th><th>Корисничко име</th><th>Улога</th><th>Месечна плата</th><th>Е-пошта</th><th>Телефон</th><th></th></tr></thead><tbody>${d.users.map((person) => `<tr><td>${esc(person.staffCode || '—')}</td><td><b>${esc(person.name)}</b>${person.salaryMinor === null || !person.phone ? '<small class="staff-incomplete">Пополни плата и телефон</small>' : ''}</td><td>${esc(person.username)}</td><td>${roles[person.role]}</td><td class="staff-salary">${person.salaryMinor === null ? 'Непополнето' : money(person.salaryMinor)}</td><td>${esc(person.contactEmail || '—')}</td><td>${esc(person.phone || 'Непополнето')}</td><td><button type="button" class="bill-details-button" data-edit-person="${person.id}">Измени податоци</button></td></tr>`).join('') || '<tr><td colspan="8">Нема вработени.</td></tr>'}</tbody></table></div></section>`;
    bindPasswordToggles(host);
    $('#cancel-new-staff').onclick = cancelNewStaff;
    const form = $('#userform');
    form.querySelector('[name="role"]').onchange = (event) => {
      const code = form.querySelector('[name="staffCode"]');
      code.required = event.target.value === 'waiter';
      code.disabled = !code.required;
    };
    $$('[data-edit-person]').forEach(
      (button) =>
        (button.onclick = () =>
          editStaffProfile(d.users.find((person) => person.id === +button.dataset.editPerson))),
    );
    form.onsubmit = async (event) => {
      event.preventDefault();
      if (state.user?.id !== directorId || state.user.role !== 'director') return;
      const payload = Object.fromEntries(new FormData(event.currentTarget)),
        button = $('#create-staff'),
        error = $('#new-staff-error');
      button.disabled = true;
      $('#cancel-new-staff').disabled = true;
      error.textContent = '';
      try {
        await api('/api/users', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        if (state.user?.id !== directorId || state.user.role !== 'director') return;
        await staff();
        toast('Вработениот е креиран.');
      } catch (e) {
        if (state.user?.id !== directorId || state.user.role !== 'director') return;
        error.textContent = e.message;
        button.disabled = false;
        $('#cancel-new-staff').disabled = false;
      }
    };
  } catch (e) {
    if (
      state.user?.id === directorId &&
      state.user.role === 'director' &&
      state.view === 'Корисници' &&
      !currentBillId()
    )
      host.innerHTML = `${heading('Корисници')}<section class="panel staff-loading" role="alert">${esc(e.message)}</section>`;
  }
}
