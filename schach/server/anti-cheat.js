const MAX_MOVE_SAMPLES = 300;
const BLUR_DEBOUNCE_MS = 500;
const RECENT_BLUR_WINDOW_MS = 15000;
const MAX_BLUR_SPAN_MS = 120000;

export function createPlayerTelemetry() {
  return {
    moveTimesMs: [],
    premoveFlags: [],
    tabSwitches: 0,
    tabSwitchesBeforeMove: 0,
    lastBlurAt: 0,
    lastBlurEventAt: 0,
    totalBlurMs: 0,
    warned: false,
    premoveMoves: 0
  };
}

export function createGameTelemetry() {
  return {
    w: createPlayerTelemetry(),
    b: createPlayerTelemetry()
  };
}

export function recordTelemetryEvent(playerTel, type, now = Date.now()) {
  if (!playerTel) return;
  const ts = Number.isFinite(now) ? now : Date.now();
  if (type === 'visibility_hidden' || type === 'blur') {
    if (playerTel.lastBlurEventAt > 0 && ts - playerTel.lastBlurEventAt < BLUR_DEBOUNCE_MS) {
      playerTel.lastBlurAt = ts;
      return;
    }
    playerTel.tabSwitches += 1;
    playerTel.lastBlurAt = ts;
    playerTel.lastBlurEventAt = ts;
  } else if (type === 'focus') {
    if (playerTel.lastBlurAt > 0) {
      const span = Math.max(0, Math.min(MAX_BLUR_SPAN_MS, ts - playerTel.lastBlurAt));
      playerTel.totalBlurMs += span;
    }
  }
}

export function recordMoveTiming(playerTel, elapsedMs, now = Date.now(), { isPremove = false } = {}) {
  if (!playerTel) return;
  const ts = Number.isFinite(now) ? now : Date.now();
  const safeMs = Math.max(0, Math.round(Number(elapsedMs) || 0));
  playerTel.moveTimesMs.push(safeMs);
  playerTel.premoveFlags.push(Boolean(isPremove));
  if (playerTel.moveTimesMs.length > MAX_MOVE_SAMPLES) {
    playerTel.moveTimesMs.shift();
    playerTel.premoveFlags.shift();
  }
  if (isPremove) {
    playerTel.premoveMoves += 1;
  }
  if (playerTel.lastBlurAt > 0 && ts - playerTel.lastBlurAt <= RECENT_BLUR_WINDOW_MS) {
    playerTel.tabSwitchesBeforeMove += 1;
    playerTel.lastBlurAt = 0;
  } else if (playerTel.lastBlurAt > 0 && ts - playerTel.lastBlurAt > RECENT_BLUR_WINDOW_MS) {
    playerTel.lastBlurAt = 0;
  }
}

export function evaluateFairPlay(playerTel, { category = 'blitz' } = {}) {
  if (!playerTel || !Array.isArray(playerTel.moveTimesMs)) {
    return {
      suspicionScore: 0,
      flagged: false,
      severe: false,
      reasons: [],
      stats: { moves: 0, tabSwitches: 0, tabSwitchesBeforeMove: 0, avgMoveMs: 0, cv: 0 }
    };
  }

  const moves = playerTel.moveTimesMs.length;
  const tabSwitches = Math.max(0, Number(playerTel.tabSwitches) || 0);
  const tabSwitchesBeforeMove = Math.max(0, Number(playerTel.tabSwitchesBeforeMove) || 0);

  // Exclude first 4 opening moves and premoves for cadence/speed analysis
  const sampleTimes = [];
  for (let i = 4; i < moves; i += 1) {
    if (!playerTel.premoveFlags?.[i]) {
      sampleTimes.push(playerTel.moveTimesMs[i]);
    }
  }

  let avgMoveMs = 0;
  let cv = 1;
  if (sampleTimes.length > 0) {
    const sum = sampleTimes.reduce((acc, v) => acc + v, 0);
    avgMoveMs = sum / sampleTimes.length;
    if (sampleTimes.length >= 2 && avgMoveMs > 0) {
      const variance = sampleTimes.reduce((acc, v) => acc + (v - avgMoveMs) ** 2, 0) / sampleTimes.length;
      cv = Math.sqrt(variance) / avgMoveMs;
    }
  }

  let suspicionScore = 0;
  const reasons = [];

  if (moves >= 8) {
    const tabSwitchRatio = tabSwitchesBeforeMove / Math.max(1, moves);
    if (tabSwitchesBeforeMove >= 4 && tabSwitchRatio >= 0.35) {
      const pts = Math.min(45, Math.round(25 + (tabSwitchRatio - 0.35) * 60));
      suspicionScore += pts;
      reasons.push('frequent_tab_switching');
    }
  }

  if (sampleTimes.length >= 10 && avgMoveMs >= 1800 && avgMoveMs <= 18000 && cv < 0.16) {
    suspicionScore += 40;
    reasons.push('robotic_move_cadence');
  }

  if (category !== 'bullet' && sampleTimes.length >= 8) {
    const ultraFastCount = sampleTimes.filter((t) => t < 120).length;
    if (ultraFastCount >= 8) {
      suspicionScore += 35;
      reasons.push('inhuman_move_speed');
    }
  }

  suspicionScore = Math.min(100, suspicionScore);
  return {
    suspicionScore,
    flagged: suspicionScore >= 65,
    severe: suspicionScore >= 85,
    reasons,
    stats: {
      moves,
      tabSwitches,
      tabSwitchesBeforeMove,
      avgMoveMs: Math.round(avgMoveMs),
      cv: Number(cv.toFixed(3))
    }
  };
}
