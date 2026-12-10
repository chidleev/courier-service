/**
 * История доставок курьера: фильтры по статусу, постраничная загрузка
 * («Показать ещё») и обработка устаревших ответов через view.seq.
 */
import { api, apiErrorMessage } from '../api.js?v=4';
import { store } from '../store.js?v=4';
import {
  deliveriesWord,
  esc,
  formatDateTime,
  formatMinutes,
  setBusy,
  statusHtml,
} from '../ui.js?v=4';

export const title = 'История доставок';

const FILTERS = [
  { key: 'ALL', label: 'Все' },
  { key: 'COMPLETED', label: 'Завершённые' },
  { key: 'CANCELLED', label: 'Отменённые' },
];

export function render() {
  return `
    <h1>История доставок</h1>
    <div id="historyContent">Загрузка…</div>
  `;
}

export async function init(ctx, root) {
  const view = {
    filter: 'ALL',
    items: [],
    total: 0,
    offset: 0,
    hasMore: false,
    error: null,
    seq: 0,
  };

  const content = root.querySelector('#historyContent');

  const paint = () => {
    if (view.error) {
      content.innerHTML = `
        <p class="error">Не удалось загрузить историю: ${esc(apiErrorMessage(view.error))}</p>
        <p><button type="button" data-retry>Повторить</button></p>
      `;
      return;
    }

    const filters = FILTERS.map((filter) =>
      filter.key === view.filter
        ? `<b>${esc(filter.label)}</b>`
        : `<a href="#" data-filter="${filter.key}">${esc(filter.label)}</a>`
    ).join(' | ');

    let rows = '';
    if (!view.items.length) {
      rows = '<p class="empty">Доставок нет.</p>';
    } else {
      rows = `
        <table class="table">
          <thead>
            <tr>
              <th>Создана</th>
              <th>Ресторан</th>
              <th>Адрес доставки</th>
              <th>Статус</th>
              <th>Время</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            ${view.items
              .map(
                (item) => `
              <tr>
                <td>${esc(formatDateTime(item.createdAt))}</td>
                <td>${esc(item.pickupAddress)}</td>
                <td>${esc(item.deliveryAddress)}</td>
                <td>${statusHtml(item.status)}</td>
                <td>${esc(formatMinutes(item.estimatedMinutes))}</td>
                <td class="actions-cell"><a href="#/deliveries/${esc(item.id)}">Открыть</a></td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      `;
    }

    content.innerHTML = `
      <div class="toolbar">
        <span>Фильтр: ${filters}</span>
        <span class="spacer"></span>
        <button type="button" data-refresh>Обновить</button>
      </div>
      <p class="muted">Всего: ${view.total} ${deliveriesWord(view.total)}</p>
      ${rows}
      ${view.hasMore ? '<p><button type="button" data-more>Показать ещё</button></p>' : ''}
    `;
  };

  /** Загружает страницу истории; append=true добавляет к уже показанным. */
  const load = async ({ append = false, button = null } = {}) => {
    const requestId = ++view.seq;
    if (button) setBusy(button, true, 'Загрузка…');
    if (!append) {
      view.offset = 0;
      view.error = null;
    }
    try {
      const page = await api.listDeliveries({
        token: store.token,
        status: view.filter === 'ALL' ? undefined : view.filter,
        limit: 20,
        offset: view.offset,
        signal: ctx.signal,
      });
      if (requestId !== view.seq) return;
      const items = page.items || [];
      view.items = append ? [...view.items, ...items] : items;
      view.total = page.total || view.items.length;
      view.offset = view.items.length;
      view.hasMore = Boolean(page.hasMore);
      view.error = null;
    } catch (error) {
      if (error.name === 'AbortError' || ctx.signal?.aborted) return;
      if (requestId !== view.seq) return;
      view.error = error;
    } finally {
      if (requestId === view.seq) paint();
    }
  };

  root.addEventListener('click', async (event) => {
    const filter = event.target.closest('[data-filter]');
    if (filter) {
      event.preventDefault();
      if (view.filter === filter.dataset.filter) return;
      view.filter = filter.dataset.filter;
      view.items = [];
      view.total = 0;
      content.textContent = 'Загрузка…';
      await load();
      return;
    }

    const more = event.target.closest('[data-more]');
    if (more) {
      await load({ append: true, button: more });
      return;
    }

    if (event.target.closest('[data-retry]')) {
      content.textContent = 'Загрузка…';
      await load();
      return;
    }

    const refresh = event.target.closest('[data-refresh]');
    if (refresh) {
      await load({ button: refresh });
    }
  });

  await load();

  return () => {};
}
