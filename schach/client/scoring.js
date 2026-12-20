import { localizeSan } from './i18n.js';
import { pieceNameDe, pieceNameEn } from './pieces.js';

export const PIECE_VALUES = Object.freeze({ p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 });

export const CLASSIFICATIONS = Object.freeze({
  brilliant: {
    key: 'brilliant',
    symbol: '!!',
    color: '#1baca6',
    bg: 'rgba(27, 172, 166, 0.2)',
    labelDe: 'Brillant',
    labelEn: 'Brilliant'
  },
  great: {
    key: 'great',
    symbol: '!',
    color: '#5c8bb0',
    bg: 'rgba(92, 139, 176, 0.2)',
    labelDe: 'Großartig',
    labelEn: 'Great'
  },
  best: {
    key: 'best',
    symbol: '★',
    color: '#96bc4b',
    bg: 'rgba(150, 188, 75, 0.2)',
    labelDe: 'Bester Zug',
    labelEn: 'Best'
  },
  excellent: {
    key: 'excellent',
    symbol: '✓',
    color: '#96bc4b',
    bg: 'rgba(150, 188, 75, 0.14)',
    labelDe: 'Exzellent',
    labelEn: 'Excellent'
  },
  good: {
    key: 'good',
    symbol: '✓',
    color: '#96af8b',
    bg: 'rgba(150, 175, 139, 0.15)',
    labelDe: 'Gut',
    labelEn: 'Good'
  },
  book: {
    key: 'book',
    symbol: 'B',
    color: '#a88865',
    bg: 'rgba(168, 136, 101, 0.2)',
    labelDe: 'Buchzug',
    labelEn: 'Book'
  },
  inaccuracy: {
    key: 'inaccuracy',
    symbol: '?!',
    color: '#f7c631',
    bg: 'rgba(247, 198, 49, 0.2)',
    labelDe: 'Ungenauigkeit',
    labelEn: 'Inaccuracy'
  },
  mistake: {
    key: 'mistake',
    symbol: '?',
    color: '#e6912c',
    bg: 'rgba(230, 145, 44, 0.2)',
    labelDe: 'Fehler',
    labelEn: 'Mistake'
  },
  miss: {
    key: 'miss',
    symbol: '✕',
    color: '#ee6c4d',
    bg: 'rgba(238, 108, 77, 0.2)',
    labelDe: 'Verpasster Gewinn',
    labelEn: 'Miss'
  },
  blunder: {
    key: 'blunder',
    symbol: '??',
    color: '#ca3431',
    bg: 'rgba(202, 52, 49, 0.22)',
    labelDe: 'Patzer',
    labelEn: 'Blunder'
  }
});

export const CLASSIFICATION_ORDER = [
  'brilliant',
  'great',
  'best',
  'excellent',
  'good',
  'book',
  'inaccuracy',
  'mistake',
  'miss',
  'blunder'
];

export const cpToWinProb = (score) => {
  if (!score) return 50;
  if (score.winner === 'draw') return 50;
  if (score.mate === 0) {
    const cpVal = Number(score.cp) || 0;
    if (cpVal > 0) return 100;
    if (cpVal < 0) return 0;
    return 50;
  }
  if (score.mate !== null && score.mate !== undefined) {
    return score.mate > 0 ? 100 : 0;
  }
  const cp = Number(score.cp) || 0;
  const prob = 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
  return Math.max(0, Math.min(100, prob));
};

export const scoreFromMoverPerspective = (whiteEval, color) => {
  if (!whiteEval) return { cp: 0, mate: null, winner: null };
  const sign = color === 'b' ? -1 : 1;
  return {
    cp: sign * (Number(whiteEval.cp) || 0),
    mate: whiteEval.mate === null || whiteEval.mate === undefined
      ? null
      : (whiteEval.mate === 0 ? 0 : sign * whiteEval.mate),
    winner: whiteEval.winner || null
  };
};

export const moveAccuracy = (wpBeforePct, wpAfterPct) => {
  const delta = Math.max(0, wpBeforePct - wpAfterPct);
  const raw = 103.1668 * Math.exp(-0.04354 * delta) - 3.1669;
  return Math.max(0, Math.min(100, raw));
};

export const classifyLoss = (lossCp) => {
  if (lossCp <= 10) return 'best';
  if (lossCp <= 30) return 'good';
  if (lossCp <= 70) return 'inaccuracy';
  if (lossCp <= 150) return 'mistake';
  return 'blunder';
};

export const accuracyFor = (moves, color) => {
  const ownMoves = moves.filter((move) => move.color === color);
  if (ownMoves.length === 0) return 100;
  const total = ownMoves.reduce((sum, move) => {
    if (typeof move.accuracy === 'number') return sum + move.accuracy;
    if (typeof move.winProbBefore === 'number' && typeof move.winProbAfter === 'number') {
      return sum + moveAccuracy(move.winProbBefore * 100, move.winProbAfter * 100);
    }
    return sum + 100 * Math.exp(-(move.lossCp || 0) / 400);
  }, 0);
  return Math.round((total / ownMoves.length) * 10) / 10;
};

export const estimateGameRating = (accuracyPct, opponentElo = 1500, resultScore = 0.5) => {
  const acc = Math.max(0, Math.min(100, Number(accuracyPct) || 50));
  const opp = Number.isFinite(Number(opponentElo)) ? Number(opponentElo) : 1500;
  const accuracyFactor = (acc - 62) * 26;
  const resultBonus = (resultScore - 0.5) * 180;
  const raw = opp * 0.55 + 1150 * 0.45 + accuracyFactor + resultBonus;
  const rounded = Math.round(raw / 50) * 50;
  return Math.max(100, Math.min(3000, rounded));
};

const SEE_VAL = Object.freeze({ p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 });
const DIAG_DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const ORTH_DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const KNIGHT_DIRS = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const KING_DIRS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];

const toGrid = (chessOrGrid) => {
  const raw = typeof chessOrGrid?.board === 'function' ? chessOrGrid.board() : chessOrGrid;
  return raw.map((row) => row.map((sq) => (sq ? { type: sq.type, color: sq.color } : null)));
};

const inBounds = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;

const sqCoords = (sq) => ({
  r: 8 - Number(sq[1]),
  c: sq.charCodeAt(0) - 97
});

const coordsToSq = (r, c) => `${String.fromCharCode(97 + c)}${8 - r}`;

const findLeastValuableAttacker = (grid, tr, tc, side) => {
  // 1. Pawns (white pawns attack upward toward smaller row index; black pawns downward)
  const pawnRow = side === 'w' ? tr + 1 : tr - 1;
  if (pawnRow >= 0 && pawnRow < 8) {
    for (const dc of [-1, 1]) {
      const pc = tc + dc;
      if (pc >= 0 && pc < 8) {
        const piece = grid[pawnRow][pc];
        if (piece && piece.color === side && piece.type === 'p') {
          return { r: pawnRow, c: pc, type: 'p', val: SEE_VAL.p };
        }
      }
    }
  }

  // 2. Knights
  for (const [dr, dc] of KNIGHT_DIRS) {
    const nr = tr + dr;
    const nc = tc + dc;
    if (inBounds(nr, nc)) {
      const piece = grid[nr][nc];
      if (piece && piece.color === side && piece.type === 'n') {
        return { r: nr, c: nc, type: 'n', val: SEE_VAL.n };
      }
    }
  }

  // 3. Bishops (diagonal sliders)
  const diagQueens = [];
  for (const [dr, dc] of DIAG_DIRS) {
    let nr = tr + dr;
    let nc = tc + dc;
    while (inBounds(nr, nc)) {
      const piece = grid[nr][nc];
      if (piece) {
        if (piece.color === side) {
          if (piece.type === 'b') return { r: nr, c: nc, type: 'b', val: SEE_VAL.b };
          if (piece.type === 'q') diagQueens.push({ r: nr, c: nc, type: 'q', val: SEE_VAL.q });
        }
        break;
      }
      nr += dr;
      nc += dc;
    }
  }

  // 4. Rooks (orthogonal sliders)
  const orthQueens = [];
  for (const [dr, dc] of ORTH_DIRS) {
    let nr = tr + dr;
    let nc = tc + dc;
    while (inBounds(nr, nc)) {
      const piece = grid[nr][nc];
      if (piece) {
        if (piece.color === side) {
          if (piece.type === 'r') return { r: nr, c: nc, type: 'r', val: SEE_VAL.r };
          if (piece.type === 'q') orthQueens.push({ r: nr, c: nc, type: 'q', val: SEE_VAL.q });
        }
        break;
      }
      nr += dr;
      nc += dc;
    }
  }

  // 5. Queens
  if (diagQueens.length > 0) return diagQueens[0];
  if (orthQueens.length > 0) return orthQueens[0];

  // 6. King
  for (const [dr, dc] of KING_DIRS) {
    const nr = tr + dr;
    const nc = tc + dc;
    if (inBounds(nr, nc)) {
      const piece = grid[nr][nc];
      if (piece && piece.color === side && piece.type === 'k') {
        return { r: nr, c: nc, type: 'k', val: SEE_VAL.k };
      }
    }
  }

  return null;
};

/**
 * True Static Exchange Evaluation (SEE) with X-ray/battery discovery.
 * Returns the maximum net material `sideToCapture` can win by capturing on `targetSquare`
 * (>= 0; 0 if target is empty, own piece, or no profitable exchange exists).
 */
export const staticExchangeEval = (chessOrGrid, targetSquare, sideOverride) => {
  if (!chessOrGrid || !targetSquare || targetSquare.length < 2) return 0;
  const grid = toGrid(chessOrGrid);
  const { r: tr, c: tc } = sqCoords(targetSquare);
  if (!inBounds(tr, tc)) return 0;
  const target = grid[tr][tc];
  if (!target) return 0;

  const sideToCapture = sideOverride || (typeof chessOrGrid?.turn === 'function' ? chessOrGrid.turn() : (target.color === 'w' ? 'b' : 'w'));
  if (target.color === sideToCapture) return 0;

  const gain = [];
  let side = sideToCapture;
  let currentVal = SEE_VAL[target.type] || 0;
  let d = 0;

  while (d < 32) {
    const attacker = findLeastValuableAttacker(grid, tr, tc, side);
    if (!attacker) break;
    const opp = side === 'w' ? 'b' : 'w';
    // A king cannot capture on a square still defended by the opponent
    if (attacker.type === 'k' && findLeastValuableAttacker(grid, tr, tc, opp)) break;

    gain.push(d === 0 ? currentVal : currentVal - gain[d - 1]);
    // Remove attacker from origin square to uncover X-ray batteries behind it
    grid[attacker.r][attacker.c] = null;
    currentVal = attacker.val;
    side = opp;
    d += 1;
  }

  for (let i = gain.length - 1; i > 0; i -= 1) {
    gain[i - 1] = -Math.max(-gain[i - 1], gain[i]);
  }
  return gain.length > 0 ? Math.max(0, gain[0]) : 0;
};

export const analyzeSacrifice = (chessBefore, moveVerbose, chessAfter) => {
  const none = { isSacrifice: false, netLoss: 0, piece: null, square: null };
  if (!chessBefore || !moveVerbose || !chessAfter) return none;
  if (moveVerbose.promotion) return none;

  const mover = moveVerbose.color;
  const opp = mover === 'w' ? 'b' : 'w';
  if (chessAfter.turn() !== opp) return none;

  const movedVal = PIECE_VALUES[moveVerbose.piece] || 0;
  const capturedVal = moveVerbose.captured ? (PIECE_VALUES[moveVerbose.captured] || 0) : 0;
  const legalCaptureSquares = new Set(
    chessAfter.moves({ verbose: true })
      .filter((m) => m.captured)
      .map((m) => m.to)
  );

  // 1. Moved piece (value >= 3) is offered where opponent can win >= 2 net material via SEE
  if (movedVal >= 3 && legalCaptureSquares.has(moveVerbose.to)) {
    const oppGain = staticExchangeEval(chessAfter, moveVerbose.to, opp);
    const netLoss = oppGain - capturedVal;
    if (netLoss >= 2) {
      return { isSacrifice: true, netLoss, piece: moveVerbose.piece, square: moveVerbose.to };
    }
  }

  // 2. Another own piece (value >= 3) that was safe before is left hanging for >= 2 net material
  const boardAfter = chessAfter.board();
  let bestSac = none;
  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      const sqObj = boardAfter[r][c];
      if (!sqObj || sqObj.color !== mover) continue;
      if ((PIECE_VALUES[sqObj.type] || 0) < 3) continue;
      const sqName = coordsToSq(r, c);
      if (sqName === moveVerbose.to) continue;
      if (!legalCaptureSquares.has(sqName)) continue;

      const oppGainAfter = staticExchangeEval(chessAfter, sqName, opp);
      const oppGainBefore = staticExchangeEval(chessBefore, sqName, opp);
      const netLoss = oppGainAfter - capturedVal;
      if (oppGainBefore < 2 && netLoss >= 2 && netLoss > bestSac.netLoss) {
        bestSac = { isSacrifice: true, netLoss, piece: sqObj.type, square: sqName };
      }
    }
  }

  return bestSac;
};

export const detectPieceSacrifice = (chessBefore, moveVerbose, chessAfter) => (
  analyzeSacrifice(chessBefore, moveVerbose, chessAfter).isSacrifice
);

export const findHangingPiece = (chessBefore, chessAfter, mover) => {
  if (!chessBefore || !chessAfter || !mover) return null;
  const opp = mover === 'w' ? 'b' : 'w';
  if (chessAfter.turn() !== opp) return null;

  const legalCaptureSquares = new Set(
    chessAfter.moves({ verbose: true })
      .filter((m) => m.captured)
      .map((m) => m.to)
  );
  const boardAfter = chessAfter.board();
  let worst = null;

  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      const sqObj = boardAfter[r][c];
      if (!sqObj || sqObj.color !== mover) continue;
      const val = PIECE_VALUES[sqObj.type] || 0;
      if (val < 3) continue;
      const sqName = coordsToSq(r, c);
      if (!legalCaptureSquares.has(sqName)) continue;

      const lossAfter = staticExchangeEval(chessAfter, sqName, opp);
      const lossBefore = staticExchangeEval(chessBefore, sqName, opp);
      if (lossAfter >= 2 && lossBefore < 2) {
        if (!worst || lossAfter > worst.loss || (lossAfter === worst.loss && val > (PIECE_VALUES[worst.piece] || 0))) {
          worst = { piece: sqObj.type, square: sqName, loss: lossAfter };
        }
      }
    }
  }
  return worst;
};

export const classifyMove = ({
  uci,
  bestMove,
  winProbBefore,
  winProbAfter,
  winProbLoss,
  pvGap = 0,
  isBook = false,
  isSacrifice = false,
  legalMovesCount = 2,
  prevClassification = null,
  hadForcedMate = false,
  isMateDelivered = false,
  isMateAllowed = false
}) => {
  const loss = Math.max(0, Number.isFinite(winProbLoss) ? winProbLoss : Math.max(0, winProbBefore - winProbAfter));
  const isTopMove = Boolean(bestMove && uci === bestMove);

  if (isBook && loss <= 0.08) {
    return 'book';
  }

  // Simple direct checkmate in 1 is always 'best', never 'brilliant'
  if (isMateDelivered) {
    return 'best';
  }

  // All 5 strict Chess.com Brilliant (!!) conditions must hold simultaneously:
  // 1. Real material sacrifice (SEE netLoss >= 2)
  // 2. Top or near-top move (winProbLoss <= 0.015)
  // 3. Not already completely winning before (< 0.82) and still playable after (>= 0.45)
  // 4. Meaningful tactical advantage over 2nd best move (pvGap >= 0.06)
  // 5. Not a book move, forced single legal move, or immediate checkmate
  if (
    isSacrifice &&
    loss <= 0.015 &&
    winProbBefore < 0.82 &&
    winProbAfter >= 0.45 &&
    pvGap >= 0.06 &&
    !isBook &&
    legalMovesCount > 1
  ) {
    return 'brilliant';
  }

  // Great (!): only saving/winning move with big MultiPV gap, not already crushed/crushing
  if (
    !isBook &&
    legalMovesCount > 1 &&
    (isTopMove || loss <= 0.015) &&
    pvGap >= 0.14 &&
    winProbBefore < 0.86 &&
    winProbAfter >= 0.45
  ) {
    return 'great';
  }

  const oppJustErrored = prevClassification === 'mistake' || prevClassification === 'blunder';
  if (
    oppJustErrored &&
    (winProbBefore >= 0.65 || hadForcedMate) &&
    loss > 0.10 &&
    winProbAfter >= 0.38 &&
    !isMateAllowed
  ) {
    return 'miss';
  }

  if (loss > 0.20 || isMateAllowed || (hadForcedMate && !isMateDelivered && winProbAfter < 0.75)) {
    return 'blunder';
  }

  if (loss > 0.10) {
    return 'mistake';
  }

  if (loss > 0.05) {
    return 'inaccuracy';
  }

  if (isTopMove || loss <= 0.01) {
    return 'best';
  }

  if (loss <= 0.025) {
    return 'excellent';
  }

  return 'good';
};

export const countClassifications = (moves) => {
  const empty = () => Object.fromEntries(CLASSIFICATION_ORDER.map((k) => [k, 0]));
  const counts = { w: empty(), b: empty() };
  for (const m of moves) {
    if (counts[m.color] && m.classification in counts[m.color]) {
      counts[m.color][m.classification] += 1;
    }
  }
  return counts;
};

export const computePhaseRatings = (moves) => {
  const totalPlies = moves.length;
  const openingEnd = Math.min(20, Math.max(8, Math.floor(totalPlies * 0.25)));
  const endgameStart = Math.max(openingEnd + 2, Math.floor(totalPlies * 0.72));

  const bucket = (phaseMoves, color) => {
    const filtered = phaseMoves.filter((m) => m.color === color);
    if (filtered.length === 0) return null;
    const avgAcc = accuracyFor(filtered, color);
    let label = 'solid';
    if (avgAcc >= 90) label = 'excellent';
    else if (avgAcc >= 78) label = 'good';
    else if (avgAcc >= 62) label = 'inaccuracy';
    else label = 'weak';
    return { accuracy: avgAcc, moves: filtered.length, label };
  };

  const opening = moves.filter((m) => m.ply <= openingEnd);
  const middlegame = moves.filter((m) => m.ply > openingEnd && m.ply <= endgameStart);
  const endgame = moves.filter((m) => m.ply > endgameStart);

  return {
    opening: { w: bucket(opening, 'w'), b: bucket(opening, 'b') },
    middlegame: { w: bucket(middlegame, 'w'), b: bucket(middlegame, 'b') },
    endgame: { w: bucket(endgame, 'w'), b: bucket(endgame, 'b') }
  };
};

export const formatEvalScore = (evalObj) => {
  if (!evalObj) return '0.0';
  if (evalObj.winner === 'draw') return '½-½';
  if (evalObj.mate === 0 || evalObj.winner === 'w' || evalObj.winner === 'b') {
    const whiteWon = evalObj.winner === 'w' || (evalObj.winner !== 'b' && (Number(evalObj.cp) || 0) >= 0);
    return whiteWon ? '1-0' : '0-1';
  }
  if (evalObj.mate !== null && evalObj.mate !== undefined) {
    return evalObj.mate > 0 ? `M${Math.abs(evalObj.mate)}` : `-M${Math.abs(evalObj.mate)}`;
  }
  const pawns = (Number(evalObj.cp) || 0) / 100;
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(1)}`;
};

/**
 * Pure helper mapping a White-perspective evaluation `{ cp, mate, winner? }`
 * to Eval-Bar fill percentage (0..100% white) and display label.
 */
export const evalToBarMetrics = (evalObj) => {
  if (!evalObj) {
    return { whiteShare: 50, label: '0.0', isBlackWinning: false, isCheckmate: false, isDraw: false };
  }
  if (evalObj.winner === 'draw') {
    return { whiteShare: 50, label: '½-½', isBlackWinning: false, isCheckmate: false, isDraw: true };
  }
  if (evalObj.mate === 0 || evalObj.winner === 'w' || evalObj.winner === 'b') {
    const whiteWon = evalObj.winner === 'w' || (evalObj.winner !== 'b' && (Number(evalObj.cp) || 0) >= 0);
    return whiteWon
      ? { whiteShare: 100, label: '1-0', isBlackWinning: false, isCheckmate: true, isDraw: false }
      : { whiteShare: 0, label: '0-1', isBlackWinning: true, isCheckmate: true, isDraw: false };
  }
  if (evalObj.mate !== null && evalObj.mate !== undefined) {
    return evalObj.mate > 0
      ? { whiteShare: 98, label: `M${Math.abs(evalObj.mate)}`, isBlackWinning: false, isCheckmate: false, isDraw: false }
      : { whiteShare: 2, label: `-M${Math.abs(evalObj.mate)}`, isBlackWinning: true, isCheckmate: false, isDraw: false };
  }
  const cp = Number(evalObj.cp) || 0;
  const whiteShare = Math.max(4, Math.min(96, 50 + 46 * Math.tanh(cp / 420)));
  return {
    whiteShare,
    label: formatEvalScore(evalObj),
    isBlackWinning: whiteShare < 48,
    isCheckmate: false,
    isDraw: false
  };
};

const pieceWithArticleDe = (type) => ({
  p: 'Dein Bauer',
  n: 'Dein Springer',
  b: 'Dein Läufer',
  r: 'Dein Turm',
  q: 'Deine Dame',
  k: 'Dein König'
})[type] || 'Deine Figur';

export const generateCoachComment = (moveInfo, lang = 'de') => {
  const meta = CLASSIFICATIONS[moveInfo.classification] || CLASSIFICATIONS.good;
  const sanDisp = localizeSan(moveInfo.san, lang);
  const bestDisp = moveInfo.bestSan ? localizeSan(moveInfo.bestSan, lang) : '';
  const evalAfterText = formatEvalScore(moveInfo.evalAfter);
  const evalBeforeText = moveInfo.evalBefore ? formatEvalScore(moveInfo.evalBefore) : '';
  const showDelta = Boolean(
    moveInfo.evalBefore &&
    moveInfo.evalAfter &&
    !moveInfo.isBook &&
    !moveInfo.isMateDelivered &&
    evalBeforeText !== evalAfterText
  );
  const evalTag = showDelta ? `${evalBeforeText} → ${evalAfterText}` : evalAfterText;
  const pName = lang === 'en' ? pieceNameEn(moveInfo.piece) : pieceNameDe(moveInfo.piece);
  const openingName = moveInfo.openingName || '';
  const sac = moveInfo.sacrificeInfo?.isSacrifice ? moveInfo.sacrificeInfo : null;
  const hanging = moveInfo.hangingPiece || null;
  const missedMateIn = moveInfo.missedMateIn || null;
  const allowedMateIn = moveInfo.allowedMateIn || null;

  if (lang === 'en') {
    const titles = {
      brilliant: `${sanDisp}!! is a brilliant move!`,
      great: `${sanDisp}! is a great move!`,
      best: `${sanDisp} is the best move`,
      excellent: `${sanDisp} is an excellent move`,
      good: `${sanDisp} is a good move`,
      book: `${sanDisp} is a book move`,
      inaccuracy: `${sanDisp}?! is an inaccuracy`,
      mistake: `${sanDisp}? is a mistake`,
      miss: `${sanDisp} is a missed win`,
      blunder: `${sanDisp}?? is a blunder`
    };

    let body = '';
    switch (moveInfo.classification) {
      case 'brilliant': {
        const sacPiece = sac?.piece ? pieceNameEn(sac.piece) : pName;
        body = sac?.square
          ? `Real ${sacPiece} sacrifice on ${sac.square}! You give up material for a decisive advantage (${evalTag}).`
          : `Bold tactical sacrifice with the ${pName}! (${evalTag}).`;
        break;
      }
      case 'great':
        body = `The only strong move! This saves or secures a clear edge over every alternative (${evalTag}).`;
        break;
      case 'best':
        body = moveInfo.isMateDelivered
          ? 'Checkmate! A clean finish to the game.'
          : `You found the engine’s top choice (${evalTag}).`;
        break;
      case 'excellent':
        body = `Almost optimal and very strong (${evalTag}).`;
        break;
      case 'good':
        body = `A solid choice that keeps things manageable (${evalTag}).`;
        break;
      case 'book':
        body = openingName
          ? `Known theory: ${openingName}.`
          : 'A standard opening theory move.';
        break;
      case 'inaccuracy':
        body = bestDisp
          ? `Slightly less accurate (${evalTag}). ${bestDisp} was stronger.`
          : `Slightly less accurate (${evalTag}).`;
        break;
      case 'mistake':
        if (hanging) {
          body = `Your ${pieceNameEn(hanging.piece)} on ${hanging.square} is hanging (${evalTag}).${bestDisp ? ` ${bestDisp} was better.` : ''}`;
        } else {
          body = bestDisp
            ? `This gives away advantage (${evalTag}). ${bestDisp} was much better.`
            : `This gives away advantage (${evalTag}).`;
        }
        break;
      case 'miss':
        if (missedMateIn && bestDisp) {
          body = `Missed mate in ${missedMateIn}! ${bestDisp} led to checkmate (${evalTag}).`;
        } else {
          body = bestDisp
            ? `Your opponent just slipped, and you missed the winning shot! ${bestDisp} wins decisively (${evalTag}).`
            : `Your opponent just slipped, and a strong tactical opportunity was missed (${evalTag}).`;
        }
        break;
      case 'blunder':
        if (moveInfo.isMateAllowed && allowedMateIn) {
          body = `Allows forced mate in ${allowedMateIn}!${bestDisp ? ` ${bestDisp} defended the king.` : ''}`;
        } else if (moveInfo.isMateAllowed) {
          body = `Watch out — this allows forced checkmate!${bestDisp ? ` ${bestDisp} defended the king.` : ''}`;
        } else if (missedMateIn && bestDisp) {
          body = `Missed mate in ${missedMateIn}! ${bestDisp} forced checkmate (${evalTag}).`;
        } else if (hanging) {
          body = `Hangs your ${pieceNameEn(hanging.piece)} on ${hanging.square} (${evalTag}).${bestDisp ? ` ${bestDisp} kept you safe.` : ''}`;
        } else {
          body = bestDisp
            ? `Big evaluation swing (${evalTag}). ${bestDisp} kept you safe.`
            : `Big evaluation swing (${evalTag}).`;
        }
        break;
      default:
        body = `Evaluation: ${evalTag}.`;
    }
    return {
      title: titles[moveInfo.classification] || `${sanDisp} (${meta.labelEn})`,
      body: body.trim(),
      badge: meta.symbol,
      color: meta.color,
      evalDelta: evalTag
    };
  }

  const titlesDe = {
    brilliant: `${sanDisp}!! ist ein brillanter Zug!`,
    great: `${sanDisp}! ist ein großartiger Zug!`,
    best: `${sanDisp} ist der beste Zug`,
    excellent: `${sanDisp} ist exzellent`,
    good: `${sanDisp} ist ein guter Zug`,
    book: `${sanDisp} ist ein Buchzug`,
    inaccuracy: `${sanDisp}?! ist eine Ungenauigkeit`,
    mistake: `${sanDisp}? ist ein Fehler`,
    miss: `${sanDisp} ist ein verpasster Gewinn`,
    blunder: `${sanDisp}?? ist ein Patzer`
  };

  let bodyDe = '';
  switch (moveInfo.classification) {
    case 'brilliant': {
      const sacPiece = sac?.piece ? pieceNameDe(sac.piece) : pName;
      bodyDe = sac?.square
        ? `Starkes ${sacPiece}-Opfer auf ${sac.square}! Du gibst Material ab und sicherst dir einen klaren Vorteil (${evalTag}).`
        : `Echtes taktisches Opfer mit ${pName}! Du verbesserst die Stellung entscheidend (${evalTag}).`;
      break;
    }
    case 'great':
      bodyDe = `Einziger starker Zug! Diese Ressource rettet oder sichert die Stellung deutlich besser als alle Alternativen (${evalTag}).`;
      break;
    case 'best':
      bodyDe = moveInfo.isMateDelivered
        ? 'Schachmatt! Sauber zu Ende gespielt.'
        : `Du hast den Top-Zug der Engine gefunden (${evalTag}).`;
      break;
    case 'excellent':
      bodyDe = `Fast optimal – eine sehr starke Fortsetzung (${evalTag}).`;
      break;
    case 'good':
      bodyDe = `Solide gespielt, die Stellung bleibt gut spielbar (${evalTag}).`;
      break;
    case 'book':
      bodyDe = openingName
        ? `Bekannte Eröffnungstheorie: ${openingName}.`
        : 'Ein etablierter Zug aus dem Eröffnungsbuch.';
      break;
    case 'inaccuracy':
      bodyDe = bestDisp
        ? `Etwas ungenau (${evalTag}). ${bestDisp} war stärker.`
        : `Etwas ungenau (${evalTag}).`;
      break;
    case 'mistake':
      if (hanging) {
        bodyDe = `${pieceWithArticleDe(hanging.piece)} auf ${hanging.square} hängt (${evalTag}).${bestDisp ? ` Besser war ${bestDisp}.` : ''}`;
      } else {
        bodyDe = bestDisp
          ? `Das kostet spürbar Vorteil (${evalTag}). Mit ${bestDisp} wärst du deutlich besser gestanden.`
          : `Das kostet spürbar Vorteil (${evalTag}).`;
      }
      break;
    case 'miss':
      if (missedMateIn && bestDisp) {
        bodyDe = `Matt in ${missedMateIn} übersehen! ${bestDisp} hätte zum Matt geführt (${evalTag}).`;
      } else {
        bodyDe = bestDisp
          ? `Dein Gegner hat gerade gepatzt – ${bestDisp} hätte die Partie entschieden (${evalTag}).`
          : `Dein Gegner hat gerade einen Fehler gemacht – eine klare Gewinnchance wurde verpasst (${evalTag}).`;
      }
      break;
    case 'blunder':
      if (moveInfo.isMateAllowed && allowedMateIn) {
        bodyDe = `Achtung – lässt Matt in ${allowedMateIn} zu!${bestDisp ? ` ${bestDisp} hätte verteidigt.` : ''}`;
      } else if (moveInfo.isMateAllowed) {
        bodyDe = `Achtung – dieser Zug lässt ein erzwungenes Matt zu!${bestDisp ? ` ${bestDisp} hätte dich gerettet.` : ''}`;
      } else if (missedMateIn && bestDisp) {
        bodyDe = `Matt in ${missedMateIn} übersehen! ${bestDisp} hätte zum Matt geführt (${evalTag}).`;
      } else if (hanging) {
        bodyDe = `${pieceWithArticleDe(hanging.piece)} auf ${hanging.square} hängt (${evalTag}).${bestDisp ? ` ${bestDisp} hätte die Stellung gehalten.` : ''}`;
      } else {
        bodyDe = bestDisp
          ? `Grober Fehler mit starkem Bewertungssturz (${evalTag}). ${bestDisp} hätte die Stellung gehalten.`
          : `Grober Fehler mit starkem Bewertungssturz (${evalTag}).`;
      }
      break;
    default:
      bodyDe = `Bewertung: ${evalTag}.`;
  }

  return {
    title: titlesDe[moveInfo.classification] || `${sanDisp} (${meta.labelDe})`,
    body: bodyDe.trim(),
    badge: meta.symbol,
    color: meta.color,
    evalDelta: evalTag
  };
};
