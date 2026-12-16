import { randomBytes, randomUUID } from 'node:crypto';
import { Chess } from 'chess.js';

const TIME_CONTROLS = Object.freeze({
  '1+0': { label: 'Bullet 1+0', baseSeconds: 60, incrementSeconds: 0 },
  '3+0': { label: 'Blitz 3+0', baseSeconds: 180, incrementSeconds: 0 },
  '3+2': { label: 'Blitz 3+2', baseSeconds: 180, incrementSeconds: 2 },
  '10+0': { label: 'Rapid 10+0', baseSeconds: 600, incrementSeconds: 0 },
  '15+10': { label: 'Rapid 15+10', baseSeconds: 900, incrementSeconds: 10 }
});

const cleanName = (name) => String(name || 'Guest').trim().replace(/[<>]/g, '').slice(0, 24) || 'Guest';
const createToken = () => randomBytes(32).toString('base64url');
const gameId = () => randomUUID().replaceAll('-', '').slice(0, 10).toUpperCase();

export class GameManager {
  constructor(io, { reconnectGraceMs = 60000 } = {}) {
    this.io = io;
    this.reconnectGraceMs = reconnectGraceMs;
    this.games = new Map();
    this.sessions = new Map();
    this.socketTokens = new Map();
    this.queues = new Map();
    this.disconnectTimers = new Map();
    this.tickTimer = setInterval(() => this.tick(), 1000);
    this.tickTimer.unref();
  }

  attach(socket) {
    socket.on('session:resume', (payload = {}) => this.resume(socket, payload?.token));
    socket.on('game:queue', (payload = {}) => this.joinQueue(socket, payload));
    socket.on('game:queue:leave', () => this.leaveQueue(socket));
    socket.on('room:create', (payload = {}) => this.createRoom(socket, payload));
    socket.on('room:join', (payload = {}) => this.joinRoom(socket, payload));
    socket.on('game:move', (payload = {}) => this.move(socket, payload));
    socket.on('game:resign', () => this.resign(socket));
    socket.on('game:draw:offer', () => this.offerDraw(socket));
    socket.on('game:draw:respond', (payload = {}) => this.respondDraw(socket, payload?.accept === true));
    socket.on('game:rematch', () => this.offerRematch(socket));
    socket.on('game:pgn:request', () => this.sendPgn(socket));
    socket.on('disconnect', () => this.disconnect(socket));
  }

  emitError(socket, message) {
    socket.emit('game:error', { message });
  }

  newSession(socket, name, extra = {}) {
    const token = createToken();
    const session = { token, name: cleanName(name), socketId: socket.id, connected: true, gameId: null, color: null, ...extra };
    this.sessions.set(token, session);
    this.socketTokens.set(socket.id, token);
    socket.emit('session:ready', { token });
    return session;
  }

  bindSocket(socket, session) {
    const oldTimer = this.disconnectTimers.get(session.token);
    if (oldTimer) clearTimeout(oldTimer);
    this.disconnectTimers.delete(session.token);
    session.connected = true;
    session.socketId = socket.id;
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
  }

  resume(socket, token) {
    if (typeof token !== 'string' || token.length < 20) return;
    const session = this.sessions.get(token);
    if (!session) {
      socket.emit('session:expired', { message: 'Your previous session is no longer available. You can start a new game.' });
      return;
    }
    this.bindSocket(socket, session);
    if (session.queued) socket.emit('queue:status', { status: 'searching', timeControl: session.timeControl });
  }

  joinQueue(socket, payload) {
    payload = payload && typeof payload === 'object' ? payload : {};
    const timeControl = TIME_CONTROLS[payload.timeControl];
    if (!timeControl) return this.emitError(socket, 'Choose one of the available time controls.');
    const existing = this.sessions.get(this.socketTokens.get(socket.id));
    if (existing?.gameId && this.games.get(existing.gameId)?.status === 'active') {
      return this.emitError(socket, 'You are already in a game.');
    }
    this.leaveQueue(socket);
    const session = this.newSession(socket, payload.name);
    session.queued = true;
    session.timeControl = payload.timeControl;
    const waiting = this.queues.get(payload.timeControl) || [];
    const opponentIndex = waiting.findIndex((entry) => entry.token !== session.token);
    if (opponentIndex >= 0) {
      const opponent = waiting.splice(opponentIndex, 1)[0];
      this.queues.set(payload.timeControl, waiting);
      const other = this.sessions.get(opponent.token);
      if (!other) return this.joinQueue(socket, payload);
      this.createMatch(other, session, payload.timeControl, timeControl);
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
    const timeControl = TIME_CONTROLS[payload.timeControl];
    if (!timeControl) return this.emitError(socket, 'Choose one of the available time controls.');
    if (this.gameForSocket(socket)?.status === 'active') return this.emitError(socket, 'Finish your current game before creating a room.');
    this.leaveQueue(socket);
    const session = this.newSession(socket, payload.name);
    const id = gameId();
    const game = this.makeGame(id, payload.timeControl, timeControl);
    game.players.w = this.playerFromSession(session, game.baseTimeMs);
    session.gameId = id;
    session.color = 'w';
    socket.join(id);
    this.games.set(id, game);
    socket.emit('session:ready', { token: session.token, color: 'w', game: this.serialize(game) });
    socket.emit('room:created', { gameId: id, inviteUrl: `/?room=${id}`, color: 'w' });
    this.sendState(game);
  }

  joinRoom(socket, payload) {
    payload = payload && typeof payload === 'object' ? payload : {};
    const id = String(payload.gameId || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
    const game = this.games.get(id);
    if (!game || game.status !== 'waiting' || game.players.b) return this.emitError(socket, 'That invite room is unavailable.');
    if (this.gameForSocket(socket)?.id === id) return this.emitError(socket, 'You are already in this invite room.');
    if (this.gameForSocket(socket)?.status === 'active') return this.emitError(socket, 'Finish your current game before joining another.');
    this.leaveQueue(socket);
    const session = this.newSession(socket, payload.name);
    game.players.b = this.playerFromSession(session, game.baseTimeMs);
    session.gameId = id;
    session.color = 'b';
    game.status = 'active';
    game.turnStartedAt = Date.now();
    socket.join(id);
    socket.emit('session:ready', { token: session.token, color: 'b', game: this.serialize(game) });
    this.io.to(id).emit('match:found', { game: this.serialize(game) });
    this.sendState(game);
  }

  playerFromSession(session, baseTimeMs) {
    return {
      token: session.token,
      name: session.name,
      socketId: session.socketId,
      connected: session.connected,
      color: session.color,
      remainingMs: baseTimeMs
    };
  }

  makeGame(id, timeControlId, timeControl) {
    const baseTimeMs = timeControl.baseSeconds * 1000;
    return {
      id,
      timeControlId,
      timeControl: { ...timeControl },
      baseTimeMs,
      incrementMs: timeControl.incrementSeconds * 1000,
      chess: new Chess(),
      players: { w: null, b: null },
      status: 'waiting',
      turnStartedAt: null,
      drawOffer: null,
      rematchOffers: new Set(),
      lastClockSecond: null,
      result: null,
      reason: null
    };
  }

  createMatch(white, black, timeControlId, timeControl) {
    white.queued = false;
    black.queued = false;
    const id = gameId();
    const game = this.makeGame(id, timeControlId, timeControl);
    game.players.w = this.playerFromSession(white, game.baseTimeMs);
    game.players.b = this.playerFromSession(black, game.baseTimeMs);
    white.gameId = id;
    white.color = 'w';
    black.gameId = id;
    black.color = 'b';
    game.status = 'active';
    game.turnStartedAt = Date.now();
    this.games.set(id, game);
    for (const player of [white, black]) {
      const socket = this.io.sockets.sockets.get(player.socketId);
      if (socket) {
        socket.join(id);
        socket.emit('session:ready', { token: player.token, color: player.color, game: this.serialize(game) });
      }
    }
    this.io.to(id).emit('match:found', { game: this.serialize(game) });
    this.sendState(game);
  }

  sessionFor(socket, game) {
    const token = this.socketTokens.get(socket.id);
    const session = token ? this.sessions.get(token) : null;
    if (!session || session.gameId !== game.id || !session.color) {
      this.emitError(socket, 'You are not a player in this game.');
      return null;
    }
    return session;
  }

  move(socket, payload) {
    payload = payload && typeof payload === 'object' ? payload : {};
    const game = this.games.get(String(payload.gameId || '').toUpperCase());
    if (!game || game.status !== 'active') return this.emitError(socket, 'This game is not active.');
    const session = this.sessionFor(socket, game);
    if (!session) return;
    if (game.chess.turn() !== session.color) return this.emitError(socket, 'It is not your turn.');
    const activePlayer = game.players[session.color];
    activePlayer.remainingMs = this.clockFor(game, session.color);
    game.turnStartedAt = Date.now();
    if (activePlayer.remainingMs <= 0) {
      this.finish(game, session.color === 'w' ? '0-1' : '1-0', 'timeout');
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
    if (!move) return this.emitError(socket, 'That move is not legal.');

    activePlayer.remainingMs += game.incrementMs;
    game.turnStartedAt = Date.now();
    game.lastClockSecond = null;
    if (game.chess.isCheckmate()) this.finish(game, session.color === 'w' ? '1-0' : '0-1', 'checkmate');
    else if (game.chess.isDraw()) this.finish(game, '1/2-1/2', game.chess.isStalemate() ? 'stalemate' : 'draw');
    else this.sendState(game);
  }

  resign(socket) {
    const game = this.gameForSocket(socket);
    if (!game || game.status !== 'active') return this.emitError(socket, 'There is no active game to resign from.');
    const session = this.sessionFor(socket, game);
    if (!session) return;
    this.finish(game, session.color === 'w' ? '0-1' : '1-0', 'resignation');
  }

  offerDraw(socket) {
    const game = this.gameForSocket(socket);
    if (!game || game.status !== 'active') return this.emitError(socket, 'There is no active game.');
    const session = this.sessionFor(socket, game);
    if (!session) return;
    game.drawOffer = session.color;
    this.io.to(game.id).emit('draw:offered', { color: session.color });
  }

  respondDraw(socket, accept) {
    const game = this.gameForSocket(socket);
    if (!game || game.status !== 'active' || !game.drawOffer) return this.emitError(socket, 'There is no draw offer to respond to.');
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
    if (!game || game.status !== 'finished') return this.emitError(socket, 'A rematch is available after the game ends.');
    const session = this.sessionFor(socket, game);
    if (!session) return;
    game.rematchOffers.add(session.color);
    this.io.to(game.id).emit('rematch:offered', { color: session.color });
    if (game.rematchOffers.size === 2) this.startRematch(game);
  }

  startRematch(previous) {
    const id = gameId();
    const next = this.makeGame(id, previous.timeControlId, previous.timeControl);
    next.players.w = this.playerFromSession(this.sessions.get(previous.players.b.token), next.baseTimeMs);
    next.players.b = this.playerFromSession(this.sessions.get(previous.players.w.token), next.baseTimeMs);
    next.status = 'active';
    next.turnStartedAt = Date.now();
    for (const color of ['w', 'b']) {
      const player = next.players[color];
      const session = this.sessions.get(player.token);
      if (!session) continue;
      session.gameId = id;
      session.color = color;
      const playerSocket = this.io.sockets.sockets.get(session.socketId);
      if (playerSocket) playerSocket.join(id);
    }
    this.games.set(id, next);
    this.io.to(id).emit('rematch:started', { game: this.serialize(next) });
    this.sendState(next);
  }

  sendPgn(socket) {
    const game = this.gameForSocket(socket);
    if (!game) return this.emitError(socket, 'No game is available to export.');
    if (!this.sessionFor(socket, game)) return;
    socket.emit('game:pgn', { pgn: this.pgnFor(game), gameId: game.id });
  }

  pgnFor(game) {
    const moves = game.chess.pgn();
    if (!game.result) return moves || '*';
    const hasResult = moves.trim().endsWith(game.result);
    if (hasResult) return moves;
    return `[Result "${game.result}"]\n\n${moves}${moves ? ' ' : ''}${game.result}`;
  }

  gameForSocket(socket) {
    const token = this.socketTokens.get(socket.id);
    const session = token ? this.sessions.get(token) : null;
    return session?.gameId ? this.games.get(session.gameId) : null;
  }

  finish(game, result, reason) {
    if (game.status !== 'active') return;
    const activeColor = game.chess.turn();
    game.players[activeColor].remainingMs = this.clockFor(game, activeColor);
    game.status = 'finished';
    game.result = result;
    game.reason = reason;
    game.turnStartedAt = null;
    game.drawOffer = null;
    this.io.to(game.id).emit('game:over', {
      result,
      reason,
      pgn: this.pgnFor(game),
      game: this.serialize(game)
    });
    this.sendState(game);
  }

  tick() {
    const now = Date.now();
    for (const game of this.games.values()) {
      if (game.status !== 'active' || !game.turnStartedAt) continue;
      const color = game.chess.turn();
      const remaining = this.clockFor(game, color, now);
      if (remaining <= 0) {
        game.players[color].remainingMs = 0;
        this.finish(game, color === 'w' ? '0-1' : '1-0', 'timeout');
        continue;
      }
      const second = Math.ceil(remaining / 1000);
      if (second !== game.lastClockSecond) {
        game.lastClockSecond = second;
        this.sendState(game);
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
      from: move.from,
      to: move.to,
      promotion: move.promotion || null,
      captured: move.captured || null
    }));
    return {
      id: game.id,
      status: game.status,
      fen: game.chess.fen(),
      pgn: this.pgnFor(game),
      history,
      turn: game.chess.turn(),
      inCheck: game.chess.isCheck(),
      timeControl: game.timeControl,
      timeControlId: game.timeControlId,
      clocks: { w: this.clockFor(game, 'w'), b: this.clockFor(game, 'b') },
      players: {
        w: game.players.w && { name: game.players.w.name, connected: game.players.w.connected },
        b: game.players.b && { name: game.players.b.name, connected: game.players.b.connected }
      },
      drawOffer: game.drawOffer,
      result: game.result,
      reason: game.reason
    };
  }

  sendState(game) {
    this.io.to(game.id).emit('game:update', { game: this.serialize(game) });
  }

  disconnect(socket) {
    const token = this.socketTokens.get(socket.id);
    this.socketTokens.delete(socket.id);
    const session = token ? this.sessions.get(token) : null;
    if (!session || session.socketId !== socket.id) return;
    session.connected = false;
    session.socketId = null;
    const game = session.gameId ? this.games.get(session.gameId) : null;
    if (game) {
      const player = game.players[session.color];
      if (player) {
        player.connected = false;
        player.socketId = null;
      }
      this.sendState(game);
    } else if (session.queued) {
      const waiting = this.queues.get(session.timeControl) || [];
      this.queues.set(session.timeControl, waiting.filter((entry) => entry.token !== token));
      session.queued = false;
    }
    const timer = setTimeout(() => {
      this.disconnectTimers.delete(token);
      const current = this.sessions.get(token);
      if (!current || current.connected || !current.gameId) return;
      const activeGame = this.games.get(current.gameId);
      if (activeGame?.status === 'active') {
        this.finish(activeGame, current.color === 'w' ? '0-1' : '1-0', 'disconnect');
      }
    }, this.reconnectGraceMs);
    timer.unref();
    this.disconnectTimers.set(token, timer);
  }
}

export { TIME_CONTROLS };
