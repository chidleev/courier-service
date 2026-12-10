/** Сессия курьера. */

const SESSION_KEY = 'fdflow.session.v1';
const RETURN_KEY = 'fdflow.returnTo.v1';

function readSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.token || !parsed?.courier) return null;
    return parsed;
  } catch {
    return null;
  }
}

export const store = {
  session: readSession(),

  get token() {
    return this.session?.token || null;
  },

  get courier() {
    return this.session?.courier || null;
  },

  setSession(token, courier) {
    this.session = { token, courier, savedAt: new Date().toISOString() };
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(this.session));
    } catch {
      /* без сохранения */
    }
  },

  updateCourier(courier) {
    if (!this.session) return;
    this.session = { ...this.session, courier };
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(this.session));
    } catch {
      /* без сохранения */
    }
  },

  clear() {
    this.session = null;
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch {
      /* без сохранения */
    }
  },

  rememberReturnTo(path) {
    try {
      sessionStorage.setItem(RETURN_KEY, path);
    } catch {
      /* без сохранения */
    }
  },

  takeReturnTo() {
    try {
      const path = sessionStorage.getItem(RETURN_KEY);
      sessionStorage.removeItem(RETURN_KEY);
      return path || '/';
    } catch {
      return '/';
    }
  },
};
