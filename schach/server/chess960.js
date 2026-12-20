// Standard Scharnagl Chess960 (Fischer Random) position generator (indices 0..959)
const KNIGHT_PLACEMENTS = [
  [0, 1], [0, 2], [0, 3], [0, 4],
  [1, 2], [1, 3], [1, 4],
  [2, 3], [2, 4],
  [3, 4]
];

export const generateChess960BackRank = (index = Math.floor(Math.random() * 960)) => {
  const safe = ((Math.floor(Number(index)) % 960) + 960) % 960;
  const rank = new Array(8).fill(null);

  let n = safe;
  // Light-squared bishop (files 1, 3, 5, 7)
  const b1 = n % 4;
  n = Math.floor(n / 4);
  rank[b1 * 2 + 1] = 'b';

  // Dark-squared bishop (files 0, 2, 4, 6)
  const b2 = n % 4;
  n = Math.floor(n / 4);
  rank[b2 * 2] = 'b';

  // Queen on remaining 6 empty squares
  const q = n % 6;
  n = Math.floor(n / 6);
  const emptyAfterBishops = [];
  for (let i = 0; i < 8; i += 1) {
    if (!rank[i]) emptyAfterBishops.push(i);
  }
  rank[emptyAfterBishops[q]] = 'q';

  // Two knights on remaining 5 empty squares (10 combinations)
  const [k1, k2] = KNIGHT_PLACEMENTS[n % 10];
  const emptyAfterQueen = [];
  for (let i = 0; i < 8; i += 1) {
    if (!rank[i]) emptyAfterQueen.push(i);
  }
  rank[emptyAfterQueen[k1]] = 'n';
  rank[emptyAfterQueen[k2]] = 'n';

  // Remaining 3 squares MUST be Rook - King - Rook in exact order
  const emptyLast = [];
  for (let i = 0; i < 8; i += 1) {
    if (!rank[i]) emptyLast.push(i);
  }
  rank[emptyLast[0]] = 'r';
  rank[emptyLast[1]] = 'k';
  rank[emptyLast[2]] = 'r';

  return { index: safe, rank: rank.join('') };
};

export const generateChess960Fen = (index = Math.floor(Math.random() * 960)) => {
  const { index: safe, rank } = generateChess960BackRank(index);
  const whiteRank = rank.toUpperCase();
  const blackRank = rank;
  // Standard chess.js v1 only supports castling when king sits on e-file and rooks on a/h-files.
  const canStandardCastle = rank[4] === 'k' && rank[0] === 'r' && rank[7] === 'r';
  const castling = canStandardCastle ? 'KQkq' : '-';
  const fen = `${blackRank}/pppppppp/8/8/8/8/PPPPPPPP/${whiteRank} w ${castling} - 0 1`;
  return { index: safe, rank, fen, castling };
};
