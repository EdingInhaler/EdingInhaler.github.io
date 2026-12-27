import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createRateLimiter, getClientIp, isAllowedHttpMutation, normalizeIp, parseCookies, sanitizeText } from '../security.js';

const adminDir = dirname(fileURLToPath(import.meta.url));
const ADMIN_COOKIE_NAME = 'schach_admin_sid';
const ADMIN_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const RESERVED_PREFIXES = new Set(['api', 'socket.io', 'engine', 'vendor', 'icons', 'sw.js', 'manifest.webmanifest']);
const PATH_SLUG_RE = /^[A-Za-z0-9_-]{12,64}$/;
const IP_INPUT_RE = /^[0-9a-fA-F:.]{3,64}$/;

const sha256 = (value) => createHash('sha256').update(String(value ?? '')).digest();

export const normalizeAdminPath = (raw) => {
  if (typeof raw !== 'string') return '';
  const slug = raw.trim().replace(/^\/+|\/+$/g, '');
  if (!slug || !PATH_SLUG_RE.test(slug)) return '';
  if (RESERVED_PREFIXES.has(slug.toLowerCase())) return '';
  return slug;
};

const buildAdminCookie = (token, { mountPath, secure = false, maxAgeSec = ADMIN_SESSION_TTL_MS / 1000 } = {}) => {
  const parts = [
    `${ADMIN_COOKIE_NAME}=${encodeURIComponent(token)}`,
    `Path=/${mountPath}`,
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${Math.max(0, Math.floor(maxAgeSec))}`
  ];
  if (secure) parts.push('Secure');
  return parts.join('; ');
};

const clearAdminCookie = ({ mountPath, secure = false } = {}) => {
  const parts = [
    `${ADMIN_COOKIE_NAME}=`,
    `Path=/${mountPath}`,
    'HttpOnly',
    'SameSite=Strict',
    'Max-Age=0'
  ];
  if (secure) parts.push('Secure');
  return parts.join('; ');
};

export const createStealthAdminRouter = ({
  mountPath,
  adminToken,
  db,
  games,
  io,
  allowedOrigins = [],
  originOpts = {},
  isSecureRequest = () => false,
  maxAccountsPerIp = 1
}) => {
  const router = express.Router();
  const expectedTokenDigest = sha256(String(adminToken || '').trim());
  const sessions = new Map();
  const loginLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 5 });
  const apiLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 120 });

  const uiHtml = readFileSync(resolve(adminDir, 'admin-ui.html'), 'utf8').replaceAll('__BASE_PATH__', `/${mountPath}`);
  const uiCss = readFileSync(resolve(adminDir, 'admin-ui.css'), 'utf8');
  const uiJs = readFileSync(resolve(adminDir, 'admin-ui.js'), 'utf8');

  const pruneSessions = (now = Date.now()) => {
    for (const [tok, sess] of sessions.entries()) {
      if (!sess || sess.expiresAt <= now) sessions.delete(tok);
    }
  };
  const pruneTimer = setInterval(() => pruneSessions(), 5 * 60 * 1000);
  pruneTimer.unref?.();

  const getAdminSession = (request) => {
    const cookies = parseCookies(request.headers.cookie);
    const token = cookies[ADMIN_COOKIE_NAME];
    if (!token) return null;
    const sess = sessions.get(token);
    if (!sess || sess.expiresAt <= Date.now()) {
      sessions.delete(token);
      return null;
    }
    return { token, ...sess };
  };

  // Stealth security headers for every response inside the secret admin path
  router.use((_request, response, next) => {
    response.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
    response.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    response.setHeader('Pragma', 'no-cache');
    response.setHeader('Referrer-Policy', 'no-referrer');
    response.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
    );
    next();
  });

  router.use('/api', (request, response, next) => {
    if (!isAllowedHttpMutation(request, allowedOrigins, originOpts)) {
      response.status(403).json({ error: 'Ungültige Anfrage-Herkunft.' });
      return;
    }
    next();
  });

  const requireRateLimit = (limiter) => (request, response, next) => {
    const check = limiter.check(getClientIp(request));
    if (!check.allowed) {
      response.setHeader('Retry-After', String(check.retryAfterSec));
      response.status(429).json({ error: 'Zu viele Anfragen. Bitte warte kurz.' });
      return;
    }
    next();
  };

  const requireAdmin = (request, response, next) => {
    const sess = getAdminSession(request);
    if (!sess) {
      response.status(401).json({ error: 'Admin-Sitzung erforderlich.' });
      return;
    }
    request.adminSession = sess;
    next();
  };

  const audit = (request, action, target = '', details = '') => {
    try {
      db.recordAdminAudit({
        action,
        target,
        details,
        adminIp: getClientIp(request)
      });
    } catch (err) {
      console.error('Failed to record admin audit log:', err?.message || err);
    }
  };

  router.get('/', (_request, response) => {
    response.type('html').send(uiHtml);
  });

  router.get('/styles.css', (_request, response) => {
    response.type('text/css').send(uiCss);
  });

  router.get('/app.js', (_request, response) => {
    response.type('application/javascript').send(uiJs);
  });

  router.get('/api/me', requireRateLimit(apiLimiter), (request, response) => {
    response.json({ authenticated: Boolean(getAdminSession(request)) });
  });

  router.post('/api/login', requireRateLimit(loginLimiter), (request, response) => {
    const candidate = String(request.body?.token ?? '').trim();
    const candidateDigest = sha256(candidate);
    if (!candidate || !timingSafeEqual(candidateDigest, expectedTokenDigest)) {
      audit(request, 'admin_login_failed', '', 'Ungültiges Admin-Token');
      response.status(401).json({ error: 'Ungültiges Admin-Token.' });
      return;
    }
    pruneSessions();
    const token = randomBytes(32).toString('base64url');
    sessions.set(token, {
      expiresAt: Date.now() + ADMIN_SESSION_TTL_MS,
      ip: getClientIp(request)
    });
    audit(request, 'admin_login', 'admin', 'Anmeldung erfolgreich');
    response.setHeader('Set-Cookie', buildAdminCookie(token, { mountPath, secure: isSecureRequest(request) }));
    response.json({ ok: true });
  });

  router.post('/api/logout', requireRateLimit(apiLimiter), (request, response) => {
    const sess = getAdminSession(request);
    if (sess) {
      sessions.delete(sess.token);
      audit(request, 'admin_logout', 'admin', 'Abmeldung');
    }
    response.setHeader('Set-Cookie', clearAdminCookie({ mountPath, secure: isSecureRequest(request) }));
    response.json({ ok: true });
  });

  router.get('/api/overview', requireRateLimit(apiLimiter), requireAdmin, (_request, response) => {
    response.json({
      stats: db.getAdminOverviewStats(),
      config: {
        maxAccountsPerIp
      },
      live: {
        onlineSockets: io?.engine?.clientsCount ?? io?.sockets?.sockets?.size ?? 0,
        activeRooms: games.activeRoomCount(),
        queuedPlayers: games.queueCount(),
        uptimeSec: Math.floor(process.uptime())
      },
      rooms: games.listActiveRoomsForAdmin()
    });
  });

  router.get('/api/users', requireRateLimit(apiLimiter), requireAdmin, (request, response) => {
    const search = sanitizeText(request.query?.q || '', 40);
    response.json({ items: db.listUsersForAdmin({ search, limit: 150 }) });
  });

  router.get('/api/fairplay', requireRateLimit(apiLimiter), requireAdmin, (_request, response) => {
    response.json({
      flags: db.listFairPlayFlagsForAdmin(100),
      reports: db.listFairPlayReportsForAdmin(100)
    });
  });

  router.get('/api/audit', requireRateLimit(apiLimiter), requireAdmin, (_request, response) => {
    response.json({ items: db.listAdminAuditLog(100) });
  });

  router.get('/api/ip-bans', requireRateLimit(apiLimiter), requireAdmin, (_request, response) => {
    response.json({ items: db.listIpBans(200), maxAccountsPerIp });
  });

  router.post('/api/ip-bans', requireRateLimit(apiLimiter), requireAdmin, (request, response) => {
    const ip = normalizeIp(request.body?.ip || '');
    if (!IP_INPUT_RE.test(ip)) {
      response.status(400).json({ error: 'Ungültige IP-Adresse.' });
      return;
    }
    const reason = sanitizeText(request.body?.reason || '', 160);
    const rawHours = request.body?.durationHours;
    const durationHours = rawHours === null || rawHours === undefined || rawHours === ''
      ? null
      : Number(rawHours);
    if (durationHours !== null && (!Number.isFinite(durationHours) || durationHours < 1 || durationHours > 8760)) {
      response.status(400).json({ error: 'Ungültige Sperrdauer (1–8760 Stunden).' });
      return;
    }
    const ban = db.addIpBan({ ip, reason, durationHours });
    const disconnected = games.disconnectIpSockets(
      ip,
      reason ? `Diese IP-Adresse wurde gesperrt: ${reason}` : 'Diese IP-Adresse wurde gesperrt.'
    );
    audit(request, 'ip_ban', ip, reason || (durationHours ? `${durationHours}h` : 'permanent'));
    response.status(201).json({ ban, disconnected });
  });

  router.delete('/api/ip-bans/:id', requireRateLimit(apiLimiter), requireAdmin, (request, response) => {
    const removed = db.removeIpBan(Number(request.params.id));
    if (!removed) {
      response.status(404).json({ error: 'IP-Ban nicht gefunden.' });
      return;
    }
    audit(request, 'ip_unban', removed.ip, `id=${removed.id}`);
    response.json({ ok: true, removed });
  });

  router.post('/api/users/:id/restrict', requireRateLimit(apiLimiter), requireAdmin, (request, response) => {
    const userId = Number(request.params.id);
    const restricted = Boolean(request.body?.restricted);
    const user = db.setUserFairPlayRestricted(userId, restricted);
    if (!user) {
      response.status(404).json({ error: 'Benutzer nicht gefunden.' });
      return;
    }
    audit(request, restricted ? 'user_restrict' : 'user_unrestrict', user.username, `id=${user.id}`);
    response.json({ user });
  });

  router.post('/api/users/:id/ban', requireRateLimit(apiLimiter), requireAdmin, (request, response) => {
    const userId = Number(request.params.id);
    const banned = Boolean(request.body?.banned);
    const banIp = Boolean(request.body?.banIp);
    const reason = sanitizeText(request.body?.reason || '', 160);
    const ips = banned && banIp ? db.getUserAdminIps(userId) : null;
    const user = db.setUserBanned(userId, banned, reason);
    if (!user) {
      response.status(404).json({ error: 'Benutzer nicht gefunden.' });
      return;
    }
    let disconnected = banned
      ? games.disconnectUserSockets(user.id, reason ? `Konto gesperrt: ${reason}` : 'Dein Konto wurde gesperrt.')
      : 0;
    let bannedIp = null;
    if (banned && banIp && ips) {
      const targetIp = normalizeIp(ips.lastIp || ips.registeredIp);
      if (targetIp && IP_INPUT_RE.test(targetIp)) {
        bannedIp = db.addIpBan({ ip: targetIp, reason: reason || `Account-Ban (${user.username})`, durationHours: null });
        disconnected += games.disconnectIpSockets(
          targetIp,
          reason ? `Diese IP-Adresse wurde gesperrt: ${reason}` : 'Diese IP-Adresse wurde gesperrt.'
        );
        audit(request, 'ip_ban', targetIp, `Mit Konto ${user.username} gesperrt`);
      }
    }
    audit(request, banned ? 'user_ban' : 'user_unban', user.username, reason || `id=${user.id}`);
    response.json({ user, disconnected, bannedIp });
  });

  router.post('/api/users/:id/clear-flags', requireRateLimit(apiLimiter), requireAdmin, (request, response) => {
    const userId = Number(request.params.id);
    const user = db.clearUserFairPlayFlags(userId);
    if (!user) {
      response.status(404).json({ error: 'Benutzer nicht gefunden.' });
      return;
    }
    audit(request, 'user_clear_flags', user.username, `id=${user.id}`);
    response.json({ user });
  });

  router.post('/api/users/:id/kick', requireRateLimit(apiLimiter), requireAdmin, (request, response) => {
    const userId = Number(request.params.id);
    const user = db.getUserPublicById(userId);
    if (!user) {
      response.status(404).json({ error: 'Benutzer nicht gefunden.' });
      return;
    }
    const revoked = db.revokeUserSessions(user.id);
    const disconnected = games.disconnectUserSockets(user.id, 'Deine Sitzung wurde von einem Administrator beendet.');
    audit(request, 'user_kick', user.username, `sessions=${revoked}, sockets=${disconnected}`);
    response.json({ ok: true, revoked, disconnected });
  });

  router.delete('/api/users/:id', requireRateLimit(apiLimiter), requireAdmin, (request, response) => {
    const userId = Number(request.params.id);
    const user = db.getUserPublicById(userId);
    if (!user) {
      response.status(404).json({ error: 'Benutzer nicht gefunden.' });
      return;
    }
    games.disconnectUserSockets(user.id, 'Dieses Konto wurde entfernt.');
    const deleted = db.deleteUserById(user.id);
    if (!deleted) {
      response.status(404).json({ error: 'Benutzer nicht gefunden.' });
      return;
    }
    audit(request, 'user_delete', user.username, `id=${user.id}`);
    response.json({ ok: true });
  });

  router.post('/api/reports/:id/status', requireRateLimit(apiLimiter), requireAdmin, (request, response) => {
    const reportId = Number(request.params.id);
    const status = String(request.body?.status || '').trim();
    if (!['open', 'reviewed', 'dismissed'].includes(status)) {
      response.status(400).json({ error: 'Ungültiger Status.' });
      return;
    }
    const report = db.updateFairPlayReportStatus(reportId, status);
    if (!report) {
      response.status(404).json({ error: 'Meldung nicht gefunden.' });
      return;
    }
    audit(request, 'report_status', `#${report.id} (${report.gameId})`, `status=${status}`);
    response.json({ report });
  });

  router.post('/api/rooms/:id/abort', requireRateLimit(apiLimiter), requireAdmin, (request, response) => {
    const roomId = sanitizeText(request.params.id || '', 24).toUpperCase();
    const ok = games.forceAbortGame(roomId, 'admin_abort');
    if (!ok) {
      response.status(404).json({ error: 'Aktiver Raum nicht gefunden.' });
      return;
    }
    audit(request, 'room_abort', roomId, 'Von Admin abgebrochen');
    response.json({ ok: true });
  });

  router.use('/api', (_request, response) => {
    response.status(404).json({ error: 'Not found' });
  });

  const dispose = () => {
    clearInterval(pruneTimer);
    sessions.clear();
    loginLimiter.dispose();
    apiLimiter.dispose();
  };

  return { router, dispose };
};
