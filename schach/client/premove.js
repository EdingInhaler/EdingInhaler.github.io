const FILES = 'abcdefgh';

const toCoords = (sq) => {
  if (typeof sq !== 'string' || sq.length < 2) return null;
  const f = FILES.indexOf(sq[0]);
  const r = Number(sq[1]) - 1;
  if (f < 0 || f > 7 || !Number.isInteger(r) || r < 0 || r > 7) return null;
  return { f, r };
};

const toSq = (f, r) => {
  if (f < 0 || f > 7 || r < 0 || r > 7) return null;
  return `${FILES[f]}${r + 1}`;
};

export const boardFromChess = (chess) => {
  const map = new Map();
  if (!chess || typeof chess.board !== 'function') return map;
  const grid = chess.board();
  for (let row = 0; row < 8; row += 1) {
    for (let col = 0; col < 8; col += 1) {
      const piece = grid[row]?.[col];
      if (!piece) continue;
      const sq = `${FILES[col]}${8 - row}`;
      map.set(sq, { color: piece.color, type: piece.type });
    }
  }
  return map;
};

const addRay = (targets, f, r, df, dr) => {
  let cf = f + df;
  let cr = r + dr;
  while (cf >= 0 && cf <= 7 && cr >= 0 && cr <= 7) {
    targets.add(toSq(cf, cr));
    cf += df;
    cr += dr;
  }
};

export const getPremoveTargets = (boardMap, fromSq, color) => {
  const piece = boardMap?.get(fromSq);
  if (!piece || piece.color !== color) return [];
  const start = toCoords(fromSq);
  if (!start) return [];

  const { f, r } = start;
  const targets = new Set();

  switch (piece.type) {
    case 'p': {
      const dir = color === 'w' ? 1 : -1;
      const startRank = color === 'w' ? 1 : 6;
      const one = toSq(f, r + dir);
      if (one) targets.add(one);
      if (r === startRank) {
        const two = toSq(f, r + 2 * dir);
        if (two) targets.add(two);
      }
      const capL = toSq(f - 1, r + dir);
      const capR = toSq(f + 1, r + dir);
      if (capL) targets.add(capL);
      if (capR) targets.add(capR);
      break;
    }
    case 'n': {
      const jumps = [
        [1, 2], [2, 1], [2, -1], [1, -2],
        [-1, -2], [-2, -1], [-2, 1], [-1, 2]
      ];
      for (const [df, dr] of jumps) {
        const sq = toSq(f + df, r + dr);
        if (sq) targets.add(sq);
      }
      break;
    }
    case 'b': {
      addRay(targets, f, r, 1, 1);
      addRay(targets, f, r, 1, -1);
      addRay(targets, f, r, -1, 1);
      addRay(targets, f, r, -1, -1);
      break;
    }
    case 'r': {
      addRay(targets, f, r, 1, 0);
      addRay(targets, f, r, -1, 0);
      addRay(targets, f, r, 0, 1);
      addRay(targets, f, r, 0, -1);
      break;
    }
    case 'q': {
      addRay(targets, f, r, 1, 1);
      addRay(targets, f, r, 1, -1);
      addRay(targets, f, r, -1, 1);
      addRay(targets, f, r, -1, -1);
      addRay(targets, f, r, 1, 0);
      addRay(targets, f, r, -1, 0);
      addRay(targets, f, r, 0, 1);
      addRay(targets, f, r, 0, -1);
      break;
    }
    case 'k': {
      for (let df = -1; df <= 1; df += 1) {
        for (let dr = -1; dr <= 1; dr += 1) {
          if (df === 0 && dr === 0) continue;
          const sq = toSq(f + df, r + dr);
          if (sq) targets.add(sq);
        }
      }
      // Chess.com-style castling premoves (including king-onto-own-rook)
      if (color === 'w' && fromSq === 'e1') {
        targets.add('g1');
        targets.add('c1');
        if (boardMap.get('h1')?.color === 'w' && boardMap.get('h1')?.type === 'r') targets.add('h1');
        if (boardMap.get('a1')?.color === 'w' && boardMap.get('a1')?.type === 'r') targets.add('a1');
      } else if (color === 'b' && fromSq === 'e8') {
        targets.add('g8');
        targets.add('c8');
        if (boardMap.get('h8')?.color === 'b' && boardMap.get('h8')?.type === 'r') targets.add('h8');
        if (boardMap.get('a8')?.color === 'b' && boardMap.get('a8')?.type === 'r') targets.add('a8');
      }
      break;
    }
    default:
      break;
  }

  targets.delete(fromSq);
  return [...targets];
};

export const normalizePremoveMove = (boardMap, move, color) => {
  const from = move?.from;
  let to = move?.to;
  const piece = boardMap?.get(from);
  if (piece?.type === 'k' && piece.color === color) {
    if (color === 'w' && from === 'e1') {
      if (to === 'h1' && boardMap.get('h1')?.color === 'w' && boardMap.get('h1')?.type === 'r') to = 'g1';
      if (to === 'a1' && boardMap.get('a1')?.color === 'w' && boardMap.get('a1')?.type === 'r') to = 'c1';
    } else if (color === 'b' && from === 'e8') {
      if (to === 'h8' && boardMap.get('h8')?.color === 'b' && boardMap.get('h8')?.type === 'r') to = 'g8';
      if (to === 'a8' && boardMap.get('a8')?.color === 'b' && boardMap.get('a8')?.type === 'r') to = 'c8';
    }
  }
  const promotion = move?.promotion || 'q';
  return { from, to, promotion };
};

export const isPseudoLegalPremove = (boardMap, fromSq, toSq, color) => {
  const piece = boardMap?.get(fromSq);
  if (!piece || piece.color !== color) return false;
  return getPremoveTargets(boardMap, fromSq, color).includes(toSq);
};

export const applyPremoveToBoard = (boardMap, move, color) => {
  const next = new Map(boardMap);
  const piece = next.get(move.from);
  if (!piece) return next;

  next.delete(move.from);

  // Visual castling rook shift
  if (piece.type === 'k' && piece.color === color) {
    if (color === 'w' && move.from === 'e1' && move.to === 'g1' && next.get('h1')?.color === 'w' && next.get('h1')?.type === 'r') {
      next.delete('h1');
      next.set('f1', { color: 'w', type: 'r' });
    } else if (color === 'w' && move.from === 'e1' && move.to === 'c1' && next.get('a1')?.color === 'w' && next.get('a1')?.type === 'r') {
      next.delete('a1');
      next.set('d1', { color: 'w', type: 'r' });
    } else if (color === 'b' && move.from === 'e8' && move.to === 'g8' && next.get('h8')?.color === 'b' && next.get('h8')?.type === 'r') {
      next.delete('h8');
      next.set('f8', { color: 'b', type: 'r' });
    } else if (color === 'b' && move.from === 'e8' && move.to === 'c8' && next.get('a8')?.color === 'b' && next.get('a8')?.type === 'r') {
      next.delete('a8');
      next.set('d8', { color: 'b', type: 'r' });
    }
  }

  let placedType = piece.type;
  if (piece.type === 'p' && ((color === 'w' && move.to[1] === '8') || (color === 'b' && move.to[1] === '1'))) {
    placedType = move.promotion || 'q';
  }
  next.set(move.to, { color: piece.color, type: placedType });
  return next;
};

export class PremoveQueue {
  constructor({ maxLength = 10 } = {}) {
    this.maxLength = maxLength;
    this.queue = [];
  }

  get items() {
    return this.queue.map((m) => ({ ...m }));
  }

  get length() {
    return this.queue.length;
  }

  isEmpty() {
    return this.queue.length === 0;
  }

  clear() {
    this.queue = [];
  }

  projectBoard(chess, color) {
    let boardMap = boardFromChess(chess);
    for (const move of this.queue) {
      boardMap = applyPremoveToBoard(boardMap, move, color);
    }
    return boardMap;
  }

  enqueue(chess, color, rawMove) {
    if (this.queue.length >= this.maxLength) {
      return { ok: false, reason: 'max_length', queue: this.items };
    }
    const projected = this.projectBoard(chess, color);
    const normalized = normalizePremoveMove(projected, rawMove, color);
    if (!normalized.from || !normalized.to || normalized.from === normalized.to) {
      return { ok: false, reason: 'invalid', queue: this.items };
    }
    if (!isPseudoLegalPremove(projected, normalized.from, normalized.to, color)) {
      return { ok: false, reason: 'illegal_pattern', queue: this.items };
    }
    this.queue.push(normalized);
    return { ok: true, move: { ...normalized }, queue: this.items };
  }

  dequeueForExecution(chess) {
    if (this.queue.length === 0) return { status: 'empty' };
    const next = this.queue[0];
    let legal = false;
    try {
      const clone = new chess.constructor(chess.fen());
      const played = clone.move({
        from: next.from,
        to: next.to,
        promotion: next.promotion || 'q'
      });
      legal = Boolean(played);
    } catch {
      legal = false;
    }

    if (legal) {
      this.queue.shift();
      return { status: 'execute', move: { ...next }, remaining: this.queue.length };
    }

    this.queue = [];
    return { status: 'cleared', illegalMove: { ...next } };
  }

  highlightedSquares() {
    const squares = new Set();
    const counts = new Map();
    for (const move of this.queue) {
      squares.add(move.from);
      squares.add(move.to);
      counts.set(move.from, (counts.get(move.from) || 0) + 1);
      counts.set(move.to, (counts.get(move.to) || 0) + 1);
    }
    return { squares, counts, moves: this.items };
  }
}
