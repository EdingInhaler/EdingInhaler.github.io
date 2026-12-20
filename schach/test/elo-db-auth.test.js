import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { categoryForTimeControl, expectedScore, updateRatings } from '../server/elo.js';
import { SchachDatabase } from '../server/db.js';

test('calculates Elo updates accurately and maps time controls to categories', () => {
  assert.equal(categoryForTimeControl('1+0'), 'bullet');
  assert.equal(categoryForTimeControl('3+2'), 'blitz');
  assert.equal(categoryForTimeControl('10+0'), 'rapid');
  assert.equal(Math.round(expectedScore(1200, 1200) * 100), 50);

  const win = updateRatings(1200, 1200, '1-0', 5, 5);
  assert.equal(win.whiteDelta, 20);
  assert.equal(win.blackDelta, -20);
  assert.equal(win.whiteNew, 1220);
  assert.equal(win.blackNew, 1180);

  const draw = updateRatings(1600, 1200, '1/2-1/2', 30, 30);
  assert.ok(draw.whiteDelta < 0);
  assert.ok(draw.blackDelta > 0);
});

test('SQLite persists users, scrypt auth, sessions, games, Elo updates, and leaderboard across restart', () => {
  const dir = mkdtempSync(join(tmpdir(), 'schach-db-test-'));
  const dbPath = join(dir, 'schach.sqlite');

  try {
    let db = new SchachDatabase(dbPath);
    assert.equal(db.healthCheck(), true);

    const alice = db.registerUser('Alice_AT', 'secret123');
    const bob = db.registerUser('Bob_Tirol', 'password456');
    assert.equal(alice.eloBlitz, 1200);
    assert.equal('password_hash' in alice, false);

    assert.throws(() => db.registerUser('alice_at', 'anotherpass'), /vergeben/);
    assert.throws(() => db.registerUser('x', 'short'), /Benutzername/);

    assert.equal(db.authenticateUser('Alice_AT', 'wrong'), null);
    assert.equal(db.authenticateUser('alice_at', 'secret123').username, 'Alice_AT');

    const sess = db.createSession(alice.id);
    assert.equal(db.getUserBySessionToken(sess.token).id, alice.id);

    const saved = db.recordGame({
      id: 'GAME-001',
      whiteUserId: alice.id,
      blackUserId: bob.id,
      whiteName: alice.username,
      blackName: bob.username,
      timeControl: '3+2',
      category: 'blitz',
      result: '1-0',
      reason: 'checkmate',
      pgn: '1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0',
      movesCount: 7,
      mode: 'online'
    });
    assert.ok(saved.whiteEloDelta > 0);
    assert.ok(saved.blackEloDelta < 0);

    db.updatePuzzleStats(alice.id, { puzzleElo: 1380, puzzleStreak: 5, puzzleBestStreak: 7 });
    db.close();

    // Reopen from disk to verify persistence
    db = new SchachDatabase(dbPath);
    const lb = db.getLeaderboard('blitz', 20);
    assert.equal(lb[0].username, 'Alice_AT');
    assert.equal(lb[1].username, 'Bob_Tirol');
    assert.ok(lb[0].elo > lb[1].elo);

    const reloadedAlice = db.getUserBySessionToken(sess.token);
    assert.equal(reloadedAlice.puzzleElo, 1380);
    assert.equal(reloadedAlice.puzzleBestStreak, 7);
    assert.equal(db.getGamesForUser(alice.id).length, 1);

    db.deleteSession(sess.token);
    assert.equal(db.getUserBySessionToken(sess.token), null);
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
