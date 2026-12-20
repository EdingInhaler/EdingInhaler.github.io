import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import {
  CLASSIFICATIONS,
  CLASSIFICATION_ORDER,
  accuracyFor,
  analyzeSacrifice,
  classifyLoss,
  classifyMove,
  computePhaseRatings,
  countClassifications,
  cpToWinProb,
  detectPieceSacrifice,
  estimateGameRating,
  evalToBarMetrics,
  findHangingPiece,
  formatEvalScore,
  generateCoachComment,
  moveAccuracy,
  staticExchangeEval
} from '../client/scoring.js';
import { analyzePgnLocally, normalizePgn } from '../client/stockfish-analysis.js';
import { detectOpening, isBookMove } from '../client/openings.js';

test('defines all 10 Chess.com classifications with non-emoji symbols and colors', () => {
  assert.equal(CLASSIFICATION_ORDER.length, 10);
  for (const key of CLASSIFICATION_ORDER) {
    assert.ok(CLASSIFICATIONS[key], `Missing classification ${key}`);
    assert.ok(CLASSIFICATIONS[key].symbol);
    assert.doesNotMatch(CLASSIFICATIONS[key].symbol, /\p{Extended_Pictographic}/u);
    assert.match(CLASSIFICATIONS[key].color, /^#[0-9a-f]{6}$/i);
  }
});

test('maps centipawn, forced mate, checkmate (mate=0), and draw scores accurately', () => {
  assert.equal(Math.round(cpToWinProb({ cp: 0, mate: null }) * 10) / 10, 50);
  assert.ok(cpToWinProb({ cp: 200, mate: null }) > 65);
  assert.ok(cpToWinProb({ cp: -200, mate: null }) < 35);
  assert.equal(cpToWinProb({ cp: 29998, mate: 2 }), 100);
  assert.equal(cpToWinProb({ cp: -29998, mate: -2 }), 0);
  assert.equal(cpToWinProb({ cp: 30000, mate: 0, winner: 'w' }), 100);
  assert.equal(cpToWinProb({ cp: -30000, mate: 0, winner: 'b' }), 0);
  assert.equal(cpToWinProb({ cp: 0, mate: null, winner: 'draw' }), 50);

  // White checkmate (Rf8#) => 100% white, label 1-0
  const wMate = evalToBarMetrics({ cp: 30000, mate: 0, winner: 'w' });
  assert.equal(wMate.whiteShare, 100);
  assert.equal(wMate.label, '1-0');
  assert.equal(wMate.isBlackWinning, false);
  assert.equal(wMate.isCheckmate, true);

  // White checkmate without explicit winner (positive cp, mate===0)
  const wMateCp = evalToBarMetrics({ cp: 30000, mate: 0 });
  assert.equal(wMateCp.whiteShare, 100);
  assert.equal(wMateCp.label, '1-0');

  // Black checkmate => 0% white, label 0-1
  const bMate = evalToBarMetrics({ cp: -30000, mate: 0, winner: 'b' });
  assert.equal(bMate.whiteShare, 0);
  assert.equal(bMate.label, '0-1');
  assert.equal(bMate.isBlackWinning, true);
  assert.equal(bMate.isCheckmate, true);

  // Stalemate / draw => 50% / 50%, label ½-½
  const drawBar = evalToBarMetrics({ cp: 0, mate: null, winner: 'draw' });
  assert.equal(drawBar.whiteShare, 50);
  assert.equal(drawBar.label, '½-½');
  assert.equal(drawBar.isDraw, true);

  // Forced mates (+M2 / -M3)
  const m2 = evalToBarMetrics({ cp: 29998, mate: 2 });
  assert.ok(m2.whiteShare >= 97 && m2.whiteShare <= 100);
  assert.equal(m2.label, 'M2');
  const m3 = evalToBarMetrics({ cp: -29997, mate: -3 });
  assert.ok(m3.whiteShare >= 0 && m3.whiteShare <= 3);
  assert.equal(m3.label, '-M3');

  assert.equal(formatEvalScore({ cp: 30000, mate: 0, winner: 'w' }), '1-0');
  assert.equal(formatEvalScore({ cp: -30000, mate: 0, winner: 'b' }), '0-1');
  assert.equal(formatEvalScore({ cp: 0, mate: null, winner: 'draw' }), '½-½');
});

test('classifies all 10 move categories accurately with strict Brilliant & Great criteria', () => {
  // 1. Book
  assert.equal(classifyMove({
    uci: 'e2e4', bestMove: 'e2e4', winProbBefore: 0.52, winProbAfter: 0.51, winProbLoss: 0.01, isBook: true
  }), 'book');

  // 2. Brilliant (ALL 5 strict conditions met: real sacrifice, top move, <0.82 before, >=0.45 after, pvGap >= 0.06)
  assert.equal(classifyMove({
    uci: 'd3h7', bestMove: 'd3h7', winProbBefore: 0.62, winProbAfter: 0.78, winProbLoss: 0, pvGap: 0.12, isSacrifice: true, legalMovesCount: 20
  }), 'brilliant');

  // Brilliant rejected if pvGap < 0.06
  assert.equal(classifyMove({
    uci: 'd3h7', bestMove: 'd3h7', winProbBefore: 0.62, winProbAfter: 0.78, winProbLoss: 0, pvGap: 0.03, isSacrifice: true, legalMovesCount: 20
  }), 'best');

  // Brilliant rejected if already completely winning (winProbBefore >= 0.82)
  assert.equal(classifyMove({
    uci: 'd3h7', bestMove: 'd3h7', winProbBefore: 0.88, winProbAfter: 0.90, winProbLoss: 0, pvGap: 0.20, isSacrifice: true, legalMovesCount: 20
  }), 'best');

  // Simple direct checkmate in 1 is ALWAYS 'best', never 'brilliant'
  assert.equal(classifyMove({
    uci: 'f1f8', bestMove: 'f1f8', winProbBefore: 0.75, winProbAfter: 1.0, winProbLoss: 0, pvGap: 0.30, isSacrifice: true, isMateDelivered: true, legalMovesCount: 15
  }), 'best');

  // 3. Great (only good move with large PV1-PV2 gap >= 0.14)
  assert.equal(classifyMove({
    uci: 'e4e5', bestMove: 'e4e5', winProbBefore: 0.58, winProbAfter: 0.58, winProbLoss: 0, pvGap: 0.16, legalMovesCount: 15
  }), 'great');

  // 4. Best
  assert.equal(classifyMove({
    uci: 'g1f3', bestMove: 'g1f3', winProbBefore: 0.55, winProbAfter: 0.55, winProbLoss: 0, pvGap: 0.02
  }), 'best');

  // 5. Excellent
  assert.equal(classifyMove({
    uci: 'd2d3', bestMove: 'd2d4', winProbBefore: 0.55, winProbAfter: 0.53, winProbLoss: 0.02
  }), 'excellent');

  // 6. Good
  assert.equal(classifyMove({
    uci: 'a2a3', bestMove: 'd2d4', winProbBefore: 0.55, winProbAfter: 0.51, winProbLoss: 0.04
  }), 'good');

  // 7. Inaccuracy
  assert.equal(classifyMove({
    uci: 'h2h3', bestMove: 'd2d4', winProbBefore: 0.55, winProbAfter: 0.47, winProbLoss: 0.08
  }), 'inaccuracy');

  // 8. Mistake
  assert.equal(classifyMove({
    uci: 'f2f4', bestMove: 'd2d4', winProbBefore: 0.55, winProbAfter: 0.40, winProbLoss: 0.15
  }), 'mistake');

  // 9. Miss (opponent just blundered, mover misses winning shot)
  assert.equal(classifyMove({
    uci: 'a2a3', bestMove: 'd1h5', winProbBefore: 0.80, winProbAfter: 0.62, winProbLoss: 0.18, prevClassification: 'blunder'
  }), 'miss');

  // 10. Blunder (loss > 0.20 or allows mate)
  assert.equal(classifyMove({
    uci: 'g2g4', bestMove: 'e2e4', winProbBefore: 0.52, winProbAfter: 0.25, winProbLoss: 0.27
  }), 'blunder');
  assert.equal(classifyMove({
    uci: 'f2f3', bestMove: 'e2e4', winProbBefore: 0.50, winProbAfter: 0.0, winProbLoss: 0.50, isMateAllowed: true
  }), 'blunder');
});

test('NEGATIVE: Petrov 9. Nxe4 (Bxe4 Qxe4 at +4.7) is NEVER brilliant — SEE is 0', () => {
  // White plays 9. Nxe4 (c3->e4) capturing pawn, defended by White Q on e2, attacked by Black B on f5.
  // After 9...Bxe4 10. Qxe4, White does NOT lose material (SEE === 0).
  const before = new Chess('r2qkb1r/ppp2ppp/2np4/5b2/4p3/2N2N2/PPP1QPPP/R1B1KB1R w KQkq - 0 9');
  const after = new Chess(before.fen());
  const move = after.move({ from: 'c3', to: 'e4' });
  assert.ok(move);

  const oppSee = staticExchangeEval(after, 'e4', 'b');
  assert.equal(oppSee, 0);
  assert.equal(detectPieceSacrifice(before, move, after), false);
  assert.equal(analyzeSacrifice(before, move, after).isSacrifice, false);

  // Even at +4.7 (winProbBefore ~0.85), Nxe4 MUST be 'best' and NEVER 'brilliant'
  const wpBefore = cpToWinProb({ cp: 470, mate: null }) / 100;
  const cls = classifyMove({
    uci: 'c3e4',
    bestMove: 'c3e4',
    winProbBefore: wpBefore,
    winProbAfter: wpBefore,
    winProbLoss: 0,
    pvGap: 0.12,
    isSacrifice: detectPieceSacrifice(before, move, after),
    legalMovesCount: before.moves().length
  });
  assert.equal(cls, 'best');

  // Normal equal 3-for-3 exchange where Queen recaptures (Bxe4 Qxe4) is never a sacrifice
  const eqBefore = new Chess('r2qkb1r/ppp2ppp/2n5/5b2/4n3/2N5/PPP1QPPP/R1B1KB1R w KQkq - 0 8');
  const eqAfter = new Chess(eqBefore.fen());
  const eqMove = eqAfter.move({ from: 'c3', to: 'e4' });
  assert.equal(staticExchangeEval(eqAfter, 'e4', 'b'), 0);
  assert.equal(detectPieceSacrifice(eqBefore, eqMove, eqAfter), false);
});

test('POSITIVE: Greek gift Bxh7+ has SEE=3 (netLoss=2) and classifies as brilliant', () => {
  const before = new Chess('r1bq1rk1/pppn1ppp/4pn2/3p4/1b1P4/2NBPN2/PPP2PPP/R1BQK2R w KQ - 0 7');
  const after = new Chess(before.fen());
  const move = after.move({ from: 'd3', to: 'h7' });
  assert.equal(staticExchangeEval(after, 'h7', 'b'), 3);
  const sac = analyzeSacrifice(before, move, after);
  assert.equal(sac.isSacrifice, true);
  assert.equal(sac.netLoss, 2);
  assert.equal(detectPieceSacrifice(before, move, after), true);

  const cls = classifyMove({
    uci: 'd3h7',
    bestMove: 'd3h7',
    winProbBefore: 0.58,
    winProbAfter: 0.72,
    winProbLoss: 0,
    pvGap: 0.11,
    isSacrifice: sac.isSacrifice,
    legalMovesCount: before.moves().length
  });
  assert.equal(cls, 'brilliant');
});

test('findHangingPiece detects an undefended minor piece left en prise', () => {
  const before = new Chess('r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3');
  const after = new Chess(before.fen());
  after.move({ from: 'f3', to: 'e5' }); // leaves knight hanging on e5 to c6xNe5
  const hanging = findHangingPiece(before, after, 'w');
  assert.ok(hanging);
  assert.equal(hanging.piece, 'n');
  assert.equal(hanging.square, 'e5');
  assert.ok(hanging.loss >= 2);
});

test('computes legacy classifyLoss, CAPS accuracy, Game Rating, and phase ratings', () => {
  assert.equal(classifyLoss(0), 'best');
  assert.equal(classifyLoss(151), 'blunder');

  assert.equal(Math.round(moveAccuracy(50, 50)), 100);
  assert.ok(moveAccuracy(60, 30) < 35);

  const moves = [
    { ply: 1, color: 'w', accuracy: 96, classification: 'book' },
    { ply: 2, color: 'b', accuracy: 92, classification: 'book' },
    { ply: 3, color: 'w', accuracy: 88, classification: 'best' },
    { ply: 4, color: 'b', accuracy: 45, classification: 'blunder' }
  ];
  assert.equal(accuracyFor(moves, 'w'), 92);
  assert.equal(accuracyFor(moves, 'b'), 68.5);
  assert.equal(countClassifications(moves).b.blunder, 1);

  const phases = computePhaseRatings(moves);
  assert.ok(phases.opening.w);
  assert.ok(estimateGameRating(95, 1600, 1) > estimateGameRating(55, 1600, 0));
});

test('generates contextual 100% German and English coach commentary', () => {
  const brilliantDe = generateCoachComment({
    classification: 'brilliant',
    san: 'Bxh7+',
    piece: 'b',
    bestSan: 'Bxh7+',
    sacrificeInfo: { isSacrifice: true, netLoss: 2, piece: 'b', square: 'h7' },
    evalBefore: { cp: 40, mate: null },
    evalAfter: { cp: 420, mate: null }
  }, 'de');
  assert.ok(brilliantDe.title.includes('Lxh7+!!'));
  assert.ok(brilliantDe.body.includes('Opfer'));
  assert.ok(brilliantDe.body.includes('h7'));
  assert.ok(brilliantDe.body.includes('+0.4 → +4.2'));
  assert.equal(brilliantDe.badge, '!!');

  const mateDe = generateCoachComment({
    classification: 'best',
    san: 'Rf8#',
    piece: 'r',
    bestSan: 'Rf8#',
    isMateDelivered: true,
    evalBefore: { cp: 29999, mate: 1 },
    evalAfter: { cp: 30000, mate: 0, winner: 'w' }
  }, 'de');
  assert.equal(mateDe.title, 'Tf8# ist der beste Zug');
  assert.ok(mateDe.body.includes('Schachmatt'));
  assert.doesNotMatch(mateDe.title + mateDe.body, /\b(the|best|move|Checkmate|White|Black)\b/i);

  const missMateDe = generateCoachComment({
    classification: 'miss',
    san: 'Kh1',
    piece: 'k',
    bestSan: 'Rf8#',
    hadForcedMate: true,
    missedMateIn: 1,
    evalBefore: { cp: 29999, mate: 1 },
    evalAfter: { cp: 220, mate: null }
  }, 'de');
  assert.ok(missMateDe.body.includes('Matt in 1'));
  assert.ok(missMateDe.body.includes('Tf8#'));

  const mateEn = generateCoachComment({
    classification: 'best',
    san: 'Rf8#',
    piece: 'r',
    bestSan: 'Rf8#',
    isMateDelivered: true,
    evalAfter: { cp: 30000, mate: 0, winner: 'w' }
  }, 'en');
  assert.equal(mateEn.title, 'Rf8# is the best move');
});

test('detects ECO openings and book moves', () => {
  const op = detectOpening(['e2e4', 'c7c5'], 'de');
  assert.equal(op.eco, 'B20');
  assert.ok(op.name.includes('Sizilian'));
  assert.equal(isBookMove(['e2e4', 'e7e5', 'g1f3']), true);
  assert.equal(isBookMove(['e2e4', 'e7e5', 'g1f3', 'f7f5']), false);
});

test('runs full analyzePgnLocally pipeline with White checkmate (Rf8#) ending at 100% white bar', async () => {
  const matePgn = `[Event "Back Rank Mate"]
[White "Anna"]
[Black "Ben"]
[Result "1-0"]

1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0`;

  const fakeCtrl = {
    async initialize() {},
    async search(fen) {
      const c = new Chess(fen);
      const first = c.moves({ verbose: true })[0];
      return {
        bestMove: first ? `${first.from}${first.to}` : null,
        score: { cp: 150, mate: null },
        pv: first ? [`${first.from}${first.to}`] : [],
        lines: []
      };
    },
    terminate() {}
  };

  const review = await analyzePgnLocally(matePgn, {
    Chess,
    controller: fakeCtrl,
    depth: 8,
    lang: 'de'
  });

  assert.equal(review.result, '1-0');
  const finalEval = review.evaluations.at(-1);
  assert.equal(finalEval.mate, 0);
  assert.equal(finalEval.winner, 'w');
  const bar = evalToBarMetrics(finalEval);
  assert.equal(bar.whiteShare, 100);
  assert.equal(bar.label, '1-0');

  const lastMove = review.moves.at(-1);
  assert.equal(lastMove.isMateDelivered, true);
  assert.equal(lastMove.classification, 'best');
  assert.ok(lastMove.coach.title.includes('Dxf7# ist der beste Zug'));
  assert.ok(lastMove.coach.body.includes('Schachmatt'));
});

test('runs full analyzePgnLocally pipeline with MultiPV=2 fake controller', async () => {
  let calls = 0;
  let terminated = false;
  const fakeCtrl = {
    async initialize() {},
    async search(_fen) {
      calls += 1;
      const whiteToMove = calls % 2 === 1;
      return {
        bestMove: 'e2e4',
        score: { cp: whiteToMove ? 25 : -20, mate: null },
        pv: ['e2e4', 'e7e5'],
        lines: [
          { multipv: 1, depth: 10, score: { cp: whiteToMove ? 25 : -20, mate: null }, move: 'e2e4', pv: ['e2e4', 'e7e5'] },
          { multipv: 2, depth: 10, score: { cp: whiteToMove ? 10 : -35, mate: null }, move: 'd2d4', pv: ['d2d4', 'd7d5'] }
        ]
      };
    },
    terminate() { terminated = true; }
  };

  const review = await analyzePgnLocally('1. e4 e5 2. Nf3 Nc6', {
    Chess,
    controller: fakeCtrl,
    depth: 10,
    lang: 'de'
  });

  // 4 plies => 5 unique positions evaluated ONCE each
  assert.equal(calls, 5);
  assert.equal(terminated, true);
  assert.equal(review.moves.length, 4);
  assert.equal(review.evaluations.length, 5);
  assert.equal(review.opening.eco, 'C40');
  assert.ok(review.gameRating.white >= 100);
  assert.ok(review.counts.w.book >= 1);
});

test('normalizes duplicate trailing PGN result tokens like "* 1-0"', async () => {
  const broken = '[Event "Bot"]\n\n1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# * 1-0';
  assert.equal(normalizePgn(broken), '[Event "Bot"]\n\n1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0');
  assert.equal(normalizePgn('1. e4 e5 * *'), '1. e4 e5 *');
  assert.equal(normalizePgn('1. e4 e5 1/2-1/2 *'), '1. e4 e5 1/2-1/2');

  const fakeCtrl = {
    async initialize() {},
    async search() {
      return { bestMove: 'e2e4', score: { cp: 20, mate: null }, pv: ['e2e4'], lines: [] };
    },
    terminate() {}
  };

  const review = await analyzePgnLocally(broken, { Chess, controller: fakeCtrl, depth: 8, lang: 'de' });
  assert.equal(review.result, '1-0');
  assert.equal(review.moves.length, 7);
});

