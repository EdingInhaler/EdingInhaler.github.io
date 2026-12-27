import test from 'node:test';
import assert from 'node:assert/strict';
import { GameManager } from '../server/game-manager.js';

function createFakeIo() {
  const sockets = new Map();
  const globalEmits = [];
  const roomEmits = [];

  const io = {
    sockets: { sockets },
    emit(event, payload) {
      globalEmits.push({ event, payload });
    },
    to(room) {
      return {
        emit(event, payload) {
          roomEmits.push({ room, event, payload });
        }
      };
    }
  };

  function createSocket(id, user) {
    const handlers = new Map();
    const emitted = [];
    const sock = {
      id,
      connected: true,
      data: { clientIp: `10.0.0.${sockets.size + 1}`, user },
      rooms: new Set(),
      join(room) { this.rooms.add(room); },
      leave(room) { this.rooms.delete(room); },
      on(event, fn) { handlers.set(event, fn); },
      emit(event, payload) { emitted.push({ event, payload }); },
      trigger(event, payload) {
        const fn = handlers.get(event);
        if (fn) fn(payload);
      },
      events(name) {
        return emitted.filter((e) => e.event === name);
      }
    };
    sockets.set(id, sock);
    return sock;
  }

  return { io, sockets, globalEmits, roomEmits, createSocket };
}

test('direct challenges: create, decline, and accept create a live match', () => {
  const { io, globalEmits, createSocket } = createFakeIo();
  const gm = new GameManager(io);
  try {
    const s1 = createSocket('s1', { id: 'u1', username: 'alice', displayName: 'Alice' });
    const s2 = createSocket('s2', { id: 'u2', username: 'bob', displayName: 'Bob' });
    gm.attach(s1);
    gm.attach(s2);

    // Online players list includes both deduplicated users (broadcast + direct request)
    const playersBroadcast = globalEmits.filter((e) => e.event === 'lobby:players').at(-1);
    assert.ok(playersBroadcast);
    assert.equal(playersBroadcast.payload.players.length, 2);
    s1.trigger('lobby:players:request');
    const playersEv = s1.events('lobby:players').at(-1);
    assert.ok(playersEv);
    assert.equal(playersEv.payload.players.length, 2);

    // Alice challenges Bob
    s1.trigger('challenge:direct', { targetUserId: 'u2', timeControl: '3+2' });
    const sent = s1.events('challenge:direct:sent').at(-1);
    const incoming = s2.events('challenge:incoming').at(-1);
    assert.ok(sent && incoming);
    assert.equal(incoming.payload.fromName, 'alice');
    assert.equal(incoming.payload.timeControl, '3+2');

    // Bob declines
    s2.trigger('challenge:direct:respond', { id: incoming.payload.id, accept: false });
    const declined = s1.events('challenge:direct:declined').at(-1);
    assert.ok(declined);
    assert.equal(declined.payload.byName, 'Bob');

    // Alice challenges Bob again, Bob accepts
    s1.trigger('challenge:direct', { targetUserId: 'u2', timeControl: '5+0' });
    const incoming2 = s2.events('challenge:incoming').at(-1);
    s2.trigger('challenge:direct:respond', { id: incoming2.payload.id, accept: true });

    assert.equal(gm.games.size, 1);
    const game = [...gm.games.values()][0];
    assert.equal(game.status, 'active');
    assert.equal(game.timeControlId, '5+0');
    assert.equal(Boolean(game.arenaGame), false);
  } finally {
    gm.dispose();
  }
});

test('Blitz-Arena: join, pair 3+2 match, and award points + win streak bonus', () => {
  const { io, createSocket } = createFakeIo();
  const gm = new GameManager(io);
  try {
    const s1 = createSocket('a1', { id: 'u1', username: 'alice', displayName: 'Alice' });
    const s2 = createSocket('a2', { id: 'u2', username: 'bob', displayName: 'Bob' });
    gm.attach(s1);
    gm.attach(s2);

    s1.trigger('arena:join');
    s2.trigger('arena:join');
    s1.trigger('arena:pair');
    assert.equal(gm.games.size, 0);
    assert.equal(s1.events('arena:state').at(-1).payload.waiting, true);

    s2.trigger('arena:pair');
    assert.equal(gm.games.size, 1);
    const game = [...gm.games.values()][0];
    assert.equal(game.status, 'active');
    assert.equal(game.timeControlId, '3+2');
    assert.equal(game.arenaGame, true);

    // Finish game 1: white wins (+2 pts, streak 1)
    const wId = game.players.w.userId;
    const bId = game.players.b.userId;
    gm.finish(game, '1-0', 'checkmate');
    assert.equal(gm.arena.players.get(wId).points, 2);
    assert.equal(gm.arena.players.get(wId).streak, 1);
    assert.equal(gm.arena.players.get(bId).points, 0);

    // Manually bump streak to 2 and finish a second arena game: win should grant +4 pts
    gm.arena.players.get(wId).streak = 2;
    const game2 = gm.makeGame('ARENA2', '3+2', { baseSeconds: 180, incrementSeconds: 2, label: '3+2' }, { arenaGame: true });
    game2.status = 'active';
    game2.players.w = { userId: wId, name: 'Winner', token: 'tw', remainingMs: 180000, connected: true };
    game2.players.b = { userId: bId, name: 'Loser', token: 'tb', remainingMs: 180000, connected: true };
    gm.games.set('ARENA2', game2);
    gm.finish(game2, '1-0', 'checkmate');

    assert.equal(gm.arena.players.get(wId).points, 6);
    assert.equal(gm.arena.players.get(wId).streak, 3);

    // Draw resets streak and adds +1
    const game3 = gm.makeGame('ARENA3', '3+2', { baseSeconds: 180, incrementSeconds: 2, label: '3+2' }, { arenaGame: true });
    game3.status = 'active';
    game3.players.w = { userId: wId, name: 'Winner', token: 'tw3', remainingMs: 180000, connected: true };
    game3.players.b = { userId: bId, name: 'Loser', token: 'tb3', remainingMs: 180000, connected: true };
    gm.games.set('ARENA3', game3);
    gm.finish(game3, '1/2-1/2', 'agreement');

    assert.equal(gm.arena.players.get(wId).points, 7);
    assert.equal(gm.arena.players.get(wId).streak, 0);
    assert.equal(gm.arena.players.get(bId).points, 1);

    const standings = s1.events('arena:state').at(-1).payload.standings;
    assert.equal(standings[0].userId, wId);
    assert.equal(standings[0].points, 7);
  } finally {
    gm.dispose();
  }
});

test('Blitz-Arena reset: rejects non-admin and clears standings for admin', () => {
  const { io, createSocket } = createFakeIo();
  const gm = new GameManager(io);
  try {
    const player = createSocket('p1', { id: 'u1', username: 'alice', isAdmin: false });
    const admin = createSocket('adm', { id: 'u2', username: 'boss', isAdmin: true });
    gm.attach(player);
    gm.attach(admin);

    player.trigger('arena:join');
    assert.equal(gm.arena.players.size, 1);

    // Non-admin cannot reset
    player.trigger('arena:reset');
    assert.equal(gm.arena.players.size, 1);
    assert.ok(player.events('game:error').length >= 1);

    // Admin resets cleanly
    admin.trigger('arena:reset');
    assert.equal(gm.arena.players.size, 0);
    assert.equal(admin.events('arena:state').at(-1).payload.standings.length, 0);
  } finally {
    gm.dispose();
  }
});

test('Blitz-Arena persists standings in SQLite and records winner on reset', async () => {
  const { SchachDatabase } = await import('../server/db.js');
  const db = new SchachDatabase(':memory:');
  const { io, createSocket } = createFakeIo();
  const gm1 = new GameManager(io, { db });
  try {
    const p1 = createSocket('x1', { id: 1, username: 'alice', isAdmin: false });
    const adm = createSocket('x2', { id: 2, username: 'boss', isAdmin: true });
    gm1.attach(p1);
    gm1.attach(adm);

    p1.trigger('arena:join');
    gm1.arena.players.get(1).points = 6;
    gm1.arena.players.get(1).wins = 3;
    gm1.persistArenaPlayer(gm1.arena.players.get(1));
  } finally {
    gm1.dispose();
  }

  // Simulate server restart: new GameManager rehydrates standings from SQLite
  const { io: io2, createSocket: createSocket2 } = createFakeIo();
  const gm2 = new GameManager(io2, { db });
  try {
    assert.equal(gm2.arena.players.get(1)?.points, 6);
    const adm2 = createSocket2('y1', { id: 2, username: 'boss', isAdmin: true });
    gm2.attach(adm2);
    adm2.trigger('arena:reset');
    assert.equal(gm2.arena.players.size, 0);
    const winners = db.listArenaWinners(5);
    assert.equal(winners.length, 1);
    assert.equal(winners[0].name, 'alice');
    assert.equal(winners[0].points, 6);
    const stateEv = adm2.events('arena:state').at(-1);
    assert.equal(stateEv.payload.winners[0].name, 'alice');
  } finally {
    gm2.dispose();
    db.close();
  }
});
