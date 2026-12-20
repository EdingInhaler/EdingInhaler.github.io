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
    symbol: '📖',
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
  if (score.mate !== null && score.mate !== undefined) {
    if (score.mate > 0) return 100;
    if (score.mate < 0) return 0;
    return 50;
  }
  const cp = Number(score.cp) || 0;
  const prob = 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
  return Math.max(0, Math.min(100, prob));
};

export const scoreFromMoverPerspective = (whiteEval, color) => {
  if (!whiteEval) return { cp: 0, mate: null };
  const sign = color === 'b' ? -1 : 1;
  return {
    cp: sign * (Number(whiteEval.cp) || 0),
    mate: whiteEval.mate === null || whiteEval.mate === undefined ? null : sign * whiteEval.mate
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

const materialTotal = (chess, color) => {
  let sum = 0;
  for (const row of chess.board()) {
    for (const sq of row) {
      if (sq && sq.color === color) sum += PIECE_VALUES[sq.type] || 0;
    }
  }
  return sum;
};

const attackersOfSquare = (chessAfter, targetSquare, byColor) => {
  const moves = chessAfter.moves({ verbose: true });
  return moves.filter((m) => m.color === byColor && m.to === targetSquare);
};

export const detectPieceSacrifice = (chessBefore, moveVerbose, chessAfter) => {
  if (!chessBefore || !moveVerbose || !chessAfter) return false;
  if (moveVerbose.promotion) return false;
  const mover = moveVerbose.color;
  const opp = mover === 'w' ? 'b' : 'w';
  const movedVal = PIECE_VALUES[moveVerbose.piece] || 0;
  const capturedVal = moveVerbose.captured ? (PIECE_VALUES[moveVerbose.captured] || 0) : 0;

  // Check if the moved piece itself (value >= 3) is offered to opponent profitably
  if (movedVal >= 3 && movedVal > capturedVal && chessAfter.turn() === opp) {
    const oppCaptures = attackersOfSquare(chessAfter, moveVerbose.to, opp);
    if (oppCaptures.length > 0) {
      const cheapestAttacker = Math.min(...oppCaptures.map((m) => PIECE_VALUES[m.piece] || 9));
      if (cheapestAttacker < movedVal) {
        return true;
      }
      // Check if defender exists by probing whether mover could recapture
      const board = chessAfter.board();
      const file = moveVerbose.to.charCodeAt(0) - 97;
      const rank = 8 - Number(moveVerbose.to[1]);
      if (board[rank]?.[file]?.type === moveVerbose.piece) {
        // Test if after cheapest capture, mover leaves it undefended or loses net material
        const testGame = new chessAfter.constructor(chessAfter.fen());
        const captureMove = oppCaptures.sort((a, b) => (PIECE_VALUES[a.piece] || 9) - (PIECE_VALUES[b.piece] || 9))[0];
        if (captureMove) {
          try {
            testGame.move({ from: captureMove.from, to: captureMove.to, promotion: captureMove.promotion || 'q' });
            const recaptures = testGame.moves({ verbose: true }).filter((m) => m.to === moveVerbose.to);
            if (recaptures.length === 0) {
              return true;
            }
            const cheapestRecapture = Math.min(...recaptures.map((m) => PIECE_VALUES[m.piece] || 9));
            if (capturedVal + cheapestAttacker < movedVal && oppCaptures.length > recaptures.length) {
              return true;
            }
            if (cheapestRecapture > movedVal && recaptures.length === 1) {
              return true;
            }
          } catch {
            // Ignore simulation failure
          }
        }
      }
    }
  }

  // Check if another valuable piece (>= 3) of mover is left hanging by this move
  if (chessAfter.turn() === opp) {
    const oppMoves = chessAfter.moves({ verbose: true });
    for (const oppCapture of oppMoves) {
      if (!oppCapture.captured) continue;
      if (oppCapture.to === moveVerbose.to) continue;
      const victimVal = PIECE_VALUES[oppCapture.captured] || 0;
      const attackerVal = PIECE_VALUES[oppCapture.piece] || 9;
      if (victimVal >= 3 && victimVal > capturedVal && attackerVal < victimVal) {
        const beforeMat = materialTotal(chessBefore, mover) - materialTotal(chessBefore, opp);
        const afterMat = materialTotal(chessAfter, mover) - materialTotal(chessAfter, opp);
        if (afterMat <= beforeMat) return true;
      }
    }
  }

  return false;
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

  if (isMateDelivered) {
    if (isSacrifice && winProbBefore <= 0.90 && legalMovesCount > 1) return 'brilliant';
    if (pvGap >= 0.15 && legalMovesCount > 1) return 'great';
    return 'best';
  }

  if (
    isSacrifice &&
    (isTopMove || loss <= 0.015) &&
    winProbAfter >= 0.45 &&
    winProbBefore <= 0.88 &&
    legalMovesCount > 1
  ) {
    return 'brilliant';
  }

  if (
    (isTopMove || loss <= 0.015) &&
    legalMovesCount > 1 &&
    pvGap >= 0.15 &&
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
  if (evalObj.mate !== null && evalObj.mate !== undefined) {
    if (evalObj.mate === 0) return '#';
    return `M${evalObj.mate > 0 ? '' : '-'}${Math.abs(evalObj.mate)}`;
  }
  const pawns = (Number(evalObj.cp) || 0) / 100;
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(1)}`;
};

export const generateCoachComment = (moveInfo, lang = 'de') => {
  const meta = CLASSIFICATIONS[moveInfo.classification] || CLASSIFICATIONS.good;
  const sanDisp = localizeSan(moveInfo.san, lang);
  const bestDisp = moveInfo.bestSan ? localizeSan(moveInfo.bestSan, lang) : '';
  const evalText = formatEvalScore(moveInfo.evalAfter);
  const pName = lang === 'en' ? pieceNameEn(moveInfo.piece) : pieceNameDe(moveInfo.piece);
  const openingName = moveInfo.openingName || '';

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
      case 'brilliant':
        body = `Bold tactical sacrifice with the ${pName}! You offered material while keeping a strong position (${evalText}).`;
        break;
      case 'great':
        body = `The only strong move! This keeps the position together and creates a clear gap over every alternative (${evalText}).`;
        break;
      case 'best':
        body = moveInfo.isMateDelivered
          ? 'Checkmate! A clean finish to the game.'
          : `You found the engine’s top choice (${evalText}).`;
        break;
      case 'excellent':
        body = `Almost optimal and very strong (${evalText}).`;
        break;
      case 'good':
        body = `A solid choice that keeps things manageable (${evalText}).`;
        break;
      case 'book':
        body = openingName
          ? `Known theory: ${openingName}.`
          : 'A standard opening theory move.';
        break;
      case 'inaccuracy':
        body = bestDisp
          ? `Slightly less accurate (${evalText}). ${bestDisp} was a bit stronger.`
          : `Slightly less accurate (${evalText}).`;
        break;
      case 'mistake':
        body = bestDisp
          ? `This gives away advantage (${evalText}). ${bestDisp} would have been much better.`
          : `This gives away advantage (${evalText}).`;
        break;
      case 'miss':
        body = bestDisp
          ? `Your opponent just slipped, and you missed the winning shot! ${bestDisp} wins decisively.`
          : 'Your opponent just slipped, and a strong tactical opportunity was missed.';
        break;
      case 'blunder':
        body = moveInfo.isMateAllowed
          ? `Watch out — this allows forced checkmate! ${bestDisp ? `${bestDisp} defended the king.` : ''}`
          : (bestDisp
            ? `Big evaluation swing (${evalText}). ${bestDisp} kept you safe.`
            : `Big evaluation swing (${evalText}).`);
        break;
      default:
        body = `Evaluation: ${evalText}.`;
    }
    return {
      title: titles[moveInfo.classification] || `${sanDisp} (${meta.labelEn})`,
      body: body.trim(),
      badge: meta.symbol,
      color: meta.color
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
    case 'brilliant':
      bodyDe = `Starker taktischer Opfer-Zug mit dem ${pName}! Du bietest Material an, um die Stellung entscheidend zu verbessern (${evalText}).`;
      break;
    case 'great':
      bodyDe = `Einziger starker Zug! Diese Idee rettet oder sichert die Stellung deutlich besser als alle Alternativen (${evalText}).`;
      break;
    case 'best':
      bodyDe = moveInfo.isMateDelivered
        ? 'Schachmatt! Die Partie ist sauber entschieden.'
        : `Du hast den Top-Zug der Engine gefunden (${evalText}).`;
      break;
    case 'excellent':
      bodyDe = `Fast optimal – eine sehr starke Fortsetzung (${evalText}).`;
      break;
    case 'good':
      bodyDe = `Solide gespielt, die Stellung bleibt gut spielbar (${evalText}).`;
      break;
    case 'book':
      bodyDe = openingName
        ? `Bekannte Eröffnungstheorie: ${openingName}.`
        : 'Ein etablierter Zug aus dem Eröffnungsbuch.';
      break;
    case 'inaccuracy':
      bodyDe = bestDisp
        ? `Etwas ungenau (${evalText}). ${bestDisp} war stärker.`
        : `Etwas ungenau (${evalText}).`;
      break;
    case 'mistake':
      bodyDe = bestDisp
        ? `Das kostet spürbar Vorteil (${evalText}). Mit ${bestDisp} wärst du deutlich besser gestanden.`
        : `Das kostet spürbar Vorteil (${evalText}).`;
      break;
    case 'miss':
      bodyDe = bestDisp
        ? `Dein Gegner hat gerade einen Fehler gemacht – leider die taktische Chance verpasst! ${bestDisp} war der Gewinnzug.`
        : 'Dein Gegner hat gerade einen Fehler gemacht – eine klare Gewinnchance wurde verpasst.';
      break;
    case 'blunder':
      bodyDe = moveInfo.isMateAllowed
        ? `Achtung – dieser Zug lässt ein erzwungenes Matt zu!${bestDisp ? ` ${bestDisp} hätte dich gerettet.` : ''}`
        : (bestDisp
          ? `Grober Fehler mit starkem Bewertungssturz (${evalText}). ${bestDisp} hätte die Stellung gehalten.`
          : `Grober Fehler mit starkem Bewertungssturz (${evalText}).`);
      break;
    default:
      bodyDe = `Bewertung: ${evalText}.`;
  }

  return {
    title: titlesDe[moveInfo.classification] || `${sanDisp} (${meta.labelDe})`,
    body: bodyDe.trim(),
    badge: meta.symbol,
    color: meta.color
  };
};
