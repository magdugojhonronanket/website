// Every call to the PHP API goes through this file.
// Dev: vite.config.js forwards /api to Laragon.
// Production: /api is proxied by Vercel (vercel.json) to the AwardSpace API.
// VITE_API_URL can override both, e.g. https://api.example.com/api (no trailing slash).

// HatidFile API configuration
// Development: Laragon
// Production: AwardSpace PHP API

const DEV_API = '/api';

const PROD_API = 'https://hatidfile.atwebpages.com/api';

const BASE = (
  import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV ? DEV_API : PROD_API)
).replace(/\/+$/, '');


export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

// App.jsx registers a function here so any 401 (session ended) sends the user back to login.
let onAuthLost = null;
export const onUnauthorized = (fn) => { onAuthLost = fn; };

async function request(file, { method = 'GET', params, body } = {}) {
  const clean = Object.entries(params || {}).filter(([, v]) => v !== '' && v != null);
  const qs = clean.length ? '?' + new URLSearchParams(clean) : '';

  let res;
  let text = '';
  let data = null;

  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      res = await fetch(`${BASE}/${file}.php${qs}`, {
        method,
        credentials: 'include', // sends the login cookie
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch (err) {
      console.error('API fetch failed:', `${BASE}/${file}.php`, err);
      const devHint = 'Cannot reach the server. Check that Laragon (Apache and MySQL) is running.';
      const liveHint = 'Cannot reach the server. Check your internet connection and try again.';
      throw new ApiError(import.meta.env.DEV ? devHint : liveHint, 0);
    }

    // Read the body as text first, so a PHP error page or a proxy error can still be shown.
    text = '';
    data = null;
    try {
      text = await res.text();
      data = text ? JSON.parse(text) : null;
    } catch { /* the server sent something that is not JSON */ }

    // 502 from the Vercel proxy: the request never reached PHP.
    // GET is always safe to retry; POST/PUT/DELETE only when it is clearly a DNS error.
    const dnsFail =
      text.includes('DNS_HOSTNAME_NOT_FOUND') ||
      res.headers.get('x-vercel-error') === 'DNS_HOSTNAME_NOT_FOUND';
    const proxyDnsFail = res.status === 502 && (method === 'GET' || dnsFail);
    if (!proxyDnsFail || attempt === 3) break;
    await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
  }

  if (!res.ok) {
    if (res.status === 401 && file !== 'login' && file !== 'register' && onAuthLost) onAuthLost();
    // Prefer the API's own message; otherwise show the first part of whatever the server sent.
    // A host can also answer with { error: { message } }, so only use strings here.
    const raw = text ? text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200) : '';
    const field = data?.error;
    const apiMsg = typeof field === 'string' ? field : typeof field?.message === 'string' ? field.message : '';
    throw new ApiError(apiMsg || raw || `Request failed (${res.status})`, res.status);
  }
  return data;
}

export const api = {
  login:    (username, password) => request('login', { method: 'POST', body: { username, password } }),
  register: (name, username, password) => request('register', { method: 'POST', body: { name, username, password } }),
  logout:   () => request('logout', { method: 'POST' }),
  me:       () => request('me'),

  // Generic CRUD for slots, vehicles, reservations, users
  list:   (resource, params) => request(resource, { params }),
  create: (resource, body) => request(resource, { method: 'POST', body }),
  update: (resource, id, body) => request(resource, { method: 'PUT', params: { id }, body }),
  remove: (resource, id) => request(resource, { method: 'DELETE', params: { id } }),

  // lot.php: the live state of every parking slot
  lot: () => request('lot'),

  // settings.php has no id (one row)
  settings:     () => request('settings'),
  saveSettings: (body) => request('settings', { method: 'PUT', body }),
};