/**
 * Экран входа и регистрации курьера. После успешного ответа JWT и карточка
 * курьера сохраняются в store, затем выполняется переход на нужный экран.
 */
import { api, apiErrorMessage } from '../api.js?v=4';
import { store } from '../store.js?v=4';
import { esc, setBusy } from '../ui.js?v=4';

export const title = 'Вход';

function field({ name, label, type = 'text', autocomplete, placeholder, value = '' }) {
  return `
    <label>${esc(label)}
      <input
        name="${name}"
        type="${type}"
        value="${esc(value)}"
        placeholder="${esc(placeholder || '')}"
        ${autocomplete ? `autocomplete="${autocomplete}"` : ''}
        ${name === 'phone' ? 'inputmode="tel"' : ''}
      >
    </label>
  `;
}

export function render(ctx) {
  const isRegister = ctx.mode === 'register';
  return `
    <div class="auth-page">
      <header>
        <h1>FoodDelivery — ${isRegister ? 'регистрация' : 'вход'}</h1>
        <p class="muted">Курьерское приложение Courier Service</p>
      </header>
      <hr>

      <div id="flash" class="flash" hidden></div>

      <p class="auth-tabs">
        <a href="#/login" class="${isRegister ? '' : 'current'}">Вход</a>
        <a href="#/register" class="${isRegister ? 'current' : ''}">Регистрация</a>
      </p>

      <h2>${isRegister ? 'Новый курьер' : 'Курьер'}</h2>

      <form id="authForm" novalidate>
        ${isRegister ? field({ name: 'name', label: 'Имя', autocomplete: 'name', placeholder: 'Иван Петров' }) : ''}
        ${field({ name: 'phone', label: 'Телефон', autocomplete: 'username', placeholder: '+79001000001' })}
        ${field({
          name: 'password',
          label: 'Пароль',
          type: 'password',
          autocomplete: isRegister ? 'new-password' : 'current-password',
          placeholder: isRegister ? 'не менее 8 символов' : '',
        })}
        <p id="authError" class="error" hidden></p>
        <p>
          <button type="submit" id="authSubmit" class="primary">${isRegister ? 'Зарегистрироваться' : 'Войти'}</button>
          ${isRegister ? '' : '<button type="button" data-demo>Подставить демо-данные</button>'}
        </p>
      </form>

      ${
        isRegister
          ? ''
          : '<p class="muted">Демо-курьер: +79001000001, пароль Courier123!</p>'
      }

      <hr>
      <p>
        <span data-health="courier" class="health">Courier Service: проверка…</span><br>
        <span data-health="order" class="health">Order Service: проверка…</span>
      </p>
      <p class="muted"><a href="${esc(api.config.courierApi)}/api-docs" target="_blank" rel="noreferrer">Swagger UI</a></p>
    </div>
  `;
}

function validate(form, isRegister) {
  const name = String(form.elements.name?.value || '').trim();
  const phone = String(form.elements.phone.value || '').trim().replace(/[\s()-]/g, '');
  const password = String(form.elements.password.value || '');

  if (isRegister && name.length < 2) return 'Укажите имя (не менее 2 символов)';
  if (!/^\+?\d{10,15}$/.test(phone)) return 'Укажите телефон из 10–15 цифр';
  if (!password) return 'Введите пароль';
  if (isRegister && password.length < 8) return 'Пароль должен содержать не менее 8 символов';
  return null;
}

export async function init(ctx, root) {
  ctx.refreshHealth?.();

  const form = root.querySelector('#authForm');
  const submit = root.querySelector('#authSubmit');
  const errorElement = root.querySelector('#authError');
  const isRegister = ctx.mode === 'register';

  root.querySelector('[data-demo]')?.addEventListener('click', () => {
    form.elements.phone.value = '+79001000001';
    form.elements.password.value = 'Courier123!';
    form.elements.phone.focus();
  });

  form.addEventListener('input', () => {
    errorElement.hidden = true;
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const error = validate(form, isRegister);
    if (error) {
      errorElement.textContent = error;
      errorElement.hidden = false;
      return;
    }

    setBusy(submit, true, isRegister ? 'Регистрация…' : 'Вход…');
    try {
      const data = {
        name: String(form.elements.name?.value || '').trim(),
        phone: String(form.elements.phone.value || '').trim(),
        password: String(form.elements.password.value || ''),
      };
      const body = isRegister
        ? await api.register(data, { signal: ctx.signal })
        : await api.login(
            { phone: data.phone, password: data.password },
            { signal: ctx.signal }
          );

      store.setSession(body.token, body.courier);
      const destination = isRegister ? '/' : store.takeReturnTo();
      ctx.navigate(destination, { replace: true });
    } catch (requestError) {
      if (ctx.signal?.aborted) return;
      setBusy(submit, false);
      errorElement.textContent = apiErrorMessage(requestError);
      errorElement.hidden = false;
    }
  });
}
