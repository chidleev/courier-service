/** Тонкий клиент HTTP API Courier Service. */

export const config = window.PLATFORM_CONFIG || {
  courierApi: 'http://localhost:3000',
};

export class ApiError extends Error {
  constructor(message, { status = 0, body = null, details = [] } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
    this.details = details;
  }
}

let unauthorizedHandler = null;

/** Вызывается при 401 от запроса с токеном: сессия истекла. */
export function onUnauthorized(handler) {
  unauthorizedHandler = handler;
}

function errorDetails(body) {
  const details = body?.error?.details;
  if (!Array.isArray(details)) return [];
  return details.map((item) => item.message || item.field).filter(Boolean);
}

function errorMessage(body, status) {
  const message = body?.error?.message;
  if (message) return message;
  if (status === 403) return 'Недостаточно прав для этого действия';
  if (status === 404) return 'Запись не найдена';
  if (status === 409) return 'Действие больше недоступно — обновите данные';
  if (status === 429) return 'Слишком много запросов. Попробуйте через минуту';
  if (status >= 500) return 'Сервис временно недоступен';
  return `Запрос завершился с ошибкой HTTP ${status}`;
}

/**
 * Выполняет запрос и возвращает распарсенный ответ.
 * Для 204 возвращает null.
 */
async function request(path, options = {}) {
  const {
    method = 'GET',
    body,
    token,
    signal,
    timeout = 12000,
    unauthorized = true,
    raw = false,
  } = options;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort('timeout'), timeout);
  const onAbort = () => controller.abort('external');
  signal?.addEventListener('abort', onAbort, { once: true });

  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  try {
    const response = await fetch(config.courierApi + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
      cache: 'no-store',
    });

    const text = await response.text();
    let parsed = null;
    if (text) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = text;
      }
    }

    if (!response.ok) {
      if (response.status === 401 && token && unauthorized) {
        unauthorizedHandler?.();
      }
      throw new ApiError(errorMessage(parsed, response.status), {
        status: response.status,
        body: parsed,
        details: errorDetails(parsed),
      });
    }

    return raw ? { body: parsed, response } : parsed;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error.name === 'AbortError' || controller.signal.aborted) {
      if (signal?.aborted) {
        const aborted = new ApiError('Запрос отменён');
        aborted.name = 'AbortError';
        throw aborted;
      }
      throw new ApiError(`Сервис не ответил за ${Math.round(timeout / 1000)} секунд`, {
        status: 0,
      });
    }
    throw new ApiError('Не удалось связаться с сервисом. Проверьте подключение к сети', {
      status: 0,
    });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

function query(params) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      search.set(key, String(value));
    }
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

export const api = {
  config,

  /** Проверка Courier Service. */
  async health({ signal } = {}) {
    return request('/health', { timeout: 5000, signal, unauthorized: false });
  },

  /** Проверка Order Service через Courier Service (без CORS). */
  async orderHealth({ signal } = {}) {
    return request('/health/order', { timeout: 6000, signal, unauthorized: false });
  },

  login(credentials, { signal } = {}) {
    return request('/api/v1/auth/login', {
      method: 'POST',
      body: credentials,
      signal,
      unauthorized: false,
    });
  },

  register(payload, { signal } = {}) {
    return request('/api/v1/auth/register', {
      method: 'POST',
      body: payload,
      signal,
      unauthorized: false,
    });
  },

  me({ token, signal } = {}) {
    return request('/api/v1/couriers/me', { token, signal });
  },

  setCourierStatus(status, { token, signal } = {}) {
    return request('/api/v1/couriers/me/status', {
      method: 'PATCH',
      token,
      signal,
      body: { status },
    });
  },

  updateLocation({ latitude, longitude }, { token, signal } = {}) {
    return request('/api/v1/couriers/me/location', {
      method: 'PUT',
      token,
      signal,
      body: { latitude, longitude },
    });
  },

  currentDelivery({ token, signal } = {}) {
    return request('/api/v1/deliveries/current', {
      token,
      signal,
      raw: true,
    }).then(({ body }) => (body && typeof body === 'object' ? body : null));
  },

  availableDeliveries({ token, limit = 10, signal } = {}) {
    return request(`/api/v1/deliveries/available${query({ limit })}`, {
      token,
      signal,
    });
  },

  listDeliveries({ token, status, limit = 20, offset = 0, signal } = {}) {
    return request(`/api/v1/deliveries${query({ status, limit, offset })}`, {
      token,
      signal,
    });
  },

  getDelivery(id, { token, signal } = {}) {
    return request(`/api/v1/deliveries/${encodeURIComponent(id)}`, {
      token,
      signal,
    });
  },

  deliveryAction(id, action, { token, body, signal } = {}) {
    return request(`/api/v1/deliveries/${encodeURIComponent(id)}/${action}`, {
      method: 'POST',
      token,
      body,
      signal,
    });
  },
};

/** Понятное сообщение об ошибке для интерфейса. */
export function apiErrorMessage(error) {
  if (error instanceof ApiError) {
    if (error.details.length) return error.details.join('; ');
    return error.message;
  }
  return error?.message || 'Неизвестная ошибка';
}
