import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { VALID_CATEGORIES, categoryForTimeControl, updateRatings } from './elo.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const USERNAME_RE = /^[A-Za-z0-9_-]{3,20}$/;

const hashPassword = (password, saltHex) => scryptSync(String(password), saltHex, 64).toString('hex');

const toPublicUser = (row) => {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    eloBullet: row.elo_bullet,
    eloBlitz: row.elo_blitz,
    eloRapid: row.elo_rapid,
    gamesPlayed: row.games_played,
    wins: row.wins,
    losses: row.losses,
    draws: row.draws,
    puzzleElo: row.puzzle_elo,
    puzzleStreak: row.puzzle_streak,
    puzzleBestStreak: row.puzzle_best_streak,
    createdAt: row.created_at
  };
};

const toPublicGame = (row) => {
  if (!row) return null;
  return {
    id: row.id,
    whiteUserId: row.white_user_id,
    blackUserId: row.black_user_id,
    whiteName: row.white_name,
    blackName: row.black_name,
    whiteElo: row.white_elo,
    blackElo: row.black_elo,
    whiteEloDelta: row.white_elo_delta,
    blackEloDelta: row.black_elo_delta,
    timeControl: row.time_control,
    category: row.category,
    result: row.result,
    reason: row.reason,
    pgn: row.pgn,
    opening: row.opening,
    movesCount: row.moves_count,
    mode: row.mode,
    createdAt: row.created_at
  };
};

export const defaultDbPath = () => {
  if (process.env.DB_PATH) return process.env.DB_PATH;
  const dataDir = process.env.DATA_DIR || resolve(root, 'data');
  return resolve(dataDir, 'schach.sqlite');
};

export class SchachDatabase {
  constructor(dbPath = defaultDbPath()) {
    this.dbPath = dbPath;
    if (dbPath !== ':memory:') {
      mkdirSync(dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.db.exec('PRAGMA busy_timeout = 5000;');
    this.initSchema();
  }

  initSchema() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS users (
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

      CREATE TABLE IF NOT EXISTS sessions (
        token TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
      CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);

      CREATE TABLE IF NOT EXISTS games (
        id TEXT PRIMARY KEY,
        white_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        black_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        white_name TEXT NOT NULL,
        black_name TEXT NOT NULL,
        white_elo INTEGER,
        black_elo INTEGER,
        white_elo_delta INTEGER NOT NULL DEFAULT 0,
        black_elo_delta INTEGER NOT NULL DEFAULT 0,
        time_control TEXT NOT NULL,
        category TEXT NOT NULL,
        result TEXT NOT NULL,
        reason TEXT NOT NULL,
        pgn TEXT NOT NULL,
        opening TEXT NOT NULL DEFAULT '',
        moves_count INTEGER NOT NULL DEFAULT 0,
        mode TEXT NOT NULL DEFAULT 'online',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_games_created_at ON games(created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_games_white_user ON games(white_user_id);
      CREATE INDEX IF NOT EXISTS idx_games_black_user ON games(black_user_id);
    `);
  }

  healthCheck() {
    try {
      const row = this.db.prepare('SELECT 1 AS ok').get();
      return row?.ok === 1;
    } catch {
      return false;
    }
  }

  registerUser(username, password) {
    const cleanName = String(username || '').trim();
    if (!USERNAME_RE.test(cleanName)) {
      throw Object.assign(new Error('Benutzername: 3–20 Zeichen (Buchstaben, Zahlen, _ oder -).'), { status: 400 });
    }
    const rawPass = String(password || '');
    if (rawPass.length < 6 || rawPass.length > 128) {
      throw Object.assign(new Error('Passwort muss zwischen 6 und 128 Zeichen lang sein.'), { status: 400 });
    }
    const lower = cleanName.toLowerCase();
    const existing = this.db.prepare('SELECT id FROM users WHERE username_lower = ?').get(lower);
    if (existing) {
      throw Object.assign(new Error('Dieser Benutzername ist bereits vergeben.'), { status: 409 });
    }
    const salt = randomBytes(16).toString('hex');
    const hash = hashPassword(rawPass, salt);
    const result = this.db.prepare(
      'INSERT INTO users (username, username_lower, password_hash, password_salt) VALUES (?, ?, ?, ?)'
    ).run(cleanName, lower, hash, salt);
    return this.getUserPublicById(Number(result.lastInsertRowid));
  }

  authenticateUser(username, password) {
    const cleanName = String(username || '').trim().toLowerCase();
    const rawPass = String(password || '');
    if (!cleanName || !rawPass) return null;
    const row = this.db.prepare('SELECT * FROM users WHERE username_lower = ?').get(cleanName);
    if (!row) return null;
    const candidateHex = hashPassword(rawPass, row.password_salt);
    const expectedBuf = Buffer.from(row.password_hash, 'hex');
    const candidateBuf = Buffer.from(candidateHex, 'hex');
    if (expectedBuf.length !== candidateBuf.length) return null;
    if (!timingSafeEqual(expectedBuf, candidateBuf)) return null;
    return toPublicUser(row);
  }

  createSession(userId, ttlMs = 30 * 86400 * 1000) {
    const token = randomBytes(32).toString('base64url');
    const now = Date.now();
    this.db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(now);
    this.db.prepare(
      'INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)'
    ).run(token, userId, now, now + ttlMs);
    return { token, expiresAt: now + ttlMs };
  }

  getUserBySessionToken(token) {
    if (typeof token !== 'string' || token.length < 20) return null;
    const now = Date.now();
    const row = this.db.prepare(`
      SELECT u.*
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token = ? AND s.expires_at > ?
    `).get(token, now);
    return toPublicUser(row);
  }

  deleteSession(token) {
    if (typeof token !== 'string' || !token) return;
    this.db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
  }

  getUserPublicById(id) {
    const row = this.db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    return toPublicUser(row);
  }

  eloFieldForCategory(category) {
    if (category === 'bullet') return 'elo_bullet';
    if (category === 'rapid') return 'elo_rapid';
    return 'elo_blitz';
  }

  eloForCategory(user, category) {
    if (!user) return null;
    if (category === 'bullet') return user.eloBullet;
    if (category === 'rapid') return user.eloRapid;
    return user.eloBlitz;
  }

  recordGame(record) {
    const id = String(record.id || '').trim();
    if (!id) throw new Error('Game ID is required.');
    const existing = this.db.prepare('SELECT * FROM games WHERE id = ?').get(id);
    if (existing) return toPublicGame(existing);

    const category = VALID_CATEGORIES.includes(record.category)
      ? record.category
      : categoryForTimeControl(record.timeControl);
    const mode = record.mode === 'bot' ? 'bot' : 'online';
    const whiteUserId = Number.isInteger(record.whiteUserId) ? record.whiteUserId : null;
    const blackUserId = Number.isInteger(record.blackUserId) ? record.blackUserId : null;
    const result = ['1-0', '0-1', '1/2-1/2'].includes(record.result) ? record.result : '1/2-1/2';

    const eloCol = this.eloFieldForCategory(category);
    let whiteElo = Number.isFinite(record.whiteElo) ? Math.round(record.whiteElo) : null;
    let blackElo = Number.isFinite(record.blackElo) ? Math.round(record.blackElo) : null;
    let whiteEloDelta = 0;
    let blackEloDelta = 0;

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      const whiteRow = whiteUserId ? this.db.prepare('SELECT * FROM users WHERE id = ?').get(whiteUserId) : null;
      const blackRow = blackUserId ? this.db.prepare('SELECT * FROM users WHERE id = ?').get(blackUserId) : null;

      if (whiteRow) whiteElo = whiteRow[eloCol];
      if (blackRow) blackElo = blackRow[eloCol];

      if (mode === 'online' && whiteRow && blackRow && whiteRow.id !== blackRow.id) {
        const updated = updateRatings(
          whiteRow[eloCol],
          blackRow[eloCol],
          result,
          whiteRow.games_played,
          blackRow.games_played
        );
        whiteEloDelta = updated.whiteDelta;
        blackEloDelta = updated.blackDelta;

        const wWin = result === '1-0' ? 1 : 0;
        const wLoss = result === '0-1' ? 1 : 0;
        const wDraw = result === '1/2-1/2' ? 1 : 0;

        this.db.prepare(
          `UPDATE users
           SET ${eloCol} = ?, games_played = games_played + 1,
               wins = wins + ?, losses = losses + ?, draws = draws + ?
           WHERE id = ?`
        ).run(updated.whiteNew, wWin, wLoss, wDraw, whiteRow.id);

        this.db.prepare(
          `UPDATE users
           SET ${eloCol} = ?, games_played = games_played + 1,
               wins = wins + ?, losses = losses + ?, draws = draws + ?
           WHERE id = ?`
        ).run(updated.blackNew, wLoss, wWin, wDraw, blackRow.id);
      } else if (mode === 'online') {
        if (whiteRow) {
          this.db.prepare(
            `UPDATE users
             SET games_played = games_played + 1,
                 wins = wins + ?, losses = losses + ?, draws = draws + ?
             WHERE id = ?`
          ).run(result === '1-0' ? 1 : 0, result === '0-1' ? 1 : 0, result === '1/2-1/2' ? 1 : 0, whiteRow.id);
        }
        if (blackRow && (!whiteRow || blackRow.id !== whiteRow.id)) {
          this.db.prepare(
            `UPDATE users
             SET games_played = games_played + 1,
                 wins = wins + ?, losses = losses + ?, draws = draws + ?
             WHERE id = ?`
          ).run(result === '0-1' ? 1 : 0, result === '1-0' ? 1 : 0, result === '1/2-1/2' ? 1 : 0, blackRow.id);
        }
      }

      this.db.prepare(`
        INSERT INTO games (
          id, white_user_id, black_user_id, white_name, black_name,
          white_elo, black_elo, white_elo_delta, black_elo_delta,
          time_control, category, result, reason, pgn, opening, moves_count, mode
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        whiteRow?.id ?? null,
        blackRow?.id ?? null,
        String(record.whiteName || 'Guest').slice(0, 40),
        String(record.blackName || 'Guest').slice(0, 40),
        whiteElo,
        blackElo,
        whiteEloDelta,
        blackEloDelta,
        String(record.timeControl || '3+2').slice(0, 16),
        category,
        result,
        String(record.reason || 'finished').slice(0, 32),
        String(record.pgn || '*').slice(0, 200000),
        String(record.opening || '').slice(0, 120),
        Math.max(0, Math.floor(Number(record.movesCount) || 0)),
        mode
      );

      this.db.exec('COMMIT;');
    } catch (error) {
      this.db.exec('ROLLBACK;');
      throw error;
    }

    return this.getGameById(id);
  }

  getLeaderboard(category = 'blitz', limit = 20) {
    const safeCategory = VALID_CATEGORIES.includes(category) ? category : 'blitz';
    const eloCol = this.eloFieldForCategory(safeCategory);
    const safeLimit = Math.max(1, Math.min(100, Math.floor(Number(limit) || 20)));
    const rows = this.db.prepare(`
      SELECT id, username, elo_bullet, elo_blitz, elo_rapid,
             games_played, wins, losses, draws, puzzle_elo, puzzle_streak, puzzle_best_streak
      FROM users
      ORDER BY ${eloCol} DESC, wins DESC, username ASC
      LIMIT ?
    `).all(safeLimit);
    return rows.map((row, idx) => ({
      rank: idx + 1,
      id: row.id,
      username: row.username,
      elo: row[eloCol],
      eloBullet: row.elo_bullet,
      eloBlitz: row.elo_blitz,
      eloRapid: row.elo_rapid,
      gamesPlayed: row.games_played,
      wins: row.wins,
      losses: row.losses,
      draws: row.draws,
      puzzleElo: row.puzzle_elo
    }));
  }

  getGamesForUser(userId, limit = 50) {
    const safeLimit = Math.max(1, Math.min(100, Math.floor(Number(limit) || 50)));
    const rows = this.db.prepare(`
      SELECT * FROM games
      WHERE white_user_id = ? OR black_user_id = ?
      ORDER BY created_at DESC, rowid DESC
      LIMIT ?
    `).all(userId, userId, safeLimit);
    return rows.map(toPublicGame);
  }

  getRecentGames(limit = 30) {
    const safeLimit = Math.max(1, Math.min(100, Math.floor(Number(limit) || 30)));
    const rows = this.db.prepare(`
      SELECT * FROM games
      ORDER BY created_at DESC, rowid DESC
      LIMIT ?
    `).all(safeLimit);
    return rows.map(toPublicGame);
  }

  getGameById(id) {
    const row = this.db.prepare('SELECT * FROM games WHERE id = ?').get(String(id || ''));
    return toPublicGame(row);
  }

  updatePuzzleStats(userId, { puzzleElo, puzzleStreak, puzzleBestStreak }) {
    const elo = Math.max(100, Math.min(3500, Math.round(Number(puzzleElo) || 1200)));
    const streak = Math.max(0, Math.min(10000, Math.floor(Number(puzzleStreak) || 0)));
    const best = Math.max(streak, Math.min(10000, Math.floor(Number(puzzleBestStreak) || 0)));
    this.db.prepare(
      'UPDATE users SET puzzle_elo = ?, puzzle_streak = ?, puzzle_best_streak = MAX(puzzle_best_streak, ?) WHERE id = ?'
    ).run(elo, streak, best, userId);
    return this.getUserPublicById(userId);
  }

  close() {
    this.db.close();
  }
}
