const API_BASE = import.meta.env.VITE_API_URL || '';

export const OWNER_TOKEN_KEY = 'vyapaarai_token';
export const CUSTOMER_TOKEN_KEY = 'vyapaarai_customer_token';
export const GUEST_MODE_KEY = 'vyapaarai_guest_mode';

function resolveToken(path, authScope) {
  if (authScope === 'none') return null;
  if (authScope === 'owner') return localStorage.getItem(OWNER_TOKEN_KEY);
  if (authScope === 'customer') return localStorage.getItem(CUSTOMER_TOKEN_KEY);
  if (authScope === 'optionalCustomer') return localStorage.getItem(CUSTOMER_TOKEN_KEY);

  // Auto-detect based on route prefix
  if (path.startsWith('/api/customer')) {
    return localStorage.getItem(CUSTOMER_TOKEN_KEY);
  }
  if (path.startsWith('/api/owner') || path.startsWith('/api/system')) {
    return localStorage.getItem(OWNER_TOKEN_KEY);
  }
  return localStorage.getItem(OWNER_TOKEN_KEY) || localStorage.getItem(CUSTOMER_TOKEN_KEY);
}

export async function apiRequest(path, options = {}) {
  const { skipAuth = false, authScope = 'auto', headers: extraHeaders = {}, ...fetchOpts } = options;
  const token = skipAuth ? null : resolveToken(path, authScope);

  const headers = {
    ...(options.isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...extraHeaders,
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...fetchOpts,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || data.message || `Request failed (${res.status})`);
    err.status = res.status;
    err.code = data.code;
    err.details = data.details;
    throw err;
  }
  return data;
}

export const formatINR = (amount) => {
  const num = Number(amount) || 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(num);
};

export const formatDurationMs = (ms) => {
  const val = Number(ms) || 0;
  if (val < 1000) return `${val} ms`;
  const sec = Math.round(val / 1000);
  if (sec < 60) return `${sec}s`;
  const mins = Math.floor(sec / 60);
  const remSec = sec % 60;
  return remSec > 0 ? `${mins}m ${remSec}s` : `${mins}m`;
};
