import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyLoss, accuracyFor } from '../client/scoring.js';
import { parseUciScore, parseUciInfo } from '../client/stockfish-uci.js';

test('classifies centipawn loss at the expected review thresholds', () => {
  assert.equal(classifyLoss(0), 'Best');
  assert.equal(classifyLoss(10), 'Best');
  assert.equal(classifyLoss(11), 'Good');
  assert.equal(classifyLoss(31), 'Inaccuracy');
  assert.equal(classifyLoss(71), 'Mistake');
  assert.equal(classifyLoss(151), 'Blunder');
});

test('calculates independent white and black accuracy percentages', () => {
  const moves = [
    { color: 'w', lossCp: 0 },
    { color: 'b', lossCp: 400 }
  ];
  assert.equal(accuracyFor(moves, 'w'), 100);
  assert.equal(accuracyFor(moves, 'b'), 36.8);
  assert.equal(accuracyFor([], 'w'), 100);
});

test('parses centipawn and mate scores from UCI info lines', () => {
  assert.deepEqual(parseUciScore('info depth 16 score cp -32 nodes 900'), { cp: -32, mate: null });
  assert.deepEqual(parseUciScore('info depth 20 score mate 3 pv e2e4'), { cp: 29997, mate: 3 });
  assert.deepEqual(parseUciScore('info depth 9 score mate -2'), { cp: -29998, mate: -2 });
  assert.equal(parseUciScore('info depth 3 nodes 99'), null);
});

test('extracts depth and a best-move candidate from Stockfish principal variation', () => {
  assert.deepEqual(parseUciInfo('info depth 12 score cp 28 nodes 1200 pv e2e4 e7e5'), {
    score: { cp: 28, mate: null },
    depth: 12,
    pvMove: 'e2e4'
  });
});
