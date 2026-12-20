export const TIME_CONTROLS = Object.freeze({
  '1+0': { label: 'Bullet 1+0', category: 'bullet', baseSeconds: 60, incrementSeconds: 0 },
  '1+1': { label: 'Bullet 1+1', category: 'bullet', baseSeconds: 60, incrementSeconds: 1 },
  '2+1': { label: 'Bullet 2+1', category: 'bullet', baseSeconds: 120, incrementSeconds: 1 },
  '3+0': { label: 'Blitz 3+0', category: 'blitz', baseSeconds: 180, incrementSeconds: 0 },
  '3+2': { label: 'Blitz 3+2', category: 'blitz', baseSeconds: 180, incrementSeconds: 2 },
  '5+0': { label: 'Blitz 5+0', category: 'blitz', baseSeconds: 300, incrementSeconds: 0 },
  '5+3': { label: 'Blitz 5+3', category: 'blitz', baseSeconds: 300, incrementSeconds: 3 },
  '10+0': { label: 'Rapid 10+0', category: 'rapid', baseSeconds: 600, incrementSeconds: 0 },
  '15+10': { label: 'Rapid 15+10', category: 'rapid', baseSeconds: 900, incrementSeconds: 10 },
  '30+0': { label: 'Rapid 30+0', category: 'rapid', baseSeconds: 1800, incrementSeconds: 0 }
});

export const VALID_CATEGORIES = Object.freeze(['bullet', 'blitz', 'rapid']);

export const categoryForTimeControl = (tcId) => {
  const tc = TIME_CONTROLS[tcId];
  if (tc) return tc.category;
  const match = String(tcId || '').match(/^(\d+)\+(\d+)$/);
  if (!match) return 'blitz';
  const totalEst = Number(match[1]) * 60 + Number(match[2]) * 40;
  if (totalEst < 180) return 'bullet';
  if (totalEst < 600) return 'blitz';
  return 'rapid';
};

export const expectedScore = (ratingA, ratingB) => {
  const a = Number.isFinite(ratingA) ? ratingA : 1200;
  const b = Number.isFinite(ratingB) ? ratingB : 1200;
  return 1 / (1 + Math.pow(10, (b - a) / 400));
};

export const kFactorFor = (rating, gamesPlayed = 0) => {
  if (gamesPlayed < 20) return 40;
  if (rating < 2000) return 24;
  return 16;
};

const clampRating = (value) => Math.max(100, Math.min(3500, Math.round(value)));

export const updateRatings = (whiteRating, blackRating, result, whiteGames = 0, blackGames = 0) => {
  let whiteScore = 0.5;
  if (result === '1-0') whiteScore = 1;
  else if (result === '0-1') whiteScore = 0;
  const blackScore = 1 - whiteScore;

  const wExpected = expectedScore(whiteRating, blackRating);
  const bExpected = expectedScore(blackRating, whiteRating);

  const wK = kFactorFor(whiteRating, whiteGames);
  const bK = kFactorFor(blackRating, blackGames);

  const whiteNew = clampRating(whiteRating + wK * (whiteScore - wExpected));
  const blackNew = clampRating(blackRating + bK * (blackScore - bExpected));

  return {
    whiteNew,
    blackNew,
    whiteDelta: whiteNew - Math.round(whiteRating),
    blackDelta: blackNew - Math.round(blackRating)
  };
};
