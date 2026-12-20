import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { PUZZLES, computePuzzleElo, evaluatePuzzleMove } from '../client/puzzles.js';

test('contains at least 120 unique tactical puzzles with legal FENs and solution sequences', () => {
  assert.ok(PUZZLES.length >= 120, `Expected >= 120 puzzles, got ${PUZZLES.length}`);
  const ids = new Set();
  const fens = new Set();

  for (const puzzle of PUZZLES) {
    assert.ok(!ids.has(puzzle.id), `Duplicate puzzle ID: ${puzzle.id}`);
    ids.add(puzzle.id);
    const normFen = puzzle.fen.split(/\s+/).slice(0, 4).join(' ');
    assert.ok(!fens.has(normFen), `Duplicate puzzle FEN in ${puzzle.id}: ${normFen}`);
    fens.add(normFen);

    const chess = new Chess(puzzle.fen);
    const turn = chess.turn();
    const opp = turn === 'w' ? 'b' : 'w';
    const oppKing = chess.board().flat().find((sq) => sq && sq.type === 'k' && sq.color === opp);
    assert.ok(oppKing, `Missing opponent king in puzzle ${puzzle.id}`);
    assert.equal(
      chess.isAttacked(oppKing.square, turn),
      false,
      `Opponent king already in check at start of puzzle ${puzzle.id} (${puzzle.fen})`
    );
    assert.ok(Array.isArray(puzzle.solution) && puzzle.solution.length > 0, `Empty solution for ${puzzle.id}`);

    for (const uci of puzzle.solution) {
      const move = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || 'q' });
      assert.ok(move, `Illegal move ${uci} in puzzle ${puzzle.id}`);
    }

    if (puzzle.theme === 'mate1') {
      assert.equal(puzzle.solution.length, 1, `${puzzle.id} mate1 length`);
      assert.equal(chess.isCheckmate(), true, `${puzzle.id} should end in checkmate`);
    } else if (puzzle.theme === 'mate2') {
      assert.equal(puzzle.solution.length, 3, `${puzzle.id} mate2 length`);
      assert.equal(chess.isCheckmate(), true, `${puzzle.id} should end in checkmate`);
    } else if (puzzle.theme === 'mate3') {
      assert.equal(puzzle.solution.length, 5, `${puzzle.id} mate3 length`);
      assert.equal(chess.isCheckmate(), true, `${puzzle.id} should end in checkmate`);
    }
  }
});

test('evaluatePuzzleMove accepts all immediate checkmates on m2-06 (f7e8, f7f8, f7g8)', () => {
  const puzzle = PUZZLES.find((p) => p.id === 'm2-06');
  assert.ok(puzzle, 'Missing puzzle m2-06');
  const chess = new Chess(puzzle.fen);

  const step1 = evaluatePuzzleMove(chess, puzzle, 0, { from: 'f2', to: 'f7' });
  assert.equal(step1.status, 'correct_step');
  assert.equal(step1.reply, 'g8h8');
  chess.move({ from: 'f2', to: 'f7' });
  chess.move({ from: 'g8', to: 'h8' });

  for (const to of ['e8', 'f8', 'g8']) {
    const res = evaluatePuzzleMove(chess, puzzle, 2, { from: 'f7', to });
    assert.equal(res.status, 'solved', `Expected f7${to}# to be accepted as solved`);
    assert.equal(res.reason, 'checkmate');
  }

  const wrong = evaluatePuzzleMove(chess, puzzle, 2, { from: 'f7', to: 'h5' });
  assert.equal(wrong.status, 'wrong');

  const illegal = evaluatePuzzleMove(chess, puzzle, 2, { from: 'f7', to: 'a1' });
  assert.equal(illegal.status, 'illegal');
});

test('evaluatePuzzleMove supports altMoves and altSolutions', () => {
  const custom = {
    id: 'alt-test',
    fen: '6k1/5ppp/8/8/8/8/4RPPP/3R2K1 w - - 0 1',
    solution: ['d1d8'],
    altMoves: { 0: ['e2e8'] }
  };
  const chess = new Chess(custom.fen);
  const alt = evaluatePuzzleMove(chess, custom, 0, { from: 'e2', to: 'e8' });
  assert.equal(alt.status, 'solved');

  const customLine = {
    id: 'alt-line',
    fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    solution: ['e2e4'],
    altSolutions: [['d2d4']]
  };
  const start = new Chess(customLine.fen);
  assert.equal(evaluatePuzzleMove(start, customLine, 0, { from: 'd2', to: 'd4' }).status, 'solved');
  assert.equal(evaluatePuzzleMove(start, customLine, 0, { from: 'a2', to: 'a3' }).status, 'wrong');
});

test('computePuzzleElo raises rating on solve and lowers on miss', () => {
  const win = computePuzzleElo(1200, 1200, true);
  assert.ok(win.delta > 0 && win.rating > 1200);
  const loss = computePuzzleElo(1200, 1200, false);
  assert.ok(loss.delta < 0 && loss.rating < 1200);
});
