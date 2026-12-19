/**
 * The only place that calls fetch(). Every service file goes through `api`.
 * Responses are JSON shaped like { success: true, ...data } or { success: false, message }.
 */
const BASE_URL = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
const API_URL = `${BASE_URL}/api`;
const TOKEN_KEY = 'cleancity_token';

export class ApiError extends Error {
  constructor(message, status = 0, data = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

let unauthorizedHandler = null;
/** AuthContext registers a callback here so an expired token logs the user out everywhere. */
export const setUnauthorizedHandler = (handler) => { unauthorizedHandler = handler; };

export const getToken = () => {
  try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (error) { return ''; }
};
export const setToken = (token) => {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch (error) { /* storage can be blocked in private mode; the session then lasts until reload */ }
};

/** Turns a stored path such as "/uploads/abc.jpg" into a URL the browser can load. */
export const assetUrl = (path) => {
  if (!path) return '';
  return /^https?:\/\//i.test(path) ? path : `${BASE_URL}${path}`;
};

function buildUrl(path, params) {
  const url = `${API_URL}${path}`;
  if (!params) return url;
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') query.append(key, String(value));
  });
  const text = query.toString();
  return text ? `${url}?${text}` : url;
}

async function request(method, path, { body, params, auth = true, signal } = {}) {
  const headers = { Accept: 'application/json' };
  const token = auth ? getToken() : '';
  if (token) headers.Authorization = `Bearer ${token}`;

  let payload;
  if (body instanceof FormData) {
    payload = body; // the browser sets the multipart boundary itself
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(buildUrl(path, params), { method, headers, body: payload, signal });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new ApiError('Cannot reach the CleanCity server. Please check that it is running and try again.');
  }

  let data = null;
  try { data = await response.json(); } catch (error) { data = null; }

  if (!response.ok) {
    if (response.status === 401 && token && unauthorizedHandler) unauthorizedHandler();
    throw new ApiError((data && data.message) || `Request failed (${response.status}).`, response.status, data);
  }
  return data;
}

export const api = {
  get: (path, options) => request('GET', path, options),
  post: (path, body, options) => request('POST', path, { ...options, body }),
  patch: (path, body, options) => request('PATCH', path, { ...options, body }),
  del: (path, options) => request('DELETE', path, options)
};
