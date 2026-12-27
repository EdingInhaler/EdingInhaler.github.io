import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { readFileSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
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

const makeRateLimitMiddleware = (limiter) => (request, response, next) => {
  const check = limiter.check(getClientIp(request));
  if (!check.allowed) {
    response.setHeader('Retry-After', String(check.retryAfterSec));
    response.status(429).json({ error: 'Zu viele Anfragen. Bitte warte kurz.' });
    return;
  }
  next();
};

const attachModerationRoutes = (router, {
  prefix = '',
  db,
  games,
  io,
  maxAccountsPerIp = 1,
  requireActor,
  audit,
  requireApiLimit
}) => {
  const p = (sub) => `${prefix}${sub}`;

  const parseDurationHours = (raw) => {
    if (raw === null || raw === undefined || raw === '') return null;
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 1 || n > 8760) return undefined;
    return n;
  };

  router.get(p('/overview'), requireApiLimit, requireActor, (_request, response) => {
    const settings = db.getServerSettings({ maxAccountsPerIp });
    const mem = process.memoryUsage();
    response.json({
      stats: db.getAdminOverviewStats(),
      config: {
        maxAccountsPerIp: settings.maxAccountsPerIp,
        registrationsPaused: settings.registrationsPaused,
        maintenanceMode: Boolean(settings.maintenanceMode),
        globalChatDisabled: Boolean(settings.globalChatDisabled),
        antiCheatLevel: settings.antiCheatLevel || 'normal',
        announcement: settings.announcement
      },
      live: {
        onlineSockets: io?.engine?.clientsCount ?? io?.sockets?.sockets?.size ?? 0,
        onlineUsers: games.getOnlineUserIds().size,
        activeRooms: games.activeRoomCount(),
        queuedPlayers: games.queueCount(),
        uptimeSec: Math.floor(process.uptime())
      },
      system: {
        rssMb: Math.round((mem.rss / 1048576) * 10) / 10,
        heapMb: Math.round((mem.heapUsed / 1048576) * 10) / 10,
        dbSizeMb: Math.round((db.getDatabaseFileSizeBytes() / 1048576) * 100) / 100
      },
      activity7d: db.getSevenDayActivity(),
      recentAudit: db.listAdminAuditLog({ limit: 5 }),
      rooms: games.listActiveRoomsForAdmin()
    });
  });

  router.get(p('/settings'), requireApiLimit, requireActor, (_request, response) => {
    response.json(db.getServerSettings({ maxAccountsPerIp }));
  });

  router.post(p('/settings'), requireApiLimit, requireActor, (request, response) => {
    const body = request.body || {};
    const patch = {};
    if (Object.prototype.hasOwnProperty.call(body, 'announcement')) {
      patch.announcement = sanitizeText(body.announcement || '', 240);
    }
    if (Object.prototype.hasOwnProperty.call(body, 'registrationsPaused')) {
      patch.registrationsPaused = Boolean(body.registrationsPaused);
    }
    if (Object.prototype.hasOwnProperty.call(body, 'maintenanceMode')) {
      patch.maintenanceMode = Boolean(body.maintenanceMode);
    }
    if (Object.prototype.hasOwnProperty.call(body, 'globalChatDisabled')) {
      patch.globalChatDisabled = Boolean(body.globalChatDisabled);
    }
    if (Object.prototype.hasOwnProperty.call(body, 'antiCheatLevel')) {
      const level = String(body.antiCheatLevel || '').trim();
      if (!['normal', 'strict', 'log_only'].includes(level)) {
        response.status(400).json({ error: 'Ungültige Anti-Cheat-Stufe.' });
        return;
      }
      patch.antiCheatLevel = level;
    }
    if (Object.prototype.hasOwnProperty.call(body, 'maxAccountsPerIp')) {
      const parsed = Number.parseInt(String(body.maxAccountsPerIp), 10);
      if (!Number.isInteger(parsed) || parsed < 0 || parsed > 20) {
        response.status(400).json({ error: 'Max. Accounts pro IP muss zwischen 0 und 20 liegen.' });
        return;
      }
      patch.maxAccountsPerIp = parsed;
    }
    const updated = db.updateServerSettings(patch, { maxAccountsPerIp });
    if (
      Object.prototype.hasOwnProperty.call(patch, 'announcement')
      || Object.prototype.hasOwnProperty.call(patch, 'maintenanceMode')
    ) {
      games.broadcastServerState({
        announcement: updated.announcement,
        maintenanceMode: updated.maintenanceMode
      });
    }
    let disconnected = 0;
    if (patch.maintenanceMode === true) {
      disconnected = games.disconnectNonAdminSockets('Wartungsmodus aktiviert — bitte gleich wieder versuchen.');
    }
    audit(
      request,
      'settings_update',
      'server',
      `paused=${updated.registrationsPaused}, maint=${updated.maintenanceMode}, chatOff=${updated.globalChatDisabled}, ac=${updated.antiCheatLevel}, maxAcc=${updated.maxAccountsPerIp}${updated.announcement ? `, msg="${updated.announcement.slice(0, 60)}"` : ''}`
    );
    response.json({ settings: updated, disconnected });
  });

  router.post(p('/season-reset'), requireApiLimit, requireActor, (request, response) => {
    if (request.body?.confirm !== 'RESET') {
      response.status(400).json({ error: 'Bitte mit "RESET" bestätigen.' });
      return;
    }
    const res = db.resetSeasonRatings();
    audit(request, 'season_reset', 'all_users', `users=${res.usersReset}`);
    response.json({ ok: true, usersReset: res.usersReset });
  });

  router.post(p('/users/bulk'), requireApiLimit, requireActor, (request, response) => {
    const body = request.body || {};
    const action = String(body.action || '').trim();
    if (!['kick', 'ban', 'delete'].includes(action)) {
      response.status(400).json({ error: 'Ungültige Sammel-Aktion.' });
      return;
    }
    const rawIds = Array.isArray(body.userIds) ? body.userIds : [];
    const ids = Array.from(new Set(rawIds.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0))).slice(0, 50);
    if (ids.length === 0) {
      response.status(400).json({ error: 'Keine Benutzer ausgewählt.' });
      return;
    }
    const reason = sanitizeText(body.reason || '', 160);
    const durationHours = parseDurationHours(body.durationHours);
    if (action === 'ban' && durationHours === undefined) {
      response.status(400).json({ error: 'Ungültige Sperrdauer (1–8760 Stunden).' });
      return;
    }
    let processed = 0;
    let skippedAdmins = 0;
    for (const id of ids) {
      const target = db.getUserPublicById(id);
      if (!target) continue;
      if (target.isAdmin) {
        skippedAdmins += 1;
        continue;
      }
      if (action === 'kick') {
        db.revokeUserSessions(id);
        games.disconnectUserSockets(id, 'Deine Sitzung wurde von einem Administrator beendet.');
        processed += 1;
      } else if (action === 'ban') {
        db.setUserBanned(id, true, reason, durationHours);
        games.disconnectUserSockets(id, reason ? `Konto gesperrt: ${reason}` : 'Dein Konto wurde gesperrt.');
        processed += 1;
      } else if (action === 'delete') {
        games.disconnectUserSockets(id, 'Dieses Konto wurde entfernt.');
        if (db.deleteUserById(id)) processed += 1;
      }
    }
    audit(request, 'users_bulk', `${action}`, `count=${processed}, skippedAdmins=${skippedAdmins}${reason ? `, reason="${reason}"` : ''}`);
    response.json({ ok: true, processed, skippedAdmins });
  });

  router.post(p('/users/cleanup-inactive'), requireApiLimit, requireActor, (request, response) => {
    const result = db.cleanupInactiveUsers(request.body?.minAgeDays ?? 30);
    audit(request, 'users_cleanup', 'inactive', `deleted=${result.deletedCount}, ageDays=${result.minAgeDays}`);
    response.json({ ok: true, ...result });
  });

  router.get(p('/users'), requireApiLimit, requireActor, (request, response) => {
    const search = sanitizeText(request.query?.q || '', 64);
    const filter = sanitizeText(request.query?.filter || 'all', 24);
    const sort = sanitizeText(request.query?.sort || 'default', 24);
    const onlineUserIds = games.getOnlineUserIds();
    response.json({ items: db.listUsersForAdmin({ search, filter, sort, onlineUserIds, limit: 200 }) });
  });

  router.post(p('/users/:id/warn'), requireApiLimit, requireActor, (request, response) => {
    try {
      const userId = Number(request.params.id);
      const reason = sanitizeText(request.body?.reason || '', 240);
      if (!reason) {
        response.status(400).json({ error: 'Bitte einen Verwarnungsgrund angeben.' });
        return;
      }
      const issuedBy = request.adminActor?.name || 'Admin';
      const warning = db.addUserWarning(userId, { reason, issuedBy });
      if (!warning) {
        response.status(404).json({ error: 'Benutzer nicht gefunden.' });
        return;
      }
      const notified = games.sendWarningToUser(userId, { reason, issuedBy });
      audit(request, 'user_warn', warning.username, reason.slice(0, 120));
      response.status(201).json({ warning, notified });
    } catch (error) {
      if (error?.status === 403 || error?.status === 400) {
        response.status(error.status).json({ error: error.message });
        return;
      }
      response.status(500).json({ error: 'Verwarnung fehlgeschlagen.' });
    }
  });

  router.post(p('/users/:id/rename'), requireApiLimit, requireActor, (request, response) => {
    try {
      const userId = Number(request.params.id);
      const newUsername = sanitizeText(request.body?.username || '', 30);
      const result = db.renameUserByAdmin(userId, newUsername);
      if (!result) {
        response.status(404).json({ error: 'Benutzer nicht gefunden.' });
        return;
      }
      audit(request, 'user_rename', result.user.username, `${result.oldUsername} -> ${result.user.username}`);
      response.json(result);
    } catch (error) {
      if (error?.status === 400 || error?.status === 409) {
        response.status(error.status).json({ error: error.message });
        return;
      }
      response.status(500).json({ error: 'Umbenennen fehlgeschlagen.' });
    }
  });

  router.get(p('/users/:id/detail'), requireApiLimit, requireActor, (request, response) => {
    const detail = db.getUserDetailForAdmin(Number(request.params.id));
    if (!detail) {
      response.status(404).json({ error: 'Benutzer nicht gefunden.' });
      return;
    }
    detail.user.online = games.getOnlineUserIds().has(detail.user.id);
    response.json(detail);
  });

  router.post(p('/users/:id/notes'), requireApiLimit, requireActor, (request, response) => {
    const userId = Number(request.params.id);
    const notes = sanitizeText(request.body?.notes || '', 1000);
    const updated = db.setUserAdminNotes(userId, notes);
    if (!updated) {
      response.status(404).json({ error: 'Benutzer nicht gefunden.' });
      return;
    }
    audit(request, 'user_notes', updated.username, updated.adminNotes ? updated.adminNotes.slice(0, 80) : '(geleert)');
    response.json({ ok: true, adminNotes: updated.adminNotes });
  });

  router.post(p('/users/:id/reset-password'), requireApiLimit, requireActor, (request, response) => {
    try {
      const userId = Number(request.params.id);
      const allowAdmin = request.adminActor?.role === 'owner';
      const result = db.resetUserPassword(userId, { allowAdmin });
      if (!result) {
        response.status(404).json({ error: 'Benutzer nicht gefunden.' });
        return;
      }
      const disconnected = games.disconnectUserSockets(
        result.user.id,
        'Dein Passwort wurde von einem Administrator zurückgesetzt.'
      );
      audit(request, 'user_password_reset', result.user.username, `id=${result.user.id}, sockets=${disconnected}`);
      response.json({ ok: true, username: result.user.username, tempPassword: result.tempPassword, disconnected });
    } catch (error) {
      if (error?.status === 403) {
        response.status(403).json({ error: error.message });
        return;
      }
      response.status(500).json({ error: 'Passwort-Reset fehlgeschlagen.' });
    }
  });

  router.post(p('/users/:id/elo'), requireApiLimit, requireActor, (request, response) => {
    try {
      const userId = Number(request.params.id);
      const { eloBullet, eloBlitz, eloRapid } = request.body || {};
      const user = db.adjustUserElo(userId, { eloBullet, eloBlitz, eloRapid });
      if (!user) {
        response.status(404).json({ error: 'Benutzer nicht gefunden.' });
        return;
      }
      audit(request, 'user_elo_adjust', user.username, `Bu=${user.eloBullet}, Bl=${user.eloBlitz}, Ra=${user.eloRapid}`);
      response.json({ user });
    } catch (error) {
      if (error?.status === 400) {
        response.status(400).json({ error: error.message });
        return;
      }
      response.status(500).json({ error: 'Elo-Anpassung fehlgeschlagen.' });
    }
  });

  router.get(p('/games'), requireApiLimit, requireActor, (request, response) => {
    const search = sanitizeText(request.query?.q || '', 64);
    const mode = sanitizeText(request.query?.mode || 'all', 16);
    response.json({ items: db.listGamesForAdmin({ search, mode, limit: 100 }) });
  });

  router.get(p('/games/:id'), requireApiLimit, requireActor, (request, response) => {
    const game = db.getGameById(sanitizeText(request.params.id || '', 40));
    if (!game) {
      response.status(404).json({ error: 'Partie nicht gefunden.' });
      return;
    }
    response.json({ game });
  });

  router.delete(p('/games/:id'), requireApiLimit, requireActor, (request, response) => {
    const gameId = sanitizeText(request.params.id || '', 40);
    const removed = db.deleteGameById(gameId);
    if (!removed) {
      response.status(404).json({ error: 'Partie nicht gefunden.' });
      return;
    }
    audit(request, 'game_delete', removed.id, `${removed.whiteName} vs ${removed.blackName}`);
    response.json({ ok: true, removed });
  });

  router.post(p('/users/:id/refund-elo'), requireApiLimit, requireActor, (request, response) => {
    const userId = Number(request.params.id);
    const user = db.getUserPublicById(userId);
    if (!user) {
      response.status(404).json({ error: 'Benutzer nicht gefunden.' });
      return;
    }
    const result = db.refundEloForCheater(userId, { days: request.body?.days ?? 30 });
    audit(
      request,
      'user_elo_refund',
      user.username,
      `games=${result.gamesRefunded}, players=${result.playersRefunded}, pts=${result.totalPointsRefunded}`
    );
    response.json({ ok: true, ...result });
  });

  router.get(p('/fairplay'), requireApiLimit, requireActor, (_request, response) => {
    response.json({
      flags: db.listFairPlayFlagsForAdmin(100),
      reports: db.listFairPlayReportsForAdmin(100)
    });
  });

  router.get(p('/audit'), requireApiLimit, requireActor, (request, response) => {
    const action = sanitizeText(request.query?.action || '', 64);
    const search = sanitizeText(request.query?.q || '', 80);
    response.json({ items: db.listAdminAuditLog({ limit: 200, action, search }) });
  });

  router.get(p('/ip-bans'), requireApiLimit, requireActor, (_request, response) => {
    const settings = db.getServerSettings({ maxAccountsPerIp });
    response.json({
      items: db.listIpBans(200),
      whitelist: db.listIpWhitelist(200),
      maxAccountsPerIp: settings.maxAccountsPerIp
    });
  });

  router.get(p('/ip-whitelist'), requireApiLimit, requireActor, (_request, response) => {
    response.json({ items: db.listIpWhitelist(200) });
  });

  router.post(p('/ip-whitelist'), requireApiLimit, requireActor, (request, response) => {
    const ip = normalizeIp(request.body?.ip || '');
    if (!IP_INPUT_RE.test(ip)) {
      response.status(400).json({ error: 'Ungültige IP-Adresse.' });
      return;
    }
    const note = sanitizeText(request.body?.note || '', 160);
    const entry = db.addIpWhitelist({ ip, note });
    audit(request, 'ip_whitelist_add', ip, note || 'ausnahme');
    response.status(201).json({ entry });
  });

  router.delete(p('/ip-whitelist/:id'), requireApiLimit, requireActor, (request, response) => {
    const removed = db.removeIpWhitelist(Number(request.params.id));
    if (!removed) {
      response.status(404).json({ error: 'Whitelist-Eintrag nicht gefunden.' });
      return;
    }
    audit(request, 'ip_whitelist_remove', removed.ip, `id=${removed.id}`);
    response.json({ ok: true, removed });
  });

  router.post(p('/ip-bans'), requireApiLimit, requireActor, (request, response) => {
    const ip = normalizeIp(request.body?.ip || '');
    if (!IP_INPUT_RE.test(ip)) {
      response.status(400).json({ error: 'Ungültige IP-Adresse.' });
      return;
    }
    const reason = sanitizeText(request.body?.reason || '', 160);
    const durationHours = parseDurationHours(request.body?.durationHours);
    if (durationHours === undefined) {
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

  router.delete(p('/ip-bans/:id'), requireApiLimit, requireActor, (request, response) => {
    const removed = db.removeIpBan(Number(request.params.id));
    if (!removed) {
      response.status(404).json({ error: 'IP-Ban nicht gefunden.' });
      return;
    }
    audit(request, 'ip_unban', removed.ip, `id=${removed.id}`);
    response.json({ ok: true, removed });
  });

  router.post(p('/users/:id/restrict'), requireApiLimit, requireActor, (request, response) => {
    try {
      const userId = Number(request.params.id);
      const restricted = Boolean(request.body?.restricted);
      const user = db.setUserFairPlayRestricted(userId, restricted);
      if (!user) {
        response.status(404).json({ error: 'Benutzer nicht gefunden.' });
        return;
      }
      audit(request, restricted ? 'user_restrict' : 'user_unrestrict', user.username, `id=${user.id}`);
      response.json({ user });
    } catch (error) {
      if (error?.status === 403) {
        response.status(403).json({ error: error.message });
        return;
      }
      response.status(500).json({ error: 'Aktion fehlgeschlagen.' });
    }
  });

  router.post(p('/users/:id/mute'), requireApiLimit, requireActor, (request, response) => {
    try {
      const userId = Number(request.params.id);
      const muted = Boolean(request.body?.muted);
      const durationHours = parseDurationHours(request.body?.durationHours);
      if (muted && durationHours === undefined) {
        response.status(400).json({ error: 'Ungültige Dauer (1–8760 Stunden).' });
        return;
      }
      const user = db.setUserChatMuted(userId, muted, durationHours);
      if (!user) {
        response.status(404).json({ error: 'Benutzer nicht gefunden.' });
        return;
      }
      audit(
        request,
        muted ? 'user_mute' : 'user_unmute',
        user.username,
        muted ? (durationHours ? `${durationHours}h` : 'permanent') : `id=${user.id}`
      );
      response.json({ user });
    } catch (error) {
      if (error?.status === 403) {
        response.status(403).json({ error: error.message });
        return;
      }
      response.status(500).json({ error: 'Aktion fehlgeschlagen.' });
    }
  });

  router.post(p('/users/:id/ban'), requireApiLimit, requireActor, (request, response) => {
    try {
      const userId = Number(request.params.id);
      const banned = Boolean(request.body?.banned);
      const banIp = Boolean(request.body?.banIp);
      const refundElo = Boolean(request.body?.refundElo);
      const reason = sanitizeText(request.body?.reason || '', 160);
      const durationHours = parseDurationHours(request.body?.durationHours);
      if (banned && durationHours === undefined) {
        response.status(400).json({ error: 'Ungültige Sperrdauer (1–8760 Stunden).' });
        return;
      }
      const ips = banned && banIp ? db.getUserAdminIps(userId) : null;
      const user = db.setUserBanned(userId, banned, reason, durationHours);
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
          bannedIp = db.addIpBan({ ip: targetIp, reason: reason || `Account-Ban (${user.username})`, durationHours });
          disconnected += games.disconnectIpSockets(
            targetIp,
            reason ? `Diese IP-Adresse wurde gesperrt: ${reason}` : 'Diese IP-Adresse wurde gesperrt.'
          );
          audit(request, 'ip_ban', targetIp, `Mit Konto ${user.username} gesperrt${durationHours ? ` (${durationHours}h)` : ''}`);
        }
      }
      let eloRefund = null;
      if (banned && refundElo) {
        eloRefund = db.refundEloForCheater(user.id, { days: 30 });
        if (eloRefund.gamesRefunded > 0) {
          audit(request, 'user_elo_refund', user.username, `games=${eloRefund.gamesRefunded}, players=${eloRefund.playersRefunded}, pts=${eloRefund.totalPointsRefunded}`);
        }
      }
      const durText = banned && durationHours ? ` (${durationHours}h)` : '';
      const refundText = eloRefund && eloRefund.gamesRefunded > 0 ? `, eloRefund=${eloRefund.totalPointsRefunded}` : '';
      audit(request, banned ? 'user_ban' : 'user_unban', user.username, `${reason || `id=${user.id}`}${durText}${refundText}`);
      response.json({ user, disconnected, bannedIp, eloRefund });
    } catch (error) {
      if (error?.status === 403) {
        response.status(403).json({ error: error.message });
        return;
      }
      response.status(500).json({ error: 'Aktion fehlgeschlagen.' });
    }
  });

  router.post(p('/users/:id/clear-flags'), requireApiLimit, requireActor, (request, response) => {
    const userId = Number(request.params.id);
    const user = db.clearUserFairPlayFlags(userId);
    if (!user) {
      response.status(404).json({ error: 'Benutzer nicht gefunden.' });
      return;
    }
    audit(request, 'user_clear_flags', user.username, `id=${user.id}`);
    response.json({ user });
  });

  router.post(p('/users/:id/kick'), requireApiLimit, requireActor, (request, response) => {
    const userId = Number(request.params.id);
    const user = db.getUserPublicById(userId);
    if (!user) {
      response.status(404).json({ error: 'Benutzer nicht gefunden.' });
      return;
    }
    if (user.isAdmin) {
      response.status(403).json({ error: 'Admin-Accounts können nicht gekickt werden.' });
      return;
    }
    const revoked = db.revokeUserSessions(user.id);
    const disconnected = games.disconnectUserSockets(user.id, 'Deine Sitzung wurde von einem Administrator beendet.');
    audit(request, 'user_kick', user.username, `sessions=${revoked}, sockets=${disconnected}`);
    response.json({ ok: true, revoked, disconnected });
  });

  router.delete(p('/users/:id'), requireApiLimit, requireActor, (request, response) => {
    try {
      const userId = Number(request.params.id);
      const user = db.getUserPublicById(userId);
      if (!user) {
        response.status(404).json({ error: 'Benutzer nicht gefunden.' });
        return;
      }
      if (user.isAdmin) {
        response.status(403).json({ error: 'Admin-Accounts können nicht gelöscht werden.' });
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
    } catch (error) {
      if (error?.status === 403) {
        response.status(403).json({ error: error.message });
        return;
      }
      response.status(500).json({ error: 'Benutzer konnte nicht gelöscht werden.' });
    }
  });

  router.post(p('/reports/:id/status'), requireApiLimit, requireActor, (request, response) => {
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

  router.post(p('/rooms/:id/message'), requireApiLimit, requireActor, (request, response) => {
    const roomId = sanitizeText(request.params.id || '', 24).toUpperCase();
    const text = sanitizeText(request.body?.text || '', 200);
    if (!text) {
      response.status(400).json({ error: 'Bitte eine Nachricht eingeben.' });
      return;
    }
    const ok = games.sendAdminRoomMessage(roomId, text, '🛡️ Admin');
    if (!ok) {
      response.status(404).json({ error: 'Aktiver Raum nicht gefunden.' });
      return;
    }
    audit(request, 'room_message', roomId, text.slice(0, 120));
    response.json({ ok: true });
  });

  router.post(p('/rooms/:id/clear-chat'), requireApiLimit, requireActor, (request, response) => {
    const roomId = sanitizeText(request.params.id || '', 24).toUpperCase();
    const ok = games.clearRoomChat(roomId);
    if (!ok) {
      response.status(404).json({ error: 'Aktiver Raum nicht gefunden.' });
      return;
    }
    audit(request, 'room_clear_chat', roomId, 'Chat geleert');
    response.json({ ok: true });
  });

  router.post(p('/rooms/:id/abort'), requireApiLimit, requireActor, (request, response) => {
    const roomId = sanitizeText(request.params.id || '', 24).toUpperCase();
    const ok = games.forceAbortGame(roomId, 'admin_abort');
    if (!ok) {
      response.status(404).json({ error: 'Aktiver Raum nicht gefunden.' });
      return;
    }
    audit(request, 'room_abort', roomId, 'Von Admin abgebrochen');
    response.json({ ok: true });
  });
};

export const createModApiRouter = ({
  db,
  games,
  io,
  maxAccountsPerIp = 1,
  getSessionUser = () => null
}) => {
  const router = express.Router();
  const apiLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 120 });
  const requireApiLimit = makeRateLimitMiddleware(apiLimiter);

  const requireAdminAccount = (request, response, next) => {
    const user = getSessionUser(request);
    if (!user || !user.isAdmin || user.banned) {
      response.status(403).json({ error: 'Admin-Rechte erforderlich.' });
      return;
    }
    request.adminActor = { role: 'admin', name: user.username, userId: user.id };
    next();
  };

  const audit = (request, action, target = '', details = '') => {
    try {
      const actorLabel = request.adminActor?.name ? `[${request.adminActor.name}] ` : '';
      db.recordAdminAudit({
        action,
        target,
        details: `${actorLabel}${details}`.trim(),
        adminIp: getClientIp(request)
      });
    } catch (err) {
      console.error('Failed to record admin audit log:', err?.message || err);
    }
  };

  attachModerationRoutes(router, {
    prefix: '',
    db,
    games,
    io,
    maxAccountsPerIp,
    requireActor: requireAdminAccount,
    audit,
    requireApiLimit
  });

  router.use((_request, response) => {
    response.status(404).json({ error: 'Not found' });
  });

  return {
    router,
    dispose: () => apiLimiter.dispose()
  };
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
  maxAccountsPerIp = 1,
  getSessionUser = () => null
}) => {
  const router = express.Router();
  const expectedTokenDigest = sha256(String(adminToken || '').trim());
  const sessions = new Map();
  const loginLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 5 });
  const apiLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 120 });
  const requireLoginLimit = makeRateLimitMiddleware(loginLimiter);
  const requireApiLimit = makeRateLimitMiddleware(apiLimiter);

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

  const getOwnerSession = (request) => {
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

  const getAdminActor = (request) => {
    const ownerSess = getOwnerSession(request);
    if (ownerSess) {
      return { role: 'owner', name: 'Owner', sessionToken: ownerSess.token };
    }
    const user = getSessionUser(request);
    if (user && user.isAdmin && !user.banned) {
      return { role: 'admin', name: user.username, userId: user.id };
    }
    return null;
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

  const requireAdmin = (request, response, next) => {
    const actor = getAdminActor(request);
    if (!actor) {
      response.status(401).json({ error: 'Admin-Sitzung erforderlich.' });
      return;
    }
    request.adminActor = actor;
    next();
  };

  const audit = (request, action, target = '', details = '') => {
    try {
      const prefix = request.adminActor?.name && request.adminActor.role !== 'owner'
        ? `[${request.adminActor.name}] `
        : '';
      db.recordAdminAudit({
        action,
        target,
        details: `${prefix}${details}`.trim(),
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

  router.get('/api/me', requireApiLimit, (request, response) => {
    const actor = getAdminActor(request);
    response.json({
      authenticated: Boolean(actor),
      role: actor?.role || null,
      username: actor?.name || null
    });
  });

  router.post('/api/login', requireLoginLimit, (request, response) => {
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
    response.json({ ok: true, role: 'owner', username: 'Owner' });
  });

  router.post('/api/logout', requireApiLimit, (request, response) => {
    const sess = getOwnerSession(request);
    if (sess) {
      sessions.delete(sess.token);
      audit(request, 'admin_logout', 'admin', 'Abmeldung');
    }
    response.setHeader('Set-Cookie', clearAdminCookie({ mountPath, secure: isSecureRequest(request) }));
    response.json({ ok: true });
  });

  // Owner-only: promote / demote Admin accounts
  router.post('/api/users/:id/admin', requireApiLimit, requireAdmin, (request, response) => {
    if (request.adminActor?.role !== 'owner') {
      response.status(403).json({ error: 'Nur der Super-Admin (ADMIN_TOKEN) darf Admin-Rechte vergeben oder entziehen.' });
      return;
    }
    const userId = Number(request.params.id);
    const isAdmin = Boolean(request.body?.isAdmin);
    const user = db.setUserAdmin(userId, isAdmin);
    if (!user) {
      response.status(404).json({ error: 'Benutzer nicht gefunden.' });
      return;
    }
    audit(request, isAdmin ? 'user_admin_grant' : 'user_admin_revoke', user.username, `id=${user.id}`);
    response.json({ user });
  });

  // Owner-only: SQLite database backup download
  router.get('/api/backup', requireApiLimit, requireAdmin, (request, response) => {
    if (request.adminActor?.role !== 'owner') {
      response.status(403).json({ error: 'Nur der Super-Admin (ADMIN_TOKEN) darf Backups herunterladen.' });
      return;
    }
    if (db.dbPath === ':memory:') {
      response.status(400).json({ error: 'Backup im In-Memory-Modus nicht verfügbar.' });
      return;
    }
    const tmpFile = resolve(tmpdir(), `schach-backup-${randomBytes(8).toString('hex')}.sqlite`);
    try {
      db.createBackupSnapshot(tmpFile);
      const buffer = readFileSync(tmpFile);
      const dateStr = new Date().toISOString().slice(0, 10);
      audit(request, 'db_backup', 'sqlite', `bytes=${buffer.length}`);
      response.setHeader('Content-Type', 'application/x-sqlite3');
      response.setHeader('Content-Disposition', `attachment; filename="schach-backup-${dateStr}.sqlite"`);
      response.send(buffer);
    } catch (error) {
      const status = Number.isInteger(error?.status) ? error.status : 500;
      response.status(status).json({ error: status < 500 ? error.message : 'Backup fehlgeschlagen.' });
    } finally {
      try { unlinkSync(tmpFile); } catch {}
    }
  });

  attachModerationRoutes(router, {
    prefix: '/api',
    db,
    games,
    io,
    maxAccountsPerIp,
    requireActor: requireAdmin,
    audit,
    requireApiLimit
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
