import { randomBytes, scrypt, scryptSync, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { VALID_CATEGORIES, categoryForTimeControl, updateRatings } from './elo.js';

const scryptAsync = promisify(scrypt);
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const USERNAME_RE = /^[A-Za-z0-9_-]{3,20}$/;

const hashPassword = (password, saltHex) => scryptSync(String(password), saltHex, 64).toString('hex');
const hashPasswordAsync = async (password, saltHex) => (await scryptAsync(String(password), saltHex, 64)).toString('hex');
const DUMMY_SALT = '00112233445566778899aabbccddeeff';
const DUMMY_HASH_HEX = hashPassword('invalid-dummy-password', DUMMY_SALT);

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
    puzzleRushBest3m: row.puzzle_rush_best_3m ?? 0,
    puzzleRushBestSurvival: row.puzzle_rush_best_survival ?? 0,
    dailyStreak: row.daily_streak ?? 0,
    dailyLastDate: row.daily_last_date ?? '',
    fairplayWarnings: row.fairplay_warnings ?? 0,
    fairplayRestricted: Boolean(row.fairplay_restricted),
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

      CREATE TABLE IF NOT EXISTS rating_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        category TEXT NOT NULL,
        elo INTEGER NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_rating_history_user_cat ON rating_history(user_id, category, id DESC);

      CREATE TABLE IF NOT EXISTS puzzle_rush_scores (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        player_name TEXT NOT NULL,
        mode TEXT NOT NULL,
        score INTEGER NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_puzzle_rush_mode_score ON puzzle_rush_scores(mode, score DESC, created_at ASC);

      CREATE TABLE IF NOT EXISTS fairplay_flags (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        game_id TEXT NOT NULL,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        score INTEGER NOT NULL,
        reasons TEXT NOT NULL,
        stats_json TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_fairplay_flags_user_id ON fairplay_flags(user_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS fairplay_reports (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        game_id TEXT NOT NULL,
        reporter_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        reported_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        reason TEXT NOT NULL,
        details TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE(game_id, reporter_user_id)
      );

      CREATE INDEX IF NOT EXISTS idx_fairplay_reports_reported ON fairplay_reports(reported_user_id, created_at DESC);
    `);

    // Idempotent column migrations for pre-existing databases
    this.addColumnIfMissing('users', 'puzzle_rush_best_3m', 'INTEGER NOT NULL DEFAULT 0');
    this.addColumnIfMissing('users', 'puzzle_rush_best_survival', 'INTEGER NOT NULL DEFAULT 0');
    this.addColumnIfMissing('users', 'daily_streak', 'INTEGER NOT NULL DEFAULT 0');
    this.addColumnIfMissing('users', 'daily_last_date', "TEXT NOT NULL DEFAULT ''");
    this.addColumnIfMissing('users', 'fairplay_warnings', 'INTEGER NOT NULL DEFAULT 0');
    this.addColumnIfMissing('users', 'fairplay_restricted', 'INTEGER NOT NULL DEFAULT 0');
  }

  addColumnIfMissing(table, column, definition) {
    const safeTable = String(table).replace(/[^a-z0-9_]/gi, '');
    const safeColumn = String(column).replace(/[^a-z0-9_]/gi, '');
    const cols = this.db.prepare(`PRAGMA table_info(${safeTable})`).all();
    if (!cols.some((c) => c.name === safeColumn)) {
      this.db.exec(`ALTER TABLE ${safeTable} ADD COLUMN ${safeColumn} ${definition};`);
    }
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
    const salt = randomBytes(16).toString('hex');
    const hash = hashPassword(rawPass, salt);
    return this._insertUserTx(cleanName, lower, hash, salt);
  }

  async registerUserAsync(username, password) {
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
    const hash = await hashPasswordAsync(rawPass, salt);
    return this._insertUserTx(cleanName, lower, hash, salt);
  }

  _insertUserTx(cleanName, lower, hash, salt) {
    let newId = 0;
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      const existing = this.db.prepare('SELECT id FROM users WHERE username_lower = ?').get(lower);
      if (existing) {
        throw Object.assign(new Error('Dieser Benutzername ist bereits vergeben.'), { status: 409 });
      }
      const result = this.db.prepare(
        'INSERT INTO users (username, username_lower, password_hash, password_salt) VALUES (?, ?, ?, ?)'
      ).run(cleanName, lower, hash, salt);
      newId = Number(result.lastInsertRowid);
      const insHist = this.db.prepare('INSERT INTO rating_history (user_id, category, elo) VALUES (?, ?, ?)');
      for (const cat of VALID_CATEGORIES) {
        insHist.run(newId, cat, 1200);
      }
      this.db.exec('COMMIT;');
    } catch (err) {
      try { this.db.exec('ROLLBACK;'); } catch {}
      throw err;
    }
    return this.getUserPublicById(newId);
  }

  authenticateUser(username, password) {
    const cleanName = String(username || '').trim().toLowerCase();
    const rawPass = String(password || '');
    if (!cleanName || !rawPass) return null;
    const row = this.db.prepare('SELECT * FROM users WHERE username_lower = ?').get(cleanName);
    const salt = row ? row.password_salt : DUMMY_SALT;
    const expectedHex = row ? row.password_hash : DUMMY_HASH_HEX;
    const candidateHex = hashPassword(rawPass, salt);
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    const candidateBuf = Buffer.from(candidateHex, 'hex');
    if (!row || expectedBuf.length !== candidateBuf.length) return null;
    if (!timingSafeEqual(expectedBuf, candidateBuf)) return null;
    return toPublicUser(row);
  }

  async authenticateUserAsync(username, password) {
    const cleanName = String(username || '').trim().toLowerCase();
    const rawPass = String(password || '');
    if (!cleanName || !rawPass) return null;
    const row = this.db.prepare('SELECT * FROM users WHERE username_lower = ?').get(cleanName);
    const salt = row ? row.password_salt : DUMMY_SALT;
    const expectedHex = row ? row.password_hash : DUMMY_HASH_HEX;
    const candidateHex = await hashPasswordAsync(rawPass, salt);
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    const candidateBuf = Buffer.from(candidateHex, 'hex');
    if (!row || expectedBuf.length !== candidateBuf.length) return null;
    if (!timingSafeEqual(expectedBuf, candidateBuf)) return null;
    return toPublicUser(row);
  }

  getUserByUsername(username) {
    const lower = String(username || '').trim().toLowerCase();
    if (!lower) return null;
    const row = this.db.prepare('SELECT * FROM users WHERE username_lower = ?').get(lower);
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
      const existing = this.db.prepare('SELECT * FROM games WHERE id = ?').get(id);
      if (existing) {
        this.db.exec('COMMIT;');
        return toPublicGame(existing);
      }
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

        const insHist = this.db.prepare('INSERT INTO rating_history (user_id, category, elo) VALUES (?, ?, ?)');
        insHist.run(whiteRow.id, category, updated.whiteNew);
        insHist.run(blackRow.id, category, updated.blackNew);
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
    const elo = Math.max(400, Math.min(2800, Math.round(Number(puzzleElo) || 1200)));
    const streak = Math.max(0, Math.min(500, Math.floor(Number(puzzleStreak) || 0)));
    const best = Math.max(streak, Math.min(500, Math.floor(Number(puzzleBestStreak) || 0)));
    this.db.prepare(
      'UPDATE users SET puzzle_elo = ?, puzzle_streak = ?, puzzle_best_streak = MAX(puzzle_best_streak, ?) WHERE id = ?'
    ).run(elo, streak, best, userId);
    return this.getUserPublicById(userId);
  }

  recordPuzzleRush({ userId = null, playerName = 'Gast', mode = '3min', score = 0 }) {
    const safeMode = mode === 'survival' ? 'survival' : '3min';
    const safeScore = Math.max(0, Math.min(150, Math.floor(Number(score) || 0)));
    const safeName = String(playerName || 'Gast').trim().slice(0, 24) || 'Gast';

    this.db.prepare(
      'INSERT INTO puzzle_rush_scores (user_id, player_name, mode, score) VALUES (?, ?, ?, ?)'
    ).run(Number.isInteger(userId) ? userId : null, safeName, safeMode, safeScore);

    let user = null;
    if (Number.isInteger(userId)) {
      const col = safeMode === 'survival' ? 'puzzle_rush_best_survival' : 'puzzle_rush_best_3m';
      this.db.prepare(`UPDATE users SET ${col} = MAX(${col}, ?) WHERE id = ?`).run(safeScore, userId);
      user = this.getUserPublicById(userId);
    }
    return {
      mode: safeMode,
      score: safeScore,
      playerName: safeName,
      user
    };
  }

  getPuzzleRushLeaderboard(mode = '3min', limit = 20) {
    const safeMode = mode === 'survival' ? 'survival' : '3min';
    const safeLimit = Math.max(1, Math.min(100, Math.floor(Number(limit) || 20)));
    const rows = this.db.prepare(`
      SELECT player_name, score AS best_score, created_at AS achieved_at, user_id
      FROM (
        SELECT
          player_name,
          score,
          created_at,
          user_id,
          ROW_NUMBER() OVER (
            PARTITION BY LOWER(player_name), COALESCE(user_id, 0)
            ORDER BY score DESC, created_at ASC, id ASC
          ) AS rn
        FROM puzzle_rush_scores
        WHERE mode = ?
      )
      WHERE rn = 1
      ORDER BY best_score DESC, achieved_at ASC
      LIMIT ?
    `).all(safeMode, safeLimit);

    return rows.map((row, idx) => ({
      rank: idx + 1,
      username: row.player_name,
      score: row.best_score,
      mode: safeMode,
      userId: row.user_id,
      achievedAt: row.achieved_at
    }));
  }

  recordDailyPuzzleSolve(userId, dateStr) {
    const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || ''))
      ? String(dateStr)
      : new Date().toISOString().slice(0, 10);
    const row = this.db.prepare('SELECT id, daily_streak, daily_last_date FROM users WHERE id = ?').get(userId);
    if (!row) return null;
    if (row.daily_last_date === cleanDate) {
      return this.getUserPublicById(userId);
    }
    const prevDate = new Date(`${cleanDate}T00:00:00Z`);
    prevDate.setUTCDate(prevDate.getUTCDate() - 1);
    const yesterday = prevDate.toISOString().slice(0, 10);
    const nextStreak = row.daily_last_date === yesterday ? (row.daily_streak || 0) + 1 : 1;
    this.db.prepare(
      'UPDATE users SET daily_streak = ?, daily_last_date = ? WHERE id = ?'
    ).run(nextStreak, cleanDate, userId);
    return this.getUserPublicById(userId);
  }

  getPlayerProfile(identifier) {
    const raw = String(identifier || '').trim();
    if (!raw) return null;
    let row = this.db.prepare('SELECT * FROM users WHERE username_lower = ?').get(raw.toLowerCase());
    if (!row && /^\d+$/.test(raw)) {
      row = this.db.prepare('SELECT * FROM users WHERE id = ?').get(Number(raw));
    }
    if (!row) return null;
    const user = toPublicUser(row);

    const ratingHistory = { bullet: [], blitz: [], rapid: [] };
    for (const cat of VALID_CATEGORIES) {
      const pts = this.db.prepare(`
        SELECT elo, created_at FROM rating_history
        WHERE user_id = ? AND category = ?
        ORDER BY id DESC
        LIMIT 30
      `).all(user.id, cat).reverse();
      if (pts.length === 0) {
        ratingHistory[cat] = [{ elo: this.eloForCategory(user, cat), createdAt: user.createdAt }];
      } else {
        ratingHistory[cat] = pts.map((p) => ({ elo: p.elo, createdAt: p.created_at }));
      }
    }

    const recentGames = this.getGamesForUser(user.id, 10);
    return { user, ratingHistory, recentGames };
  }

  recordFairPlayFlag({ gameId, userId, score, reasons = [], stats = {} }) {
    if (!userId || !gameId) return null;
    const safeScore = Math.max(0, Math.min(100, Math.round(Number(score) || 0)));
    const safeReasons = Array.isArray(reasons) ? reasons.map((r) => String(r)).slice(0, 10).join(',') : String(reasons || '');
    const statsJson = JSON.stringify(stats || {});
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.db.prepare(
        'INSERT INTO fairplay_flags (game_id, user_id, score, reasons, stats_json) VALUES (?, ?, ?, ?, ?)'
      ).run(String(gameId), userId, safeScore, safeReasons, statsJson);
      this.db.prepare(
        'UPDATE users SET fairplay_warnings = fairplay_warnings + 1 WHERE id = ?'
      ).run(userId);
      const totals = this.db.prepare(
        'SELECT COUNT(*) AS total, SUM(CASE WHEN score >= 85 THEN 1 ELSE 0 END) AS severe FROM fairplay_flags WHERE user_id = ?'
      ).get(userId);
      const shouldRestrict = Number(totals?.total || 0) >= 3 || Number(totals?.severe || 0) >= 2;
      if (shouldRestrict) {
        this.db.prepare('UPDATE users SET fairplay_restricted = 1 WHERE id = ?').run(userId);
      }
      this.db.exec('COMMIT;');
      const row = this.db.prepare('SELECT fairplay_warnings, fairplay_restricted FROM users WHERE id = ?').get(userId);
      return {
        warnings: Number(row?.fairplay_warnings || 0),
        restricted: Boolean(row?.fairplay_restricted)
      };
    } catch (err) {
      try { this.db.exec('ROLLBACK;'); } catch {}
      throw err;
    }
  }

  createFairPlayReport({ gameId, reporterUserId, reportedUserId = null, reason, details = '' }) {
    const cleanGameId = String(gameId || '').trim().slice(0, 40);
    if (!cleanGameId || !reporterUserId) {
      throw Object.assign(new Error('Ungültige Melde-Anfrage.'), { status: 400 });
    }
    const existing = this.db.prepare(
      'SELECT id FROM fairplay_reports WHERE game_id = ? AND reporter_user_id = ?'
    ).get(cleanGameId, reporterUserId);
    if (existing) {
      throw Object.assign(new Error('Du hast diese Partie bereits gemeldet.'), { status: 409 });
    }
    const res = this.db.prepare(
      'INSERT INTO fairplay_reports (game_id, reporter_user_id, reported_user_id, reason, details) VALUES (?, ?, ?, ?, ?)'
    ).run(cleanGameId, reporterUserId, reportedUserId || null, String(reason || 'engine'), String(details || '').slice(0, 300));
    return { id: Number(res.lastInsertRowid), gameId: cleanGameId, reason: String(reason || 'engine') };
  }

  getFairPlayStatusForUser(userId) {
    const row = this.db.prepare('SELECT fairplay_warnings, fairplay_restricted FROM users WHERE id = ?').get(userId);
    if (!row) return null;
    const recentFlags = this.db.prepare(
      'SELECT game_id, score, reasons, created_at FROM fairplay_flags WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 10'
    ).all(userId).map((f) => ({
      gameId: f.game_id,
      score: f.score,
      reasons: f.reasons ? f.reasons.split(',') : [],
      createdAt: f.created_at
    }));
    return {
      warnings: Number(row.fairplay_warnings || 0),
      restricted: Boolean(row.fairplay_restricted),
      recentFlags
    };
  }

  close() {
    this.db.close();
  }
}
