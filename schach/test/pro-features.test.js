import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Chess } from 'chess.js';
import { TIME_CONTROLS } from '../server/elo.js';
import { SchachDatabase } from '../server/db.js';
import { generateChess960BackRank as serverBackRank, generateChess960Fen as serverFen } from '../server/chess960.js';
import { generateChess960BackRank as clientBackRank, generateChess960Fen as clientFen } from '../client/chess960.js';
import { PuzzleRushSession, getDailyDateKey, getDailyPuzzle } from '../client/puzzle-rush.js';
import { PUZZLES } from '../client/puzzles.js';

test('TIME_CONTROLS includes all 10 required presets', () => {
  const expected = ['1+0', '1+1', '2+1', '3+0', '3+2', '5+0', '5+3', '10+0', '15+10', '30+0'];
  for (const tc of expected) {
    assert.ok(TIME_CONTROLS[tc], `Missing time control ${tc}`);
  }
  assert.equal(Object.keys(TIME_CONTROLS).length, 10);
});

test('Chess960 generator preserves Fischer Random invariants and loads cleanly in chess.js', () => {
  const sampleCount = 50;
  for (let i = 0; i < sampleCount; i += 1) {
    const idx = (i * 19) % 960;
    const { rank: rankStr } = serverBackRank(idx);
    assert.equal(rankStr.length, 8);
    const { rank: clientStr } = clientBackRank(idx);
    assert.equal(rankStr, clientStr, 'Server and client Chess960 generators must match');

    const kingIdx = rankStr.indexOf('k');
    const rook1 = rankStr.indexOf('r');
    const rook2 = rankStr.lastIndexOf('r');
    assert.ok(rook1 < kingIdx && kingIdx < rook2, `King must be between rooks in ${rankStr}`);

    const bishop1 = rankStr.indexOf('b');
    const bishop2 = rankStr.lastIndexOf('b');
    assert.notEqual(bishop1 % 2, bishop2 % 2, `Bishops must be on opposite colors in ${rankStr}`);

    const { fen } = serverFen(idx);
    assert.equal(fen, clientFen(idx).fen);
    const chess = new Chess(fen);
    assert.equal(chess.turn(), 'w');
    assert.ok(chess.moves().length > 0, `Expected legal moves for ${fen}`);
  }
});

test('PuzzleRushSession handles 3min timeout, survival 3 strikes, and rating escalation', () => {
  let fakeNow = 1000;
  const rush3 = new PuzzleRushSession(PUZZLES, {
    mode: '3min',
    now: () => fakeNow,
    rng: () => 0.5
  });
  assert.equal(rush3.snapshot().status, 'active');
  const first = rush3.currentPuzzle();
  assert.ok(first);
  rush3.recordSolve();
  rush3.recordSolve();
  const afterTwo = rush3.snapshot();
  assert.equal(afterTwo.score, 2);
  assert.equal(afterTwo.strikes, 0);
  // Ratings are monotonically non-decreasing with fixed rng=0.5
  assert.ok(afterTwo.currentPuzzle.rating >= first.rating);

  fakeNow += 180_001;
  assert.equal(rush3.remainingMs(), 0);
  assert.equal(rush3.snapshot().status, 'finished');
  assert.equal(rush3.snapshot().endReason, 'timeout');

  const surv = new PuzzleRushSession(PUZZLES, { mode: 'survival', rng: () => 0.5 });
  assert.equal(surv.remainingMs(), null);
  surv.recordSolve();
  surv.recordStrike();
  surv.recordStrike();
  assert.equal(surv.snapshot().status, 'active');
  surv.recordStrike();
  assert.equal(surv.snapshot().status, 'finished');
  assert.equal(surv.snapshot().endReason, 'strikes');
  assert.equal(surv.snapshot().score, 1);
  assert.equal(surv.snapshot().strikes, 3);
});

test('getDailyPuzzle is deterministic per UTC date', () => {
  const d1 = new Date('2026-12-20T02:00:00Z');
  const d2 = new Date('2026-12-20T23:55:00Z');
  const p1 = getDailyPuzzle(PUZZLES, d1);
  const p2 = getDailyPuzzle(PUZZLES, d2);
  assert.equal(getDailyDateKey(d1), '2026-12-20');
  assert.equal(p1.puzzle.id, p2.puzzle.id);
  assert.equal(p1.index, p2.index);
});

test('SQLite migration upgrades legacy schema cleanly and persists Rush, Daily Streak & Profile', () => {
  const dir = mkdtempSync(join(tmpdir(), 'schach-mig-'));
  const dbPath = join(dir, 'legacy.sqlite');
  try {
    // Create a legacy v1 schema WITHOUT new columns or tables
    const legacy = new DatabaseSync(dbPath);
    legacy.exec(`
      CREATE TABLE users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        username_lower TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        password_salt TEXT NOT NULL,
        elo_bullet INTEGER NOT NULL DEFAULT 1200,
        elo_blitz INTEGER NOT NULL DEFAULT 1200,
        elo_rapid INTEGER NOT NULL DEFAULT 1200,
        games_played INTEGER NOT NULL DEFAULT 0,
        wins INTEGER NOT NULL DEFAULT 0,
        losses INTEGER NOT NULL DEFAULT 0,
        draws INTEGER NOT NULL DEFAULT 0,
        puzzle_elo INTEGER NOT NULL DEFAULT 1200,
        puzzle_streak INTEGER NOT NULL DEFAULT 0,
        puzzle_best_streak INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      INSERT INTO users (username, username_lower, password_hash, password_salt, elo_blitz)
      VALUES ('OldHero', 'oldhero', 'hash', 'salt', 1420);
    `);
    legacy.close();

    // Opening with SchachDatabase must migrate idempotently while keeping OldHero
    const db = new SchachDatabase(dbPath);
    const oldHero = db.getPlayerProfile('OldHero');
    assert.ok(oldHero);
    assert.equal(oldHero.user.username, 'OldHero');
    assert.equal(oldHero.user.eloBlitz, 1420);
    assert.equal(oldHero.user.puzzleRushBest3m, 0);
    assert.equal(oldHero.user.dailyStreak, 0);

    // Record Puzzle Rush runs and verify leaderboard ordering
    db.recordPuzzleRush({ userId: oldHero.user.id, playerName: 'OldHero', mode: '3min', score: 14 });
    db.recordPuzzleRush({ userId: null, playerName: 'GastPro', mode: '3min', score: 21 });
    const lb = db.getPuzzleRushLeaderboard('3min', 20);
    assert.equal(lb.length, 2);
    assert.equal(lb[0].username, 'GastPro');
    assert.equal(lb[0].score, 21);
    assert.equal(lb[1].username, 'OldHero');
    assert.equal(lb[1].score, 14);

    // Daily streak increments on consecutive days and is idempotent on same day
    const s1 = db.recordDailyPuzzleSolve(oldHero.user.id, '2026-12-19');
    assert.equal(s1.dailyStreak, 1);
    const s1Dup = db.recordDailyPuzzleSolve(oldHero.user.id, '2026-12-19');
    assert.equal(s1Dup.dailyStreak, 1);
    const s2 = db.recordDailyPuzzleSolve(oldHero.user.id, '2026-12-20');
    assert.equal(s2.dailyStreak, 2);

    const prof = db.getPlayerProfile('OldHero');
    assert.equal(prof.user.puzzleRushBest3m, 14);
    assert.equal(prof.user.dailyStreak, 2);
    assert.ok(Array.isArray(prof.ratingHistory.blitz) && prof.ratingHistory.blitz.length >= 1);
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
