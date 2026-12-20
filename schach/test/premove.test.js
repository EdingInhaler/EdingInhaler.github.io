import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import {
  boardFromChess,
  getPremoveTargets,
  normalizePremoveMove,
  isPseudoLegalPremove,
  applyPremoveToBoard,
  PremoveQueue
} from '../client/premove.js';

test('stacks multiple premoves, projects piece positions, and executes sequentially', () => {
  const chess = new Chess();
  // White plays e2-e4, now it is Black's turn; White queues 4 premoves in a row
  chess.move('e4');
  const queue = new PremoveQueue({ maxLength: 10 });

  // Alternating pieces + chaining the same knight (g1->f3->e5)
  assert.equal(queue.enqueue(chess, 'w', { from: 'd2', to: 'd4' }).ok, true);
  assert.equal(queue.enqueue(chess, 'w', { from: 'g1', to: 'f3' }).ok, true);
  assert.equal(queue.enqueue(chess, 'w', { from: 'f3', to: 'e5' }).ok, true);
  assert.equal(queue.enqueue(chess, 'w', { from: 'f1', to: 'd3' }).ok, true);
  assert.equal(queue.length, 4);

  const projected = queue.projectBoard(chess, 'w');
  assert.equal(projected.get('d2'), undefined);
  assert.deepEqual(projected.get('d4'), { color: 'w', type: 'p' });
  assert.equal(projected.get('g1'), undefined);
  assert.equal(projected.get('f3'), undefined);
  assert.deepEqual(projected.get('e5'), { color: 'w', type: 'n' });
  assert.deepEqual(projected.get('d3'), { color: 'w', type: 'b' });

  // Stacked square highlight counts (f3 is both destination of move 2 and origin of move 3)
  const highlights = queue.highlightedSquares();
  assert.equal(highlights.counts.get('f3'), 2);
  assert.equal(highlights.counts.get('d4'), 1);
  assert.equal(highlights.squares.has('e5'), true);

  // Execute step-by-step across alternating turns
  chess.move('e5'); // Black
  const step1 = queue.dequeueForExecution(chess);
  assert.equal(step1.status, 'execute');
  assert.deepEqual(step1.move, { from: 'd2', to: 'd4', promotion: 'q' });
  assert.equal(step1.remaining, 3);
  chess.move(step1.move);

  chess.move('exd4'); // Black
  const step2 = queue.dequeueForExecution(chess);
  assert.equal(step2.status, 'execute');
  assert.deepEqual(step2.move, { from: 'g1', to: 'f3', promotion: 'q' });
  assert.equal(step2.remaining, 2);
  chess.move(step2.move);

  chess.move('Nc6'); // Black
  const step3 = queue.dequeueForExecution(chess);
  assert.equal(step3.status, 'execute');
  assert.deepEqual(step3.move, { from: 'f3', to: 'e5', promotion: 'q' });
  assert.equal(step3.remaining, 1);
  chess.move(step3.move);

  chess.move('Nxe5'); // Black
  const step4 = queue.dequeueForExecution(chess);
  assert.equal(step4.status, 'execute');
  assert.deepEqual(step4.move, { from: 'f1', to: 'd3', promotion: 'q' });
  assert.equal(step4.remaining, 0);
  chess.move(step4.move);

  assert.equal(queue.isEmpty(), true);
  assert.equal(queue.dequeueForExecution(chess).status, 'empty');
});

test('allows pseudo-legal recapture premoves onto empty and own-piece squares', () => {
  const chess = new Chess();
  chess.move('e4');
  chess.move('e5');
  chess.move('d4');
  // Black to move; White queues recapture premoves
  const queue = new PremoveQueue();

  // Diagonal pawn premove onto empty square d5 (becomes legal if Black plays ...d5 or ...Nf6? wait e4xd5)
  assert.equal(queue.enqueue(chess, 'w', { from: 'e4', to: 'd5' }).ok, true);

  // If Black plays ...d5, e4xd5 executes immediately
  const branchA = new Chess(chess.fen());
  branchA.move('d5');
  const queueA = new PremoveQueue();
  queueA.enqueue(chess, 'w', { from: 'e4', to: 'd5' });
  const execA = queueA.dequeueForExecution(branchA);
  assert.equal(execA.status, 'execute');
  assert.deepEqual(execA.move, { from: 'e4', to: 'd5', promotion: 'q' });
  assert.ok(branchA.move(execA.move));

  // If Black plays ...Nf6 instead, e4xd5 stays illegal and clears the queue
  const branchB = new Chess(chess.fen());
  branchB.move('Nf6');
  const execB = queue.dequeueForExecution(branchB);
  assert.equal(execB.status, 'cleared');
  assert.equal(queue.isEmpty(), true);

  // Queen recapture onto own pawn on d4 (ignores own piece occupancy)
  const queueRecap = new PremoveQueue();
  const board = boardFromChess(chess);
  assert.equal(isPseudoLegalPremove(board, 'd1', 'd4', 'w'), true);
  assert.equal(queueRecap.enqueue(chess, 'w', { from: 'd1', to: 'd4' }).ok, true);
  const branchC = new Chess(chess.fen());
  branchC.move('exd4');
  const execC = queueRecap.dequeueForExecution(branchC);
  assert.equal(execC.status, 'execute');
  assert.ok(branchC.move(execC.move));
  assert.equal(branchC.get('d4')?.type, 'q');
});

test('supports sliding rays ignoring blockers and castling premoves including king-onto-rook', () => {
  // Position where White can castle kingside or queenside after pieces clear
  const chess = new Chess('r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1');
  const board = boardFromChess(chess);

  // Rook ray passes through own pawns
  const rookTargets = getPremoveTargets(board, 'a1', 'w');
  assert.equal(rookTargets.includes('a8'), true);
  assert.equal(rookTargets.includes('h1'), true);

  // King-onto-own-rook normalization
  assert.deepEqual(
    normalizePremoveMove(board, { from: 'e1', to: 'h1' }, 'w'),
    { from: 'e1', to: 'g1', promotion: 'q' }
  );
  assert.deepEqual(
    normalizePremoveMove(board, { from: 'e1', to: 'a1' }, 'w'),
    { from: 'e1', to: 'c1', promotion: 'q' }
  );

  // Visual rook shift when projecting castling premove
  const projected = applyPremoveToBoard(board, { from: 'e1', to: 'g1', promotion: 'q' }, 'w');
  assert.deepEqual(projected.get('g1'), { color: 'w', type: 'k' });
  assert.deepEqual(projected.get('f1'), { color: 'w', type: 'r' });
  assert.equal(projected.get('h1'), undefined);
  assert.equal(projected.get('e1'), undefined);

  // Enqueue king-onto-own-rook premove on Black's turn
  const blackTurn = new Chess('r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R b KQkq - 0 1');
  const queue = new PremoveQueue();
  const res = queue.enqueue(blackTurn, 'w', { from: 'e1', to: 'h1' });
  assert.equal(res.ok, true);
  assert.deepEqual(res.move, { from: 'e1', to: 'g1', promotion: 'q' });

  // Black makes neutral move; castling premove executes legally
  blackTurn.move('a6');
  const exec = queue.dequeueForExecution(blackTurn);
  assert.equal(exec.status, 'execute');
  assert.ok(blackTurn.move(exec.move));
  assert.equal(blackTurn.get('g1')?.type, 'k');
  assert.equal(blackTurn.get('f1')?.type, 'r');
});

test('clears entire remaining queue when first premove becomes illegal due to check', () => {
  // After 1. f3 e5 2. g4, it's Black's turn; White queues 3 premoves
  const chess = new Chess();
  chess.move('f3');
  chess.move('e5');
  chess.move('g4');

  const queue = new PremoveQueue();
  assert.equal(queue.enqueue(chess, 'w', { from: 'd2', to: 'd4' }).ok, true);
  assert.equal(queue.enqueue(chess, 'w', { from: 'b1', to: 'c3' }).ok, true);
  assert.equal(queue.enqueue(chess, 'w', { from: 'h2', to: 'h4' }).ok, true);
  assert.equal(queue.length, 3);

  // Black plays Qh4# (checkmate) -> d2-d4 is illegal, entire queue must clear
  chess.move('Qh4#');
  const result = queue.dequeueForExecution(chess);
  assert.equal(result.status, 'cleared');
  assert.deepEqual(result.illegalMove, { from: 'd2', to: 'd4', promotion: 'q' });
  assert.equal(queue.length, 0);
  assert.equal(queue.isEmpty(), true);
});

test('cancel/clear resets queue and restores projected board to real position', () => {
  const chess = new Chess();
  chess.move('e4');
  const queue = new PremoveQueue();
  queue.enqueue(chess, 'w', { from: 'd2', to: 'd4' });
  queue.enqueue(chess, 'w', { from: 'b1', to: 'c3' });
  assert.equal(queue.length, 2);

  queue.clear();
  assert.equal(queue.length, 0);
  assert.equal(queue.isEmpty(), true);

  const projected = queue.projectBoard(chess, 'w');
  assert.deepEqual(projected.get('d2'), { color: 'w', type: 'p' });
  assert.equal(projected.get('d4'), undefined);
  assert.deepEqual(projected.get('b1'), { color: 'w', type: 'n' });
  assert.equal(projected.get('c3'), undefined);
});

test('enforces maxLength and supports auto-promotion projection and execution', () => {
  // Pawn on e7 ready to promote; Black to move
  const chess = new Chess('4k3/4P3/8/8/8/8/8/4K3 b - - 0 1');
  const queue = new PremoveQueue({ maxLength: 3 });

  assert.equal(queue.enqueue(chess, 'w', { from: 'e7', to: 'e8', promotion: 'q' }).ok, true);
  // Chaining the promoted queen from e8 to e7, then e7 to d7
  assert.equal(queue.enqueue(chess, 'w', { from: 'e8', to: 'e7' }).ok, true);
  assert.equal(queue.enqueue(chess, 'w', { from: 'e7', to: 'd7' }).ok, true);
  // 4th premove exceeds maxLength=3
  const overflow = queue.enqueue(chess, 'w', { from: 'd7', to: 'c7' });
  assert.equal(overflow.ok, false);
  assert.equal(overflow.reason, 'max_length');
  assert.equal(queue.length, 3);

  const projected = queue.projectBoard(chess, 'w');
  assert.deepEqual(projected.get('d7'), { color: 'w', type: 'q' });

  // Black plays Kf7; promotion premove executes legally as Queen
  chess.move('Kf7');
  const exec = queue.dequeueForExecution(chess);
  assert.equal(exec.status, 'execute');
  assert.ok(chess.move(exec.move));
  assert.deepEqual(chess.get('e8'), { color: 'w', type: 'q' });
});
