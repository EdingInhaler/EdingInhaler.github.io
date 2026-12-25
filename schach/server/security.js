export const SESSION_COOKIE_NAME = 'schach_sid';

const DEFAULT_ALLOWED_ORIGINS = new Set([
  'https://schach.terfens.me'
]);

export const parseExtraOrigins = (raw) => {
  if (!raw || typeof raw !== 'string') return [];
  return raw
    .split(',')
    .map((entry) => entry.trim().replace(/\/+$/, ''))
    .filter(Boolean);
};

export const isAllowedOrigin = (origin, extraOrigins = []) => {
  if (!origin || typeof origin !== 'string') return true;
  const normalized = origin.trim().replace(/\/+$/, '');
  if (!normalized) return true;
  if (DEFAULT_ALLOWED_ORIGINS.has(normalized)) return true;

  for (const extra of extraOrigins) {
    if (normalized === extra.trim().replace(/\/+$/, '')) return true;
  }

  try {
    const parsed = new URL(normalized);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1' || parsed.hostname === '[::1]') {
        return true;
      }
    }
  } catch {
    return false;
  }
  return false;
};

const SAFE_HTTP_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export const isAllowedHttpMutation = (request, extraOrigins = []) => {
  const method = String(request?.method || 'GET').toUpperCase();
  if (SAFE_HTTP_METHODS.has(method)) return true;

  const secFetchSite = String(request?.headers?.['sec-fetch-site'] || '').trim().toLowerCase();
  if (secFetchSite === 'cross-site') return false;

  const originHeader = String(request?.headers?.origin || '').trim();
  if (originHeader) {
    return isAllowedOrigin(originHeader, extraOrigins);
  }

  const refererHeader = String(request?.headers?.referer || '').trim();
  if (refererHeader) {
    try {
      return isAllowedOrigin(new URL(refererHeader).origin, extraOrigins);
    } catch {
      return false;
    }
  }

  if (secFetchSite === 'same-origin') return true;
  // Preserve compatibility for non-browser API clients without Origin/Referer/Sec-Fetch-Site
  return true;
};

export const sanitizeText = (input, maxLen = 24) => {
  return String(input ?? '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, maxLen);
};

export const parseCookies = (header) => {
  const cookies = {};
  if (!header || typeof header !== 'string') return cookies;
  for (const part of header.split(';')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    const rawValue = part.slice(eqIndex + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(rawValue);
    } catch {
      cookies[key] = rawValue;
    }
  }
  return cookies;
};

export const buildSessionCookie = (token, { secure = false, maxAgeSec = 30 * 86400 } = {}) => {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.max(0, Math.floor(maxAgeSec))}`
  ];
  if (secure) parts.push('Secure');
  return parts.join('; ');
};

export const clearSessionCookie = ({ secure = false } = {}) => {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0'
  ];
  if (secure) parts.push('Secure');
  return parts.join('; ');
};

export const createRateLimiter = ({ windowMs = 10000, max = 30 } = {}) => {
  const hits = new Map();

  const cleanupTimer = setInterval(() => {
    const cutoff = Date.now() - windowMs;
    for (const [key, timestamps] of hits.entries()) {
      const kept = timestamps.filter((t) => t > cutoff);
      if (kept.length === 0) hits.delete(key);
      else hits.set(key, kept);
    }
  }, Math.max(windowMs, 15000));
  cleanupTimer.unref?.();

  return {
    check(key) {
      const id = String(key || 'anon');
      const now = Date.now();
      const cutoff = now - windowMs;
      const list = (hits.get(id) || []).filter((t) => t > cutoff);
      if (list.length >= max) {
        const retryAfterSec = Math.max(1, Math.ceil((list[0] + windowMs - now) / 1000));
        hits.set(id, list);
        return { allowed: false, retryAfterSec };
      }
      list.push(now);
      hits.set(id, list);
      return { allowed: true, retryAfterSec: 0 };
    },
    clear() {
      hits.clear();
    },
    dispose() {
      clearInterval(cleanupTimer);
      hits.clear();
    }
  };
};
