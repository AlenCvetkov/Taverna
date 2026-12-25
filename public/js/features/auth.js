import { bindLoginScene, loginScene, revealLogin, revealWorkspace } from './login-scene.js';
import { passwordError, welcomeTables } from '../core/motion.js';
import { brand } from './venue.js';
import { api } from '../core/api.js';
import { connect, nav, refresh, render } from '../core/navigation.js';
import { $, roles, skeleton } from '../core/ui.js';
import { state } from '../state.js';

export function bindPasswordToggles(root) {
  root.querySelectorAll('[data-password-toggle]').forEach((button) => {
    const input = root.querySelector('#' + button.dataset.passwordToggle);
    button.addEventListener('click', () => {
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      button.classList.toggle('is-visible', show);
      button.setAttribute('aria-pressed', String(show));
      button.setAttribute('aria-label', show ? 'Сокриј лозинка' : 'Прикажи лозинка');
      button.title = show ? 'Сокриј лозинка' : 'Прикажи лозинка';
    });
  });
}

export async function authScreen(setup = false, returning = false) {
  if ($('#modalroot')) $('#modalroot').innerHTML = '';
  const app = $('#app');
  const a = $('#auth');
  a.classList.remove('hidden');
  a.innerHTML = `
    ${loginScene()}
    <main class="auth-form-wrap">
      <div class="auth-card">
        <div class="auth-ornament" aria-hidden="true">
          <svg viewBox="0 0 52 32">
            <path d="M26 30C20 20 19 11 26 1c7 10 6 19 0 29ZM22 30C10 28 4 20 2 11c12 1 18 9 20 19Zm8 0c12-2 18-10 20-19-12 1-18 9-20 19Z"/>
          </svg>
        </div>
        <h1>${setup ? 'Прва сметка' : 'Добредојде'}</h1>
        <p class="sub">${setup ? 'Создај сметка за директорот.' : 'Најави се со твојата сметка.'}</p>
        <form id="authform">
          <div class="field">
            <label for="auth-username">Корисничко име</label>
            <div class="auth-input">
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="7.5" r="4"/><path d="M4.5 21v-1a7.5 6 0 0 1 15 0v1"/></svg>
              <input id="auth-username" name="username" autocomplete="username" autocapitalize="none"
                placeholder="Внеси корисничко име" required>
            </div>
          </div>
          <div class="field">
            <label for="auth-password">Лозинка</label>
            <div class="auth-input password-wrap">
              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4.5" y="10" width="15" height="11.5" rx="2.5"/><path d="M7.5 10V7a4.5 4.5 0 0 1 9 0v3M12 14.5V17"/></svg>
              <input id="auth-password" name="password" type="password" placeholder="Внеси лозинка"
                autocomplete="${setup ? 'new-password' : 'current-password'}" required>
              <button class="password-toggle" type="button" data-password-toggle="auth-password"
                aria-label="Прикажи лозинка" aria-pressed="false" title="Прикажи лозинка">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/>
                  <circle cx="12" cy="12" r="3"/><path class="slash" d="m4 4 16 16"/>
                </svg>
              </button>
            </div>
          </div>
          <button type="submit" class="primary auth-submit">
            ${setup ? 'Создај сметка' : 'Најави се'}
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16m-6-6 6 6-6 6"/></svg>
          </button>
          <div id="auth-error" class="auth-error" role="alert"></div>
        </form>
        <div class="auth-security">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 4 5v6c0 5 3 8 8 11 5-3 8-6 8-11V5L12 2Z"/><path d="m8.5 12 2.5 2.5 4.5-5"/></svg>
          Пристап само за вработени
        </div>
      </div>
    </main>`;
  a.querySelectorAll('.auth-scene').forEach(bindLoginScene);
  brand(state.brand);
  bindPasswordToggles(a);
  $('#authform').onsubmit = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const submit = form.querySelector('.auth-submit');
    if (submit.disabled) return;
    submit.disabled = true;
    $('#auth-error').textContent = '';
    $('#auth-password').removeAttribute('aria-invalid');
    try {
      const d = await api(setup ? '/api/setup' : '/api/login', {
        method: 'POST',
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
      });
      await enter(d.user, { animate: true });
    } catch (x) {
      $('#auth-error').textContent = x.message;
      if (!setup && x.status === 401) passwordError($('#auth-password'));
    } finally {
      submit.disabled = false;
    }
  };
  if (returning) await revealLogin(a, app);
  app.classList.add('hidden');
  $('#content').innerHTML = '';
}

export async function enter(u, { animate = false } = {}) {
  state.user = u;
  state.voidFilters = {
    period: 'today',
    q: '',
  };
  state.shiftFilters = {
    fromLocal: '',
    toLocal: '',
  };
  state.shiftSavedId = null;
  state.priceFilters = {
    date: '',
    q: '',
  };
  state.priceSelectedId = null;
  state.attendanceFilters = {
    period: 'today',
    personId: '',
  };
  state.attendanceFeedback = null;
  state.salesFilters = {
    period: 'today',
    kind: 'all',
    q: '',
  };
  try {
    state.tableScope =
      localStorage.getItem('taverna-table-scope:' + u.id) === 'mine' ? 'mine' : 'all';
  } catch {
    state.tableScope = 'all';
  }
  state.selectedId = null;
  state.room = null;
  state.view = u.role === 'waiter' ? 'Маси и нарачки' : 'Преглед';
  $('#staff').textContent = u.name;
  $('#staffrole').textContent = `${roles[u.role]} · Најавен`;
  $('#avatar').textContent = u.name.slice(0, 2).toUpperCase();
  $('#mobile-role').textContent = roles[u.role];
  $('#account-menu-name').textContent = u.name;
  $('#account-menu-email').textContent = u.email;
  nav();
  await refresh();
  connect();
  await render();
  await revealWorkspace($('#auth'), $('#app'), animate);
  if (animate) welcomeTables();
}

export function setup() {
  $('#auth').innerHTML = skeleton('Се вчитува Таверна…', 'summary');
  api('/api/status')
    .then((x) => { state.brand=x.brand; return x; })
    .then((x) =>
      x.setupRequired
        ? authScreen(true)
        : api('/api/me')
            .then((x) => enter(x.user))
            .catch(() => authScreen(false)),
    )
    .catch(() => authScreen(false));
}
