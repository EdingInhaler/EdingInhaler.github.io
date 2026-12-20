import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import {
  CLASSIFICATIONS,
  CLASSIFICATION_ORDER,
  accuracyFor,
  classifyLoss,
  classifyMove,
  computePhaseRatings,
  countClassifications,
  cpToWinProb,
  detectPieceSacrifice,
  estimateGameRating,
  generateCoachComment,
  moveAccuracy
} from '../client/scoring.js';
import { analyzePgnLocally, normalizePgn } from '../client/stockfish-analysis.js';
import { detectOpening, isBookMove } from '../client/openings.js';

test('defines all 10 Chess.com classifications with symbols and colors', () => {
  assert.equal(CLASSIFICATION_ORDER.length, 10);
  for (const key of CLASSIFICATION_ORDER) {
    assert.ok(CLASSIFICATIONS[key], `Missing classification ${key}`);
    assert.ok(CLASSIFICATIONS[key].symbol);
    assert.match(CLASSIFICATIONS[key].color, /^#[0-9a-f]{6}$/i);
  }
});

test('maps centipawn and mate scores to win probability via Chess.com sigmoid', () => {
  assert.equal(Math.round(cpToWinProb({ cp: 0, mate: null }) * 10) / 10, 50);
  assert.ok(cpToWinProb({ cp: 200, mate: null }) > 65);
  assert.ok(cpToWinProb({ cp: -200, mate: null }) < 35);
  assert.equal(cpToWinProb({ cp: 29998, mate: 2 }), 100);
  assert.equal(cpToWinProb({ cp: -29998, mate: -2 }), 0);
});

test('classifies all 10 move categories accurately', () => {
  // 1. Book
  assert.equal(classifyMove({
    uci: 'e2e4', bestMove: 'e2e4', winProbBefore: 0.52, winProbAfter: 0.51, winProbLoss: 0.01, isBook: true
  }), 'book');

  // 2. Brilliant (real sacrifice + top move + not already completely winning)
  assert.equal(classifyMove({
    uci: 'f3f7', bestMove: 'f3f7', winProbBefore: 0.62, winProbAfter: 0.85, winProbLoss: 0, isSacrifice: true, legalMovesCount: 20
  }), 'brilliant');

  // 3. Great (only good move with large PV1-PV2 gap)
  assert.equal(classifyMove({
    uci: 'e4e5', bestMove: 'e4e5', winProbBefore: 0.58, winProbAfter: 0.58, winProbLoss: 0, pvGap: 0.22, legalMovesCount: 15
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

test('detects a real tactical sacrifice on the board (Greek gift Bxh7+)', () => {
  const before = new Chess('r1bq1rk1/pppn1ppp/4pn2/3p4/1b1P4/2NBPN2/PPP2PPP/R1BQK2R w KQ - 0 7');
  const after = new Chess(before.fen());
  const move = after.move({ from: 'd3', to: 'h7' });
  assert.equal(detectPieceSacrifice(before, move, after), true);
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

test('generates contextual German coach commentary', () => {
  const comment = generateCoachComment({
    classification: 'brilliant',
    san: 'Bxh7+',
    piece: 'b',
    bestSan: 'Bxh7+',
    evalAfter: { cp: 420, mate: null }
  }, 'de');
  assert.ok(comment.title.includes('Lxh7+!!'));
  assert.ok(comment.body.includes('Opfer'));
  assert.equal(comment.badge, '!!');
});

test('detects ECO openings and book moves', () => {
  const op = detectOpening(['e2e4', 'c7c5'], 'de');
  assert.equal(op.eco, 'B20');
  assert.ok(op.name.includes('Sizilian'));
  assert.equal(isBookMove(['e2e4', 'e7e5', 'g1f3']), true);
  assert.equal(isBookMove(['e2e4', 'e7e5', 'g1f3', 'f7f5']), false);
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

