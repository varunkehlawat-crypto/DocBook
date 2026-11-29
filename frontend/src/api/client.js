const API_BASE = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '');
const STORAGE_KEY = 'docbook_session';
const EXPIRY_LEEWAY_MS = 10_000;

const listeners = new Set();
let refreshInFlight = null;

export class ApiError extends Error {
  constructor(message, status, data) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
    this.fieldErrors = data?.errors || {};
  }
}

export function getSession() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveSession(session) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  listeners.forEach((fn) => fn(session));
}

export function clearSession() {
  localStorage.removeItem(STORAGE_KEY);
  listeners.forEach((fn) => fn(null));
}

export function subscribeSession(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function isExpired(token) {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return payload.exp * 1000 - EXPIRY_LEEWAY_MS < Date.now();
  } catch {
    return true;
  }
}

async function parseBody(response) {
  const type = response.headers.get('content-type') || '';
  if (!type.includes('application/json')) return null;
  try {
    return await response.json();
  } catch {
    return null;
  }
}

async function send(path, { method = 'GET', body, token, signal }) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  try {
    return await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new ApiError('Cannot reach the DocBook server. Please try again shortly.', 0);
  }
}

// Only one refresh request runs at a time; parallel 401s wait for the same promise.
function refreshTokens() {
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      const session = getSession();
      if (!session?.refreshToken) throw new ApiError('Not signed in', 401);

      const response = await send('/auth/refresh', {
        method: 'POST',
        body: { refreshToken: session.refreshToken },
      });
      const data = await parseBody(response);
      if (!response.ok) throw new ApiError(data?.message || 'Session expired', response.status);

      saveSession({
        user: data.user || session.user,
        accessToken: data.accessToken,
        refreshToken: data.refreshToken || session.refreshToken,
      });
      return data.accessToken;
    })().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

async function getValidAccessToken() {
  const session = getSession();
  if (!session?.accessToken) return null;
  if (!isExpired(session.accessToken)) return session.accessToken;
  try {
    return await refreshTokens();
  } catch {
    clearSession();
    throw new ApiError('Your session has expired. Please sign in again.', 401);
  }
}

/**
 * Fetch wrapper for the DocBook API.
 * `auth: false` skips the Authorization header and the refresh/retry logic (login, register...).
 */
export async function apiRequest(path, { method = 'GET', body, auth = true, signal } = {}) {
  let token = auth ? await getValidAccessToken() : null;
  let response = await send(path, { method, body, token, signal });

  if (response.status === 401 && auth && token) {
    try {
      token = await refreshTokens();
    } catch {
      clearSession();
      throw new ApiError('Your session has expired. Please sign in again.', 401);
    }
    response = await send(path, { method, body, token, signal });
  }

  const data = await parseBody(response);
  if (!response.ok) {
    if (response.status === 401 && auth) clearSession();
    throw new ApiError(
      data?.message || `Request failed with status ${response.status}`,
      response.status,
      data
    );
  }
  return data;
}

export const api = {
  get: (path, options) => apiRequest(path, { ...options, method: 'GET' }),
  post: (path, body, options) => apiRequest(path, { ...options, method: 'POST', body }),
  put: (path, body, options) => apiRequest(path, { ...options, method: 'PUT', body }),
  patch: (path, body, options) => apiRequest(path, { ...options, method: 'PATCH', body }),
};
