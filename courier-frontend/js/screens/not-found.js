/** Заглушка для неизвестного hash-маршрута. */
export const title = 'Страница не найдена';

export function render() {
  return `
    <h1>Страница не найдена</h1>
    <p>Такой страницы нет.</p>
    <p><a href="#/">На главную</a></p>
  `;
}

export function init() {}
