// Client-side Puzzle Rush ("Aufgaben-Rausch") session engine & daily puzzle helper.

export const RUSH_MODES = Object.freeze({
  '3min': { id: '3min', durationMs: 180_000, maxStrikes: 3 },
  survival: { id: 'survival', durationMs: null, maxStrikes: 3 }
});

/**
 * Deterministic Daily Puzzle picker seeded by YYYY-MM-DD (UTC).
 * Every player sees the exact same puzzle on a given day.
 */
export const getDailyDateKey = (date = new Date()) => {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const hashDateKey = (key) => {
  let h = 2166136261;
  for (let i = 0; i < key.length; i += 1) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
};

export const getDailyPuzzle = (puzzles, date = new Date()) => {
  if (!Array.isArray(puzzles) || puzzles.length === 0) return null;
  const key = getDailyDateKey(date);
  const idx = hashDateKey(key) % puzzles.length;
  return { puzzle: puzzles[idx], dateKey: key, index: idx };
};

/**
 * Sort puzzles by ascending rating with subtle seeded tie-breaking per run.
 */
const buildEscalatingQueue = (puzzles, rng = Math.random) => {
  const items = puzzles.map((puzzle) => ({
    puzzle,
    sortKey: (Number(puzzle.rating) || 1000) + (rng() - 0.5) * 90
  }));
  items.sort((a, b) => a.sortKey - b.sortKey);
  return items.map((x) => x.puzzle);
};

export class PuzzleRushSession {
  constructor(puzzles, { mode = '3min', now = () => Date.now(), rng = Math.random } = {}) {
    const cfg = RUSH_MODES[mode] ? RUSH_MODES[mode] : RUSH_MODES['3min'];
    this.mode = cfg.id;
    this.durationMs = cfg.durationMs;
    this.maxStrikes = cfg.maxStrikes;
    this.now = now;
    this.rng = rng;
    this.queue = buildEscalatingQueue(Array.isArray(puzzles) ? puzzles : [], rng);
    this.cursor = 0;
    this.score = 0;
    this.strikes = 0;
    this.startedAt = this.now();
    this.endedAt = null;
    this.status = this.queue.length > 0 ? 'active' : 'finished';
    this.history = []; // [{ puzzleId, rating, solved }]
  }

  remainingMs() {
    if (this.durationMs === null) return null;
    if (this.status === 'finished' && this.endedAt !== null) {
      return Math.max(0, this.durationMs - (this.endedAt - this.startedAt));
    }
    const rem = this.durationMs - (this.now() - this.startedAt);
    if (rem <= 0) {
      this.finish('timeout');
      return 0;
    }
    return rem;
  }

  currentPuzzle() {
    if (this.status !== 'active') return null;
    if (this.cursor >= this.queue.length) {
      // Refill with shuffled higher-difficulty loop if player solves all puzzles
      this.queue = buildEscalatingQueue(this.queue, this.rng);
      this.cursor = 0;
    }
    return this.queue[this.cursor] || null;
  }

  recordSolve() {
    if (this.status !== 'active') return this.snapshot();
    if (this.remainingMs() === 0) return this.snapshot();
    const puzzle = this.currentPuzzle();
    this.score += 1;
    if (puzzle) {
      this.history.push({ puzzleId: puzzle.id, rating: puzzle.rating, solved: true });
    }
    this.cursor += 1;
    return this.snapshot();
  }

  recordStrike() {
    if (this.status !== 'active') return this.snapshot();
    if (this.remainingMs() === 0) return this.snapshot();
    const puzzle = this.currentPuzzle();
    this.strikes += 1;
    if (puzzle) {
      this.history.push({ puzzleId: puzzle.id, rating: puzzle.rating, solved: false });
    }
    if (this.strikes >= this.maxStrikes) {
      this.finish('strikes');
    } else {
      this.cursor += 1;
    }
    return this.snapshot();
  }

  finish(reason = 'manual') {
    if (this.status === 'finished') return this.snapshot();
    this.status = 'finished';
    this.endReason = reason;
    this.endedAt = this.now();
    return this.snapshot();
  }

  snapshot() {
    const rem = this.remainingMs();
    return {
      mode: this.mode,
      status: this.status,
      endReason: this.endReason || null,
      score: this.score,
      strikes: this.strikes,
      maxStrikes: this.maxStrikes,
      remainingMs: rem,
      currentPuzzle: this.status === 'active' ? this.currentPuzzle() : null,
      history: this.history.slice()
    };
  }
}
