import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { GameManager } from '../server/game-manager.js';
import { isAllowedHttpMutation, isAllowedOrigin } from '../server/security.js';
import { analyzePgnLocally } from '../client/stockfish-analysis.js';

process.env.SCHACH_NO_LISTEN = '1';
const { createServerApp } = await import('../server/main.js');

function createMockIo() {
  const roomEvents = [];
  const sockets = new Map();
  const io = {
    sockets: { sockets },
    to(roomId) {
      return {
        emit(event, payload) {
          roomEvents.push({ roomId, event, payload });
        }
      };
    },
    emit() {}
  };
  function makeSocket(id, ip = '127.0.0.1') {
    const emitted = [];
    const handlers = new Map();
    const rooms = new Set();
    const sock = {
      id,
      data: { clientIp: ip, user: null },
      emitted,
      rooms,
      on(event, fn) { handlers.set(event, fn); },
      emit(event, payload) { emitted.push({ event, payload }); },
      join(room) { rooms.add(room); },
      leave(room) { rooms.delete(room); },
      trigger(event, payload) {
        const fn = handlers.get(event);
        if (fn) fn(payload);
      }
    };
    sockets.set(id, sock);
    return sock;
  }
  return { io, roomEvents, makeSocket };
}

test('audit: non-member socket cannot inject chat into another room via gameId', () => {
  const { io, roomEvents, makeSocket } = createMockIo();
  const gm = new GameManager(io, { reconnectGraceMs: 5000 });
  try {
    const s1 = makeSocket('s1', '10.0.0.1');
    const s2 = makeSocket('s2', '10.0.0.2');
    const outsider = makeSocket('s3', '10.0.0.3');
    gm.attach(s1);
    gm.attach(s2);
    gm.attach(outsider);

    s1.trigger('room:create', { timeControl: '3+2', name: 'White' });
    const created = s1.emitted.find((e) => e.event === 'room:created');
    const gameId = created.payload.gameId;
    s2.trigger('room:join', { gameId, name: 'Black' });

    outsider.trigger('chat:send', { gameId, text: 'INJECTED' });
    const injected = roomEvents.filter((e) => e.roomId === gameId && e.event === 'chat:message');
    assert.equal(injected.length, 0);
    assert.equal(gm.games.get(gameId).chat.length, 0);

    s1.trigger('chat:send', { gameId, text: 'legit' });
    assert.equal(gm.games.get(gameId).chat.length, 1);
  } finally {
    gm.dispose();
  }
});

test('audit: GameManager cleans up expired room sessions and replaced unused sessions', () => {
  const { io, makeSocket } = createMockIo();
  const gm = new GameManager(io, { reconnectGraceMs: 5000 });
  try {
    const s1 = makeSocket('s1', '10.0.0.1');
    gm.attach(s1);

    const first = gm.newSession(s1, 'First');
    assert.equal(gm.sessions.has(first.token), true);
    const second = gm.newSession(s1, 'Second');
    assert.equal(gm.sessions.has(first.token), false);
    assert.equal(gm.sessions.has(second.token), true);

    s1.trigger('room:create', { timeControl: '3+2', name: 'Host' });
    const gameId = s1.emitted.find((e) => e.event === 'room:created').payload.gameId;
    const game = gm.games.get(gameId);
    const hostTok = game.players.w?.token || game.players.b?.token;
    const hostSess = gm.sessions.get(hostTok);
    hostSess.connected = false;
    game.createdAt = Date.now() - (3 * 60 * 60 * 1000);

    gm.tick();
    assert.equal(gm.games.has(gameId), false);
    assert.equal(gm.sessions.has(hostTok), false);
  } finally {
    gm.dispose();
  }
});

test('audit: Chess960 PGN preserves Variant/SetUp/FEN, analyzes from FEN, and rematch keeps chess960', async () => {
  const { io, roomEvents, makeSocket } = createMockIo();
  const gm = new GameManager(io, { reconnectGraceMs: 5000 });
  try {
    const s1 = makeSocket('s1', '10.0.0.1');
    const s2 = makeSocket('s2', '10.0.0.2');
    gm.attach(s1);
    gm.attach(s2);

    s1.trigger('room:create', { timeControl: '3+2', variant: 'chess960', name: 'A' });
    const gameId = s1.emitted.find((e) => e.event === 'room:created').payload.gameId;
    s2.trigger('room:join', { gameId, name: 'B' });

    const game = gm.games.get(gameId);
    assert.equal(game.variant, 'chess960');
    assert.ok(game.startFen);

    const legal = game.chess.moves({ verbose: true })[0];
    const turnSocket = game.chess.turn() === 'w' ? (game.players.w.socketId === 's1' ? s1 : s2) : (game.players.b.socketId === 's1' ? s1 : s2);
    turnSocket.trigger('game:move', { gameId, from: legal.from, to: legal.to, promotion: legal.promotion || 'q' });

    const pgn = gm.pgnFor(game);
    assert.ok(pgn.includes('[Variant "Chess960"]'));
    assert.ok(pgn.includes('[SetUp "1"]'));
    assert.ok(pgn.includes(`[FEN "${game.startFen}"]`));

    // Verify analyzePgnLocally replays from headers.FEN instead of standard start position
    const mockController = {
      async initialize() {},
      terminate() {},
      async search(fen) {
        const c = new Chess(fen);
        const mv = c.moves({ verbose: true })[0];
        const uci = mv ? `${mv.from}${mv.to}${mv.promotion || ''}` : 'e2e4';
        return { bestMove: uci, score: { cp: 15, mate: null }, pv: [uci], lines: [{ multipv: 1, score: { cp: 15, mate: null }, pv: [uci] }] };
      }
    };
    const analyzed = await analyzePgnLocally(pgn, { Chess, controller: mockController, depth: 4 });
    assert.equal(analyzed.moves.length, 1);
    assert.equal(analyzed.moves[0].fenBefore, game.startFen);

    // Finish and start rematch — variant must remain chess960
    s1.trigger('game:resign');
    s1.trigger('game:rematch');
    s2.trigger('game:rematch');
    const rematchEvt = roomEvents.find((e) => e.event === 'rematch:started');
    assert.ok(rematchEvt);
    assert.equal(rematchEvt.payload.game.variant, 'chess960');
  } finally {
    gm.dispose();
  }
});

test('audit: takeback restores prior remainingMs clocks (no free increment)', () => {
  const { io, makeSocket } = createMockIo();
  const gm = new GameManager(io, { reconnectGraceMs: 5000 });
  try {
    const s1 = makeSocket('s1', '10.0.0.1');
    const s2 = makeSocket('s2', '10.0.0.2');
    gm.attach(s1);
    gm.attach(s2);

    s1.trigger('room:create', { timeControl: '3+2', name: 'A' });
    const gameId = s1.emitted.find((e) => e.event === 'room:created').payload.gameId;
    s2.trigger('room:join', { gameId, name: 'B' });

    const game = gm.games.get(gameId);
    const wSocket = game.players.w.socketId === 's1' ? s1 : s2;
    const bSocket = game.players.b.socketId === 's1' ? s1 : s2;
    const beforeMs = game.players.w.remainingMs;

    wSocket.trigger('game:move', { gameId, from: 'e2', to: 'e4' });
    assert.ok(game.players.w.remainingMs > beforeMs); // increment added

    wSocket.trigger('game:takeback:offer');
    bSocket.trigger('game:takeback:respond', { accept: true });
    assert.equal(game.players.w.remainingMs, beforeMs);
  } finally {
    gm.dispose();
  }
});

test('audit: daily-complete ignores client-supplied dates and numeric username resolves before id', async () => {
  const server = createServerApp({ dbPath: ':memory:', maxRooms: 4 });
  await new Promise((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
  const { port } = server.httpServer.address();
  const base = `http://127.0.0.1:${port}`;
  const todayUtc = new Date().toISOString().slice(0, 10);

  try {
    const reg = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: '12345', password: 'password123' })
    });
    assert.equal(reg.status, 201);
    const cookie = reg.headers.get('set-cookie').split(';')[0];

    const dailyRes = await fetch(`${base}/api/puzzles/daily-complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ date: '2020-01-01' })
    });
    assert.equal(dailyRes.status, 200);
    const dailyJson = await dailyRes.json();
    assert.equal(dailyJson.user.dailyLastDate, todayUtc);

    const dailyFuture = await fetch(`${base}/api/puzzles/daily-complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ date: '2099-12-31' })
    });
    assert.equal(dailyFuture.status, 200);
    const futureJson = await dailyFuture.json();
    assert.equal(futureJson.user.dailyLastDate, todayUtc);

    const profRes = await fetch(`${base}/api/profile/12345`);
    assert.equal(profRes.status, 200);
    const profJson = await profRes.json();
    assert.equal(profJson.user.username, '12345');
  } finally {
    await new Promise((resolve) => server.io.close(() => server.httpServer.close(resolve)));
    server.dispose();
  }
});

test('audit: production origin check disables localhost and blocks same-site without allowed Origin', () => {
  assert.equal(isAllowedOrigin('http://localhost:3050', [], { allowLocalhost: false }), false);
  assert.equal(isAllowedOrigin('http://127.0.0.1:3050', [], { allowLocalhost: false }), false);
  assert.equal(isAllowedOrigin('https://schach.terfens.me', [], { allowLocalhost: false }), true);

  assert.equal(
    isAllowedHttpMutation({ method: 'POST', headers: { 'sec-fetch-site': 'same-site' } }, [], { allowLocalhost: false }),
    false
  );
  assert.equal(
    isAllowedHttpMutation(
      { method: 'POST', headers: { origin: 'https://schach.terfens.me', 'sec-fetch-site': 'same-site' } },
      [],
      { allowLocalhost: false }
    ),
    true
  );
});
