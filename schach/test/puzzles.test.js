import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { PUZZLES, computePuzzleElo } from '../client/puzzles.js';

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

test('computePuzzleElo raises rating on solve and lowers on miss', () => {
  const win = computePuzzleElo(1200, 1200, true);
  assert.ok(win.delta > 0 && win.rating > 1200);
  const loss = computePuzzleElo(1200, 1200, false);
  assert.ok(loss.delta < 0 && loss.rating < 1200);
});
