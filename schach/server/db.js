import { randomBytes, scrypt, scryptSync, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { mkdirSync, statSync } from 'node:fs';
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
    banned: Boolean(row.banned),
    banReason: row.ban_reason ?? '',
    banExpiresAt: row.ban_expires_at === null || row.ban_expires_at === undefined ? null : Number(row.ban_expires_at),
    chatMutedUntil: row.chat_muted_until === null || row.chat_muted_until === undefined ? null : Number(row.chat_muted_until),
    isChatMuted: row.chat_muted_until === -1 || (row.chat_muted_until !== null && row.chat_muted_until !== undefined && Number(row.chat_muted_until) > Date.now()),
    isAdmin: Boolean(row.is_admin),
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
    eloRefunded: Boolean(row.elo_refunded),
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

      CREATE TABLE IF NOT EXISTS admin_audit_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        action TEXT NOT NULL,
        target TEXT NOT NULL DEFAULT '',
        details TEXT NOT NULL DEFAULT '',
        admin_ip TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_admin_audit_created ON admin_audit_log(created_at DESC, id DESC);

      CREATE TABLE IF NOT EXISTS ip_bans (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        ip TEXT UNIQUE NOT NULL,
        reason TEXT NOT NULL DEFAULT '',
        expires_at INTEGER,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_ip_bans_ip ON ip_bans(ip);

      CREATE TABLE IF NOT EXISTS server_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS ip_whitelist (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        ip TEXT UNIQUE NOT NULL,
        note TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_ip_whitelist_ip ON ip_whitelist(ip);

      CREATE TABLE IF NOT EXISTS user_warnings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        reason TEXT NOT NULL,
        issued_by TEXT NOT NULL DEFAULT 'Admin',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_user_warnings_user ON user_warnings(user_id, id DESC);

      CREATE TABLE IF NOT EXISTS arena_players (
        user_id INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        points INTEGER NOT NULL DEFAULT 0,
        wins INTEGER NOT NULL DEFAULT 0,
        draws INTEGER NOT NULL DEFAULT 0,
        losses INTEGER NOT NULL DEFAULT 0,
        streak INTEGER NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS arena_winners (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        winner_name TEXT NOT NULL,
        points INTEGER NOT NULL,
        wins INTEGER NOT NULL,
        draws INTEGER NOT NULL,
        losses INTEGER NOT NULL,
        finished_at INTEGER NOT NULL
      );
    `);

    // Idempotent column migrations for pre-existing databases
    this.addColumnIfMissing('users', 'puzzle_rush_best_3m', 'INTEGER NOT NULL DEFAULT 0');
    this.addColumnIfMissing('users', 'puzzle_rush_best_survival', 'INTEGER NOT NULL DEFAULT 0');
    this.addColumnIfMissing('users', 'daily_streak', 'INTEGER NOT NULL DEFAULT 0');
    this.addColumnIfMissing('users', 'daily_last_date', "TEXT NOT NULL DEFAULT ''");
    this.addColumnIfMissing('users', 'fairplay_warnings', 'INTEGER NOT NULL DEFAULT 0');
    this.addColumnIfMissing('users', 'fairplay_restricted', 'INTEGER NOT NULL DEFAULT 0');
    this.addColumnIfMissing('users', 'banned', 'INTEGER NOT NULL DEFAULT 0');
    this.addColumnIfMissing('users', 'ban_reason', "TEXT NOT NULL DEFAULT ''");
    this.addColumnIfMissing('users', 'ban_expires_at', 'INTEGER');
    this.addColumnIfMissing('users', 'chat_muted_until', 'INTEGER');
    this.addColumnIfMissing('users', 'registered_ip', "TEXT NOT NULL DEFAULT ''");
    this.addColumnIfMissing('users', 'last_ip', "TEXT NOT NULL DEFAULT ''");
    this.addColumnIfMissing('users', 'is_admin', 'INTEGER NOT NULL DEFAULT 0');
    this.addColumnIfMissing('users', 'admin_notes', "TEXT NOT NULL DEFAULT ''");
    this.addColumnIfMissing('fairplay_reports', 'status', "TEXT NOT NULL DEFAULT 'open'");
    this.addColumnIfMissing('games', 'elo_refunded', 'INTEGER NOT NULL DEFAULT 0');
    this.db.exec('CREATE INDEX IF NOT EXISTS idx_users_registered_ip ON users(registered_ip);');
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

  registerUser(username, password, { ip = '' } = {}) {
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
    return this._insertUserTx(cleanName, lower, hash, salt, ip);
  }

  async registerUserAsync(username, password, { ip = '' } = {}) {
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
    return this._insertUserTx(cleanName, lower, hash, salt, ip);
  }

  _insertUserTx(cleanName, lower, hash, salt, ip = '') {
    const cleanIp = String(ip || '').trim().slice(0, 64);
    const storedIp = cleanIp === 'unknown' ? '' : cleanIp;
    let newId = 0;
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      const existing = this.db.prepare('SELECT id FROM users WHERE username_lower = ?').get(lower);
      if (existing) {
        throw Object.assign(new Error('Dieser Benutzername ist bereits vergeben.'), { status: 409 });
      }
      const result = this.db.prepare(
        'INSERT INTO users (username, username_lower, password_hash, password_salt, registered_ip, last_ip) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(cleanName, lower, hash, salt, storedIp, storedIp);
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

  _clearExpiredBanIfNeeded(row) {
    if (!row || !row.banned) return false;
    if (row.ban_expires_at === null || row.ban_expires_at === undefined) return false;
    if (Number(row.ban_expires_at) <= Date.now()) {
      this.db.prepare("UPDATE users SET banned = 0, ban_reason = '', ban_expires_at = NULL WHERE id = ?").run(row.id);
      row.banned = 0;
      row.ban_reason = '';
      row.ban_expires_at = null;
      return true;
    }
    return false;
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
    this._clearExpiredBanIfNeeded(row);
    if (row.banned) {
      const reason = String(row.ban_reason || '').trim();
      throw Object.assign(
        new Error(reason ? `Konto gesperrt: ${reason}` : 'Dieses Konto wurde gesperrt.'),
        { status: 403, code: 'ACCOUNT_BANNED' }
      );
    }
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
    this._clearExpiredBanIfNeeded(row);
    if (row.banned) {
      const reason = String(row.ban_reason || '').trim();
      throw Object.assign(
        new Error(reason ? `Konto gesperrt: ${reason}` : 'Dieses Konto wurde gesperrt.'),
        { status: 403, code: 'ACCOUNT_BANNED' }
      );
    }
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
    if (!row) return null;
    this._clearExpiredBanIfNeeded(row);
    if (row.banned) return null;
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
      const userRow = this.db.prepare('SELECT is_admin FROM users WHERE id = ?').get(userId);
      const { antiCheatLevel } = this.getServerSettings();
      const total = Number(totals?.total || 0);
      const severe = Number(totals?.severe || 0);
      const shouldRestrict = !userRow?.is_admin && (
        antiCheatLevel === 'strict'
          ? (total >= 2 || severe >= 1)
          : antiCheatLevel === 'log_only'
            ? false
            : (total >= 3 || severe >= 2)
      );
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

  getAdminOverviewStats() {
    const users = this.db.prepare(`
      SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN banned = 1 THEN 1 ELSE 0 END) AS banned,
        SUM(CASE WHEN fairplay_restricted = 1 THEN 1 ELSE 0 END) AS restricted,
        SUM(CASE WHEN is_admin = 1 THEN 1 ELSE 0 END) AS admins
      FROM users
    `).get();
    const games = this.db.prepare('SELECT COUNT(*) AS total FROM games').get();
    const flags = this.db.prepare('SELECT COUNT(*) AS total FROM fairplay_flags').get();
    const reports = this.db.prepare(`
      SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) AS open_count
      FROM fairplay_reports
    `).get();
    const ipBans = this.db.prepare(
      'SELECT COUNT(*) AS active_count FROM ip_bans WHERE expires_at IS NULL OR expires_at > ?'
    ).get(Date.now());
    return {
      totalUsers: Number(users?.total || 0),
      adminUsers: Number(users?.admins || 0),
      bannedUsers: Number(users?.banned || 0),
      restrictedUsers: Number(users?.restricted || 0),
      totalGames: Number(games?.total || 0),
      totalFlags: Number(flags?.total || 0),
      openReports: Number(reports?.open_count || 0),
      totalReports: Number(reports?.total || 0),
      activeIpBans: Number(ipBans?.active_count || 0)
    };
  }

  listUsersForAdmin({ search = '', filter = 'all', sort = 'default', onlineUserIds = new Set(), limit = 200 } = {}) {
    const safeLimit = Math.max(1, Math.min(250, Math.floor(Number(limit) || 200)));
    const q = String(search || '').trim().toLowerCase();
    const safeFilter = String(filter || 'all').trim().toLowerCase();
    const safeSort = String(sort || 'default').trim().toLowerCase();
    const onlineSet = onlineUserIds instanceof Set
      ? onlineUserIds
      : new Set(Array.isArray(onlineUserIds) ? onlineUserIds.map(Number).filter(Number.isInteger) : []);

    const clauses = [];
    const params = [];
    if (q) {
      clauses.push('(u.username_lower LIKE ? OR LOWER(u.registered_ip) LIKE ? OR LOWER(u.last_ip) LIKE ?)');
      const like = `%${q}%`;
      params.push(like, like, like);
    }
    if (safeFilter === 'banned') {
      clauses.push('u.banned = 1');
    } else if (safeFilter === 'muted') {
      clauses.push('(u.chat_muted_until = -1 OR (u.chat_muted_until IS NOT NULL AND u.chat_muted_until > ?))');
      params.push(Date.now());
    } else if (safeFilter === 'restricted') {
      clauses.push('u.fairplay_restricted = 1');
    } else if (safeFilter === 'admins') {
      clauses.push('u.is_admin = 1');
    } else if (safeFilter === 'flagged') {
      clauses.push('(u.fairplay_warnings > 0 OR EXISTS (SELECT 1 FROM fairplay_flags f2 WHERE f2.user_id = u.id))');
    } else if (safeFilter === 'online') {
      const ids = Array.from(onlineSet).filter((n) => Number.isInteger(n) && n > 0);
      if (ids.length === 0) return [];
      clauses.push(`u.id IN (${ids.map(() => '?').join(', ')})`);
      params.push(...ids);
    }

    let orderBy = 'ORDER BY u.is_admin DESC, u.fairplay_restricted DESC, u.banned DESC, u.fairplay_warnings DESC, u.created_at DESC, u.id DESC';
    if (safeSort === 'newest') {
      orderBy = 'ORDER BY u.created_at DESC, u.id DESC';
    } else if (safeSort === 'elo') {
      orderBy = 'ORDER BY MAX(u.elo_bullet, u.elo_blitz, u.elo_rapid) DESC, u.games_played DESC, u.id DESC';
    } else if (safeSort === 'flags') {
      orderBy = 'ORDER BY flag_count DESC, u.fairplay_warnings DESC, u.id DESC';
    } else if (safeSort === 'name') {
      orderBy = 'ORDER BY u.username_lower ASC';
    }

    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const sql = `
      SELECT u.*,
        (SELECT COUNT(*) FROM fairplay_flags f WHERE f.user_id = u.id) AS flag_count,
        (SELECT COUNT(*) FROM user_warnings w WHERE w.user_id = u.id) AS admin_warning_count
      FROM users u
      ${where}
      ${orderBy}
      LIMIT ?
    `;
    const rows = this.db.prepare(sql).all(...params, safeLimit);
    return rows.map((row) => ({
      ...toPublicUser(row),
      registeredIp: row.registered_ip || '',
      lastIp: row.last_ip || '',
      adminNotes: row.admin_notes || '',
      online: onlineSet.has(row.id),
      flagCount: Number(row.flag_count || 0),
      adminWarningCount: Number(row.admin_warning_count || 0)
    }));
  }

  listFairPlayFlagsForAdmin(limit = 100) {
    const safeLimit = Math.max(1, Math.min(250, Math.floor(Number(limit) || 100)));
    const rows = this.db.prepare(`
      SELECT f.id, f.game_id, f.user_id, f.score, f.reasons, f.stats_json, f.created_at,
             u.username, u.fairplay_warnings, u.fairplay_restricted, u.banned
      FROM fairplay_flags f
      JOIN users u ON u.id = f.user_id
      ORDER BY f.created_at DESC, f.id DESC
      LIMIT ?
    `).all(safeLimit);
    return rows.map((row) => {
      let stats = {};
      try {
        stats = row.stats_json ? JSON.parse(row.stats_json) : {};
      } catch {
        stats = {};
      }
      return {
        id: row.id,
        gameId: row.game_id,
        userId: row.user_id,
        username: row.username,
        score: Number(row.score || 0),
        reasons: row.reasons ? row.reasons.split(',').filter(Boolean) : [],
        stats,
        userWarnings: Number(row.fairplay_warnings || 0),
        userRestricted: Boolean(row.fairplay_restricted),
        userBanned: Boolean(row.banned),
        createdAt: row.created_at
      };
    });
  }

  listFairPlayReportsForAdmin(limit = 100) {
    const safeLimit = Math.max(1, Math.min(250, Math.floor(Number(limit) || 100)));
    const rows = this.db.prepare(`
      SELECT r.id, r.game_id, r.reporter_user_id, r.reported_user_id, r.reason, r.details, r.status, r.created_at,
             rep.username AS reporter_name,
             tgt.username AS reported_name,
             tgt.banned AS reported_banned,
             tgt.fairplay_restricted AS reported_restricted
      FROM fairplay_reports r
      LEFT JOIN users rep ON rep.id = r.reporter_user_id
      LEFT JOIN users tgt ON tgt.id = r.reported_user_id
      ORDER BY CASE WHEN r.status = 'open' THEN 0 ELSE 1 END, r.created_at DESC, r.id DESC
      LIMIT ?
    `).all(safeLimit);
    return rows.map((row) => ({
      id: row.id,
      gameId: row.game_id,
      reporterUserId: row.reporter_user_id,
      reporterName: row.reporter_name || 'Gelöscht',
      reportedUserId: row.reported_user_id,
      reportedName: row.reported_name || null,
      reportedBanned: Boolean(row.reported_banned),
      reportedRestricted: Boolean(row.reported_restricted),
      reason: row.reason,
      details: row.details || '',
      status: row.status || 'open',
      createdAt: row.created_at
    }));
  }

  setUserAdmin(userId, isAdmin) {
    const id = Number(userId);
    if (!Number.isInteger(id) || id <= 0) return null;
    const exists = this.db.prepare('SELECT id FROM users WHERE id = ?').get(id);
    if (!exists) return null;
    if (isAdmin) {
      this.db.prepare(
        "UPDATE users SET is_admin = 1, banned = 0, ban_reason = '', ban_expires_at = NULL, chat_muted_until = NULL, fairplay_restricted = 0 WHERE id = ?"
      ).run(id);
    } else {
      this.db.prepare('UPDATE users SET is_admin = 0 WHERE id = ?').run(id);
    }
    return this.getUserPublicById(id);
  }

  setUserFairPlayRestricted(userId, restricted) {
    const id = Number(userId);
    if (!Number.isInteger(id) || id <= 0) return null;
    if (restricted) {
      const target = this.db.prepare('SELECT is_admin FROM users WHERE id = ?').get(id);
      if (target?.is_admin) {
        throw Object.assign(new Error('Admin-Accounts können nicht eingeschränkt werden.'), { status: 403 });
      }
    }
    const res = this.db.prepare('UPDATE users SET fairplay_restricted = ? WHERE id = ?').run(restricted ? 1 : 0, id);
    if (Number(res.changes || 0) === 0) return null;
    return this.getUserPublicById(id);
  }

  setUserBanned(userId, banned, reason = '', durationHours = null) {
    const id = Number(userId);
    if (!Number.isInteger(id) || id <= 0) return null;
    const cleanReason = banned ? String(reason || '').trim().slice(0, 200) : '';
    const hours = durationHours === null || durationHours === undefined || durationHours === ''
      ? null
      : Number(durationHours);
    const banExpiresAt = banned && Number.isFinite(hours) && hours > 0
      ? Date.now() + Math.min(8760, hours) * 3600 * 1000
      : null;
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      const target = this.db.prepare('SELECT id, is_admin FROM users WHERE id = ?').get(id);
      if (!target) {
        this.db.exec('COMMIT;');
        return null;
      }
      if (banned && target.is_admin) {
        throw Object.assign(new Error('Admin-Accounts können nicht gesperrt werden.'), { status: 403 });
      }
      this.db.prepare('UPDATE users SET banned = ?, ban_reason = ?, ban_expires_at = ? WHERE id = ?')
        .run(banned ? 1 : 0, cleanReason, banExpiresAt, id);
      if (banned) {
        this.db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
      }
      this.db.exec('COMMIT;');
      return this.getUserPublicById(id);
    } catch (err) {
      try { this.db.exec('ROLLBACK;'); } catch {}
      throw err;
    }
  }

  setUserChatMuted(userId, muted, durationHours = null) {
    const id = Number(userId);
    if (!Number.isInteger(id) || id <= 0) return null;
    const target = this.db.prepare('SELECT id, is_admin FROM users WHERE id = ?').get(id);
    if (!target) return null;
    if (muted && target.is_admin) {
      throw Object.assign(new Error('Admin-Accounts können nicht stummgeschaltet werden.'), { status: 403 });
    }
    let mutedUntil = null;
    if (muted) {
      const hours = durationHours === null || durationHours === undefined || durationHours === ''
        ? null
        : Number(durationHours);
      mutedUntil = Number.isFinite(hours) && hours > 0
        ? Date.now() + Math.min(8760, hours) * 3600 * 1000
        : -1;
    }
    this.db.prepare('UPDATE users SET chat_muted_until = ? WHERE id = ?').run(mutedUntil, id);
    return this.getUserPublicById(id);
  }

  getUserDetailForAdmin(userId) {
    const id = Number(userId);
    if (!Number.isInteger(id) || id <= 0) return null;
    const row = this.db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (!row) return null;
    this._clearExpiredBanIfNeeded(row);
    const user = {
      ...toPublicUser(row),
      registeredIp: row.registered_ip || '',
      lastIp: row.last_ip || '',
      adminNotes: row.admin_notes || ''
    };
    const ips = Array.from(new Set([user.registeredIp, user.lastIp].filter((ip) => ip && ip !== 'unknown')));
    let sharedIpUsers = [];
    if (ips.length > 0) {
      const placeholders = ips.map(() => '?').join(', ');
      sharedIpUsers = this.db.prepare(`
        SELECT id, username, banned, is_admin, registered_ip, last_ip, created_at
        FROM users
        WHERE id != ? AND (registered_ip IN (${placeholders}) OR last_ip IN (${placeholders}))
        ORDER BY id DESC
        LIMIT 25
      `).all(id, ...ips, ...ips).map((u) => ({
        id: u.id,
        username: u.username,
        banned: Boolean(u.banned),
        isAdmin: Boolean(u.is_admin),
        registeredIp: u.registered_ip || '',
        lastIp: u.last_ip || '',
        createdAt: u.created_at
      }));
    }
    const flags = this.db.prepare(
      'SELECT id, game_id, score, reasons, created_at FROM fairplay_flags WHERE user_id = ? ORDER BY id DESC LIMIT 20'
    ).all(id).map((f) => ({
      id: f.id,
      gameId: f.game_id,
      score: Number(f.score || 0),
      reasons: f.reasons ? f.reasons.split(',').filter(Boolean) : [],
      createdAt: f.created_at
    }));
    const reports = this.db.prepare(`
      SELECT r.id, r.game_id, r.reason, r.details, r.status, r.created_at,
             r.reporter_user_id, r.reported_user_id,
             rep.username AS reporter_name, tgt.username AS reported_name
      FROM fairplay_reports r
      LEFT JOIN users rep ON rep.id = r.reporter_user_id
      LEFT JOIN users tgt ON tgt.id = r.reported_user_id
      WHERE r.reported_user_id = ? OR r.reporter_user_id = ?
      ORDER BY r.id DESC
      LIMIT 20
    `).all(id, id).map((r) => ({
      id: r.id,
      gameId: r.game_id,
      reason: r.reason,
      details: r.details || '',
      status: r.status || 'open',
      reporterName: r.reporter_name || 'Gelöscht',
      reportedName: r.reported_name || null,
      direction: r.reported_user_id === id ? 'received' : 'sent',
      createdAt: r.created_at
    }));
    const recentGames = this.getGamesForUser(id, 10);
    const warnings = this.listUserWarnings(id, 20);
    return { user, sharedIpUsers, flags, reports, recentGames, warnings };
  }

  addUserWarning(userId, { reason = '', issuedBy = 'Admin' } = {}) {
    const id = Number(userId);
    if (!Number.isInteger(id) || id <= 0) return null;
    const target = this.db.prepare('SELECT id, username, is_admin FROM users WHERE id = ?').get(id);
    if (!target) return null;
    if (target.is_admin) {
      throw Object.assign(new Error('Admin-Accounts können nicht verwarnt werden.'), { status: 403 });
    }
    const cleanReason = String(reason || '').trim().slice(0, 240);
    if (!cleanReason) {
      throw Object.assign(new Error('Bitte einen Verwarnungsgrund angeben.'), { status: 400 });
    }
    const cleanIssuer = String(issuedBy || 'Admin').trim().slice(0, 40) || 'Admin';
    const res = this.db.prepare(
      'INSERT INTO user_warnings (user_id, reason, issued_by) VALUES (?, ?, ?)'
    ).run(id, cleanReason, cleanIssuer);
    const row = this.db.prepare(
      'SELECT id, user_id, reason, issued_by, created_at FROM user_warnings WHERE id = ?'
    ).get(Number(res.lastInsertRowid));
    return {
      id: row.id,
      userId: row.user_id,
      username: target.username,
      reason: row.reason,
      issuedBy: row.issued_by,
      createdAt: row.created_at
    };
  }

  listUserWarnings(userId, limit = 20) {
    const id = Number(userId);
    if (!Number.isInteger(id) || id <= 0) return [];
    const safeLimit = Math.max(1, Math.min(100, Math.floor(Number(limit) || 20)));
    return this.db.prepare(
      'SELECT id, user_id, reason, issued_by, created_at FROM user_warnings WHERE user_id = ? ORDER BY id DESC LIMIT ?'
    ).all(id, safeLimit).map((row) => ({
      id: row.id,
      userId: row.user_id,
      reason: row.reason,
      issuedBy: row.issued_by,
      createdAt: row.created_at
    }));
  }

  renameUserByAdmin(userId, newUsername) {
    const id = Number(userId);
    if (!Number.isInteger(id) || id <= 0) return null;
    const cleanName = String(newUsername || '').trim();
    if (!USERNAME_RE.test(cleanName)) {
      throw Object.assign(new Error('Benutzername: 3–20 Zeichen (Buchstaben, Zahlen, _ oder -).'), { status: 400 });
    }
    const lower = cleanName.toLowerCase();
    const target = this.db.prepare('SELECT id, username FROM users WHERE id = ?').get(id);
    if (!target) return null;
    const conflict = this.db.prepare('SELECT id FROM users WHERE username_lower = ? AND id != ?').get(lower, id);
    if (conflict) {
      throw Object.assign(new Error('Dieser Benutzername ist bereits vergeben.'), { status: 409 });
    }
    this.db.prepare('UPDATE users SET username = ?, username_lower = ? WHERE id = ?').run(cleanName, lower, id);
    return { oldUsername: target.username, user: this.getUserPublicById(id) };
  }

  cleanupInactiveUsers(minAgeDays = 30) {
    const parsed = Number.parseInt(String(minAgeDays), 10);
    const days = Number.isInteger(parsed) ? Math.min(365, Math.max(1, parsed)) : 30;
    const res = this.db.prepare(
      "DELETE FROM users WHERE is_admin = 0 AND games_played = 0 AND datetime(created_at) <= datetime('now', ?)"
    ).run(`-${days} days`);
    return { deletedCount: Number(res.changes || 0), minAgeDays: days };
  }

  resetSeasonRatings() {
    let usersReset = 0;
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      const users = this.db.prepare('SELECT id FROM users').all();
      this.db.prepare('UPDATE users SET elo_bullet = 1200, elo_blitz = 1200, elo_rapid = 1200').run();
      const insHist = this.db.prepare('INSERT INTO rating_history (user_id, category, elo) VALUES (?, ?, ?)');
      for (const u of users) {
        for (const cat of VALID_CATEGORIES) {
          insHist.run(u.id, cat, 1200);
        }
      }
      usersReset = users.length;
      this.db.exec('COMMIT;');
    } catch (err) {
      try { this.db.exec('ROLLBACK;'); } catch {}
      throw err;
    }
    return { usersReset };
  }

  getDatabaseFileSizeBytes() {
    if (this.dbPath === ':memory:') return 0;
    try {
      return statSync(this.dbPath).size;
    } catch {
      return 0;
    }
  }

  getSevenDayActivity() {
    const days = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i));
      const iso = d.toISOString().slice(0, 10);
      const label = `${iso.slice(8, 10)}.${iso.slice(5, 7)}`;
      days.push({ date: iso, label, users: 0, games: 0 });
    }
    const since = `${days[0].date} 00:00:00`;
    const userRows = this.db.prepare(
      'SELECT substr(created_at, 1, 10) AS d, COUNT(*) AS c FROM users WHERE created_at >= ? GROUP BY d'
    ).all(since);
    const gameRows = this.db.prepare(
      'SELECT substr(created_at, 1, 10) AS d, COUNT(*) AS c FROM games WHERE created_at >= ? GROUP BY d'
    ).all(since);
    const byDate = new Map(days.map((x) => [x.date, x]));
    for (const r of userRows) {
      const slot = byDate.get(r.d);
      if (slot) slot.users = Number(r.c || 0);
    }
    for (const r of gameRows) {
      const slot = byDate.get(r.d);
      if (slot) slot.games = Number(r.c || 0);
    }
    return days;
  }

  setUserAdminNotes(userId, notes = '') {
    const id = Number(userId);
    if (!Number.isInteger(id) || id <= 0) return null;
    const row = this.db.prepare('SELECT id, username FROM users WHERE id = ?').get(id);
    if (!row) return null;
    const cleanNotes = String(notes || '').trim().slice(0, 1000);
    this.db.prepare('UPDATE users SET admin_notes = ? WHERE id = ?').run(cleanNotes, id);
    return { id: row.id, username: row.username, adminNotes: cleanNotes };
  }

  resetUserPassword(userId, { allowAdmin = false } = {}) {
    const id = Number(userId);
    if (!Number.isInteger(id) || id <= 0) return null;
    const target = this.db.prepare('SELECT id, username, is_admin FROM users WHERE id = ?').get(id);
    if (!target) return null;
    if (target.is_admin && !allowAdmin) {
      throw Object.assign(new Error('Admin-Passwörter können nur vom Owner zurückgesetzt werden.'), { status: 403 });
    }
    const tempPassword = randomBytes(9).toString('base64url').slice(0, 12);
    const salt = randomBytes(16).toString('hex');
    const hash = hashPassword(tempPassword, salt);
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.db.prepare('UPDATE users SET password_hash = ?, password_salt = ? WHERE id = ?').run(hash, salt, id);
      this.db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
      this.db.exec('COMMIT;');
    } catch (err) {
      try { this.db.exec('ROLLBACK;'); } catch {}
      throw err;
    }
    return { user: this.getUserPublicById(id), tempPassword };
  }

  adjustUserElo(userId, { eloBullet, eloBlitz, eloRapid } = {}) {
    const id = Number(userId);
    if (!Number.isInteger(id) || id <= 0) return null;
    const row = this.db.prepare('SELECT id, elo_bullet, elo_blitz, elo_rapid FROM users WHERE id = ?').get(id);
    if (!row) return null;

    const parseElo = (val, fallback) => {
      if (val === undefined || val === null || val === '') return { value: fallback, changed: false };
      const num = Number(val);
      if (!Number.isInteger(num) || num < 100 || num > 3500) {
        throw Object.assign(new Error('Elo-Werte müssen ganze Zahlen zwischen 100 und 3500 sein.'), { status: 400 });
      }
      return { value: num, changed: num !== fallback };
    };

    const nextBullet = parseElo(eloBullet, row.elo_bullet);
    const nextBlitz = parseElo(eloBlitz, row.elo_blitz);
    const nextRapid = parseElo(eloRapid, row.elo_rapid);

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.db.prepare('UPDATE users SET elo_bullet = ?, elo_blitz = ?, elo_rapid = ? WHERE id = ?')
        .run(nextBullet.value, nextBlitz.value, nextRapid.value, id);
      const insHist = this.db.prepare('INSERT INTO rating_history (user_id, category, elo) VALUES (?, ?, ?)');
      if (nextBullet.changed) insHist.run(id, 'bullet', nextBullet.value);
      if (nextBlitz.changed) insHist.run(id, 'blitz', nextBlitz.value);
      if (nextRapid.changed) insHist.run(id, 'rapid', nextRapid.value);
      this.db.exec('COMMIT;');
    } catch (err) {
      try { this.db.exec('ROLLBACK;'); } catch {}
      throw err;
    }
    return this.getUserPublicById(id);
  }

  getServerSettings(defaults = { maxAccountsPerIp: 1 }) {
    const rows = this.db.prepare('SELECT key, value FROM server_settings').all();
    const map = new Map(rows.map((r) => [r.key, r.value]));
    const rawMax = map.has('max_accounts_per_ip') ? Number.parseInt(map.get('max_accounts_per_ip'), 10) : defaults.maxAccountsPerIp;
    const maxAccountsPerIp = Number.isInteger(rawMax) ? Math.min(20, Math.max(0, rawMax)) : 1;
    const rawLevel = map.get('anti_cheat_level');
    const antiCheatLevel = ['normal', 'strict', 'log_only'].includes(rawLevel) ? rawLevel : 'normal';
    return {
      announcement: String(map.get('announcement') || '').trim().slice(0, 240),
      registrationsPaused: map.get('registrations_paused') === '1',
      maintenanceMode: map.get('maintenance_mode') === '1',
      globalChatDisabled: map.get('global_chat_disabled') === '1',
      antiCheatLevel,
      maxAccountsPerIp
    };
  }

  updateServerSettings(patch = {}, defaults = { maxAccountsPerIp: 1 }) {
    const upsert = this.db.prepare(`
      INSERT INTO server_settings (key, value, updated_at)
      VALUES (?, ?, datetime('now'))
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
    `);
    if (Object.prototype.hasOwnProperty.call(patch, 'announcement')) {
      upsert.run('announcement', String(patch.announcement || '').trim().slice(0, 240));
    }
    if (Object.prototype.hasOwnProperty.call(patch, 'registrationsPaused')) {
      upsert.run('registrations_paused', patch.registrationsPaused ? '1' : '0');
    }
    if (Object.prototype.hasOwnProperty.call(patch, 'maintenanceMode')) {
      upsert.run('maintenance_mode', patch.maintenanceMode ? '1' : '0');
    }
    if (Object.prototype.hasOwnProperty.call(patch, 'globalChatDisabled')) {
      upsert.run('global_chat_disabled', patch.globalChatDisabled ? '1' : '0');
    }
    if (Object.prototype.hasOwnProperty.call(patch, 'antiCheatLevel')) {
      const level = ['normal', 'strict', 'log_only'].includes(patch.antiCheatLevel) ? patch.antiCheatLevel : 'normal';
      upsert.run('anti_cheat_level', level);
    }
    if (Object.prototype.hasOwnProperty.call(patch, 'maxAccountsPerIp')) {
      const parsed = Number.parseInt(String(patch.maxAccountsPerIp), 10);
      const safe = Number.isInteger(parsed) ? Math.min(20, Math.max(0, parsed)) : 1;
      upsert.run('max_accounts_per_ip', String(safe));
    }
    return this.getServerSettings(defaults);
  }

  clearUserFairPlayFlags(userId) {
    const id = Number(userId);
    if (!Number.isInteger(id) || id <= 0) return null;
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      const exists = this.db.prepare('SELECT id FROM users WHERE id = ?').get(id);
      if (!exists) {
        this.db.exec('COMMIT;');
        return null;
      }
      this.db.prepare('DELETE FROM fairplay_flags WHERE user_id = ?').run(id);
      this.db.prepare('UPDATE users SET fairplay_warnings = 0, fairplay_restricted = 0 WHERE id = ?').run(id);
      this.db.exec('COMMIT;');
      return this.getUserPublicById(id);
    } catch (err) {
      try { this.db.exec('ROLLBACK;'); } catch {}
      throw err;
    }
  }

  revokeUserSessions(userId) {
    const id = Number(userId);
    if (!Number.isInteger(id) || id <= 0) return 0;
    const res = this.db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
    return Number(res.changes || 0);
  }

  deleteUserById(userId) {
    const id = Number(userId);
    if (!Number.isInteger(id) || id <= 0) return false;
    const target = this.db.prepare('SELECT is_admin FROM users WHERE id = ?').get(id);
    if (target?.is_admin) {
      throw Object.assign(new Error('Admin-Accounts können nicht gelöscht werden.'), { status: 403 });
    }
    const res = this.db.prepare('DELETE FROM users WHERE id = ?').run(id);
    return Number(res.changes || 0) > 0;
  }

  updateFairPlayReportStatus(reportId, status) {
    const id = Number(reportId);
    const allowed = new Set(['open', 'reviewed', 'dismissed']);
    if (!Number.isInteger(id) || id <= 0 || !allowed.has(status)) return null;
    const res = this.db.prepare('UPDATE fairplay_reports SET status = ? WHERE id = ?').run(status, id);
    if (Number(res.changes || 0) === 0) return null;
    const row = this.db.prepare('SELECT * FROM fairplay_reports WHERE id = ?').get(id);
    return row
      ? {
          id: row.id,
          gameId: row.game_id,
          reason: row.reason,
          status: row.status,
          createdAt: row.created_at
        }
      : null;
  }

  recordAdminAudit({ action, target = '', details = '', adminIp = '' }) {
    const cleanAction = String(action || '').trim().slice(0, 64);
    if (!cleanAction) return;
    this.db.prepare(
      'INSERT INTO admin_audit_log (action, target, details, admin_ip) VALUES (?, ?, ?, ?)'
    ).run(
      cleanAction,
      String(target || '').trim().slice(0, 80),
      String(details || '').trim().slice(0, 300),
      String(adminIp || '').trim().slice(0, 64)
    );
  }

  listAdminAuditLog(limitOrOpts = 100) {
    const opts = typeof limitOrOpts === 'object' && limitOrOpts !== null
      ? limitOrOpts
      : { limit: limitOrOpts };
    const safeLimit = Math.max(1, Math.min(500, Math.floor(Number(opts.limit) || 100)));
    const action = String(opts.action || '').trim().slice(0, 64);
    const search = String(opts.search || '').trim().toLowerCase().slice(0, 80);
    const clauses = [];
    const params = [];
    if (action) {
      clauses.push('action = ?');
      params.push(action);
    }
    if (search) {
      clauses.push('(LOWER(target) LIKE ? OR LOWER(details) LIKE ? OR LOWER(action) LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like);
    }
    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = this.db.prepare(
      `SELECT id, action, target, details, admin_ip, created_at FROM admin_audit_log ${where} ORDER BY id DESC LIMIT ?`
    ).all(...params, safeLimit);
    return rows.map((row) => ({
      id: row.id,
      action: row.action,
      target: row.target,
      details: row.details,
      adminIp: row.admin_ip,
      createdAt: row.created_at
    }));
  }

  getUserAdminIps(userId) {
    const id = Number(userId);
    if (!Number.isInteger(id) || id <= 0) return null;
    const row = this.db.prepare('SELECT registered_ip, last_ip FROM users WHERE id = ?').get(id);
    if (!row) return null;
    return {
      registeredIp: row.registered_ip || '',
      lastIp: row.last_ip || ''
    };
  }

  touchUserIp(userId, ip) {
    const id = Number(userId);
    const cleanIp = String(ip || '').trim().slice(0, 64);
    if (!Number.isInteger(id) || id <= 0 || !cleanIp || cleanIp === 'unknown') return;
    this.db.prepare('UPDATE users SET last_ip = ? WHERE id = ?').run(cleanIp, id);
  }

  countUsersByRegisteredIp(ip) {
    const cleanIp = String(ip || '').trim().slice(0, 64);
    if (!cleanIp || cleanIp === 'unknown') return 0;
    const row = this.db.prepare('SELECT COUNT(*) AS cnt FROM users WHERE registered_ip = ?').get(cleanIp);
    return Number(row?.cnt || 0);
  }

  getActiveIpBan(ip) {
    const cleanIp = String(ip || '').trim().slice(0, 64);
    if (!cleanIp || cleanIp === 'unknown') return null;
    const row = this.db.prepare('SELECT id, ip, reason, expires_at, created_at FROM ip_bans WHERE ip = ?').get(cleanIp);
    if (!row) return null;
    if (row.expires_at !== null && Number(row.expires_at) <= Date.now()) {
      this.db.prepare('DELETE FROM ip_bans WHERE id = ?').run(row.id);
      return null;
    }
    return {
      id: row.id,
      ip: row.ip,
      reason: row.reason || '',
      expiresAt: row.expires_at === null ? null : Number(row.expires_at),
      createdAt: row.created_at
    };
  }

  addIpBan({ ip, reason = '', durationHours = null }) {
    const cleanIp = String(ip || '').trim().slice(0, 64);
    if (!cleanIp || /\s/.test(cleanIp)) {
      throw Object.assign(new Error('Ungültige IP-Adresse.'), { status: 400 });
    }
    const cleanReason = String(reason || '').trim().slice(0, 200);
    const hours = durationHours === null || durationHours === undefined || durationHours === ''
      ? null
      : Number(durationHours);
    const expiresAt = Number.isFinite(hours) && hours > 0
      ? Date.now() + Math.min(8760, hours) * 3600 * 1000
      : null;
    this.db.prepare(`
      INSERT INTO ip_bans (ip, reason, expires_at)
      VALUES (?, ?, ?)
      ON CONFLICT(ip) DO UPDATE SET
        reason = excluded.reason,
        expires_at = excluded.expires_at,
        created_at = datetime('now')
    `).run(cleanIp, cleanReason, expiresAt);
    return this.getActiveIpBan(cleanIp);
  }

  removeIpBan(id) {
    const banId = Number(id);
    if (!Number.isInteger(banId) || banId <= 0) return null;
    const row = this.db.prepare('SELECT id, ip FROM ip_bans WHERE id = ?').get(banId);
    if (!row) return null;
    this.db.prepare('DELETE FROM ip_bans WHERE id = ?').run(banId);
    return { id: row.id, ip: row.ip };
  }

  listIpBans(limit = 200) {
    this.db.prepare('DELETE FROM ip_bans WHERE expires_at IS NOT NULL AND expires_at <= ?').run(Date.now());
    const safeLimit = Math.max(1, Math.min(500, Math.floor(Number(limit) || 200)));
    const rows = this.db.prepare(
      'SELECT id, ip, reason, expires_at, created_at FROM ip_bans ORDER BY id DESC LIMIT ?'
    ).all(safeLimit);
    return rows.map((row) => ({
      id: row.id,
      ip: row.ip,
      reason: row.reason || '',
      expiresAt: row.expires_at === null ? null : Number(row.expires_at),
      createdAt: row.created_at
    }));
  }

  isIpWhitelisted(ip) {
    const cleanIp = String(ip || '').trim().slice(0, 64);
    if (!cleanIp || cleanIp === 'unknown') return false;
    const row = this.db.prepare('SELECT id FROM ip_whitelist WHERE ip = ?').get(cleanIp);
    return Boolean(row);
  }

  addIpWhitelist({ ip, note = '' }) {
    const cleanIp = String(ip || '').trim().slice(0, 64);
    if (!cleanIp || /\s/.test(cleanIp)) {
      throw Object.assign(new Error('Ungültige IP-Adresse.'), { status: 400 });
    }
    const cleanNote = String(note || '').trim().slice(0, 160);
    this.db.prepare(`
      INSERT INTO ip_whitelist (ip, note)
      VALUES (?, ?)
      ON CONFLICT(ip) DO UPDATE SET
        note = excluded.note,
        created_at = datetime('now')
    `).run(cleanIp, cleanNote);
    const row = this.db.prepare('SELECT id, ip, note, created_at FROM ip_whitelist WHERE ip = ?').get(cleanIp);
    return row ? { id: row.id, ip: row.ip, note: row.note || '', createdAt: row.created_at } : null;
  }

  removeIpWhitelist(id) {
    const entryId = Number(id);
    if (!Number.isInteger(entryId) || entryId <= 0) return null;
    const row = this.db.prepare('SELECT id, ip FROM ip_whitelist WHERE id = ?').get(entryId);
    if (!row) return null;
    this.db.prepare('DELETE FROM ip_whitelist WHERE id = ?').run(entryId);
    return { id: row.id, ip: row.ip };
  }

  listIpWhitelist(limit = 200) {
    const safeLimit = Math.max(1, Math.min(500, Math.floor(Number(limit) || 200)));
    const rows = this.db.prepare(
      'SELECT id, ip, note, created_at FROM ip_whitelist ORDER BY id DESC LIMIT ?'
    ).all(safeLimit);
    return rows.map((row) => ({
      id: row.id,
      ip: row.ip,
      note: row.note || '',
      createdAt: row.created_at
    }));
  }

  createBackupSnapshot(destPath) {
    if (this.dbPath === ':memory:') {
      throw Object.assign(new Error('Backup im In-Memory-Modus nicht verfügbar.'), { status: 400 });
    }
    const safePath = String(destPath || '').replace(/'/g, "''");
    this.db.exec(`VACUUM INTO '${safePath}';`);
  }

  listGamesForAdmin({ search = '', mode = 'all', limit = 100 } = {}) {
    const safeLimit = Math.max(1, Math.min(250, Math.floor(Number(limit) || 100)));
    const q = String(search || '').trim().toLowerCase();
    const safeMode = String(mode || 'all').trim().toLowerCase();
    const clauses = [];
    const params = [];
    if (safeMode === 'online' || safeMode === 'bot') {
      clauses.push('mode = ?');
      params.push(safeMode);
    }
    if (q) {
      clauses.push('(LOWER(id) LIKE ? OR LOWER(white_name) LIKE ? OR LOWER(black_name) LIKE ? OR LOWER(opening) LIKE ?)');
      const like = `%${q}%`;
      params.push(like, like, like, like);
    }
    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = this.db.prepare(
      `SELECT * FROM games ${where} ORDER BY created_at DESC, rowid DESC LIMIT ?`
    ).all(...params, safeLimit);
    return rows.map(toPublicGame);
  }

  deleteGameById(gameId) {
    const id = String(gameId || '').trim();
    if (!id) return null;
    const row = this.db.prepare('SELECT id, white_name, black_name FROM games WHERE id = ?').get(id);
    if (!row) return null;
    this.db.prepare('DELETE FROM games WHERE id = ?').run(id);
    return { id: row.id, whiteName: row.white_name, blackName: row.black_name };
  }

  refundEloForCheater(userId, { days = 30 } = {}) {
    const id = Number(userId);
    if (!Number.isInteger(id) || id <= 0) {
      return { gamesRefunded: 0, playersRefunded: 0, totalPointsRefunded: 0 };
    }
    const parsedDays = Number.parseInt(String(days), 10);
    const safeDays = Number.isInteger(parsedDays) ? Math.min(365, Math.max(1, parsedDays)) : 30;
    let gamesRefunded = 0;
    let totalPointsRefunded = 0;
    const refundedOpponents = new Set();

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      const games = this.db.prepare(`
        SELECT id, category, white_user_id, black_user_id, white_elo_delta, black_elo_delta
        FROM games
        WHERE mode = 'online'
          AND elo_refunded = 0
          AND datetime(created_at) >= datetime('now', ?)
          AND (
            (white_user_id = ? AND black_user_id IS NOT NULL AND black_elo_delta < 0)
            OR (black_user_id = ? AND white_user_id IS NOT NULL AND white_elo_delta < 0)
          )
      `).all(`-${safeDays} days`, id, id);

      const insHist = this.db.prepare('INSERT INTO rating_history (user_id, category, elo) VALUES (?, ?, ?)');
      for (const g of games) {
        const oppId = g.white_user_id === id ? g.black_user_id : g.white_user_id;
        const oppDelta = g.white_user_id === id ? g.black_elo_delta : g.white_elo_delta;
        const refundPts = Math.abs(Number(oppDelta || 0));
        if (!oppId || oppId === id || refundPts <= 0) continue;

        const eloCol = this.eloFieldForCategory(g.category);
        const oppRow = this.db.prepare(`SELECT id, ${eloCol} AS elo FROM users WHERE id = ?`).get(oppId);
        if (oppRow) {
          const nextElo = Math.min(3500, Number(oppRow.elo || 1200) + refundPts);
          this.db.prepare(`UPDATE users SET ${eloCol} = ? WHERE id = ?`).run(nextElo, oppId);
          insHist.run(oppId, g.category, nextElo);
          refundedOpponents.add(oppId);
          totalPointsRefunded += refundPts;
        }
        this.db.prepare('UPDATE games SET elo_refunded = 1 WHERE id = ?').run(g.id);
        gamesRefunded += 1;
      }
      this.db.exec('COMMIT;');
    } catch (err) {
      try { this.db.exec('ROLLBACK;'); } catch {}
      throw err;
    }

    return {
      gamesRefunded,
      playersRefunded: refundedOpponents.size,
      totalPointsRefunded
    };
  }

  getArenaPlayers() {
    return this.db.prepare(`
      SELECT user_id AS userId, name, points, wins, draws, losses, streak, updated_at AS updatedAt
      FROM arena_players
      ORDER BY points DESC, wins DESC, streak DESC, name ASC
    `).all();
  }

  upsertArenaPlayer(entry) {
    const userId = Number(entry?.userId);
    if (!Number.isInteger(userId) || userId <= 0) return;
    this.db.prepare(`
      INSERT INTO arena_players (user_id, name, points, wins, draws, losses, streak, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        name = excluded.name,
        points = excluded.points,
        wins = excluded.wins,
        draws = excluded.draws,
        losses = excluded.losses,
        streak = excluded.streak,
        updated_at = excluded.updated_at
    `).run(
      userId,
      String(entry.name || 'Spieler').slice(0, 32),
      Math.max(0, Math.floor(Number(entry.points) || 0)),
      Math.max(0, Math.floor(Number(entry.wins) || 0)),
      Math.max(0, Math.floor(Number(entry.draws) || 0)),
      Math.max(0, Math.floor(Number(entry.losses) || 0)),
      Math.max(0, Math.floor(Number(entry.streak) || 0)),
      Date.now()
    );
  }

  deleteArenaPlayer(userId) {
    const id = Number(userId);
    if (!Number.isInteger(id) || id <= 0) return;
    this.db.prepare('DELETE FROM arena_players WHERE user_id = ?').run(id);
  }

  clearArenaPlayers() {
    this.db.prepare('DELETE FROM arena_players').run();
  }

  recordArenaWinner(entry) {
    this.db.prepare(`
      INSERT INTO arena_winners (winner_name, points, wins, draws, losses, finished_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      String(entry?.name || 'Spieler').slice(0, 32),
      Math.max(0, Math.floor(Number(entry?.points) || 0)),
      Math.max(0, Math.floor(Number(entry?.wins) || 0)),
      Math.max(0, Math.floor(Number(entry?.draws) || 0)),
      Math.max(0, Math.floor(Number(entry?.losses) || 0)),
      Date.now()
    );
  }

  listArenaWinners(limit = 10) {
    const n = Math.max(1, Math.min(50, Math.floor(Number(limit) || 10)));
    return this.db.prepare(`
      SELECT id, winner_name AS name, points, wins, draws, losses, finished_at AS finishedAt
      FROM arena_winners
      ORDER BY id DESC
      LIMIT ?
    `).all(n);
  }

  close() {
    this.db.close();
  }
}
