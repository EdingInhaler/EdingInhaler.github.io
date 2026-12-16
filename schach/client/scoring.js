export const classifyLoss = (lossCp) => {
  if (lossCp <= 10) return 'Best';
  if (lossCp <= 30) return 'Good';
  if (lossCp <= 70) return 'Inaccuracy';
  if (lossCp <= 150) return 'Mistake';
  return 'Blunder';
};

export const accuracyFor = (moves, color) => {
  const ownMoves = moves.filter((move) => move.color === color);
  if (ownMoves.length === 0) return 100;
  const average = ownMoves.reduce((sum, move) => sum + (100 * Math.exp(-move.lossCp / 400)), 0) / ownMoves.length;
  return Math.round(average * 10) / 10;
};
