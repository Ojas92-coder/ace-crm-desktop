import auth from './auth';

const API_ORIGIN = (import.meta.env.VITE_API_ORIGIN || 'http://localhost:5000').replace(/\/$/, '');

export function resolveUrl(input) {
  if (typeof input === 'string' && API_ORIGIN && (input.startsWith('/api') || input.startsWith('/uploads'))) {
    return `${API_ORIGIN}${input}`;
  }
  return input;
}

const UNWRAP_KEYS = new Set([
  'clients',
  'client',
  'users',
  'user',
  'projects',
  'project',
  'artifacts',
  'artifact',
  'tasks',
  'task',
  'activities',
  'meetings',
  'onboardings',
  'onboarding',
  'conversations',
  'conversation',
  'messages',
  'message',
  'content',
  'events',
  'channels',
  'employees',
  'submissions',
]);

function addMongoIdAlias(val) {
  if (Array.isArray(val)) return val.map(addMongoIdAlias);
  if (val && typeof val === 'object') {
    if (val.id !== undefined && val._id === undefined) {
      val._id = val.id;
    }
    return val;
  }
  return val;
}

function wrapResponse(res) {
  const originalJson = res.json.bind(res);
  res.json = async () => {
    const data = await originalJson();
    if (data && typeof data === 'object' && !Array.isArray(data) && data.ok === true) {
      const keys = Object.keys(data).filter((k) => k !== 'ok');
      if (keys.length === 1 && UNWRAP_KEYS.has(keys[0])) {
        return addMongoIdAlias(data[keys[0]]);
      }
    }
    return data;
  };
  return res;
}

async function doRefresh() {
  const a = auth.getAuth();
  if (!a?.refresh) return null;
  try {
    const res = await fetch(resolveUrl('/api/auth/refresh'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: a.refresh }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    auth.setAuth({ token: data.token, refresh: data.refreshToken });
    return data;
  } catch {
    return null;
  }
}

export async function authFetch(input, init = {}) {
  const url = resolveUrl(input);
  const a = auth.getAuth();
  const headers = Object.assign({}, init.headers || {});
  if (a?.token) headers['Authorization'] = 'Bearer ' + a.token;

  let res = await fetch(url, Object.assign({}, init, { headers }));
  if (res.status !== 401) return wrapResponse(res);

  const refreshed = await doRefresh();
  if (!refreshed) {
    auth.clearAuth();
    window.location.hash = '#/login';
    throw new Error('Session expired');
  }

  const a2 = auth.getAuth();
  if (a2?.token) headers['Authorization'] = 'Bearer ' + a2.token;
  res = await fetch(url, Object.assign({}, init, { headers }));
  return wrapResponse(res);
}

export async function logout(refreshToken) {
  try {
    await fetch(resolveUrl('/api/auth/logout'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
  } catch {}
  auth.clearAuth();
  window.location.hash = '#/login';
}

export async function get(input) {
  const res = await authFetch(input);
  if (!res.ok) throw new Error(`GET ${input} failed (${res.status})`);
  return res.json();
}

export async function post(input, body = {}) {
  const res = await authFetch(input, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`POST ${input} failed (${res.status})`);
  return res.json();
}

export default { authFetch, logout, get, post };
