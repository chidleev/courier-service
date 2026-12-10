/**
 * Точка входа SPA курьера: hash-роутинг, оболочка приложения и монтирование
 * экранов. Каждый экран – модуль с render() и init(); init() может вернуть
 * cleanup-функцию, которая вызывается при переходе на другой маршрут.
 */
import { onUnauthorized } from './api.js?v=4';
import { refreshHealth } from './health.js?v=4';
import { store } from './store.js?v=4';
import { courierMeta, esc, flash } from './ui.js?v=4';

import * as authScreen from './screens/auth.js?v=4';
import * as shiftScreen from './screens/shift.js?v=4';
import * as deliveryScreen from './screens/delivery.js?v=4';
import * as historyScreen from './screens/history.js?v=4';
import * as profileScreen from './screens/profile.js?v=4';
import * as notFoundScreen from './screens/not-found.js?v=4';

const app = document.getElementById('app');

/**
 * Таблица маршрутов. protected=true требует JWT; layout='auth' рисует экран
 * без общей шапки; nav задаёт подсветку пункта меню.
 */
const ROUTES = [
  { pattern: /^\/$/, screen: shiftScreen, nav: 'shift', title: 'Смена', protected: true },
  { pattern: /^\/login$/, screen: authScreen, layout: 'auth', mode: 'login', title: 'Вход', protected: false },
  { pattern: /^\/register$/, screen: authScreen, layout: 'auth', mode: 'register', title: 'Регистрация', protected: false },
  { pattern: /^\/history$/, screen: historyScreen, nav: 'history', title: 'История', protected: true },
  { pattern: /^\/profile$/, screen: profileScreen, nav: 'profile', title: 'Профиль', protected: true },
  { pattern: /^\/deliveries\/([^/]+)$/, screen: deliveryScreen, nav: 'shift', title: 'Доставка', protected: true },
];

let routeSeq = 0;
let activeScreen = null;
let shellReady = false;
let shellListenerAttached = false;
let pendingFlash = null;

function currentPath() {
  return window.location.hash.replace(/^#/, '') || '/';
}

function matchRoute(path) {
  for (const route of ROUTES) {
    const match = route.pattern.exec(path);
    if (match) {
      return {
        route,
        params: { id: match[1] ? decodeURIComponent(match[1]) : undefined },
      };
    }
  }
  return { route: null, params: {} };
}

/** Программный переход; replace не оставляет записи в истории браузера. */
function navigate(path, { replace = false } = {}) {
  const target = path.startsWith('/') ? path : `/${path}`;
  const hash = `#${target}`;
  if (replace) {
    if (window.location.hash === hash) renderRoute();
    else {
      history.replaceState(null, '', hash);
      renderRoute();
    }
  } else if (window.location.hash === hash) {
    renderRoute();
  } else {
    window.location.hash = hash;
  }
}

function setTitle(title) {
  document.title = title ? `${title} — FoodDelivery` : 'FoodDelivery';
}

function shellHtml() {
  const courier = store.courier;
  const meta = courierMeta(courier?.status);
  return `
    <header class="app-header">
      <div class="app-header-row">
        <div>
          <h1>FoodDelivery — доставки</h1>
          <p class="muted">
            Курьер: <span data-courier-name>${esc(courier?.name || '—')}</span>
            · <span data-courier-status>${esc(meta.label)}</span>
          </p>
        </div>
        <div>
          <button type="button" data-logout>Выйти</button>
        </div>
      </div>
      <nav class="main-nav">
        <a href="#/" data-nav="shift">Смена</a>
        <a href="#/history" data-nav="history">История</a>
        <a href="#/profile" data-nav="profile">Профиль</a>
        <a href="${esc(window.PLATFORM_CONFIG?.courierApi || '')}/api-docs" target="_blank" rel="noreferrer">Swagger UI</a>
      </nav>
      <hr>
      <div id="flash" class="flash" hidden></div>
    </header>
    <main id="screen"></main>
    <footer class="app-footer">
      <span data-health="courier" class="health">Courier Service: проверка…</span>
      <span data-health="order" class="health">Order Service: проверка…</span>
    </footer>
  `;
}

function paintShell(route) {
  if (!shellReady) return;
  const courier = store.courier;
  const meta = courierMeta(courier?.status);

  const name = document.querySelector('[data-courier-name]');
  if (name) name.textContent = courier?.name || '—';
  const status = document.querySelector('[data-courier-status]');
  if (status) status.textContent = meta.label;

  document.querySelectorAll('[data-nav]').forEach((link) => {
    const active = link.dataset.nav === route?.nav;
    link.classList.toggle('current', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
}

function mountShell() {
  app.innerHTML = shellHtml();
  shellReady = true;
  refreshHealth();

  if (!shellListenerAttached) {
    shellListenerAttached = true;
    app.addEventListener('click', (event) => {
      if (event.target.closest('[data-logout]')) {
        logout();
      }
    });
  }
}

function logout() {
  if (!store.token && !store.session) return;
  store.clear();
  pendingFlash = 'Вы вышли из аккаунта';
  navigate('/login', { replace: true });
}

function flushFlash() {
  if (!pendingFlash) return;
  flash(pendingFlash.message || pendingFlash, pendingFlash.type || 'ok');
  pendingFlash = null;
}

function showFatal(root, error, retry) {
  root.innerHTML = `
    <p class="error">Не удалось открыть страницу: ${esc(error?.message || 'ошибка')}</p>
    <p><button type="button" data-retry>Повторить</button></p>
  `;
  root.querySelector('[data-retry]')?.addEventListener('click', retry);
}

/**
 * Основной цикл отрисовки: отменяет прошлый экран, проверяет доступ,
 * собирает контекст (navigate/logout/signal) и вызывает render/init экрана.
 * routeSeq защищает от гонки, если пользователь быстро меняет hash.
 */
async function renderRoute() {
  const token = ++routeSeq;

  if (activeScreen?.controller) activeScreen.controller.abort();
  if (activeScreen?.cleanup) {
    try {
      activeScreen.cleanup();
    } catch {
      /* ignore */
    }
  }
  activeScreen = null;

  const path = currentPath();
  const { route, params } = matchRoute(path);

  if (!route) {
    if (!store.token) {
      store.rememberReturnTo(path);
      navigate('/login', { replace: true });
      return;
    }
    setTitle('Страница не найдена');
    if (!shellReady) mountShell();
    paintShell(null);
    const screen = document.getElementById('screen');
    if (screen) screen.innerHTML = notFoundScreen.render();
    flushFlash();
    return;
  }

  if (!route.protected && store.token) {
    navigate('/', { replace: true });
    return;
  }

  if (route.protected && !store.token) {
    store.rememberReturnTo(path);
    navigate('/login', { replace: true });
    return;
  }

  const controller = new AbortController();
  const ctx = {
    params,
    mode: route.mode,
    signal: controller.signal,
    navigate,
    logout,
    refreshHealth,
    refreshShell: () => paintShell(route),
  };
  activeScreen = { controller, cleanup: null };

  if (route.layout === 'auth') {
    shellReady = false;
    setTitle(route.title);
    app.innerHTML = route.screen.render(ctx);
    window.scrollTo({ top: 0 });
    try {
      const cleanup = await route.screen.init(ctx, app);
      if (token !== routeSeq) {
        cleanup?.();
        return;
      }
      activeScreen.cleanup = cleanup;
      flushFlash();
    } catch (error) {
      if (error.name === 'AbortError') return;
      showFatal(app, error, renderRoute);
    }
    return;
  }

  if (!shellReady) mountShell();
  paintShell(route);
  setTitle(route.title);

  const screen = document.getElementById('screen');
  screen.innerHTML = '';
  const view = document.createElement('div');
  view.innerHTML = route.screen.render(ctx);
  screen.appendChild(view);
  window.scrollTo({ top: 0 });

  try {
    const cleanup = await route.screen.init(ctx, view);
    if (token !== routeSeq) {
      cleanup?.();
      return;
    }
    activeScreen.cleanup = cleanup;
    flushFlash();
  } catch (error) {
    if (error.name === 'AbortError') return;
    showFatal(view, error, renderRoute);
  }
}

onUnauthorized(() => {
  if (!store.token) return;
  const path = currentPath();
  if (path !== '/login' && path !== '/register') store.rememberReturnTo(path);
  store.clear();
  pendingFlash = { message: 'Сессия истекла. Войдите снова', type: 'error' };
  navigate('/login', { replace: true });
});

window.addEventListener('hashchange', renderRoute);
window.addEventListener('offline', () => flash('Нет подключения к сети', 'error'));
window.addEventListener('online', () => {
  flash('Подключение восстановлено');
  refreshHealth();
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') refreshHealth();
});

setInterval(refreshHealth, 30000);
refreshHealth();

if (!window.location.hash) {
  history.replaceState(null, '', '#/');
}

renderRoute();
