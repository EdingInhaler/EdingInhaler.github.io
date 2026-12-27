export const SESSION_COOKIE_NAME = 'schach_sid';

const DEFAULT_ALLOWED_ORIGINS = new Set([
  'https://schach.terfens.me',
  'https://terfens.me',
  'https://www.terfens.me'
]);

export const parseExtraOrigins = (raw) => {
  if (!raw || typeof raw !== 'string') return [];
  return raw
    .split(',')
    .map((entry) => entry.trim().replace(/\/+$/, ''))
    .filter(Boolean);
};

export const isAllowedOrigin = (
  origin,
  extraOrigins = [],
  { allowLocalhost = process.env.NODE_ENV !== 'production' } = {}
) => {
  if (!origin || typeof origin !== 'string') return true;
  const normalized = origin.trim().replace(/\/+$/, '');
  if (!normalized) return true;
  if (DEFAULT_ALLOWED_ORIGINS.has(normalized)) return true;

  for (const extra of extraOrigins) {
    if (normalized === extra.trim().replace(/\/+$/, '')) return true;
  }

  if (allowLocalhost) {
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
  }
  return false;
};

const SAFE_HTTP_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export const isAllowedHttpMutation = (request, extraOrigins = [], options = {}) => {
  const method = String(request?.method || 'GET').toUpperCase();
  if (SAFE_HTTP_METHODS.has(method)) return true;

  const secFetchSite = String(request?.headers?.['sec-fetch-site'] || '').trim().toLowerCase();
  if (secFetchSite === 'cross-site') return false;

  const originHeader = String(request?.headers?.origin || '').trim();
  if (originHeader) {
    return isAllowedOrigin(originHeader, extraOrigins, options);
  }

  const refererHeader = String(request?.headers?.referer || '').trim();
  if (refererHeader) {
    try {
      return isAllowedOrigin(new URL(refererHeader).origin, extraOrigins, options);
    } catch {
      return false;
    }
  }

  if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
    return false;
  }
  // Preserve compatibility for non-browser API clients without Origin/Referer/Sec-Fetch-Site
  return true;
};

export const normalizeIp = (raw) => {
  const s = String(raw || '').trim();
  if (!s) return '';
  return s.startsWith('::ffff:') ? s.slice(7) : s;
};

const isTrustedProxyIp = (ip) => {
  if (!ip) return false;
  if (ip === '127.0.0.1' || ip === '::1') return true;
  if (ip.startsWith('10.') || ip.startsWith('192.168.')) return true;
  const m172 = /^172\.(\d{1,3})\./.exec(ip);
  if (m172) {
    const second = Number(m172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
};

export const getClientIp = (request) => {
  const normRemote = normalizeIp(request?.socket?.remoteAddress);
  if (isTrustedProxyIp(normRemote)) {
    const cfIp = normalizeIp(request?.headers?.['cf-connecting-ip']);
    if (cfIp) return cfIp;
    const xff = String(request?.headers?.['x-forwarded-for'] || '').trim();
    if (xff) {
      const parts = xff.split(',').map((p) => normalizeIp(p)).filter(Boolean);
      if (parts.length > 0) return parts[parts.length - 1];
    }
  }
  return normalizeIp(request?.ip) || normRemote || 'unknown';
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

export const resolveCookieDomain = (request, configuredDomain) => {
  const raw = String(configuredDomain || '').trim().toLowerCase();
  if (!raw || !/^\.?[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(raw)) return '';
  const host = String(request?.headers?.['x-forwarded-host'] || request?.headers?.host || '')
    .split(',')[0]
    .trim()
    .split(':')[0]
    .toLowerCase();
  if (!host || host === 'localhost' || host === '127.0.0.1' || host === '[::1]') return '';
  const bare = raw.startsWith('.') ? raw.slice(1) : raw;
  if (host === bare || host.endsWith(`.${bare}`)) {
    return `.${bare}`;
  }
  return '';
};

export const buildSessionCookie = (token, { secure = false, maxAgeSec = 30 * 86400, domain = '' } = {}) => {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.max(0, Math.floor(maxAgeSec))}`
  ];
  if (domain) parts.push(`Domain=${domain}`);
  if (secure) parts.push('Secure');
  return parts.join('; ');
};

export const clearSessionCookie = ({ secure = false, domain = '' } = {}) => {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0'
  ];
  if (domain) parts.push(`Domain=${domain}`);
  if (secure) parts.push('Secure');
  return parts.join('; ');
};

export const createRateLimiter = ({ windowMs = 10000, max = 30, maxKeys = 10000 } = {}) => {
  const hits = new Map();

  const prune = (now) => {
    const cutoff = now - windowMs;
    for (const [key, timestamps] of hits.entries()) {
      const kept = timestamps.filter((t) => t > cutoff);
      if (kept.length === 0) hits.delete(key);
      else hits.set(key, kept);
    }
  };

  const cleanupTimer = setInterval(() => prune(Date.now()), Math.max(windowMs, 15000));
  cleanupTimer.unref?.();

  return {
    check(key) {
      const id = String(key || 'anon');
      const now = Date.now();
      const cutoff = now - windowMs;
      if (!hits.has(id) && hits.size >= maxKeys) {
        prune(now);
        if (hits.size >= maxKeys) {
          const oldestKey = hits.keys().next().value;
          if (oldestKey !== undefined) hits.delete(oldestKey);
        }
      }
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
