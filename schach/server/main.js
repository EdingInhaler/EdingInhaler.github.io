import 'dotenv/config';
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Server } from 'socket.io';
import { SchachDatabase, defaultDbPath } from './db.js';
import { createModApiRouter, createStealthAdminRouter, normalizeAdminPath } from './admin/admin-router.js';
import { VALID_CATEGORIES } from './elo.js';
import { GameManager } from './game-manager.js';
import {
  SESSION_COOKIE_NAME,
  buildSessionCookie,
  clearSessionCookie,
  createRateLimiter,
  getClientIp,
  isAllowedHttpMutation,
  isAllowedOrigin,
  parseCookies,
  parseExtraOrigins,
  resolveCookieDomain,
  sanitizeText
} from './security.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const builtClient = resolve(root, 'server/public');

const isSecureRequest = (request) => {
  if (request.secure) return true;
  const proto = String(request.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  return proto === 'https';
};

export const createServerApp = ({
  dbPath = defaultDbPath(),
  reconnectGraceMs,
  maxRooms,
  allowedOrigins = parseExtraOrigins(process.env.ALLOWED_ORIGINS),
  nodeEnv = process.env.NODE_ENV || 'development',
  requireAuthForSocket = true,
  adminPath = process.env.ADMIN_PATH || '',
  adminToken = process.env.ADMIN_TOKEN || '',
  maxAccountsPerIp = process.env.MAX_ACCOUNTS_PER_IP ?? '1',
  cookieDomain = process.env.COOKIE_DOMAIN || ''
} = {}) => {
  const allowLocalhost = nodeEnv !== 'production';
  const originOpts = { allowLocalhost };
  const configuredGrace = Number.parseInt(String(reconnectGraceMs ?? process.env.RECONNECT_GRACE_MS ?? '60000'), 10);
  const safeGraceMs = Number.isInteger(configuredGrace) ? Math.min(300000, Math.max(10000, configuredGrace)) : 60000;
  const configuredRooms = Number.parseInt(String(maxRooms ?? process.env.MAX_ROOMS ?? '100'), 10);
  const safeMaxRooms = Number.isInteger(configuredRooms) ? Math.min(1000, Math.max(1, configuredRooms)) : 100;
  const parsedMaxAcc = Number.parseInt(String(maxAccountsPerIp), 10);
  const safeMaxAccountsPerIp = Number.isInteger(parsedMaxAcc) ? Math.min(20, Math.max(0, parsedMaxAcc)) : 1;

  const clientDirectory = nodeEnv === 'production' && existsSync(builtClient)
    ? builtClient
    : resolve(root, 'client');

  const db = new SchachDatabase(dbPath);
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));

  app.use((request, response, next) => {
    response.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; worker-src 'self' blob:; connect-src 'self'; font-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
    );
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('X-Frame-Options', 'DENY');
    response.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    response.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
    response.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    response.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    response.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
    if (isSecureRequest(request)) {
      response.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  const sessionUserFromRequest = (request) => {
    const cookies = parseCookies(request.headers.cookie);
    const token = cookies[SESSION_COOKIE_NAME];
    if (!token) return { token: null, user: null };
    return { token, user: db.getUserBySessionToken(token) };
  };

  app.use(['/api/auth', '/api/mod', '/api/announcement'], (request, response, next) => {
    const origin = request.headers.origin;
    if (origin && isAllowedOrigin(origin, allowedOrigins, originOpts)) {
      response.setHeader('Access-Control-Allow-Origin', origin);
      response.setHeader('Access-Control-Allow-Credentials', 'true');
      response.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
      response.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      response.setHeader('Vary', 'Origin');
      response.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    }
    if (request.method === 'OPTIONS') {
      response.status(204).end();
      return;
    }
    next();
  });

  app.use('/api', (request, response, next) => {
    if (!isAllowedHttpMutation(request, allowedOrigins, originOpts)) {
      response.status(403).json({ error: 'Ungültige Anfrage-Herkunft.' });
      return;
    }
    next();
  });

  app.use('/api', (request, response, next) => {
    if (request.path === '/health' || request.path === '/leaderboard' || request.path === '/announcement') {
      next();
      return;
    }
    const { user } = sessionUserFromRequest(request);
    if (user?.isAdmin) {
      next();
      return;
    }
    const ban = db.getActiveIpBan(getClientIp(request));
    if (ban) {
      response.status(403).json({
        error: ban.reason ? `IP gesperrt: ${ban.reason}` : 'Diese IP-Adresse wurde gesperrt.',
        ipBanned: true
      });
      return;
    }
    next();
  });

  const authLimiter = createRateLimiter({ windowMs: 60000, max: 20 });
  const apiLimiter = createRateLimiter({ windowMs: 60000, max: 120 });
  const botSaveLimiter = createRateLimiter({ windowMs: 60000, max: 15 });
  const rushSubmitLimiter = createRateLimiter({ windowMs: 60000, max: 10 });
  const reportLimiter = createRateLimiter({ windowMs: 60000, max: 10 });

  const requireRateLimit = (limiter) => (request, response, next) => {
    const key = getClientIp(request);
    const check = limiter.check(key);
    if (!check.allowed) {
      response.setHeader('Retry-After', String(check.retryAfterSec));
      response.status(429).json({ error: 'Zu viele Anfragen. Bitte warte kurz.' });
      return;
    }
    next();
  };

  const requireAuth = (request, response, next) => {
    const { user, token } = sessionUserFromRequest(request);
    if (!user) {
      response.status(401).json({ error: 'Bitte melde dich zuerst an.', requiresAuth: true });
      return;
    }
    request.authUser = user;
    request.sessionToken = token;
    next();
  };

  const httpServer = createServer(app);
  const io = new Server(httpServer, {
    pingInterval: 20000,
    pingTimeout: 20000,
    cors: {
      origin(origin, callback) {
        callback(null, isAllowedOrigin(origin, allowedOrigins, originOpts));
      },
      credentials: true
    },
    allowRequest(request, callback) {
      const origin = request.headers.origin;
      if (!isAllowedOrigin(origin, allowedOrigins, originOpts)) {
        callback('Origin not allowed', false);
        return;
      }
      callback(null, true);
    }
  });

  io.use((socket, next) => {
    const clientIp = getClientIp(socket.request);
    socket.data.clientIp = clientIp;
    if (db.getActiveIpBan(clientIp)) {
      next(new Error('IP_BANNED'));
      return;
    }
    const cookies = parseCookies(socket.handshake.headers?.cookie);
    const token = cookies[SESSION_COOKIE_NAME];
    socket.data.user = token ? db.getUserBySessionToken(token) : null;
    if (requireAuthForSocket && !socket.data.user) {
      next(new Error('AUTH_REQUIRED'));
      return;
    }
    const settings = db.getServerSettings({ maxAccountsPerIp: safeMaxAccountsPerIp });
    if (settings.maintenanceMode && !socket.data.user?.isAdmin) {
      next(new Error('MAINTENANCE_MODE'));
      return;
    }
    if (socket.data.user?.id) {
      db.touchUserIp(socket.data.user.id, clientIp);
    }
    next();
  });

  const games = new GameManager(io, {
    reconnectGraceMs: safeGraceMs,
    maxRooms: safeMaxRooms,
    db
  });

  app.get('/api/health', (request, response) => {
    const origin = request.get('origin');
    if (origin && isAllowedOrigin(origin, allowedOrigins, originOpts)) {
      response.setHeader('Access-Control-Allow-Origin', origin);
      response.setHeader('Vary', 'Origin');
      response.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    }
    const dbOk = db.healthCheck();
    const settings = db.getServerSettings({ maxAccountsPerIp: safeMaxAccountsPerIp });
    const status = dbOk ? 200 : 503;
    response.status(status).json({
      status: dbOk ? 'ok' : 'degraded',
      dbOk,
      maintenanceMode: Boolean(settings.maintenanceMode),
      activeRooms: games.activeRoomCount(),
      uptimeSec: Math.floor(process.uptime())
    });
  });

  app.get('/api/auth/me', requireRateLimit(apiLimiter), (request, response) => {
    const { user } = sessionUserFromRequest(request);
    response.json({ user: user || null });
  });

  app.get('/api/announcement', requireRateLimit(apiLimiter), (request, response) => {
    const origin = request.get('origin');
    if (origin && isAllowedOrigin(origin, allowedOrigins, originOpts)) {
      response.setHeader('Access-Control-Allow-Origin', origin);
      response.setHeader('Vary', 'Origin');
      response.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    }
    const settings = db.getServerSettings({ maxAccountsPerIp: safeMaxAccountsPerIp });
    response.json({
      announcement: settings.announcement,
      registrationsPaused: settings.registrationsPaused,
      maintenanceMode: Boolean(settings.maintenanceMode)
    });
  });

  app.post('/api/auth/register', requireRateLimit(authLimiter), async (request, response) => {
    try {
      const settings = db.getServerSettings({ maxAccountsPerIp: safeMaxAccountsPerIp });
      if (settings.maintenanceMode) {
        response.status(503).json({
          error: 'Wartungsmodus aktiv. Bitte versuche es später erneut.',
          code: 'MAINTENANCE_MODE'
        });
        return;
      }
      if (settings.registrationsPaused) {
        response.status(403).json({
          error: 'Registrierungen sind derzeit pausiert. Bitte versuche es später erneut.',
          code: 'REGISTRATIONS_PAUSED'
        });
        return;
      }
      const clientIp = getClientIp(request);
      if (settings.maxAccountsPerIp > 0 && clientIp && clientIp !== 'unknown' && !db.isIpWhitelisted(clientIp)) {
        const existingCount = db.countUsersByRegisteredIp(clientIp);
        if (existingCount >= settings.maxAccountsPerIp) {
          response.status(403).json({
            error: settings.maxAccountsPerIp === 1
              ? 'Pro IP-Adresse ist nur 1 Account erlaubt. Bitte melde dich mit deinem bestehenden Konto an.'
              : `Pro IP-Adresse sind maximal ${settings.maxAccountsPerIp} Accounts erlaubt.`,
            code: 'IP_ACCOUNT_LIMIT'
          });
          return;
        }
      }
      const { username, password } = request.body || {};
      const user = await db.registerUserAsync(username, password, { ip: clientIp });
      const session = db.createSession(user.id);
      const domain = resolveCookieDomain(request, cookieDomain);
      response.setHeader('Set-Cookie', buildSessionCookie(session.token, { secure: isSecureRequest(request), domain }));
      response.status(201).json({ user });
    } catch (error) {
      const status = Number.isInteger(error?.status) ? error.status : 500;
      const message = status < 500 && error?.message ? error.message : 'Registrierung fehlgeschlagen.';
      response.status(status).json({ error: message });
    }
  });

  app.post('/api/auth/login', requireRateLimit(authLimiter), async (request, response) => {
    try {
      const { username, password } = request.body || {};
      const user = await db.authenticateUserAsync(username, password);
      if (!user) {
        response.status(401).json({ error: 'Benutzername oder Passwort ist falsch.' });
        return;
      }
      const settings = db.getServerSettings({ maxAccountsPerIp: safeMaxAccountsPerIp });
      if (settings.maintenanceMode && !user.isAdmin) {
        response.status(503).json({
          error: 'Wartungsmodus aktiv — aktuell können sich nur Admins anmelden.',
          code: 'MAINTENANCE_MODE'
        });
        return;
      }
      db.touchUserIp(user.id, getClientIp(request));
      const session = db.createSession(user.id);
      const domain = resolveCookieDomain(request, cookieDomain);
      response.setHeader('Set-Cookie', buildSessionCookie(session.token, { secure: isSecureRequest(request), domain }));
      response.json({ user });
    } catch (error) {
      if (error?.status === 403) {
        response.status(403).json({ error: error.message || 'Dieses Konto wurde gesperrt.', banned: true });
        return;
      }
      response.status(500).json({ error: 'Anmeldung fehlgeschlagen.' });
    }
  });

  app.post('/api/auth/logout', requireRateLimit(authLimiter), (request, response) => {
    const { token } = sessionUserFromRequest(request);
    if (token) db.deleteSession(token);
    const secure = isSecureRequest(request);
    const domain = resolveCookieDomain(request, cookieDomain);
    if (domain) {
      response.setHeader('Set-Cookie', [
        clearSessionCookie({ secure, domain }),
        clearSessionCookie({ secure })
      ]);
    } else {
      response.setHeader('Set-Cookie', clearSessionCookie({ secure }));
    }
    response.json({ ok: true });
  });

  app.get('/api/leaderboard', requireRateLimit(apiLimiter), (request, response) => {
    const origin = request.get('origin');
    if (origin === 'https://terfens.me' || origin === 'https://www.terfens.me') {
      response.setHeader('Access-Control-Allow-Origin', origin);
      response.setHeader('Vary', 'Origin');
      response.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    }
    const rawCat = String(request.query.category || 'blitz').toLowerCase();
    const category = VALID_CATEGORIES.includes(rawCat) ? rawCat : 'blitz';
    const items = db.getLeaderboard(category, 20);
    response.json({ category, items });
  });

  app.get('/api/games', requireRateLimit(apiLimiter), (request, response) => {
    const mine = request.query.mine === '1' || request.query.mine === 'true';
    const { user } = sessionUserFromRequest(request);
    if (mine) {
      if (!user) {
        response.json({ items: [], requiresAuth: true });
        return;
      }
      response.json({ items: db.getGamesForUser(user.id, 50) });
      return;
    }
    response.json({ items: db.getRecentGames(30) });
  });

  app.get('/api/games/:id', requireRateLimit(apiLimiter), (request, response) => {
    const game = db.getGameById(request.params.id);
    if (!game) {
      response.status(404).json({ error: 'Partie nicht gefunden.' });
      return;
    }
    response.json({ game });
  });

  app.post('/api/games/bot', requireRateLimit(botSaveLimiter), (request, response) => {
    const { user } = sessionUserFromRequest(request);
    if (!user) {
      response.status(401).json({ error: 'Bitte melde dich an, um Bot-Partien zu archivieren.' });
      return;
    }
    const body = request.body || {};
    const playerColor = body.playerColor === 'b' ? 'b' : 'w';
    const botName = sanitizeText(body.botName || 'Bot', 32) || 'Bot';
    const botElo = Number.isFinite(Number(body.botElo)) ? Math.max(100, Math.min(3000, Math.round(Number(body.botElo)))) : null;
    const pgn = String(body.pgn || '').slice(0, 32768);
    if (!pgn.trim()) {
      response.status(400).json({ error: 'PGN fehlt.' });
      return;
    }
    const result = ['1-0', '0-1', '1/2-1/2'].includes(body.result) ? body.result : '1/2-1/2';
    const saved = db.recordGame({
      id: `BOT-${randomUUID().replaceAll('-', '').slice(0, 8).toUpperCase()}`,
      whiteUserId: playerColor === 'w' ? user.id : null,
      blackUserId: playerColor === 'b' ? user.id : null,
      whiteName: playerColor === 'w' ? user.username : botName,
      blackName: playerColor === 'b' ? user.username : botName,
      whiteElo: playerColor === 'w' ? user.eloRapid : botElo,
      blackElo: playerColor === 'b' ? user.eloRapid : botElo,
      timeControl: sanitizeText(body.timeControl || '10+0', 12) || '10+0',
      category: 'rapid',
      result,
      reason: sanitizeText(body.reason || 'finished', 24) || 'finished',
      pgn,
      opening: sanitizeText(body.opening || '', 120),
      movesCount: Math.max(0, Math.min(600, Math.floor(Number(body.movesCount) || 0))),
      mode: 'bot'
    });
    response.status(201).json({ game: saved });
  });

  app.post('/api/puzzles/stats', requireRateLimit(apiLimiter), (request, response) => {
    const { user } = sessionUserFromRequest(request);
    if (!user) {
      response.status(401).json({ error: 'Nicht angemeldet.' });
      return;
    }
    const { puzzleElo, puzzleStreak, puzzleBestStreak } = request.body || {};
    const updated = db.updatePuzzleStats(user.id, { puzzleElo, puzzleStreak, puzzleBestStreak });
    response.json({ user: updated });
  });

  app.post('/api/puzzles/daily-complete', requireRateLimit(apiLimiter), (request, response) => {
    const { user } = sessionUserFromRequest(request);
    if (!user) {
      response.status(401).json({ error: 'Nicht angemeldet.' });
      return;
    }
    // Always use server-side UTC date so clients cannot farm daily streaks
    const serverDate = new Date().toISOString().slice(0, 10);
    const updated = db.recordDailyPuzzleSolve(user.id, serverDate);
    response.json({ user: updated });
  });

  app.get('/api/puzzle-rush/leaderboard', requireRateLimit(apiLimiter), (request, response) => {
    const mode = request.query.mode === 'survival' ? 'survival' : '3min';
    const items = db.getPuzzleRushLeaderboard(mode, 20);
    response.json({ mode, items });
  });

  app.post('/api/puzzle-rush/score', requireRateLimit(rushSubmitLimiter), requireAuth, (request, response) => {
    const user = request.authUser;
    const mode = request.body?.mode === 'survival' ? 'survival' : '3min';
    const score = Number(request.body?.score);
    if (!Number.isFinite(score) || score < 0 || score > 150) {
      response.status(400).json({ error: 'Ungültiger Score.' });
      return;
    }
    const saved = db.recordPuzzleRush({
      userId: user.id,
      playerName: user.username,
      mode,
      score: Math.floor(score)
    });
    const leaderboard = db.getPuzzleRushLeaderboard(mode, 20);
    response.status(201).json({ ...saved, leaderboard });
  });

  app.get('/api/fairplay/status', requireRateLimit(apiLimiter), requireAuth, (request, response) => {
    const status = db.getFairPlayStatusForUser(request.authUser.id);
    response.json(status || { warnings: 0, restricted: false, recentFlags: [] });
  });

  app.post('/api/fairplay/report', requireRateLimit(reportLimiter), requireAuth, (request, response) => {
    try {
      const user = request.authUser;
      const body = request.body || {};
      const gameId = sanitizeText(body.gameId || '', 40);
      if (!gameId) {
        response.status(400).json({ error: 'Partie-ID fehlt.' });
        return;
      }
      const allowedReasons = new Set(['engine', 'stalling', 'abuse', 'other']);
      const reason = allowedReasons.has(String(body.reason || '')) ? String(body.reason) : 'engine';
      const details = sanitizeText(body.details || '', 300);
      const game = db.getGameById(gameId);
      let reportedUserId = null;
      if (game) {
        if (game.whiteUserId === user.id && game.blackUserId) reportedUserId = game.blackUserId;
        else if (game.blackUserId === user.id && game.whiteUserId) reportedUserId = game.whiteUserId;
      }
      const saved = db.createFairPlayReport({
        gameId,
        reporterUserId: user.id,
        reportedUserId,
        reason,
        details
      });
      response.status(201).json({ ok: true, report: saved });
    } catch (error) {
      const status = Number.isInteger(error?.status) ? error.status : 500;
      const message = status < 500 && error?.message ? error.message : 'Meldung konnte nicht gespeichert werden.';
      response.status(status).json({ error: message });
    }
  });

  app.get('/api/profile/:username', requireRateLimit(apiLimiter), (request, response) => {
    const profile = db.getPlayerProfile(request.params.username);
    if (!profile) {
      response.status(404).json({ error: 'Spieler nicht gefunden.' });
      return;
    }
    response.json(profile);
  });

  const getSessionUser = (request) => sessionUserFromRequest(request).user;
  const modApi = createModApiRouter({
    db,
    games,
    io,
    maxAccountsPerIp: safeMaxAccountsPerIp,
    getSessionUser
  });
  app.use('/api/mod', modApi.router);

  app.use('/api', (_request, response) => {
    response.status(404).json({ error: 'Not found' });
  });

  const normalizedAdminPath = normalizeAdminPath(adminPath);
  const validAdminToken = typeof adminToken === 'string' && adminToken.trim().length >= 16;
  const adminInstance = normalizedAdminPath && validAdminToken
    ? createStealthAdminRouter({
        mountPath: normalizedAdminPath,
        adminToken: adminToken.trim(),
        db,
        games,
        io,
        allowedOrigins,
        originOpts,
        isSecureRequest,
        maxAccountsPerIp: safeMaxAccountsPerIp,
        getSessionUser
      })
    : null;
  if (adminInstance) {
    app.use(`/${normalizedAdminPath}`, adminInstance.router);
  }

  app.use('/engine', express.static(resolve(builtClient, 'engine'), {
    index: false,
    maxAge: '1y',
    immutable: true,
    setHeaders(response, filePath) {
      if (filePath.endsWith('.wasm')) {
        response.type('application/wasm');
        response.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      } else if (filePath.endsWith('manifest.json')) {
        response.setHeader('Cache-Control', 'public, max-age=300, must-revalidate');
      } else if (filePath.endsWith('.js')) {
        response.type('application/javascript');
        response.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      }
    }
  }));
  app.use('/engine', (_request, response) => response.status(404).json({ error: 'Stockfish assets are missing. Run npm run build.' }));

  if (nodeEnv !== 'production') {
    app.get('/sw.js', (_request, response) => {
      response.type('application/javascript');
      response.setHeader('Cache-Control', 'no-store');
      response.send('self.addEventListener("install",()=>self.skipWaiting());self.addEventListener("activate",(e)=>e.waitUntil(self.clients.claim()));');
    });
  }

  app.use(express.static(clientDirectory, {
    index: 'index.html',
    etag: true,
    lastModified: true,
    setHeaders(response, filePath) {
      if (filePath.endsWith('.html')) {
        response.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      } else if (filePath.endsWith('sw.js') || filePath.endsWith('.webmanifest')) {
        response.setHeader('Cache-Control', 'no-cache, must-revalidate');
      } else if (filePath.endsWith('.css') || filePath.endsWith('.js')) {
        response.setHeader('Cache-Control', 'no-cache, must-revalidate');
      }
    }
  }));

  if (nodeEnv !== 'production') {
    app.get('/vendor/chess.js', (_request, response) => {
      response.sendFile(resolve(root, 'node_modules/chess.js/dist/esm/chess.js'));
    });
  }

  app.get('*', (_request, response) => {
    response.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    response.sendFile(resolve(clientDirectory, 'index.html'));
  });

  io.on('connection', (socket) => {
    games.attach(socket);
  });

  const dispose = () => {
    modApi.dispose();
    adminInstance?.dispose();
    games.dispose();
    authLimiter.dispose();
    apiLimiter.dispose();
    botSaveLimiter.dispose();
    rushSubmitLimiter.dispose();
    reportLimiter.dispose();
    db.close();
  };

  return { app, io, httpServer, db, games, dispose };
};

let app;
let io;
let httpServer;

if (process.env.SCHACH_NO_LISTEN !== '1') {
  const host = process.env.HOST || '127.0.0.1';
  const port = Number.parseInt(process.env.PORT || '3050', 10);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535.');
  }

  const instance = createServerApp();
  app = instance.app;
  io = instance.io;
  httpServer = instance.httpServer;

  httpServer.listen(port, host, () => {
    console.log(`Schach listening on http://${host}:${port}`);
  });

  const shutdown = () => {
    io.close(() => {
      httpServer.close(() => {
        instance.dispose();
        process.exit(0);
      });
    });
    setTimeout(() => process.exit(1), 5000).unref();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

export { app, io, httpServer };
