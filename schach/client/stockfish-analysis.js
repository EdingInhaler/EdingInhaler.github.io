import { detectOpening, isBookMove } from './openings.js';
import {
  accuracyFor,
  analyzeSacrifice,
  classifyMove,
  computePhaseRatings,
  countClassifications,
  cpToWinProb,
  estimateGameRating,
  findHangingPiece,
  generateCoachComment,
  moveAccuracy,
  scoreFromMoverPerspective
} from './scoring.js';

const whitePerspective = (score, turn) => {
  if (!score) return { cp: 0, mate: null, winner: null };
  const sign = turn === 'w' ? 1 : -1;
  return {
    cp: sign * (Number(score.cp) || 0),
    mate: score.mate === null || score.mate === undefined
      ? null
      : (score.mate === 0 ? 0 : sign * score.mate),
    winner: score.winner || null
  };
};

const uciToSan = (Chess, fen, uci) => {
  if (!uci || uci.length < 4) return null;
  try {
    const temp = new Chess(fen);
    const m = temp.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || 'q' });
    return m?.san || null;
  } catch {
    return null;
  }
};

const evaluatePosition = async (chess, controller, depth, onInfo) => {
  if (chess.isCheckmate()) {
    const winner = chess.turn() === 'w' ? 'b' : 'w';
    return {
      bestMove: null,
      score: { cp: -30000, mate: 0, winner },
      pv: [],
      lines: []
    };
  }
  if (chess.isDraw() || chess.isStalemate()) {
    return {
      bestMove: null,
      score: { cp: 0, mate: null, winner: 'draw' },
      pv: [],
      lines: []
    };
  }
  const result = await controller.search(chess.fen(), { depth, multiPv: 2, onInfo });
  if (!result?.score) {
    throw new Error('Stockfish hat keine Bewertung für diese Stellung zurückgegeben.');
  }
  return result;
};

const parsePgnHeaders = (pgn) => {
  const headers = {};
  for (const match of String(pgn || '').matchAll(/^\[([A-Za-z0-9_]+)\s+"([^"]*)"\]/gm)) {
    headers[match[1]] = match[2];
  }
  return headers;
};

export const normalizePgn = (rawPgn) => {
  const text = String(rawPgn || '')
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .trim();
  if (!text) return '';
  return text.replace(/((?:\s+(?:1-0|0-1|1\/2-1\/2|\*))+)\s*$/, (match) => {
    const tokens = match.trim().split(/\s+/);
    const lastDecisive = [...tokens].reverse().find((tok) => tok !== '*');
    return ` ${lastDecisive || tokens[tokens.length - 1]}`;
  });
};

export const analyzePgnLocally = async (
  pgn,
  { Chess, controller, depth = 12, hashMb, lang = 'de', onProgress = () => {} }
) => {
  if (typeof pgn !== 'string' || pgn.trim().length === 0) {
    throw new Error('Bitte füge eine PGN-Partie zur Analyse ein.');
  }
  if (pgn.length > 200000) {
    throw new Error('Das PGN ist zu groß (maximal 200 KB).');
  }

  const normalizedPgn = normalizePgn(pgn);
  const imported = new Chess();
  try {
    imported.loadPgn(normalizedPgn, { strict: false });
  } catch (error) {
    throw new Error(`Ungültiges PGN: ${error.message}`);
  }
  const moves = imported.history({ verbose: true });
  if (moves.length === 0) throw new Error('Das PGN enthält keine Züge.');
  if (moves.length > 400) throw new Error('Das PGN überschreitet das Limit von 400 Halbzügen.');

  const headers = parsePgnHeaders(normalizedPgn);
  const replay = headers.FEN ? new Chess(headers.FEN) : new Chess();
  const positions = [{ fen: replay.fen(), search: null }];
  const moveSnapshots = [];

  for (let index = 0; index < moves.length; index += 1) {
    const move = moves[index];
    const fenBefore = replay.fen();
    const legalMovesCount = replay.moves().length;
    const beforeClone = new Chess(fenBefore);
    const applied = replay.move({ from: move.from, to: move.to, promotion: move.promotion });
    const fenAfter = replay.fen();
    const afterClone = new Chess(fenAfter);
    const uci = `${move.from}${move.to}${move.promotion || ''}`;
    const sacrificeInfo = analyzeSacrifice(beforeClone, applied, afterClone);
    moveSnapshots.push({
      ply: index + 1,
      color: applied.color,
      san: applied.san,
      piece: applied.piece,
      from: move.from,
      to: move.to,
      promotion: move.promotion || null,
      captured: applied.captured || null,
      uci,
      fenBefore,
      fenAfter,
      legalMovesCount,
      isCheckmate: replay.isCheckmate(),
      isSacrifice: sacrificeInfo.isSacrifice,
      sacrificeInfo
    });
    positions.push({ fen: fenAfter, search: null });
  }

  const totalPositions = positions.length;

  try {
    await controller.initialize({ hashMb, multiPv: 2 });

    for (let i = 0; i < totalPositions; i += 1) {
      const posChess = new Chess(positions[i].fen);
      positions[i].search = await evaluatePosition(
        posChess,
        controller,
        depth,
        ({ depth: searchedDepth }) => onProgress({
          ply: i,
          total: moves.length,
          positionsDone: i,
          totalPositions,
          stage: i === 0 ? 'initial' : 'evaluating',
          depth: searchedDepth
        })
      );
      onProgress({
        ply: i,
        total: moves.length,
        positionsDone: i + 1,
        totalPositions,
        stage: i === moves.length ? 'done' : 'step',
        depth
      });
    }
  } finally {
    controller.terminate();
  }

  const evaluations = positions.map((pos, idx) => {
    const turn = idx === 0 ? 'w' : (moveSnapshots[idx - 1].color === 'w' ? 'b' : 'w');
    return whitePerspective(pos.search.score, turn);
  });

  const uciSoFar = [];
  const resultMoves = [];
  let prevClassification = null;
  let lastOpening = null;

  for (let i = 0; i < moveSnapshots.length; i += 1) {
    const snap = moveSnapshots[i];
    uciSoFar.push(snap.uci);
    const opening = detectOpening(uciSoFar, lang);
    if (opening) lastOpening = opening;
    const isBook = isBookMove(uciSoFar);

    const beforeEvalWhite = evaluations[i];
    const afterEvalWhite = evaluations[i + 1];
    const beforeMover = scoreFromMoverPerspective(beforeEvalWhite, snap.color);
    const afterMover = scoreFromMoverPerspective(afterEvalWhite, snap.color);

    const wpBefore = cpToWinProb(beforeMover) / 100;
    const wpAfter = cpToWinProb(afterMover) / 100;
    const winProbLoss = Math.max(0, wpBefore - wpAfter);
    const moverBestCp = beforeMover.cp;
    const moverPlayedCp = afterMover.cp;
    const lossCp = Math.max(0, Math.round(moverBestCp - moverPlayedCp));

    const beforeLines = positions[i].search.lines || [];
    const pv1 = beforeLines[0] || null;
    const pv2 = beforeLines[1] || null;
    const bestMove = positions[i].search.bestMove || pv1?.move || null;
    const bestLine = pv1?.pv?.length ? pv1.pv : (bestMove ? [bestMove] : []);
    const secondBestMove = pv2?.move || null;
    const secondBestScore = pv2?.score || null;
    const wpSecond = pv2?.score ? cpToWinProb(pv2.score) / 100 : null;
    const pvGap = wpSecond !== null ? Math.max(0, wpBefore - wpSecond) : 0;

    const hadForcedMate = beforeMover.mate !== null && beforeMover.mate > 0;
    const isMateDelivered = snap.isCheckmate;
    const isMateAllowed = afterMover.mate !== null && afterMover.mate < 0 && !(beforeMover.mate !== null && beforeMover.mate < 0);
    const missedMateIn = (hadForcedMate && !isMateDelivered) ? Math.abs(beforeMover.mate) : null;
    const allowedMateIn = isMateAllowed ? Math.abs(afterMover.mate) : null;

    const classification = classifyMove({
      uci: snap.uci,
      bestMove,
      winProbBefore: wpBefore,
      winProbAfter: wpAfter,
      winProbLoss,
      pvGap,
      isBook,
      isSacrifice: snap.isSacrifice,
      legalMovesCount: snap.legalMovesCount,
      prevClassification,
      hadForcedMate,
      isMateDelivered,
      isMateAllowed
    });

    const hangingPiece = ['mistake', 'blunder'].includes(classification)
      ? findHangingPiece(new Chess(snap.fenBefore), new Chess(snap.fenAfter), snap.color)
      : null;

    const bestSan = bestMove ? uciToSan(Chess, snap.fenBefore, bestMove) : null;
    const acc = Math.round(moveAccuracy(wpBefore * 100, wpAfter * 100) * 10) / 10;

    const moveRecord = {
      ply: snap.ply,
      color: snap.color,
      san: snap.san,
      piece: snap.piece,
      from: snap.from,
      to: snap.to,
      promotion: snap.promotion,
      captured: snap.captured,
      uci: snap.uci,
      fenBefore: snap.fenBefore,
      fenAfter: snap.fenAfter,
      bestMove,
      bestSan,
      bestLine,
      secondBestMove,
      secondBestScore,
      evalBefore: beforeEvalWhite,
      evalAfter: afterEvalWhite,
      winProbBefore: wpBefore,
      winProbAfter: wpAfter,
      winProbLoss,
      pvGap,
      lossCp,
      accuracy: acc,
      isBook,
      isSacrifice: snap.isSacrifice,
      sacrificeInfo: snap.sacrificeInfo,
      hangingPiece,
      hadForcedMate,
      missedMateIn,
      allowedMateIn,
      isMateDelivered,
      isMateAllowed,
      openingName: opening?.name || lastOpening?.name || '',
      classification
    };
    moveRecord.coach = generateCoachComment(moveRecord, lang);
    resultMoves.push(moveRecord);
    prevClassification = classification;
  }

  let result = '*';
  if (imported.isCheckmate()) result = imported.turn() === 'w' ? '0-1' : '1-0';
  else if (imported.isDraw()) result = '1/2-1/2';
  else if (['1-0', '0-1', '1/2-1/2'].includes(headers.Result)) result = headers.Result;

  const whiteAcc = accuracyFor(resultMoves, 'w');
  const blackAcc = accuracyFor(resultMoves, 'b');
  const wScore = result === '1-0' ? 1 : (result === '0-1' ? 0 : 0.5);
  const bScore = 1 - wScore;
  const whiteBaseElo = Number(headers.WhiteElo) || 1500;
  const blackBaseElo = Number(headers.BlackElo) || 1500;

  const keyMoments = resultMoves
    .filter((m) => ['brilliant', 'great', 'miss', 'blunder', 'mistake'].includes(m.classification))
    .map((m) => m.ply);

  return {
    headers,
    pgn,
    result,
    opening: lastOpening,
    depth,
    moves: resultMoves,
    evaluations,
    accuracy: { white: whiteAcc, black: blackAcc },
    gameRating: {
      white: estimateGameRating(whiteAcc, blackBaseElo, wScore),
      black: estimateGameRating(blackAcc, whiteBaseElo, bScore)
    },
    counts: countClassifications(resultMoves),
    phases: computePhaseRatings(resultMoves),
    keyMoments
  };
};
