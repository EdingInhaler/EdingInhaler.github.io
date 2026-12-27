import { randomBytes, randomUUID } from 'node:crypto';
import { Chess } from 'chess.js';
import { createGameTelemetry, evaluateFairPlay, recordMoveTiming, recordTelemetryEvent } from './anti-cheat.js';
import { generateChess960Fen } from './chess960.js';
import { TIME_CONTROLS, categoryForTimeControl } from './elo.js';
import { createRateLimiter, sanitizeText } from './security.js';

const FINISHED_ROOM_TTL_MS = 30 * 60 * 1000;
const WAITING_ROOM_TTL_MS = 2 * 60 * 60 * 1000;
const SESSION_TTL_MS = 2 * 60 * 60 * 1000;
const MAX_OPEN_CHALLENGES = 25;
const QUICK_EMOTES = Object.freeze({
  gl: 'Viel Glück!',
  nice: 'Guter Zug!',
  thanks: 'Danke!',
  rematch: 'Revanche?'
});

const cleanName = (name) => sanitizeText(name, 24) || 'Gast';
const createToken = () => randomBytes(32).toString('base64url');
const gameId = () => randomUUID().replaceAll('-', '').slice(0, 10).toUpperCase();

function hasMatingMaterial(chess, winnerColor) {
  const board = chess.board();
  let knights = 0;
  let bishops = 0;
  const bishopColors = new Set();
  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      const piece = board[r][c];
      if (!piece || piece.color !== winnerColor) continue;
      if (piece.type === 'p' || piece.type === 'r' || piece.type === 'q') return true;
      if (piece.type === 'n') knights += 1;
      if (piece.type === 'b') {
        bishops += 1;
        bishopColors.add((r + c) % 2);
      }
    }
  }
  return knights >= 2 || (knights >= 1 && bishops >= 1) || bishopColors.size >= 2;
}

export class GameManager {
  constructor(io, { reconnectGraceMs = 60000, maxRooms = 100, db = null } = {}) {
    this.io = io;
    this.reconnectGraceMs = reconnectGraceMs;
    this.maxRooms = Math.max(1, Math.floor(Number(maxRooms) || 100));
    this.db = db;
    this.games = new Map();
    this.sessions = new Map();
    this.socketTokens = new Map();
    this.socketWatchRooms = new Map();
    this.queues = new Map();
    this.openChallenges = new Map();
    this.directChallenges = new Map();
    this.arena = { title: 'Terfens Blitz-Arena', timeControl: '3+2', players: new Map() };
    if (this.db && typeof this.db.getArenaPlayers === 'function') {
      try {
        for (const p of this.db.getArenaPlayers()) {
          this.arena.players.set(p.userId, {
            userId: p.userId,
            name: p.name,
            points: p.points,
            wins: p.wins,
            draws: p.draws,
            losses: p.losses,
            streak: p.streak,
            waiting: false,
            socketId: null
          });
        }
      } catch {
        // start with empty arena if table not ready
      }
    }
    this.disconnectTimers = new Map();
    this.eventLimiter = createRateLimiter({ windowMs: 5000, max: 35 });
    this.chatLimiter = createRateLimiter({ windowMs: 10000, max: 5 });
    this.tickTimer = setInterval(() => this.tick(), 1000);
    this.tickTimer.unref();
  }

  dispose() {
    clearInterval(this.tickTimer);
    for (const timer of this.disconnectTimers.values()) clearTimeout(timer);
    this.disconnectTimers.clear();
    this.eventLimiter.dispose();
    this.chatLimiter.dispose();
  }

  rateKeyFor(socket) {
    return socket?.data?.clientIp || socket?.id || 'anon';
  }

  guardSocket(socket, handler) {
    return (payload) => {
      if (this.db && !this.userForSocket(socket)) {
        this.emitError(socket, 'Bitte melde dich zuerst an.');
        return;
      }
      const check = this.eventLimiter.check(this.rateKeyFor(socket));
      if (!check.allowed) {
        this.emitError(socket, 'Zu viele Anfragen. Bitte warte einen Moment.');
        return;
      }
      handler(payload);
    };
  }

  attach(socket) {
    socket.on('session:resume', this.guardSocket(socket, (payload = {}) => this.resume(socket, payload?.token)));
    socket.on('game:queue', this.guardSocket(socket, (payload = {}) => this.joinQueue(socket, payload)));
    socket.on('game:queue:leave', this.guardSocket(socket, () => this.leaveQueue(socket)));
    socket.on('room:create', this.guardSocket(socket, (payload = {}) => this.createRoom(socket, payload)));
    socket.on('room:join', this.guardSocket(socket, (payload = {}) => this.joinRoom(socket, payload)));
    socket.on('room:watch', this.guardSocket(socket, (payload = {}) => this.watchRoom(socket, payload)));
    socket.on('room:leave', this.guardSocket(socket, () => this.leaveRoom(socket)));
    socket.on('watch:leave', this.guardSocket(socket, () => this.leaveWatch(socket)));
    socket.on('challenge:create', this.guardSocket(socket, (payload = {}) => this.createChallenge(socket, payload)));
    socket.on('challenge:cancel', this.guardSocket(socket, () => this.cancelChallenge(socket)));
    socket.on('challenge:accept', this.guardSocket(socket, (payload = {}) => this.acceptChallenge(socket, payload)));
    socket.on('lobby:challenges:request', this.guardSocket(socket, () => this.sendChallenges(socket)));
    socket.on('lobby:players:request', this.guardSocket(socket, () => this.sendLobbyPlayers(socket)));
    socket.on('challenge:direct', this.guardSocket(socket, (payload = {}) => this.createDirectChallenge(socket, payload)));
    socket.on('challenge:direct:respond', this.guardSocket(socket, (payload = {}) => this.respondDirectChallenge(socket, payload)));
    socket.on('arena:state:request', this.guardSocket(socket, () => this.sendArenaState(socket)));
    socket.on('arena:join', this.guardSocket(socket, () => this.joinArena(socket)));
    socket.on('arena:leave', this.guardSocket(socket, () => this.leaveArena(socket)));
    socket.on('arena:pair', this.guardSocket(socket, () => this.pairArena(socket)));
    socket.on('arena:reset', this.guardSocket(socket, () => this.resetArena(socket)));
    socket.on('game:move', this.guardSocket(socket, (payload = {}) => this.move(socket, payload)));
    socket.on('game:resign', this.guardSocket(socket, () => this.resign(socket)));
    socket.on('game:draw:offer', this.guardSocket(socket, () => this.offerDraw(socket)));
    socket.on('game:draw:respond', this.guardSocket(socket, (payload = {}) => this.respondDraw(socket, payload?.accept === true)));
    socket.on('game:takeback:offer', this.guardSocket(socket, () => this.offerTakeback(socket)));
    socket.on('game:takeback:respond', this.guardSocket(socket, (payload = {}) => this.respondTakeback(socket, payload?.accept === true)));
    socket.on('game:emote', this.guardSocket(socket, (payload = {}) => this.sendEmote(socket, payload)));
    socket.on('game:rematch', this.guardSocket(socket, () => this.offerRematch(socket)));
    socket.on('game:pgn:request', this.guardSocket(socket, () => this.sendPgn(socket)));
    socket.on('chat:send', this.guardSocket(socket, (payload = {}) => this.sendChat(socket, payload)));
    socket.on('fairplay:telemetry', this.guardSocket(socket, (payload = {}) => this.handleFairPlayTelemetry(socket, payload)));
    socket.on('lobby:stats:request', this.guardSocket(socket, () => this.sendLobbyStats(socket)));
    socket.on('disconnect', () => this.disconnect(socket));
    this.broadcastLobbyStats();
    this.sendChallenges(socket);
    this.broadcastLobbyPlayers();
    this.sendArenaState(socket);
    if (this.db && typeof this.db.getServerSettings === 'function') {
      const settings = this.db.getServerSettings();
      if (settings?.announcement || settings?.maintenanceMode) {
        socket.emit('server:announcement', {
          announcement: settings.announcement || '',
          maintenanceMode: Boolean(settings.maintenanceMode)
        });
      }
    }
  }

  handleFairPlayTelemetry(socket, payload) {
    const game = this.gameForSocket(socket);
    if (!game || game.status !== 'active' || !game.fairplay) return;
    const session = this.sessionFor(socket, game);
    if (!session || !game.fairplay[session.color]) return;
    const type = String(payload?.type || '');
    if (!['visibility_hidden', 'blur', 'focus'].includes(type)) return;
    const playerTel = game.fairplay[session.color];
    recordTelemetryEvent(playerTel, type, Date.now());
    if (playerTel.tabSwitches >= 4 && !playerTel.warned) {
      playerTel.warned = true;
      socket.emit('fairplay:warning', {
        message: 'Fair-Play-Hinweis: Bitte bleibe während einer aktiven Online-Partie in diesem Tab. Wiederholte Tab-Wechsel werden protokolliert.'
      });
    }
  }

  leaveRoom(socket) {
    const token = this.socketTokens.get(socket.id);
    const session = token ? this.sessions.get(token) : null;
    if (!session) return;
    if (session.gameId) {
      const game = this.games.get(session.gameId);
      socket.leave(session.gameId);
      if (game && game.status === 'waiting' && game.players[session.color]?.token === token) {
        this.games.delete(game.id);
      }
      session.gameId = null;
      session.color = null;
    }
    this.deleteSessionIfUnused(token);
  }

  leaveWatch(socket) {
    const watchedId = this.socketWatchRooms.get(socket.id);
    if (!watchedId) return;
    this.socketWatchRooms.delete(socket.id);
    socket.leave(watchedId);
    const watchedGame = this.games.get(watchedId);
    if (watchedGame) {
      watchedGame.spectators.delete(socket.id);
      this.sendState(watchedGame);
    }
  }

  deleteSessionIfUnused(token) {
    if (!token) return;
    const session = this.sessions.get(token);
    if (!session) return;
    const game = session.gameId ? this.games.get(session.gameId) : null;
    if (game && game.status !== 'finished') return;
    if (session.socketId && this.socketTokens.get(session.socketId) === token) {
      this.socketTokens.delete(session.socketId);
    }
    const timer = this.disconnectTimers.get(token);
    if (timer) {
      clearTimeout(timer);
      this.disconnectTimers.delete(token);
    }
    this.sessions.delete(token);
  }

  emitError(socket, message) {
    socket.emit('game:error', { message });
  }

  userForSocket(socket) {
    const authUser = socket?.data?.user;
    if (!authUser?.id) return null;
    if (this.db) return this.db.getUserPublicById(authUser.id) || authUser;
    return authUser;
  }

  resolveName(socket, requestedName) {
    const user = this.userForSocket(socket);
    if (user?.username) return user.username;
    return cleanName(requestedName);
  }

  activeRoomCount() {
    let count = 0;
    for (const game of this.games.values()) {
      if (game.status !== 'finished') count += 1;
    }
    return count;
  }

  queueCount() {
    let count = 0;
    for (const entries of this.queues.values()) {
      if (Array.isArray(entries)) count += entries.length;
    }
    return count;
  }

  listActiveRoomsForAdmin() {
    const items = [];
    for (const game of this.games.values()) {
      items.push({
        id: game.id,
        status: game.status,
        timeControl: game.timeControlId,
        category: game.category,
        movesCount: game.chess.history().length,
        white: game.players.w
          ? {
              name: game.players.w.name,
              userId: game.players.w.userId ?? null,
              connected: Boolean(game.players.w.connected),
              tabSwitches: game.fairplay?.w?.tabSwitches ?? 0
            }
          : null,
        black: game.players.b
          ? {
              name: game.players.b.name,
              userId: game.players.b.userId ?? null,
              connected: Boolean(game.players.b.connected),
              tabSwitches: game.fairplay?.b?.tabSwitches ?? 0
            }
          : null,
        spectators: game.spectators?.size ?? 0,
        createdAt: game.createdAt ? new Date(game.createdAt).toISOString() : null
      });
    }
    return items.sort((a, b) => {
      const order = { active: 0, waiting: 1, finished: 2 };
      return (order[a.status] ?? 9) - (order[b.status] ?? 9);
    });
  }

  getOnlineUserIds() {
    const ids = new Set();
    if (!this.io?.sockets?.sockets) return ids;
    for (const socket of this.io.sockets.sockets.values()) {
      const uid = Number(socket.data?.user?.id);
      if (Number.isInteger(uid) && uid > 0) ids.add(uid);
    }
    return ids;
  }

  disconnectNonAdminSockets(reason = 'Wartungsmodus aktiv.') {
    if (!this.io?.sockets?.sockets) return 0;
    let disconnected = 0;
    for (const socket of this.io.sockets.sockets.values()) {
      if (!socket.data?.user?.isAdmin) {
        this.emitError(socket, reason);
        socket.disconnect(true);
        disconnected += 1;
      }
    }
    return disconnected;
  }

  clearRoomChat(gameId) {
    const cleanId = String(gameId || '').trim().toUpperCase();
    const game = this.games.get(cleanId);
    if (!game) return false;
    if (Array.isArray(game.chat)) {
      game.chat = [];
    }
    this.io.to(game.id).emit('chat:cleared', { gameId: game.id, byAdmin: true });
    return true;
  }

  sendWarningToUser(userId, { reason = '', issuedBy = 'Admin' } = {}) {
    const targetId = Number(userId);
    if (!Number.isInteger(targetId) || targetId <= 0 || !this.io?.sockets?.sockets) return 0;
    const payload = {
      reason: sanitizeText(reason, 240),
      issuedBy: sanitizeText(issuedBy, 40) || 'Admin',
      ts: Date.now()
    };
    let notified = 0;
    for (const socket of this.io.sockets.sockets.values()) {
      if (socket.data?.user?.id === targetId) {
        socket.emit('admin:warning', payload);
        notified += 1;
      }
    }
    return notified;
  }

  sendAdminRoomMessage(gameId, text, senderLabel = '🛡️ Admin') {
    const cleanId = String(gameId || '').trim().toUpperCase();
    const game = this.games.get(cleanId);
    if (!game) return false;
    const cleanText = sanitizeText(text, 200);
    if (!cleanText) return false;
    const message = {
      id: randomUUID().slice(0, 8),
      sender: sanitizeText(senderLabel, 40) || '🛡️ Admin',
      role: 'admin',
      text: cleanText,
      ts: Date.now()
    };
    if (!Array.isArray(game.chat)) game.chat = [];
    game.chat = [...game.chat, message].slice(-50);
    this.io.to(game.id).emit('chat:message', { gameId: game.id, message });
    return true;
  }

  broadcastServerState({ announcement = '', maintenanceMode = false } = {}) {
    this.io?.emit('server:announcement', {
      announcement: String(announcement || ''),
      maintenanceMode: Boolean(maintenanceMode)
    });
  }

  disconnectUserSockets(userId, reason = 'Sitzung wurde beendet.') {
    const targetId = Number(userId);
    if (!Number.isInteger(targetId) || targetId <= 0 || !this.io?.sockets?.sockets) return 0;
    let disconnected = 0;
    for (const socket of this.io.sockets.sockets.values()) {
      if (socket.data?.user?.id === targetId) {
        this.emitError(socket, reason);
        socket.disconnect(true);
        disconnected += 1;
      }
    }
    return disconnected;
  }

  disconnectIpSockets(ip, reason = 'Diese IP-Adresse wurde gesperrt.') {
    const targetIp = String(ip || '').trim();
    if (!targetIp || targetIp === 'unknown' || !this.io?.sockets?.sockets) return 0;
    let disconnected = 0;
    for (const socket of this.io.sockets.sockets.values()) {
      if (socket.data?.clientIp === targetIp) {
        this.emitError(socket, reason);
        socket.disconnect(true);
        disconnected += 1;
      }
    }
    return disconnected;
  }

  forceAbortGame(gameId, reason = 'admin_abort') {
    const cleanId = String(gameId || '').trim().toUpperCase();
    const game = this.games.get(cleanId);
    if (!game || game.status === 'finished') return false;
    if (game.status === 'active') {
      this.finish(game, '1/2-1/2', reason);
      return true;
    }
    // Waiting room: notify players, unlink sessions, delete room
    this.io.to(game.id).emit('game:error', { message: 'Dieser Raum wurde von einem Administrator geschlossen.' });
    this.io.to(game.id).emit('room:closed', { gameId: game.id });
    for (const color of ['w', 'b']) {
      const tok = game.players[color]?.token;
      if (!tok) continue;
      const sess = this.sessions.get(tok);
      if (sess && sess.gameId === game.id) {
        sess.gameId = null;
        sess.color = null;
      }
    }
    this.games.delete(game.id);
    this.broadcastLobbyStats();
    return true;
  }

  lobbyStatsPayload() {
    const onlinePlayers = this.io?.engine?.clientsCount ?? this.io?.sockets?.sockets?.size ?? 0;
    let activeGames = 0;
    for (const game of this.games.values()) {
      if (game.status === 'active') activeGames += 1;
    }
    return { onlinePlayers, activeGames };
  }

  sendLobbyStats(socket) {
    socket.emit('lobby:stats', this.lobbyStatsPayload());
  }

  broadcastLobbyStats() {
    this.io?.emit('lobby:stats', this.lobbyStatsPayload());
  }

  newSession(socket, name, extra = {}) {
    const prevToken = this.socketTokens.get(socket.id);
    if (prevToken) {
      this.deleteSessionIfUnused(prevToken);
    }
    const user = this.userForSocket(socket);
    const token = createToken();
    const session = {
      token,
      name: user?.username || cleanName(name),
      userId: user?.id ?? null,
      socketId: socket.id,
      connected: true,
      gameId: null,
      color: null,
      lastSeenAt: Date.now(),
      ...extra
    };
    this.sessions.set(token, session);
    this.socketTokens.set(socket.id, token);
    socket.emit('session:ready', { token });
    return session;
  }

  bindSocket(socket, session) {
    const authUser = this.userForSocket(socket);
    if (session.userId && (!authUser || authUser.id !== session.userId)) {
      socket.emit('session:expired', { message: 'Diese Sitzung gehört zu einem anderen Konto.' });
      return false;
    }
    const oldTimer = this.disconnectTimers.get(session.token);
    if (oldTimer) clearTimeout(oldTimer);
    this.disconnectTimers.delete(session.token);
    session.connected = true;
    session.lastSeenAt = Date.now();
    session.socketId = socket.id;
    if (authUser && !session.userId) {
      session.userId = authUser.id;
      session.name = authUser.username;
    }
    this.socketTokens.set(socket.id, session.token);
    const game = session.gameId ? this.games.get(session.gameId) : null;
    if (game) {
      const player = game.players[session.color];
      if (player) {
        player.connected = true;
        player.socketId = socket.id;
      }
      socket.join(game.id);
      this.sendState(game);
    }
    socket.emit('session:ready', {
      token: session.token,
      game: game ? this.serialize(game) : null,
      color: session.color,
      queued: session.queued === true
    });
    return true;
  }

  resume(socket, token) {
    if (typeof token !== 'string' || token.length < 20) return;
    const session = this.sessions.get(token);
    if (!session) {
      socket.emit('session:expired', { message: 'Deine vorherige Sitzung ist abgelaufen. Du kannst eine neue Partie starten.' });
      return;
    }
    if (!this.bindSocket(socket, session)) return;
    if (session.queued) socket.emit('queue:status', { status: 'searching', timeControl: session.timeControl });
  }

  joinQueue(socket, payload) {
    payload = payload && typeof payload === 'object' ? payload : {};
    const authUser = this.userForSocket(socket);
    if (authUser?.fairplayRestricted) {
      return this.emitError(socket, 'Dein Konto ist wegen Fair-Play-Verstößen für gewertete Matches gesperrt.');
    }
    const timeControl = TIME_CONTROLS[payload.timeControl];
    if (!timeControl) return this.emitError(socket, 'Bitte wähle eine gültige Zeitkontrolle.');
    const existing = this.sessions.get(this.socketTokens.get(socket.id));
    if (existing?.gameId && this.games.get(existing.gameId)?.status === 'active') {
      return this.emitError(socket, 'Du befindest dich bereits in einer aktiven Partie.');
    }
    if (this.activeRoomCount() >= this.maxRooms) {
      return this.emitError(socket, 'Der Server ist gerade voll. Bitte versuche es gleich erneut.');
    }
    this.leaveQueue(socket);
    this.cancelChallenge(socket);
    const session = this.newSession(socket, this.resolveName(socket, payload.name));
    session.queued = true;
    session.timeControl = payload.timeControl;
    const waiting = this.queues.get(payload.timeControl) || [];
    let matchedOpponent = null;
    while (waiting.length > 0) {
      const idx = waiting.findIndex((entry) => entry.token !== session.token);
      if (idx < 0) break;
      const candidate = waiting.splice(idx, 1)[0];
      const other = this.sessions.get(candidate.token);
      if (other && other.connected && !other.gameId) {
        matchedOpponent = other;
        break;
      }
      if (other) other.queued = false;
    }
    this.queues.set(payload.timeControl, waiting);
    if (matchedOpponent) {
      this.createMatch(matchedOpponent, session, payload.timeControl, timeControl);
      return;
    }
    waiting.push({ token: session.token });
    this.queues.set(payload.timeControl, waiting);
    socket.emit('queue:status', { status: 'searching', timeControl: payload.timeControl });
  }

  leaveQueue(socket) {
    const token = this.socketTokens.get(socket.id);
    const session = token ? this.sessions.get(token) : null;
    if (!session?.queued) return;
    const waiting = this.queues.get(session.timeControl) || [];
    this.queues.set(session.timeControl, waiting.filter((entry) => entry.token !== token));
    session.queued = false;
    socket.emit('queue:status', { status: 'left' });
  }

  createRoom(socket, payload) {
    payload = payload && typeof payload === 'object' ? payload : {};
    const timeControlId = payload.timeControl && TIME_CONTROLS[payload.timeControl] ? payload.timeControl : '3+2';
    const timeControl = TIME_CONTROLS[timeControlId];
    if (!timeControl) return this.emitError(socket, 'Bitte wähle eine gültige Zeitkontrolle.');
    if (this.gameForSocket(socket)?.status === 'active') {
      return this.emitError(socket, 'Beende erst deine aktuelle Partie, bevor du einen neuen Raum erstellst.');
    }
    if (this.activeRoomCount() >= this.maxRooms) {
      return this.emitError(socket, 'Maximale Raumzahl erreicht. Bitte versuche es später erneut.');
    }
    this.leaveQueue(socket);
    this.cancelChallenge(socket, true);

    const variant = payload.variant === 'chess960' ? 'chess960' : 'standard';
    const pref = payload.colorPreference;
    let hostColor = 'w';
    if (pref === 'b') hostColor = 'b';
    else if (pref === 'random') hostColor = Math.random() < 0.5 ? 'w' : 'b';

    const session = this.newSession(socket, this.resolveName(socket, payload.name));
    const id = gameId();
    const game = this.makeGame(id, timeControlId, timeControl, { variant });
    session.gameId = id;
    session.color = hostColor;
    game.players[hostColor] = this.playerFromSession(session, game.baseTimeMs, game.category);
    game.hostColor = hostColor;
    socket.join(id);
    this.games.set(id, game);
    socket.emit('session:ready', { token: session.token, color: hostColor, game: this.serialize(game) });
    socket.emit('room:created', { gameId: id, inviteUrl: `/?room=${id}`, watchUrl: `/?watch=${id}`, color: hostColor });
    this.sendState(game);
  }

  challengesPayload() {
    const items = [];
    for (const c of this.openChallenges.values()) {
      items.push({
        id: c.id,
        creatorName: c.creatorName,
        creatorElo: c.creatorElo,
        timeControl: c.timeControl,
        variant: c.variant,
        createdAt: c.createdAt
      });
    }
    return { items: items.sort((a, b) => b.createdAt - a.createdAt) };
  }

  sendChallenges(socket) {
    socket.emit('lobby:challenges', this.challengesPayload());
  }

  broadcastChallenges() {
    this.io?.emit('lobby:challenges', this.challengesPayload());
  }

  createChallenge(socket, payload) {
    payload = payload && typeof payload === 'object' ? payload : {};
    const timeControlId = payload.timeControl && TIME_CONTROLS[payload.timeControl] ? payload.timeControl : '3+2';
    if (!TIME_CONTROLS[timeControlId]) return this.emitError(socket, 'Bitte wähle eine gültige Zeitkontrolle.');
    if (this.gameForSocket(socket)?.status === 'active') {
      return this.emitError(socket, 'Beende erst deine aktuelle Partie.');
    }
    if (this.openChallenges.size >= MAX_OPEN_CHALLENGES && !this.openChallenges.has(socket.id)) {
      return this.emitError(socket, 'Zu viele offene Herausforderungen. Bitte nimm eine bestehende an.');
    }
    this.leaveQueue(socket);
    const user = this.userForSocket(socket);
    const variant = payload.variant === 'chess960' ? 'chess960' : 'standard';
    const category = categoryForTimeControl(timeControlId);
    const name = this.resolveName(socket, payload.name);
    const elo = user && this.db ? this.db.eloForCategory(user, category) : null;
    const challenge = {
      id: gameId().slice(0, 8),
      socketId: socket.id,
      userId: user?.id ?? null,
      creatorName: name,
      creatorElo: elo,
      timeControl: timeControlId,
      variant,
      createdAt: Date.now()
    };
    this.openChallenges.set(socket.id, challenge);
    socket.emit('challenge:created', { id: challenge.id });
    this.broadcastChallenges();
  }

  cancelChallenge(socket, silent = false) {
    if (!this.openChallenges.has(socket.id)) return;
    this.openChallenges.delete(socket.id);
    if (!silent) this.broadcastChallenges();
  }

  acceptChallenge(socket, payload) {
    payload = payload && typeof payload === 'object' ? payload : {};
    const id = String(payload.id || '').toUpperCase().slice(0, 12);
    let target = null;
    for (const c of this.openChallenges.values()) {
      if (c.id === id) { target = c; break; }
    }
    if (!target) return this.emitError(socket, 'Diese Herausforderung ist nicht mehr verfügbar.');
    if (target.socketId === socket.id) return this.emitError(socket, 'Du kannst deine eigene Herausforderung nicht annehmen.');
    const creatorSocket = this.io.sockets.sockets.get(target.socketId);
    if (!creatorSocket) {
      this.openChallenges.delete(target.socketId);
      this.broadcastChallenges();
      return this.emitError(socket, 'Der Herausforderer ist nicht mehr online.');
    }
    if (this.gameForSocket(creatorSocket)?.status === 'active') {
      this.openChallenges.delete(target.socketId);
      this.broadcastChallenges();
      return this.emitError(socket, 'Der Herausforderer ist bereits in einer anderen Partie.');
    }
    if (this.gameForSocket(socket)?.status === 'active') {
      return this.emitError(socket, 'Beende erst deine aktuelle Partie.');
    }
    if (this.activeRoomCount() >= this.maxRooms) {
      return this.emitError(socket, 'Der Server ist gerade voll.');
    }

    this.openChallenges.delete(target.socketId);
    this.openChallenges.delete(socket.id);
    this.leaveQueue(socket);
    this.leaveQueue(creatorSocket);
    this.broadcastChallenges();

    const s1 = this.newSession(creatorSocket, target.creatorName);
    const s2 = this.newSession(socket, this.resolveName(socket, payload.name));
    this.createMatch(s1, s2, target.timeControl, TIME_CONTROLS[target.timeControl], { variant: target.variant });
  }

  socketsForUser(userId) {
    const out = [];
    if (!userId) return out;
    for (const sock of this.io?.sockets?.sockets?.values?.() || []) {
      const u = this.userForSocket(sock);
      if (u && u.id === userId) out.push(sock);
    }
    return out;
  }

  isUserInActiveGame(userId) {
    if (!userId) return false;
    for (const game of this.games.values()) {
      if (game.status !== 'active') continue;
      if (game.players.w?.userId === userId || game.players.b?.userId === userId) return true;
    }
    return false;
  }

  lobbyPlayersPayload() {
    const byId = new Map();
    for (const sock of this.io?.sockets?.sockets?.values?.() || []) {
      const u = this.userForSocket(sock);
      if (!u || !u.id || byId.has(u.id)) continue;
      const eloBlitz = this.db && typeof this.db.eloForCategory === 'function'
        ? this.db.eloForCategory(u, 'blitz')
        : (u.eloBlitz ?? null);
      byId.set(u.id, {
        id: u.id,
        username: u.displayName || u.username || 'Spieler',
        eloBlitz,
        inGame: this.isUserInActiveGame(u.id)
      });
    }
    return {
      players: [...byId.values()].sort((a, b) => Number(a.inGame) - Number(b.inGame) || (b.eloBlitz || 0) - (a.eloBlitz || 0) || a.username.localeCompare(b.username, 'de'))
    };
  }

  sendLobbyPlayers(socket) {
    socket.emit('lobby:players', this.lobbyPlayersPayload());
  }

  broadcastLobbyPlayers() {
    this.io?.emit('lobby:players', this.lobbyPlayersPayload());
  }

  expireDirectChallenges(now = Date.now()) {
    for (const [id, ch] of this.directChallenges.entries()) {
      if (now - ch.createdAt > 90000) this.directChallenges.delete(id);
    }
  }

  createDirectChallenge(socket, payload) {
    payload = payload && typeof payload === 'object' ? payload : {};
    this.expireDirectChallenges();
    const sender = this.userForSocket(socket);
    if (!sender) return this.emitError(socket, 'Bitte melde dich zuerst an.');
    const targetUserId = String(payload.targetUserId || payload.userId || '').trim();
    if (!targetUserId) return this.emitError(socket, 'Kein Zielspieler angegeben.');
    if (String(targetUserId) === String(sender.id)) {
      return this.emitError(socket, 'Du kannst dich nicht selbst herausfordern.');
    }
    if (this.gameForSocket(socket)?.status === 'active') {
      return this.emitError(socket, 'Beende erst deine aktuelle Partie.');
    }
    const timeControlId = payload.timeControl && TIME_CONTROLS[payload.timeControl] ? payload.timeControl : '3+2';
    if (!TIME_CONTROLS[timeControlId]) {
      return this.emitError(socket, 'Bitte wähle eine gültige Zeitkontrolle.');
    }
    const targetSockets = [...(this.io?.sockets?.sockets?.values?.() || [])].filter((s) => {
      const u = this.userForSocket(s);
      return u && String(u.id) === targetUserId;
    });
    if (targetSockets.length === 0) {
      return this.emitError(socket, 'Dieser Spieler ist nicht mehr online.');
    }
    const targetUser = this.userForSocket(targetSockets[0]);
    if (this.isUserInActiveGame(targetUser.id)) {
      return this.emitError(socket, 'Dieser Spieler befindet sich gerade in einer Partie.');
    }
    const variant = payload.variant === 'chess960' ? 'chess960' : 'standard';
    const category = categoryForTimeControl(timeControlId);
    const fromName = this.resolveName(socket, sender.displayName || sender.username);
    const fromElo = this.db && typeof this.db.eloForCategory === 'function' ? this.db.eloForCategory(sender, category) : null;
    const challenge = {
      id: gameId().slice(0, 8),
      fromUserId: sender.id,
      fromSocketId: socket.id,
      fromName,
      fromElo,
      targetUserId: targetUser.id,
      targetName: targetUser.displayName || targetUser.username || 'Spieler',
      timeControl: timeControlId,
      variant,
      createdAt: Date.now()
    };
    for (const [oldId, old] of this.directChallenges.entries()) {
      if (old.fromUserId === sender.id && old.targetUserId === targetUser.id) {
        this.directChallenges.delete(oldId);
      }
    }
    this.directChallenges.set(challenge.id, challenge);
    for (const targetSock of targetSockets) {
      targetSock.emit('challenge:incoming', {
        id: challenge.id,
        fromUserId: challenge.fromUserId,
        fromName: challenge.fromName,
        fromElo: challenge.fromElo,
        timeControl: challenge.timeControl,
        variant: challenge.variant,
        createdAt: challenge.createdAt
      });
    }
    socket.emit('challenge:direct:sent', {
      id: challenge.id,
      targetUserId: challenge.targetUserId,
      targetName: challenge.targetName,
      timeControl: challenge.timeControl
    });
  }

  respondDirectChallenge(socket, payload) {
    payload = payload && typeof payload === 'object' ? payload : {};
    this.expireDirectChallenges();
    const user = this.userForSocket(socket);
    if (!user) return this.emitError(socket, 'Bitte melde dich zuerst an.');
    const id = String(payload.id || '').toUpperCase().slice(0, 12);
    const accept = payload.accept === true;
    const challenge = this.directChallenges.get(id);
    if (!challenge || String(challenge.targetUserId) !== String(user.id)) {
      return this.emitError(socket, 'Diese Direkt-Herausforderung ist abgelaufen oder ungültig.');
    }
    this.directChallenges.delete(id);
    const senderSocket = this.io?.sockets?.sockets?.get(challenge.fromSocketId)
      || this.socketsForUser(challenge.fromUserId)[0]
      || null;
    if (!accept) {
      if (senderSocket) {
        senderSocket.emit('challenge:direct:declined', {
          id: challenge.id,
          byName: user.displayName || user.username || 'Spieler'
        });
      }
      return;
    }
    if (!senderSocket) {
      return this.emitError(socket, 'Der Herausforderer ist nicht mehr online.');
    }
    if (this.gameForSocket(senderSocket)?.status === 'active') {
      return this.emitError(socket, 'Der Herausforderer ist bereits in einer anderen Partie.');
    }
    if (this.gameForSocket(socket)?.status === 'active') {
      return this.emitError(socket, 'Beende erst deine aktuelle Partie.');
    }
    if (this.activeRoomCount() >= this.maxRooms) {
      return this.emitError(socket, 'Der Server ist gerade voll.');
    }
    this.openChallenges.delete(senderSocket.id);
    this.openChallenges.delete(socket.id);
    this.leaveQueue(socket);
    this.leaveQueue(senderSocket);
    this.broadcastChallenges();
    const s1 = this.newSession(senderSocket, challenge.fromName);
    const s2 = this.newSession(socket, this.resolveName(socket, user.displayName || user.username));
    this.createMatch(s1, s2, challenge.timeControl, TIME_CONTROLS[challenge.timeControl], { variant: challenge.variant });
  }

  arenaStatePayload(forUserId = null) {
    const standings = [...this.arena.players.values()]
      .sort((a, b) => b.points - a.points || b.wins - a.wins || b.streak - a.streak || a.name.localeCompare(b.name, 'de'))
      .map((p, index) => ({
        rank: index + 1,
        userId: p.userId,
        name: p.name,
        points: p.points,
        wins: p.wins,
        draws: p.draws,
        losses: p.losses,
        streak: p.streak,
        waiting: Boolean(p.waiting),
        inGame: this.isUserInActiveGame(p.userId)
      }));
    const me = forUserId != null ? this.arena.players.get(forUserId) : null;
    const winners = this.db && typeof this.db.listArenaWinners === 'function'
      ? this.db.listArenaWinners(5)
      : [];
    return {
      title: this.arena.title,
      timeControl: this.arena.timeControl,
      joined: Boolean(me),
      waiting: Boolean(me?.waiting),
      standings,
      winners
    };
  }

  persistArenaPlayer(entry) {
    if (!entry || !this.db || typeof this.db.upsertArenaPlayer !== 'function') return;
    try { this.db.upsertArenaPlayer(entry); } catch {}
  }

  sendArenaState(socket) {
    const u = this.userForSocket(socket);
    socket.emit('arena:state', this.arenaStatePayload(u?.id ?? null));
  }

  broadcastArenaState() {
    for (const sock of this.io?.sockets?.sockets?.values?.() || []) {
      this.sendArenaState(sock);
    }
  }

  joinArena(socket) {
    const user = this.userForSocket(socket);
    if (!user) return this.emitError(socket, 'Bitte melde dich zuerst an.');
    let entry = this.arena.players.get(user.id);
    if (entry) {
      entry.socketId = socket.id;
      entry.name = user.displayName || user.username || entry.name;
    } else {
      entry = {
        userId: user.id,
        name: user.displayName || user.username || 'Spieler',
        points: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        streak: 0,
        waiting: false,
        socketId: socket.id
      };
      this.arena.players.set(user.id, entry);
    }
    this.persistArenaPlayer(entry);
    this.broadcastArenaState();
  }

  leaveArena(socket) {
    const user = this.userForSocket(socket);
    if (!user) return;
    if (this.arena.players.delete(user.id)) {
      if (this.db && typeof this.db.deleteArenaPlayer === 'function') {
        try { this.db.deleteArenaPlayer(user.id); } catch {}
      }
      this.broadcastArenaState();
    }
  }

  pairArena(socket) {
    const user = this.userForSocket(socket);
    if (!user) return this.emitError(socket, 'Bitte melde dich zuerst an.');
    if (user.fairplayRestricted) {
      return this.emitError(socket, 'Dein Konto ist wegen Fair-Play-Verstößen für gewertete Matches gesperrt.');
    }
    if (this.gameForSocket(socket)?.status === 'active') {
      return this.emitError(socket, 'Beende erst deine aktuelle Partie.');
    }
    let entry = this.arena.players.get(user.id);
    if (!entry) {
      entry = {
        userId: user.id,
        name: user.displayName || user.username || 'Spieler',
        points: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        streak: 0,
        waiting: false,
        socketId: socket.id
      };
      this.arena.players.set(user.id, entry);
      this.persistArenaPlayer(entry);
    } else {
      entry.socketId = socket.id;
    }
    entry.waiting = true;

    let opponent = null;
    let opponentSocket = null;
    for (const candidate of this.arena.players.values()) {
      if (candidate.userId === user.id || !candidate.waiting) continue;
      if (this.isUserInActiveGame(candidate.userId)) {
        candidate.waiting = false;
        continue;
      }
      const sock = this.io?.sockets?.sockets?.get(candidate.socketId);
      if (!sock || !sock.connected) {
        candidate.waiting = false;
        continue;
      }
      opponent = candidate;
      opponentSocket = sock;
      break;
    }

    if (opponent && opponentSocket) {
      if (this.activeRoomCount() >= this.maxRooms) {
        entry.waiting = false;
        this.broadcastArenaState();
        return this.emitError(socket, 'Der Server ist gerade voll.');
      }
      entry.waiting = false;
      opponent.waiting = false;
      this.leaveQueue(socket);
      this.leaveQueue(opponentSocket);
      this.openChallenges.delete(socket.id);
      this.openChallenges.delete(opponentSocket.id);
      this.broadcastChallenges();
      const s1 = this.newSession(opponentSocket, opponent.name);
      const s2 = this.newSession(socket, entry.name);
      this.createMatch(s1, s2, this.arena.timeControl, TIME_CONTROLS[this.arena.timeControl], { arenaGame: true });
    }
    this.broadcastArenaState();
  }

  resetArena(socket) {
    const user = this.userForSocket(socket);
    if (!user?.isAdmin) {
      return this.emitError(socket, 'Nur für Admins.');
    }
    const sorted = [...this.arena.players.values()]
      .sort((a, b) => b.points - a.points || b.wins - a.wins || b.streak - a.streak || a.name.localeCompare(b.name, 'de'));
    if (sorted.length > 0 && sorted[0].points > 0 && this.db && typeof this.db.recordArenaWinner === 'function') {
      try { this.db.recordArenaWinner(sorted[0]); } catch {}
    }
    if (this.db && typeof this.db.clearArenaPlayers === 'function') {
      try { this.db.clearArenaPlayers(); } catch {}
    }
    this.arena.players.clear();
    this.broadcastArenaState();
  }

  joinRoom(socket, payload) {
    payload = payload && typeof payload === 'object' ? payload : {};
    const id = String(payload.gameId || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
    const game = this.games.get(id);
    if (!game || game.status !== 'waiting') {
      return this.emitError(socket, 'Dieser Einladungsraum ist nicht verfügbar.');
    }
    const openColor = !game.players.w ? 'w' : (!game.players.b ? 'b' : null);
    if (!openColor) return this.emitError(socket, 'Dieser Einladungsraum ist bereits voll.');
    const hostPlayer = game.players[openColor === 'w' ? 'b' : 'w'];
    if (hostPlayer && !hostPlayer.connected) {
      return this.emitError(socket, 'Der Gastgeber ist derzeit offline.');
    }
    if (this.gameForSocket(socket)?.id === id) return this.emitError(socket, 'Du bist bereits in diesem Raum.');
    if (this.gameForSocket(socket)?.status === 'active') {
      return this.emitError(socket, 'Beende erst deine aktuelle Partie, bevor du beitrittst.');
    }
    this.cancelChallenge(socket);
    this.leaveQueue(socket);
    const session = this.newSession(socket, this.resolveName(socket, payload.name));
    session.gameId = id;
    session.color = openColor;
    game.players[openColor] = this.playerFromSession(session, game.baseTimeMs, game.category);
    game.status = 'active';
    game.turnStartedAt = Date.now();
    socket.join(id);
    socket.emit('session:ready', { token: session.token, color: openColor, game: this.serialize(game) });
    this.io.to(id).emit('match:found', { game: this.serialize(game) });
    this.sendState(game);
  }

  watchRoom(socket, payload) {
    payload = payload && typeof payload === 'object' ? payload : {};
    const id = String(payload.gameId || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
    const game = this.games.get(id);
    if (!game) {
      return this.emitError(socket, 'Dieser Zuschauer-Raum wurde nicht gefunden.');
    }
    const prevWatch = this.socketWatchRooms.get(socket.id);
    if (prevWatch && prevWatch !== id) {
      socket.leave(prevWatch);
      const prevGame = this.games.get(prevWatch);
      if (prevGame) {
        prevGame.spectators.delete(socket.id);
        this.sendState(prevGame);
      }
    }
    socket.join(id);
    game.spectators.add(socket.id);
    this.socketWatchRooms.set(socket.id, id);
    socket.emit('watch:joined', { game: this.serialize(game) });
    this.sendState(game);
  }

  playerFromSession(session, baseTimeMs, category) {
    let elo = null;
    if (session.userId && this.db) {
      const user = this.db.getUserPublicById(session.userId);
      elo = this.db.eloForCategory(user, category);
    }
    return {
      token: session.token,
      userId: session.userId ?? null,
      name: session.name,
      elo,
      socketId: session.socketId,
      connected: session.connected,
      color: session.color,
      remainingMs: baseTimeMs
    };
  }

  makeGame(id, timeControlId, timeControl, { variant = 'standard', startFen = null, arenaGame = false } = {}) {
    const baseTimeMs = timeControl.baseSeconds * 1000;
    const category = timeControl.category || categoryForTimeControl(timeControlId);
    const is960 = variant === 'chess960';
    const generated = is960 ? (startFen ? { fen: startFen, index: null } : generateChess960Fen()) : null;
    const chess = is960 ? new Chess(generated.fen) : new Chess();
    return {
      id,
      variant: is960 ? 'chess960' : 'standard',
      startFen: is960 ? generated.fen : null,
      arenaGame: Boolean(arenaGame),
      timeControlId,
      category,
      timeControl: { ...timeControl, category },
      baseTimeMs,
      incrementMs: timeControl.incrementSeconds * 1000,
      chess,
      players: { w: null, b: null },
      spectators: new Set(),
      chat: [],
      status: 'waiting',
      createdAt: Date.now(),
      finishedAt: null,
      turnStartedAt: null,
      clockHistory: [],
      drawOffer: null,
      takebackOffer: null,
      rematchOffers: new Set(),
      rematchGameId: null,
      lastClockSecond: null,
      result: null,
      reason: null,
      eloDelta: null,
      fairplay: createGameTelemetry()
    };
  }

  createMatch(white, black, timeControlId, timeControl, options = {}) {
    if (this.activeRoomCount() >= this.maxRooms) {
      this.emitError(this.io.sockets.sockets.get(white.socketId) || { emit: () => {} }, 'Server ist voll.');
      this.emitError(this.io.sockets.sockets.get(black.socketId) || { emit: () => {} }, 'Server ist voll.');
      return;
    }
    white.queued = false;
    black.queued = false;
    const swap = Math.random() < 0.5;
    const wSession = swap ? black : white;
    const bSession = swap ? white : black;

    const id = gameId();
    const game = this.makeGame(id, timeControlId, timeControl, options);
    wSession.gameId = id;
    wSession.color = 'w';
    bSession.gameId = id;
    bSession.color = 'b';
    game.players.w = this.playerFromSession(wSession, game.baseTimeMs, game.category);
    game.players.b = this.playerFromSession(bSession, game.baseTimeMs, game.category);
    game.status = 'active';
    game.turnStartedAt = Date.now();
    this.games.set(id, game);

    for (const player of [wSession, bSession]) {
      const socket = this.io.sockets.sockets.get(player.socketId);
      if (socket) {
        socket.join(id);
        socket.emit('session:ready', { token: player.token, color: player.color, game: this.serialize(game) });
      }
    }
    this.io.to(id).emit('match:found', { game: this.serialize(game) });
    this.sendState(game);
    this.broadcastLobbyPlayers();
  }

  sessionFor(socket, game) {
    const token = this.socketTokens.get(socket.id);
    const session = token ? this.sessions.get(token) : null;
    if (!session || session.gameId !== game.id || !session.color) {
      this.emitError(socket, 'Du bist kein aktiver Spieler in dieser Partie.');
      return null;
    }
    return session;
  }

  move(socket, payload) {
    payload = payload && typeof payload === 'object' ? payload : {};
    const game = this.games.get(String(payload.gameId || '').toUpperCase());
    if (!game || game.status !== 'active') return this.emitError(socket, 'Diese Partie ist nicht aktiv.');
    const session = this.sessionFor(socket, game);
    if (!session) return;
    if (game.chess.turn() !== session.color) return this.emitError(socket, 'Du bist nicht am Zug.');
    const prevClocks = {
      w: game.players.w?.remainingMs ?? game.baseTimeMs,
      b: game.players.b?.remainingMs ?? game.baseTimeMs
    };
    const activePlayer = game.players[session.color];
    const remainingBeforeMove = this.clockFor(game, session.color);
    if (remainingBeforeMove <= 0) {
      activePlayer.remainingMs = 0;
      const winnerColor = session.color === 'w' ? 'b' : 'w';
      if (!hasMatingMaterial(game.chess, winnerColor)) {
        this.finish(game, '1/2-1/2', 'timeout_vs_insufficient');
      } else {
        this.finish(game, session.color === 'w' ? '0-1' : '1-0', 'timeout');
      }
      return;
    }
    let move;
    try {
      move = game.chess.move({
        from: payload.from,
        to: payload.to,
        promotion: payload.promotion || 'q'
      });
    } catch {
      move = null;
    }
    if (!move) return this.emitError(socket, 'Dieser Zug ist nicht regelkonform.');

    const nowMs = Date.now();
    const moveElapsedMs = Math.max(0, nowMs - (game.turnStartedAt || nowMs));
    if (game.fairplay?.[session.color]) {
      recordMoveTiming(game.fairplay[session.color], moveElapsedMs, nowMs, {
        isPremove: Boolean(payload?.isPremove)
      });
    }
    game.clockHistory.push(prevClocks);
    if (game.clockHistory.length > 400) game.clockHistory.shift();
    activePlayer.remainingMs = remainingBeforeMove + game.incrementMs;
    game.turnStartedAt = nowMs;
    game.lastClockSecond = null;
    game.drawOffer = null;
    game.takebackOffer = null;
    if (game.chess.isCheckmate()) this.finish(game, session.color === 'w' ? '1-0' : '0-1', 'checkmate');
    else if (game.chess.isDraw()) this.finish(game, '1/2-1/2', game.chess.isStalemate() ? 'stalemate' : 'draw');
    else this.sendState(game);
  }

  resign(socket) {
    const game = this.gameForSocket(socket);
    if (!game || game.status !== 'active') return this.emitError(socket, 'Es gibt keine aktive Partie zum Aufgeben.');
    const session = this.sessionFor(socket, game);
    if (!session) return;
    this.finish(game, session.color === 'w' ? '0-1' : '1-0', 'resignation');
  }

  offerTakeback(socket) {
    const game = this.gameForSocket(socket);
    if (!game || game.status !== 'active') return this.emitError(socket, 'Es gibt keine aktive Partie.');
    const session = this.sessionFor(socket, game);
    if (!session) return;
    if (game.chess.history().length === 0) return this.emitError(socket, 'Es gibt noch keinen Zug zum Zurücknehmen.');
    game.takebackOffer = session.color;
    this.io.to(game.id).emit('takeback:offered', { color: session.color });
    this.sendState(game);
  }

  respondTakeback(socket, accept) {
    const game = this.gameForSocket(socket);
    if (!game || game.status !== 'active' || !game.takebackOffer) return;
    const session = this.sessionFor(socket, game);
    if (!session || session.color === game.takebackOffer) return;
    const offerBy = game.takebackOffer;
    game.takebackOffer = null;
    if (accept) {
      game.chess.undo();
      const restoredClocks = game.clockHistory.pop();
      if (restoredClocks) {
        if (game.players.w) game.players.w.remainingMs = restoredClocks.w;
        if (game.players.b) game.players.b.remainingMs = restoredClocks.b;
      }
      game.turnStartedAt = Date.now();
      game.lastClockSecond = null;
      this.io.to(game.id).emit('takeback:accepted', { by: offerBy });
    } else {
      this.io.to(game.id).emit('takeback:declined', { by: offerBy });
    }
    this.sendState(game);
  }

  sendEmote(socket, payload) {
    const game = this.gameForSocket(socket);
    if (!game) return;
    const session = this.sessionFor(socket, game);
    if (!session) return;
    const key = String(payload?.emote || '');
    const text = QUICK_EMOTES[key];
    if (!text) return;
    if (!this.chatLimiter.check(this.rateKeyFor(socket)).allowed) {
      return this.emitError(socket, 'Bitte warte kurz vor dem nächsten Emote.');
    }
    this.io.to(game.id).emit('game:emote', {
      color: session.color,
      name: session.name,
      emote: key,
      text
    });
  }

  offerDraw(socket) {
    const game = this.gameForSocket(socket);
    if (!game || game.status !== 'active') return this.emitError(socket, 'Es gibt keine aktive Partie.');
    const session = this.sessionFor(socket, game);
    if (!session) return;
    game.drawOffer = session.color;
    this.io.to(game.id).emit('draw:offered', { color: session.color });
  }

  respondDraw(socket, accept) {
    const game = this.gameForSocket(socket);
    if (!game || game.status !== 'active' || !game.drawOffer) return this.emitError(socket, 'Kein Remis-Angebot vorhanden.');
    const session = this.sessionFor(socket, game);
    if (!session || session.color === game.drawOffer) return;
    if (accept) this.finish(game, '1/2-1/2', 'agreement');
    else {
      game.drawOffer = null;
      this.io.to(game.id).emit('draw:declined', {});
    }
  }

  offerRematch(socket) {
    const game = this.gameForSocket(socket);
    if (!game || game.status !== 'finished') return this.emitError(socket, 'Revanche ist erst nach Partieende möglich.');
    if (game.rematchGameId) return this.emitError(socket, 'Eine Revanche wurde bereits gestartet.');
    const session = this.sessionFor(socket, game);
    if (!session) return;
    game.rematchOffers.add(session.color);
    this.io.to(game.id).emit('rematch:offered', { color: session.color });
    if (game.rematchOffers.size === 2) this.startRematch(game);
  }

  startRematch(previous) {
    if (previous.rematchGameId) return;
    const oldBlack = this.sessions.get(previous.players.b?.token);
    const oldWhite = this.sessions.get(previous.players.w?.token);
    if (!oldBlack || !oldWhite || !oldBlack.connected || !oldWhite.connected) {
      this.io.to(previous.id).emit('game:error', { message: 'Revanche nicht möglich: Ein Spieler ist offline.' });
      return;
    }
    const id = gameId();
    previous.rematchGameId = id;
    const next = this.makeGame(id, previous.timeControlId, previous.timeControl, { variant: previous.variant });
    oldBlack.gameId = id;
    oldBlack.color = 'w';
    oldWhite.gameId = id;
    oldWhite.color = 'b';
    next.players.w = this.playerFromSession(oldBlack, next.baseTimeMs, next.category);
    next.players.b = this.playerFromSession(oldWhite, next.baseTimeMs, next.category);
    const prevSeries = previous.series || {
      gameNumber: 1,
      p1Token: previous.players.w?.token || 'w',
      p2Token: previous.players.b?.token || 'b',
      p1Wins: 0,
      p2Wins: 0,
      draws: 0
    };
    const nextSeries = { ...prevSeries };
    if (previous.result === '1-0') {
      if (previous.players.w?.token === nextSeries.p1Token) nextSeries.p1Wins += 1;
      else nextSeries.p2Wins += 1;
    } else if (previous.result === '0-1') {
      if (previous.players.b?.token === nextSeries.p1Token) nextSeries.p1Wins += 1;
      else nextSeries.p2Wins += 1;
    } else if (previous.result === '1/2-1/2') {
      nextSeries.draws += 1;
    }
    nextSeries.gameNumber += 1;
    next.series = nextSeries;
    next.status = 'active';
    next.turnStartedAt = Date.now();
    this.games.set(id, next);
    for (const color of ['w', 'b']) {
      const player = next.players[color];
      const session = this.sessions.get(player.token);
      const playerSocket = session && this.io.sockets.sockets.get(session.socketId);
      if (playerSocket) {
        playerSocket.leave(previous.id);
        playerSocket.join(id);
        playerSocket.emit('session:ready', { token: session.token, color, game: this.serialize(next) });
      }
    }
    this.io.to(id).emit('rematch:started', { game: this.serialize(next) });
    this.sendState(next);
  }

  sendChat(socket, payload) {
    payload = payload && typeof payload === 'object' ? payload : {};
    const authUser = this.userForSocket(socket);
    if (authUser?.isChatMuted) {
      return this.emitError(socket, 'Du bist derzeit im Chat stummgeschaltet.');
    }
    if (!authUser?.isAdmin && this.db?.getServerSettings?.()?.globalChatDisabled) {
      return this.emitError(socket, 'Der Spiel-Chat ist derzeit global deaktiviert.');
    }
    const limit = this.chatLimiter.check(this.rateKeyFor(socket));
    if (!limit.allowed) {
      return this.emitError(socket, `Chat-Limit erreicht. Bitte warte ${limit.retryAfterSec} s.`);
    }
    const text = sanitizeText(payload.text, 200);
    if (!text) return;

    const watchedId = this.socketWatchRooms.get(socket.id);
    const game = this.gameForSocket(socket)
      || (watchedId ? this.games.get(watchedId) : null);
    if (!game) return;

    const token = this.socketTokens.get(socket.id);
    const session = token ? this.sessions.get(token) : null;
    const isPlayer = session && session.gameId === game.id && Boolean(session.color);
    const sender = isPlayer ? session.name : (authUser?.username || 'Zuschauer');
    const role = isPlayer ? session.color : 'spectator';

    const message = {
      id: randomUUID().slice(0, 8),
      sender: sanitizeText(sender, 24) || 'Gast',
      role,
      text,
      ts: Date.now()
    };
    game.chat.push(message);
    if (game.chat.length > 50) game.chat.shift();
    this.io.to(game.id).emit('chat:message', { gameId: game.id, message });
  }

  sendPgn(socket) {
    const game = this.gameForSocket(socket)
      || (this.socketWatchRooms.get(socket.id) ? this.games.get(this.socketWatchRooms.get(socket.id)) : null);
    if (!game) return this.emitError(socket, 'Keine Partie zum Exportieren vorhanden.');
    socket.emit('game:pgn', { pgn: this.pgnFor(game), gameId: game.id });
  }

  pgnFor(game) {
    const headers = [
      '[Event "Terfens Schach Online"]',
      `[Site "https://schach.terfens.me"]`,
      `[White "${sanitizeText(game.players.w?.name || 'White', 32).replaceAll('"', '')}"]`,
      `[Black "${sanitizeText(game.players.b?.name || 'Black', 32).replaceAll('"', '')}"]`,
      `[TimeControl "${game.timeControlId}"]`,
      `[Result "${game.result || '*'}"]`
    ];
    if (game.variant === 'chess960') {
      headers.push('[Variant "Chess960"]');
    }
    if (game.startFen) {
      headers.push('[SetUp "1"]');
      headers.push(`[FEN "${game.startFen}"]`);
    }
    if (game.players.w?.elo) headers.push(`[WhiteElo "${game.players.w.elo}"]`);
    if (game.players.b?.elo) headers.push(`[BlackElo "${game.players.b.elo}"]`);
    const moves = game.chess.pgn({ maxWidth: 0 });
    const strippedMoves = moves
      .replace(/^\[[^\]]+\]\s*/gm, '')
      .replace(/(?:\s+(?:1-0|0-1|1\/2-1\/2|\*))+$/g, '')
      .trim();
    const cleanMoves = /^(?:1-0|0-1|1\/2-1\/2|\*)$/.test(strippedMoves) ? '' : strippedMoves;
    const res = game.result || '*';
    const body = cleanMoves ? `${cleanMoves} ${res}` : res;
    return `${headers.join('\n')}\n\n${body}`;
  }

  gameForSocket(socket) {
    const token = this.socketTokens.get(socket.id);
    const session = token ? this.sessions.get(token) : null;
    return session?.gameId ? this.games.get(session.gameId) : null;
  }

  finish(game, result, reason) {
    if (game.status !== 'active') return;
    const activeColor = game.chess.turn();
    if (game.players[activeColor]) {
      game.players[activeColor].remainingMs = this.clockFor(game, activeColor);
    }
    game.status = 'finished';
    game.finishedAt = Date.now();
    game.result = result;
    game.reason = reason;
    game.turnStartedAt = null;
    game.drawOffer = null;

    const pgn = this.pgnFor(game);
    if (this.db) {
      try {
        const saved = this.db.recordGame({
          id: game.id,
          whiteUserId: game.players.w?.userId ?? null,
          blackUserId: game.players.b?.userId ?? null,
          whiteName: game.players.w?.name || 'Gast',
          blackName: game.players.b?.name || 'Gast',
          whiteElo: game.players.w?.elo ?? null,
          blackElo: game.players.b?.elo ?? null,
          timeControl: game.timeControlId,
          category: game.category,
          result,
          reason,
          pgn,
          movesCount: game.chess.history().length,
          mode: 'online'
        });
        game.eloDelta = { w: saved.whiteEloDelta, b: saved.blackEloDelta };
      } catch (err) {
        console.error('Failed to persist game:', err.message);
      }
    }

    let fairplayFlagged = false;
    if (this.db && game.fairplay) {
      for (const color of ['w', 'b']) {
        const player = game.players[color];
        if (!player?.userId) continue;
        const evalResult = evaluateFairPlay(game.fairplay[color], { category: game.category });
        if (evalResult.flagged) {
          fairplayFlagged = true;
          try {
            this.db.recordFairPlayFlag({
              gameId: game.id,
              userId: player.userId,
              score: evalResult.suspicionScore,
              reasons: evalResult.reasons,
              stats: evalResult.stats
            });
          } catch (err) {
            console.error('Failed to persist fair-play flag:', err.message);
          }
        }
      }
    }

    if (game.arenaGame) {
      const awardPlayer = (userId, outcome) => {
        if (!userId) return;
        const entry = this.arena.players.get(userId);
        if (!entry) return;
        if (outcome === 'win') {
          entry.points += entry.streak >= 2 ? 4 : 2;
          entry.wins += 1;
          entry.streak += 1;
        } else if (outcome === 'draw') {
          entry.points += 1;
          entry.draws += 1;
          entry.streak = 0;
        } else {
          entry.losses += 1;
          entry.streak = 0;
        }
        this.persistArenaPlayer(entry);
      };
      const wOutcome = result === '1-0' ? 'win' : (result === '0-1' ? 'loss' : 'draw');
      const bOutcome = result === '0-1' ? 'win' : (result === '1-0' ? 'loss' : 'draw');
      awardPlayer(game.players.w?.userId, wOutcome);
      awardPlayer(game.players.b?.userId, bOutcome);
      this.broadcastArenaState();
    }

    this.io.to(game.id).emit('game:over', {
      result,
      reason,
      pgn,
      eloDelta: game.eloDelta,
      fairplayFlagged,
      game: this.serialize(game)
    });
    this.sendState(game);
    this.broadcastLobbyPlayers();
  }

  tick() {
    const now = Date.now();
    for (const [id, game] of this.games.entries()) {
      if (game.status === 'finished' && game.finishedAt && now - game.finishedAt > FINISHED_ROOM_TTL_MS) {
        for (const color of ['w', 'b']) {
          const tok = game.players[color]?.token;
          if (!tok) continue;
          const sess = this.sessions.get(tok);
          if (sess && sess.gameId === id) {
            sess.gameId = null;
            sess.color = null;
            if (!sess.connected && !sess.queued) {
              this.sessions.delete(tok);
              const timer = this.disconnectTimers.get(tok);
              if (timer) {
                clearTimeout(timer);
                this.disconnectTimers.delete(tok);
              }
            }
          }
        }
        this.games.delete(id);
        continue;
      }
      if (game.status === 'waiting' && game.createdAt && now - game.createdAt > WAITING_ROOM_TTL_MS) {
        for (const color of ['w', 'b']) {
          const tok = game.players[color]?.token;
          if (!tok) continue;
          const sess = this.sessions.get(tok);
          if (sess && sess.gameId === id) {
            sess.gameId = null;
            sess.color = null;
            if (!sess.connected && !sess.queued) {
              this.sessions.delete(tok);
              const timer = this.disconnectTimers.get(tok);
              if (timer) {
                clearTimeout(timer);
                this.disconnectTimers.delete(tok);
              }
            }
          }
        }
        this.games.delete(id);
        continue;
      }
      if (game.status !== 'active' || !game.turnStartedAt) continue;
      const color = game.chess.turn();
      const remaining = this.clockFor(game, color, now);
      if (remaining <= 0) {
        game.players[color].remainingMs = 0;
        const winnerColor = color === 'w' ? 'b' : 'w';
        if (!hasMatingMaterial(game.chess, winnerColor)) {
          this.finish(game, '1/2-1/2', 'timeout_vs_insufficient');
        } else {
          this.finish(game, color === 'w' ? '0-1' : '1-0', 'timeout');
        }
        continue;
      }
      const second = Math.ceil(remaining / 1000);
      if (second !== game.lastClockSecond) {
        game.lastClockSecond = second;
        this.sendState(game);
      }
    }
    for (const [tok, sess] of this.sessions.entries()) {
      if (sess.connected || sess.queued) continue;
      const activeGame = sess.gameId ? this.games.get(sess.gameId) : null;
      if (activeGame) continue;
      if (now - (sess.lastSeenAt || 0) > SESSION_TTL_MS) {
        this.sessions.delete(tok);
        const timer = this.disconnectTimers.get(tok);
        if (timer) {
          clearTimeout(timer);
          this.disconnectTimers.delete(tok);
        }
      }
    }
  }

  clockFor(game, color, now = Date.now()) {
    const remaining = game.players[color]?.remainingMs ?? game.baseTimeMs;
    if (game.status !== 'active' || game.chess.turn() !== color || !game.turnStartedAt) return Math.max(0, remaining);
    return Math.max(0, remaining - (now - game.turnStartedAt));
  }

  serialize(game) {
    const history = game.chess.history({ verbose: true }).map((move, index) => ({
      ply: index + 1,
      color: move.color,
      san: move.san,
      uci: `${move.from}${move.to}${move.promotion || ''}`,
      from: move.from,
      to: move.to,
      promotion: move.promotion || null,
      captured: move.captured || null
    }));
    return {
      id: game.id,
      variant: game.variant || 'standard',
      startFen: game.startFen || null,
      arenaGame: Boolean(game.arenaGame),
      status: game.status,
      fen: game.chess.fen(),
      pgn: this.pgnFor(game),
      history,
      turn: game.chess.turn(),
      inCheck: game.chess.isCheck(),
      timeControl: game.timeControl,
      timeControlId: game.timeControlId,
      category: game.category,
      clocks: { w: this.clockFor(game, 'w'), b: this.clockFor(game, 'b') },
      players: {
        w: game.players.w && { name: game.players.w.name, elo: game.players.w.elo, connected: game.players.w.connected },
        b: game.players.b && { name: game.players.b.name, elo: game.players.b.elo, connected: game.players.b.connected }
      },
      spectatorCount: game.spectators.size,
      chat: game.chat,
      drawOffer: game.drawOffer,
      takebackOffer: game.takebackOffer,
      result: game.result,
      reason: game.reason,
      eloDelta: game.eloDelta,
      series: game.series
        ? {
            gameNumber: game.series.gameNumber,
            whiteWins: game.players.w?.token === game.series.p1Token ? game.series.p1Wins : game.series.p2Wins,
            blackWins: game.players.b?.token === game.series.p1Token ? game.series.p1Wins : game.series.p2Wins,
            draws: game.series.draws
          }
        : null
    };
  }

  sendState(game) {
    this.io.to(game.id).emit('game:update', { game: this.serialize(game) });
  }

  disconnect(socket) {
    if (this.openChallenges.delete(socket.id)) {
      this.broadcastChallenges();
    }
    for (const [id, ch] of this.directChallenges.entries()) {
      if (ch.fromSocketId === socket.id) this.directChallenges.delete(id);
    }
    let arenaChanged = false;
    for (const entry of this.arena.players.values()) {
      if (entry.socketId === socket.id && entry.waiting) {
        entry.waiting = false;
        arenaChanged = true;
      }
    }
    if (arenaChanged) this.broadcastArenaState();
    this.broadcastLobbyStats();
    this.broadcastLobbyPlayers();

    const watchedId = this.socketWatchRooms.get(socket.id);
    if (watchedId) {
      this.socketWatchRooms.delete(socket.id);
      const watchedGame = this.games.get(watchedId);
      if (watchedGame) {
        watchedGame.spectators.delete(socket.id);
        this.sendState(watchedGame);
      }
    }

    const token = this.socketTokens.get(socket.id);
    this.socketTokens.delete(socket.id);
    const session = token ? this.sessions.get(token) : null;
    if (!session || session.socketId !== socket.id) return;
    session.connected = false;
    session.socketId = null;
    session.lastSeenAt = Date.now();
    const game = session.gameId ? this.games.get(session.gameId) : null;
    if (game) {
      const player = game.players[session.color];
      if (player) {
        player.connected = false;
        player.socketId = null;
      }
      if (game.status === 'waiting') {
        const otherColor = session.color === 'w' ? 'b' : 'w';
        if (!game.players[otherColor]) {
          // Leave room open briefly within reconnect grace; sweep on timer if still offline
        }
      }
      this.sendState(game);
    } else if (session.queued) {
      const waiting = this.queues.get(session.timeControl) || [];
      this.queues.set(session.timeControl, waiting.filter((entry) => entry.token !== token));
      session.queued = false;
    }
    const existingTimer = this.disconnectTimers.get(token);
    if (existingTimer) clearTimeout(existingTimer);
    const timer = setTimeout(() => {
      this.disconnectTimers.delete(token);
      const current = this.sessions.get(token);
      if (!current || current.connected || !current.gameId) return;
      const activeGame = this.games.get(current.gameId);
      if (activeGame?.status === 'active') {
        this.finish(activeGame, current.color === 'w' ? '0-1' : '1-0', 'disconnect');
      } else if (activeGame?.status === 'waiting') {
        this.games.delete(activeGame.id);
        current.gameId = null;
        current.color = null;
        this.sessions.delete(token);
      }
    }, this.reconnectGraceMs);
    timer.unref();
    this.disconnectTimers.set(token, timer);
  }
}

export { TIME_CONTROLS };
