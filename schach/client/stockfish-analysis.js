import { accuracyFor, classifyLoss } from './scoring.js';

const whitePerspective = (score, turn) => ({
  ...score,
  cp: turn === 'w' ? score.cp : -score.cp,
  mate: score.mate === null ? null : (turn === 'w' ? score.mate : -score.mate)
});

export const analyzePgnLocally = async (pgn, { Chess, controller, depth = 12, onProgress = () => {} }) => {
  if (typeof pgn !== 'string' || pgn.trim().length === 0) throw new Error('Paste a PGN game to analyze.');
  if (pgn.length > 200000) throw new Error('PGN is too large to analyze (maximum 200 KB).');

  const imported = new Chess();
  try {
    imported.loadPgn(pgn, { strict: false });
  } catch (error) {
    throw new Error(`Invalid PGN: ${error.message}`);
  }
  const moves = imported.history({ verbose: true });
  if (moves.length === 0) throw new Error('The PGN contains no moves.');
  if (moves.length > 200) throw new Error('PGN exceeds the 200-ply analysis limit.');

  const replay = new Chess();
  const resultMoves = [];
  const evaluations = [];
  let currentPly = 0;

  try {
    await controller.initialize();
    const initialScore = (await controller.search(replay.fen(), { depth })).score;
    if (!initialScore) throw new Error('Stockfish did not report an evaluation for the initial position.');
    evaluations.push(whitePerspective(initialScore, replay.turn()));

    for (let index = 0; index < moves.length; index += 1) {
      currentPly = index + 1;
      const move = moves[index];
      const turn = replay.turn();
      const beforeSearch = await controller.search(replay.fen(), {
        depth,
        onInfo: ({ depth: searchedDepth }) => onProgress({
          ply: currentPly,
          total: moves.length,
          stage: 'best',
          depth: searchedDepth
        })
      });
      const before = beforeSearch.score;
      if (!before) throw new Error('Stockfish did not report a position evaluation.');

      const applied = replay.move({ from: move.from, to: move.to, promotion: move.promotion });
      const uci = `${move.from}${move.to}${move.promotion || ''}`;
      const after = await controller.search(replay.fen(), {
        depth,
        onInfo: ({ depth: searchedDepth }) => onProgress({
          ply: currentPly,
          total: moves.length,
          stage: 'played',
          depth: searchedDepth
        })
      });
      if (!after.score) throw new Error('Stockfish did not report the played-position evaluation.');
      const whiteBefore = whitePerspective(before, turn);
      const whiteAfter = whitePerspective(after.score, replay.turn());
      const moverBestCp = turn === 'w' ? whiteBefore.cp : -whiteBefore.cp;
      const moverPlayedCp = turn === 'w' ? whiteAfter.cp : -whiteAfter.cp;
      const lossCp = Math.max(0, Math.round(moverBestCp - moverPlayedCp));

      resultMoves.push({
        ply: currentPly,
        color: turn,
        san: applied.san,
        uci,
        bestMove: beforeSearch.bestMove,
        evalBefore: whiteBefore,
        evalAfter: whiteAfter,
        lossCp,
        classification: classifyLoss(lossCp)
      });
      evaluations.push(whiteAfter);
      onProgress({ ply: currentPly, total: moves.length, stage: 'done' });
    }
  } finally {
    controller.terminate();
  }

  return {
    result: imported.isCheckmate() ? (imported.turn() === 'w' ? '0-1' : '1-0') : (imported.isDraw() ? '1/2-1/2' : '*'),
    moves: resultMoves,
    evaluations,
    accuracy: { white: accuracyFor(resultMoves, 'w'), black: accuracyFor(resultMoves, 'b') }
  };
};
