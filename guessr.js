/* =========================================================
   TerfensGuessr – Spiel-Logik, Punkte-System & Zwei-Klick-Lader
   ========================================================= */

const GUESSR_CONFIG = {
  ROUNDS_PER_GAME: 5,
  MAX_ROUND_POINTS: 5000,
  PERFECT_RADIUS_M: 25,
  DECAY_SCALE_M: 850,
  HINT_PENALTY: 400,
  PRO_TIMER_SEC: 45,
  NMPZ_TIMER_SEC: 60,
  STATS_KEY: "terfens-guessr-stats-v1",
  DAILY_KEY: "terfens-guessr-daily-v1",
  NICK_KEY: "terfens-guessr-nick-v1",
  RECENT_KEY: "terfens-guessr-recent-v1",
  RECENT_MAX: 60,
  MIN_ROUND_DISTANCE_M: 250,
  LIVE_ROUND_TIMEOUT_MS: 2200,
  CODE_ALPHABET: "23456789ABCDEFGHJKMNPQRSTUVWXYZ",
  API_BASE: "https://guessr-api.terfens.me",
  WS_URL: "wss://guessr-api.terfens.me/ws",
  CENTER: [47.3258, 11.6465],
  MAP_BOUNDS: [
    [47.295, 11.585],
    [47.362, 11.712]
  ],
  SPOTS_URL: "assets/data/terfens-spots.json",
  BOUNDARY_URL: "assets/data/terfens-boundary.json"
};

function haversineMeters(lat1, lng1, lat2, lng2) {
  const aLat = Number(lat1);
  const aLng = Number(lng1);
  const bLat = Number(lat2);
  const bLng = Number(lng2);
  if (![aLat, aLng, bLat, bLng].every(Number.isFinite)) {
    return Infinity;
  }
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const p1 = toRad(aLat);
  const p2 = toRad(bLat);
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(p1) * Math.cos(p2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function calculateGuessScore(distanceMeters, opts = {}) {
  if (opts && opts.timedOut && (distanceMeters === null || distanceMeters === undefined || !Number.isFinite(distanceMeters))) {
    return 0;
  }
  const d = Number(distanceMeters);
  if (!Number.isFinite(d) || d < 0) return 0;

  let base = GUESSR_CONFIG.MAX_ROUND_POINTS;
  if (d > GUESSR_CONFIG.PERFECT_RADIUS_M) {
    base = Math.round(
      GUESSR_CONFIG.MAX_ROUND_POINTS *
        Math.exp(-(d - GUESSR_CONFIG.PERFECT_RADIUS_M) / GUESSR_CONFIG.DECAY_SCALE_M)
    );
  }
  base = Math.max(0, Math.min(GUESSR_CONFIG.MAX_ROUND_POINTS, base));
  if (opts && opts.hintUsed) {
    base = Math.max(0, base - GUESSR_CONFIG.HINT_PENALTY);
  }
  return base;
}

function getScoreEmoji(points) {
  const p = Number(points) || 0;
  if (p >= 4200) return "🟩";
  if (p >= 2500) return "🟨";
  if (p >= 1000) return "🟧";
  return "🟥";
}

function getRankTitle(totalScore) {
  const s = Number(totalScore) || 0;
  if (s >= 22500) return "Terfens-Legende";
  if (s >= 18500) return "Dorfkenner";
  if (s >= 13500) return "Inntal-Entdecker";
  if (s >= 7500) return "Zugereister";
  return "Touri auf Durchreise";
}

function getRoundFeedbackBadge(points, timedOut = false) {
  if (timedOut) return "Zeit abgelaufen!";
  const p = Number(points) || 0;
  if (p >= 4850) return "Volltreffer!";
  if (p >= 4000) return "Fast punktgenau!";
  if (p >= 2800) return "Sehr stark!";
  if (p >= 1500) return "Richtung stimmt!";
  if (p > 0) return "Knapp daneben";
  return "Weit verfehlt";
}

function formatDistanceDe(meters) {
  const m = Number(meters);
  if (!Number.isFinite(m) || m < 0) return "Kein Tipp";
  if (m < 1000) return `${Math.round(m)} m`;
  return `${(m / 1000).toFixed(2).replace(".", ",")} km`;
}

function formatPointsDe(points) {
  const n = Math.max(0, Math.round(Number(points) || 0));
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

function formatDateKeyReadable(dateKey) {
  const m = String(dateKey || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return String(dateKey || "");
  return `${m[3]}.${m[2]}.${m[1]}`;
}

function getLocalDateKeyDe(nowDate = new Date()) {
  const d = nowDate instanceof Date && !Number.isNaN(nowDate.getTime()) ? nowDate : new Date();
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Vienna",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).formatToParts(d);
    const y = parts.find((p) => p.type === "year")?.value;
    const m = parts.find((p) => p.type === "month")?.value;
    const day = parts.find((p) => p.type === "day")?.value;
    if (y && m && day) return `${y}-${m}-${day}`;
  } catch (_) {
    // fallback to local date below
  }
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function hashSeedString(str) {
  const s = String(str || "");
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seededRng(seedStr) {
  let state = hashSeedString(seedStr) || 1;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleWithRng(list, rng) {
  const copy = list.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function pickRoundSpots(spots, count = 5, seedStr = null, options = {}) {
  if (!Array.isArray(spots) || spots.length === 0) return [];
  const districtFilter =
    options && typeof options.district === "string" && options.district !== "all" ? options.district : "";
  const valid = spots.filter(
    (s) =>
      s &&
      typeof s.panoId === "string" &&
      Number.isFinite(Number(s.lat)) &&
      Number.isFinite(Number(s.lng)) &&
      (!districtFilter || s.district === districtFilter)
  );
  const targetCount = Math.max(0, Math.min(Number(count) || 5, valid.length));
  if (targetCount === 0) return [];

  const rng = seedStr ? seededRng(String(seedStr)) : Math.random;
  const minDistOpt =
    options && Number.isFinite(Number(options.minDistanceMeters))
      ? Number(options.minDistanceMeters)
      : GUESSR_CONFIG.MIN_ROUND_DISTANCE_M;

  let recentSet = new Set();
  if (!seedStr && options && options.recentPanoIds) {
    recentSet = new Set(Array.from(options.recentPanoIds).map(String));
  }
  const filtered = recentSet.size > 0 ? valid.filter((s) => !recentSet.has(s.panoId)) : valid;
  const pool = filtered.length >= targetCount ? filtered : valid;

  const chosen = [];
  const chosenIds = new Set();
  const passes = minDistOpt > 0 ? [minDistOpt, Math.round(minDistOpt / 2), 0] : [0];

  const buildCellBuckets = (items, deterministic) => {
    const ordered = deterministic
      ? items.slice().sort((a, b) => String(a.panoId).localeCompare(String(b.panoId)))
      : items.slice();
    const cells = new Map();
    for (const spot of ordered) {
      const key = `${Math.floor(Number(spot.lat) / 0.0027)}:${Math.floor(Number(spot.lng) / 0.0038)}`;
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(spot);
    }
    const cellBuckets = Array.from(cells.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([, list]) => shuffleWithRng(list, rng));
    return shuffleWithRng(cellBuckets, rng);
  };

  // Im Freien Spiel (ohne Seed & ohne Ortsteil-Filter) ausgewogen über alle Ortsteile ziehen
  const byDistrict = new Map();
  if (!seedStr && !districtFilter) {
    for (const spot of pool) {
      const distName = spot.district || "__default__";
      if (!byDistrict.has(distName)) byDistrict.set(distName, []);
      byDistrict.get(distName).push(spot);
    }
  }

  if (!seedStr && !districtFilter && byDistrict.size > 1) {
    const districtBuckets = shuffleWithRng(Array.from(byDistrict.keys()), rng).map((distName) =>
      buildCellBuckets(byDistrict.get(distName), false)
    );

    for (const minDist of passes) {
      if (chosen.length >= targetCount) break;
      let progress = true;
      while (chosen.length < targetCount && progress) {
        progress = false;
        for (const buckets of districtBuckets) {
          if (chosen.length >= targetCount) break;
          let pickedInDistrict = false;
          for (const bucket of buckets) {
            const candidateIdx = bucket.findIndex((cand) => {
              if (chosenIds.has(cand.panoId)) return false;
              if (minDist <= 0) return true;
              return chosen.every((picked) => haversineMeters(cand.lat, cand.lng, picked.lat, picked.lng) >= minDist);
            });
            if (candidateIdx !== -1) {
              const picked = bucket.splice(candidateIdx, 1)[0];
              chosen.push(picked);
              chosenIds.add(picked.panoId);
              progress = true;
              pickedInDistrict = true;
              break;
            }
          }
          if (pickedInDistrict) continue;
        }
      }
    }
  } else {
    const shuffledBuckets = buildCellBuckets(pool, Boolean(seedStr));
    for (const minDist of passes) {
      if (chosen.length >= targetCount) break;
      let progress = true;
      while (chosen.length < targetCount && progress) {
        progress = false;
        for (const bucket of shuffledBuckets) {
          if (chosen.length >= targetCount) break;
          const candidateIdx = bucket.findIndex((cand) => {
            if (chosenIds.has(cand.panoId)) return false;
            if (minDist <= 0) return true;
            return chosen.every((picked) => haversineMeters(cand.lat, cand.lng, picked.lat, picked.lng) >= minDist);
          });
          if (candidateIdx !== -1) {
            const picked = bucket.splice(candidateIdx, 1)[0];
            chosen.push(picked);
            chosenIds.add(picked.panoId);
            progress = true;
          }
        }
      }
    }
  }

  return chosen.slice(0, targetCount).map((spot) => ({
    spot,
    heading: Math.floor(rng() * 360)
  }));
}

function buildStreetViewEmbedUrl(spot, heading) {
  if (!spot || typeof spot !== "object") return null;
  const panoId = String(spot.panoId || "").trim();
  if (!/^[A-Za-z0-9_-]{15,64}$/.test(panoId)) return null;
  const lat = Number(spot.lat);
  const lng = Number(spot.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const rawHeading = Number.isFinite(Number(heading)) ? Number(heading) : Number(spot.heading) || 0;
  const h = ((Math.round(rawHeading) % 360) + 360) % 360;
  return (
    "https://www.google.com/maps/embed?pb=!4v1700000000000!6m8!1m7!1s" +
    panoId +
    "!2m2!1d" +
    lat.toFixed(6) +
    "!2d" +
    lng.toFixed(6) +
    "!3f" +
    h +
    "!4f0!5f0.7820865974627469!5m2!1sde!2sat"
  );
}

function buildGoogleMapsExternalUrl(spot, heading) {
  if (!spot || typeof spot !== "object") return "https://www.google.com/maps";
  const panoId = String(spot.panoId || "").trim();
  const lat = Number(spot.lat);
  const lng = Number(spot.lng);
  if (!/^[A-Za-z0-9_-]{15,64}$/.test(panoId) || !Number.isFinite(lat) || !Number.isFinite(lng)) {
    return "https://www.google.com/maps";
  }
  const rawHeading = Number.isFinite(Number(heading)) ? Number(heading) : Number(spot.heading) || 0;
  const h = ((Math.round(rawHeading) % 360) + 360) % 360;
  return (
    "https://www.google.com/maps/@?api=1&map_action=pano&pano=" +
    encodeURIComponent(panoId) +
    "&viewpoint=" +
    lat.toFixed(6) +
    "," +
    lng.toFixed(6) +
    "&heading=" +
    h +
    "&pitch=0&fov=80"
  );
}

function buildShareText(params = {}) {
  const mode = params.mode === "daily" ? "daily" : params.mode === "duel" ? "duel" : "free";
  const diffMap = { normal: "Normal", pro: "Profi", nmpz: "Standbild" };
  const diffLabel = diffMap[params.difficulty] || "Normal";
  const dateLabel = params.dateKey ? ` ${formatDateKeyReadable(params.dateKey)}` : "";
  const districtLabel =
    mode === "free" && params.district && params.district !== "all" ? ` · ${params.district}` : "";
  const modeHeader =
    mode === "daily"
      ? `Tages-Challenge${dateLabel}`
      : mode === "duel"
        ? "Freunde-Duell"
        : `Freies Spiel${districtLabel}`;
  const totalScore = formatPointsDe(params.totalScore || 0);
  const maxScore = formatPointsDe(params.maxScore || GUESSR_CONFIG.ROUNDS_PER_GAME * GUESSR_CONFIG.MAX_ROUND_POINTS);
  const rank = getRankTitle(params.totalScore || 0);
  const emojis = Array.isArray(params.rounds)
    ? params.rounds.map((r) => getScoreEmoji(r && r.points)).join("")
    : "";

  return [
    `TerfensGuessr 🏔️ (${modeHeader} · ${diffLabel})`,
    `Ergebnis: ${totalScore} / ${maxScore} Pkt. · ${rank}`,
    emojis,
    "https://terfens.me/guessr.html"
  ]
    .filter(Boolean)
    .join("\n");
}

function diffDateKeysDays(prevKey, nextKey) {
  const m1 = String(prevKey || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const m2 = String(nextKey || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m1 || !m2) return null;
  const t1 = Date.UTC(Number(m1[1]), Number(m1[2]) - 1, Number(m1[3]));
  const t2 = Date.UTC(Number(m2[1]), Number(m2[2]) - 1, Number(m2[3]));
  return Math.round((t2 - t1) / 86400000);
}

function computeNextDailyStreak(prevStreak, prevDateKey, currentDateKey) {
  const base = Math.max(0, Number(prevStreak) || 0);
  if (!currentDateKey) return base;
  const diff = diffDateKeysDays(prevDateKey, currentDateKey);
  if (diff === 0) return Math.max(1, base);
  if (diff === 1) return base + 1;
  return 1;
}

function getActiveDailyStreak(stats, todayKey) {
  if (!stats || !stats.lastDailyDate) return 0;
  const diff = diffDateKeysDays(stats.lastDailyDate, todayKey);
  if (diff === 0 || diff === 1) return Math.max(0, Number(stats.dailyStreak) || 0);
  return 0;
}

function getBestDistrictStat(districtTotals) {
  if (!districtTotals || typeof districtTotals !== "object") return null;
  let best = null;
  for (const [district, entry] of Object.entries(districtTotals)) {
    if (!entry || !(Number(entry.rounds) > 0)) continue;
    const rounds = Number(entry.rounds);
    const avgPoints = (Number(entry.pointsSum) || 0) / rounds;
    if (
      !best ||
      avgPoints > best.avgPoints ||
      (avgPoints === best.avgPoints && rounds > best.rounds)
    ) {
      best = { district, avgPoints, rounds };
    }
  }
  return best;
}

function normalizeGuessrRoomCode(raw) {
  if (typeof raw !== "string") return "";
  const cleaned = raw.toUpperCase().replace(/[\s\-_]+/g, "");
  if (cleaned.length !== 6) return "";
  for (let i = 0; i < cleaned.length; i += 1) {
    if (!GUESSR_CONFIG.CODE_ALPHABET.includes(cleaned[i])) return "";
  }
  return cleaned;
}

function formatGuessrRoomCode(code) {
  const normalized = normalizeGuessrRoomCode(code);
  if (!normalized) return "";
  return `${normalized.slice(0, 3)}-${normalized.slice(3, 6)}`;
}

const GUESSR_DEFAULT_NICKS = [
  "Terfner",
  "Vomperbachler",
  "Weißlahner",
  "Umlberger",
  "Neu-Terfner",
  "Maria-Larch",
  "Schluchter",
  "Eggener",
  "Inntaler",
  "Karwendler",
  "Badesee-Fan",
  "Larch-Späher",
  "Eichat-Kenner",
  "Planeten-Läufer",
  "Dorf-Späher",
  "Vomper-Blick"
];

function pickRandomGuessrNickname(exclude = "", rng = Math.random) {
  const excludeKey = String(exclude || "").trim().toLowerCase();
  const pool = GUESSR_DEFAULT_NICKS.filter((name) => name.toLowerCase() !== excludeKey);
  const list = pool.length > 0 ? pool : GUESSR_DEFAULT_NICKS;
  const idx = Math.floor(rng() * list.length);
  return list[Math.max(0, Math.min(list.length - 1, idx))] || "Terfner";
}

function sanitizeGuessrNickname(input, fallback = "Terfner") {
  if (typeof input !== "string") return fallback;
  const cleaned = input
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/[<>&"'`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const chars = Array.from(cleaned).slice(0, 16).join("").trim();
  return chars.length > 0 ? chars : fallback;
}

function buildGuessrDuelInviteUrl(code, origin = "https://terfens.me") {
  const cleanCode = normalizeGuessrRoomCode(code);
  const cleanOrigin = String(origin || "https://terfens.me").replace(/\/+$/, "");
  if (!cleanCode) return `${cleanOrigin}/guessr.html`;
  return `${cleanOrigin}/guessr.html?room=${cleanCode}`;
}

function initTerfensGuessr() {
  const lobbyEl = document.getElementById("guessr-lobby");
  const duelLobbyEl = document.getElementById("guessr-duel-lobby");
  const stageEl = document.getElementById("guessr-stage");
  const resultEl = document.getElementById("guessr-round-result");
  const summaryEl = document.getElementById("guessr-summary");
  if (!lobbyEl || !stageEl || !resultEl || !summaryEl) return;

  const startBtn = document.getElementById("guessr-start-btn");
  const lobbyErrorEl = document.getElementById("guessr-lobby-error");
  const lobbyBestEl = document.getElementById("lobby-stat-best");
  const lobbyGamesEl = document.getElementById("lobby-stat-games");
  const lobbyPoolEl = document.getElementById("lobby-stat-pool");
  const lobbyStreakEl = document.getElementById("lobby-stat-streak");
  const lobbyAvgDistEl = document.getElementById("lobby-stat-avg-dist");
  const lobbyBestDistrictEl = document.getElementById("lobby-stat-best-district");
  const lobbyDailyBannerEl = document.getElementById("lobby-daily-banner");
  const modeBtns = Array.from(document.querySelectorAll("[data-mode]"));
  const diffBtns = Array.from(document.querySelectorAll("[data-difficulty]"));
  const districtSelectEl = document.getElementById("guessr-district-select");

  const dailyBoardLoadBtn = document.getElementById("daily-board-load-btn");
  const dailyBoardStatusEl = document.getElementById("daily-board-status");
  const dailyBoardListEl = document.getElementById("daily-board-list");
  const nickInputEl = document.getElementById("guessr-nick-input");
  const nickShuffleBtn = document.getElementById("guessr-nick-shuffle-btn");
  const duelInviteBannerEl = document.getElementById("duel-invite-banner");
  const duelCreateBtn = document.getElementById("duel-create-btn");
  const duelJoinCodeEl = document.getElementById("duel-join-code");
  const duelJoinBtn = document.getElementById("duel-join-btn");
  const duelEntryErrorEl = document.getElementById("duel-entry-error");

  const duelLobbyCodeEl = document.getElementById("duel-lobby-code");
  const duelCopyCodeBtn = document.getElementById("duel-copy-code-btn");
  const duelShareBtn = document.getElementById("duel-share-btn");
  const duelInviteUrlEl = document.getElementById("duel-invite-url");
  const duelDifficultySelectEl = document.getElementById("duel-difficulty-select");
  const duelPlayersListEl = document.getElementById("duel-players-list");
  const duelLobbyHintEl = document.getElementById("duel-lobby-hint");
  const duelLobbyErrorEl = document.getElementById("duel-lobby-error");
  const duelLeaveBtn = document.getElementById("duel-leave-btn");
  const duelReadyBtn = document.getElementById("duel-ready-btn");
  const duelStartBtn = document.getElementById("duel-start-btn");

  const svMount = document.getElementById("sv-mount");
  const nmpzLockEl = document.getElementById("sv-nmpz-lock");
  const hudRoundEl = document.getElementById("hud-round-label");
  const hudScoreEl = document.getElementById("hud-score-label");
  const hudDotsEl = document.getElementById("hud-round-dots");
  const hudModeBadgeEl = document.getElementById("hud-mode-badge");
  const hudTimerBadgeEl = document.getElementById("hud-timer-badge");
  const resetBtn = document.getElementById("sv-reset-btn");
  const hintBtn = document.getElementById("sv-hint-btn");
  const quitBtn = document.getElementById("sv-quit-btn");
  const hintBannerEl = document.getElementById("guessr-hint-banner");

  const mobileMapToggleBtn = document.getElementById("guess-mobile-toggle");
  const guessMapPanel = document.getElementById("guess-map-panel");
  const guessMapExpandBtn = document.getElementById("guess-map-expand-btn");
  const guessMapCloseBtn = document.getElementById("guess-map-close-btn");
  const guessMapStatusEl = document.getElementById("guess-map-status");
  const guessSubmitBtn = document.getElementById("guess-submit-btn");

  const resultPointsEl = document.getElementById("result-points");
  const resultBadgeEl = document.getElementById("result-feedback-badge");
  const resultDistEl = document.getElementById("result-distance");
  const resultMeterEl = document.getElementById("result-meter-fill");
  const resultSpotLabelEl = document.getElementById("result-spot-label");
  const resultSpotSubEl = document.getElementById("result-spot-sub");
  const resultMapsLinkEl = document.getElementById("result-maps-link");
  const resultNextBtn = document.getElementById("result-next-btn");
  const duelRoundPanelEl = document.getElementById("duel-round-panel");
  const duelRoundStatusEl = document.getElementById("duel-round-status");
  const duelRoundBoardEl = document.getElementById("duel-round-board");

  const summaryTotalEl = document.getElementById("summary-total-points");
  const summaryRankEl = document.getElementById("summary-rank-title");
  const summaryHighscoreEl = document.getElementById("summary-highscore-pill");
  const summaryModePillEl = document.getElementById("summary-mode-pill");
  const summaryRoundListEl = document.getElementById("summary-round-list");
  const dailySubmitBoxEl = document.getElementById("daily-submit-box");
  const dailySubmitNickEl = document.getElementById("daily-submit-nick");
  const dailyNickShuffleBtn = document.getElementById("daily-nick-shuffle-btn");
  const dailySubmitBtn = document.getElementById("daily-submit-btn");
  const dailySubmitStatusEl = document.getElementById("daily-submit-status");
  const summaryDailyBoardEl = document.getElementById("summary-daily-board");
  const duelSummaryBoxEl = document.getElementById("duel-summary-box");
  const duelSummaryStatusEl = document.getElementById("duel-summary-status");
  const duelFinalBoardEl = document.getElementById("duel-final-board");
  const duelRematchBtn = document.getElementById("duel-rematch-btn");
  const summaryShareBtn = document.getElementById("summary-share-btn");
  const summaryReplayBtn = document.getElementById("summary-replay-btn");
  const summaryLobbyBtn = document.getElementById("summary-lobby-btn");

  let spotsCache = null;
  let boundaryCache = null;
  let dataLoadPromise = null;

  let guessMap = null;
  let guessMarker = null;
  let guessBoundaryLayer = null;

  let resultMap = null;
  let resultLayerGroup = null;
  let resultBoundaryLayer = null;

  let summaryMap = null;
  let summaryLayerGroup = null;
  let summaryBoundaryLayer = null;

  let selectedMode = "free";
  let selectedDifficulty = "normal";
  let selectedDistrict = "all";
  let timerInterval = null;
  let timeRemaining = 0;

  let game = null;
  let dailySubmittedForKey = "";

  const duel = {
    ws: null,
    playerId: null,
    room: null,
    queue: [],
    lastStandings: []
  };

  const diffLabels = { normal: "Normal", pro: "Profi", nmpz: "Standbild" };

  function defaultStats() {
    return {
      gamesPlayed: 0,
      bestScore: 0,
      bestDailyScore: 0,
      dailyStreak: 0,
      lastDailyDate: "",
      totalDistanceSum: 0,
      totalDistanceRounds: 0,
      districtTotals: {}
    };
  }

  function readStats() {
    try {
      const raw = localStorage.getItem(GUESSR_CONFIG.STATS_KEY);
      if (!raw) return defaultStats();
      const parsed = JSON.parse(raw);
      return {
        gamesPlayed: Number(parsed.gamesPlayed) || 0,
        bestScore: Number(parsed.bestScore) || 0,
        bestDailyScore: Number(parsed.bestDailyScore) || 0,
        dailyStreak: Number(parsed.dailyStreak) || 0,
        lastDailyDate: typeof parsed.lastDailyDate === "string" ? parsed.lastDailyDate : "",
        totalDistanceSum: Number(parsed.totalDistanceSum) || 0,
        totalDistanceRounds: Number(parsed.totalDistanceRounds) || 0,
        districtTotals:
          parsed.districtTotals && typeof parsed.districtTotals === "object" && !Array.isArray(parsed.districtTotals)
            ? parsed.districtTotals
            : {}
      };
    } catch (_) {
      return defaultStats();
    }
  }

  function writeStats(stats) {
    try {
      localStorage.setItem(GUESSR_CONFIG.STATS_KEY, JSON.stringify(stats));
    } catch (_) {}
  }

  function readDailyResult() {
    try {
      const raw = localStorage.getItem(GUESSR_CONFIG.DAILY_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && parsed.dateKey === getLocalDateKeyDe() ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function writeDailyResult(record) {
    try {
      localStorage.setItem(GUESSR_CONFIG.DAILY_KEY, JSON.stringify(record));
    } catch (_) {}
  }

  function readRecentPanoIds() {
    try {
      const raw = localStorage.getItem(GUESSR_CONFIG.RECENT_KEY);
      if (!raw) return new Set();
      const arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return new Set();
      return new Set(arr.filter((id) => typeof id === "string" && /^[A-Za-z0-9_-]{15,64}$/.test(id)).slice(-GUESSR_CONFIG.RECENT_MAX));
    } catch (_) {
      return new Set();
    }
  }

  function recordRecentPanoIds(rounds) {
    if (!Array.isArray(rounds) || rounds.length === 0) return;
    try {
      const prev = Array.from(readRecentPanoIds());
      const next = prev.slice();
      for (const r of rounds) {
        const pid = r && r.spot && typeof r.spot.panoId === "string" ? r.spot.panoId : "";
        if (!pid) continue;
        const idx = next.indexOf(pid);
        if (idx !== -1) next.splice(idx, 1);
        next.push(pid);
      }
      localStorage.setItem(GUESSR_CONFIG.RECENT_KEY, JSON.stringify(next.slice(-GUESSR_CONFIG.RECENT_MAX)));
    } catch (_) {}
  }

  function isValidRoundEntry(entry) {
    if (!entry || typeof entry !== "object" || !entry.spot || typeof entry.spot !== "object") return false;
    const s = entry.spot;
    return (
      typeof s.panoId === "string" &&
      /^[A-Za-z0-9_-]{15,64}$/.test(s.panoId) &&
      Number.isFinite(Number(s.lat)) &&
      Number.isFinite(Number(s.lng)) &&
      typeof s.label === "string" &&
      typeof s.district === "string" &&
      buildStreetViewEmbedUrl(s, entry.heading) !== null
    );
  }

  async function fetchLiveFreeRounds(excludePanoIds) {
    if (typeof fetch !== "function") return null;
    let controller = null;
    let timer = null;
    try {
      const params = new URLSearchParams({ mode: "free", live: "1" });
      const excludeList = Array.from(excludePanoIds || []).slice(-GUESSR_CONFIG.RECENT_MAX);
      if (excludeList.length > 0) {
        params.set("exclude", excludeList.join(","));
      }
      const fetchOpts = { referrerPolicy: "strict-origin-when-cross-origin" };
      if (typeof AbortController === "function") {
        controller = new AbortController();
        fetchOpts.signal = controller.signal;
        timer = window.setTimeout(() => controller.abort(), GUESSR_CONFIG.LIVE_ROUND_TIMEOUT_MS);
      }
      const res = await fetch(`${GUESSR_CONFIG.API_BASE}/api/rounds?${params.toString()}`, fetchOpts);
      if (!res.ok) return null;
      const json = await res.json();
      if (!json || !json.ok || !Array.isArray(json.rounds) || json.rounds.length !== GUESSR_CONFIG.ROUNDS_PER_GAME) {
        return null;
      }
      if (!json.rounds.every(isValidRoundEntry)) return null;
      if (lobbyPoolEl && Number.isFinite(Number(json.poolSize)) && Number(json.poolSize) > 0) {
        lobbyPoolEl.textContent = `${Number(json.poolSize)} Orte · ganz Terfens`;
      }
      return json.rounds;
    } catch (_) {
      return null;
    } finally {
      if (timer !== null) {
        window.clearTimeout(timer);
      }
    }
  }

  function updatePoolLabel() {
    if (!lobbyPoolEl) return;
    const activeDist = selectedMode === "free" && selectedDistrict !== "all" ? selectedDistrict : "";
    if (Array.isArray(spotsCache) && spotsCache.length > 0) {
      if (activeDist) {
        const count = spotsCache.filter((s) => s && s.district === activeDist).length;
        lobbyPoolEl.textContent = `${count} Orte · ${activeDist}`;
      } else {
        lobbyPoolEl.textContent = `${spotsCache.length} Orte · ganz Terfens`;
      }
    } else {
      lobbyPoolEl.textContent = activeDist || "Ganz Terfens";
    }
  }

  function refreshLobbyStats() {
    const stats = readStats();
    if (lobbyBestEl) {
      lobbyBestEl.textContent = stats.bestScore > 0 ? `${formatPointsDe(stats.bestScore)} / 25.000` : "– / 25.000";
    }
    if (lobbyGamesEl) {
      lobbyGamesEl.textContent = String(stats.gamesPlayed);
    }
    if (lobbyStreakEl) {
      const streak = getActiveDailyStreak(stats, getLocalDateKeyDe());
      lobbyStreakEl.textContent = streak === 1 ? "1 Tag" : `${streak} Tage`;
    }
    if (lobbyAvgDistEl) {
      lobbyAvgDistEl.textContent =
        stats.totalDistanceRounds > 0
          ? formatDistanceDe(stats.totalDistanceSum / stats.totalDistanceRounds)
          : "–";
    }
    if (lobbyBestDistrictEl) {
      const bestDist = getBestDistrictStat(stats.districtTotals);
      if (bestDist) {
        lobbyBestDistrictEl.textContent = bestDist.district;
        lobbyBestDistrictEl.title = `Ø ${formatPointsDe(bestDist.avgPoints)} Pkt. (${bestDist.rounds} Runden)`;
      } else {
        lobbyBestDistrictEl.textContent = "–";
        lobbyBestDistrictEl.removeAttribute("title");
      }
    }
    updatePoolLabel();
    const daily = readDailyResult();
    if (lobbyDailyBannerEl) {
      if (daily) {
        lobbyDailyBannerEl.hidden = false;
        lobbyDailyBannerEl.textContent =
          `Tages-Challenge heute (${formatDateKeyReadable(daily.dateKey)}) abgeschlossen: ` +
          `${formatPointsDe(daily.totalScore)} / 25.000 Pkt. (${getRankTitle(daily.totalScore)})`;
      } else {
        lobbyDailyBannerEl.hidden = true;
        lobbyDailyBannerEl.textContent = "";
      }
    }
  }

  function ensureLocalData() {
    if (spotsCache && boundaryCache) {
      return Promise.resolve({ spots: spotsCache, boundary: boundaryCache });
    }
    if (dataLoadPromise) return dataLoadPromise;

    dataLoadPromise = Promise.all([
      fetch(GUESSR_CONFIG.SPOTS_URL).then((res) => {
        if (!res.ok) throw new Error("Orte konnten nicht geladen werden");
        return res.json();
      }),
      fetch(GUESSR_CONFIG.BOUNDARY_URL).then((res) => {
        if (!res.ok) return [];
        return res.json();
      }).catch(() => [])
    ])
      .then(([spots, boundary]) => {
        spotsCache = Array.isArray(spots) ? spots : [];
        boundaryCache = Array.isArray(boundary) ? boundary : [];
        updatePoolLabel();
        return { spots: spotsCache, boundary: boundaryCache };
      })
      .catch((err) => {
        dataLoadPromise = null;
        throw err;
      });

    return dataLoadPromise;
  }

  function stopRoundTimer() {
    if (timerInterval) {
      window.clearInterval(timerInterval);
      timerInterval = null;
    }
  }

  function formatTimer(seconds) {
    const s = Math.max(0, Math.floor(seconds));
    const min = Math.floor(s / 60);
    const sec = String(s % 60).padStart(2, "0");
    return `${min}:${sec}`;
  }

  function renderTimerBadge() {
    if (!hudTimerBadgeEl) return;
    if (!game || game.difficulty === "normal") {
      hudTimerBadgeEl.hidden = true;
      return;
    }
    hudTimerBadgeEl.hidden = false;
    hudTimerBadgeEl.textContent = formatTimer(timeRemaining);
    hudTimerBadgeEl.classList.toggle("is-warn", timeRemaining <= 15 && timeRemaining > 7);
    hudTimerBadgeEl.classList.toggle("is-critical", timeRemaining <= 7);
  }

  function showSection(sectionEl) {
    lobbyEl.hidden = sectionEl !== lobbyEl;
    if (duelLobbyEl) duelLobbyEl.hidden = sectionEl !== duelLobbyEl;
    stageEl.hidden = sectionEl !== stageEl;
    resultEl.hidden = sectionEl !== resultEl;
    summaryEl.hidden = sectionEl !== summaryEl;
    if (typeof window !== "undefined" && typeof window.scrollTo === "function") {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }

  function createDivPin(className, labelText) {
    return L.divIcon({
      className: "",
      html: `<span class="${className}">${labelText}</span>`,
      iconSize: [24, 24],
      iconAnchor: [12, 12],
      popupAnchor: [0, -14]
    });
  }

  function addBoundaryPolygon(mapInstance) {
    if (!mapInstance || !Array.isArray(boundaryCache) || boundaryCache.length < 3) return null;
    return L.polygon(boundaryCache, {
      color: "#5cd390",
      weight: 2,
      opacity: 0.75,
      dashArray: "6 5",
      fillColor: "#226b44",
      fillOpacity: 0.06,
      interactive: false
    }).addTo(mapInstance);
  }

  function createBaseTileLayer() {
    return L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 18,
      minZoom: 12,
      attribution: "&copy; OpenStreetMap"
    });
  }

  function ensureGuessMap() {
    if (typeof L === "undefined") {
      throw new Error("Kartenbibliothek (Leaflet) konnte nicht initialisiert werden.");
    }
    if (!guessMap) {
      guessMap = L.map("guess-map", {
        center: GUESSR_CONFIG.CENTER,
        zoom: 13,
        minZoom: 12,
        maxZoom: 18,
        maxBounds: GUESSR_CONFIG.MAP_BOUNDS,
        maxBoundsViscosity: 0.8,
        zoomControl: true
      });
      createBaseTileLayer().addTo(guessMap);
      guessBoundaryLayer = addBoundaryPolygon(guessMap);

      guessMap.on("click", (ev) => {
        if (!game || stageEl.hidden) return;
        const { lat, lng } = ev.latlng;
        game.userGuess = { lat, lng };
        if (!guessMarker) {
          guessMarker = L.marker([lat, lng], {
            icon: createDivPin("guessr-pin-user", "●")
          }).addTo(guessMap);
        } else {
          guessMarker.setLatLng([lat, lng]);
        }
        if (guessMapStatusEl) {
          guessMapStatusEl.textContent = "Pin gesetzt · Bereit zum Abgeben";
          guessMapStatusEl.classList.add("is-ready");
        }
        if (guessSubmitBtn) {
          guessSubmitBtn.disabled = false;
        }
      });
    } else if (!guessBoundaryLayer && boundaryCache && boundaryCache.length >= 3) {
      guessBoundaryLayer = addBoundaryPolygon(guessMap);
    }
  }

  function resetGuessMapState() {
    if (guessMarker && guessMap) {
      guessMap.removeLayer(guessMarker);
      guessMarker = null;
    }
    if (guessMapStatusEl) {
      guessMapStatusEl.textContent = "Auf die Karte klicken, um einen Pin zu setzen";
      guessMapStatusEl.classList.remove("is-ready");
    }
    if (guessSubmitBtn) {
      guessSubmitBtn.disabled = true;
    }
    if (guessMapPanel) {
      guessMapPanel.classList.remove("is-mobile-open");
    }
    if (guessMap) {
      window.requestAnimationFrame(() => {
        guessMap.invalidateSize();
        guessMap.setView(GUESSR_CONFIG.CENTER, 13, { animate: false });
      });
    }
  }

  function loadStreetViewFrame(spot, heading) {
    if (!svMount) return;
    const url = buildStreetViewEmbedUrl(spot, heading);
    svMount.innerHTML = "";
    if (!url) return;
    const iframe = document.createElement("iframe");
    iframe.title = "Google Street View Ansicht in Terfens";
    iframe.loading = "eager";
    iframe.referrerPolicy = "strict-origin-when-cross-origin";
    iframe.src = url;
    svMount.appendChild(iframe);
  }

  function updateHud() {
    if (!game) return;
    const roundNum = game.roundIndex + 1;
    if (hudRoundEl) {
      hudRoundEl.textContent = `Runde ${roundNum} / ${game.rounds.length}`;
    }
    if (hudScoreEl) {
      hudScoreEl.textContent = `${formatPointsDe(game.totalScore)} Pkt.`;
    }
    if (hudModeBadgeEl) {
      const prefix = game.mode === "daily" ? "Tages-Challenge · " : game.mode === "duel" ? "Freunde-Duell · " : "";
      hudModeBadgeEl.textContent = `${prefix}${diffLabels[game.difficulty] || "Normal"}`;
    }
    if (hudDotsEl) {
      const dots = Array.from(hudDotsEl.querySelectorAll(".sv-round-dot"));
      dots.forEach((dot, idx) => {
        dot.classList.toggle("is-done", idx < game.roundIndex);
        dot.classList.toggle("is-current", idx === game.roundIndex);
      });
    }
  }

  function startRound(idx) {
    stopRoundTimer();
    game.roundIndex = idx;
    game.userGuess = null;
    game.hintUsed = false;

    const current = game.rounds[idx];
    showSection(stageEl);
    updateHud();

    if (nmpzLockEl) {
      nmpzLockEl.hidden = game.difficulty !== "nmpz";
    }
    if (hintBannerEl) {
      hintBannerEl.hidden = true;
      hintBannerEl.innerHTML = "";
    }
    if (hintBtn) {
      hintBtn.hidden = game.difficulty !== "normal";
      hintBtn.disabled = false;
      hintBtn.textContent = "Hinweis (−400 Pkt.)";
    }

    ensureGuessMap();
    resetGuessMapState();
    loadStreetViewFrame(current.spot, current.heading);

    if (game.difficulty === "pro" || game.difficulty === "nmpz") {
      timeRemaining = game.difficulty === "nmpz" ? GUESSR_CONFIG.NMPZ_TIMER_SEC : GUESSR_CONFIG.PRO_TIMER_SEC;
      renderTimerBadge();
      timerInterval = window.setInterval(() => {
        timeRemaining -= 1;
        renderTimerBadge();
        if (timeRemaining <= 0) {
          stopRoundTimer();
          submitActiveRound(true);
        }
      }, 1000);
    } else {
      renderTimerBadge();
    }
  }

  function ensureResultMap() {
    if (!resultMap) {
      resultMap = L.map("result-map", {
        center: GUESSR_CONFIG.CENTER,
        zoom: 14,
        minZoom: 12,
        maxZoom: 18
      });
      createBaseTileLayer().addTo(resultMap);
      resultBoundaryLayer = addBoundaryPolygon(resultMap);
      resultLayerGroup = L.layerGroup().addTo(resultMap);
    } else if (!resultBoundaryLayer && boundaryCache && boundaryCache.length >= 3) {
      resultBoundaryLayer = addBoundaryPolygon(resultMap);
    }
  }

  function submitActiveRound(fromTimer = false) {
    if (!game || stageEl.hidden) return;
    if (!fromTimer && !game.userGuess) return;

    stopRoundTimer();
    const current = game.rounds[game.roundIndex];
    const spot = current.spot;
    const guess = game.userGuess;
    const timedOutNoPin = Boolean(fromTimer && !guess);

    const distance = guess
      ? haversineMeters(guess.lat, guess.lng, spot.lat, spot.lng)
      : Infinity;
    const points = calculateGuessScore(distance, {
      hintUsed: game.hintUsed,
      timedOut: timedOutNoPin
    });

    game.totalScore += points;
    game.results.push({
      roundIndex: game.roundIndex,
      spot,
      heading: current.heading,
      guess,
      distance,
      points,
      hintUsed: game.hintUsed,
      timedOut: timedOutNoPin
    });

    // Clear iframe to avoid lingering WebGL context in background while inspecting result
    if (svMount) {
      svMount.innerHTML = "";
    }

    showSection(resultEl);
    ensureResultMap();
    resultLayerGroup.clearLayers();

    const actualPin = L.marker([spot.lat, spot.lng], {
      icon: createDivPin("guessr-pin-actual", "★")
    }).addTo(resultLayerGroup);
    const actualPopupEl = document.createElement("strong");
    actualPopupEl.textContent = String(spot.label || "");
    actualPin.bindPopup(actualPopupEl);

    const fitPoints = [[spot.lat, spot.lng]];
    if (guess) {
      const userPin = L.marker([guess.lat, guess.lng], {
        icon: createDivPin("guessr-pin-user", "●")
      }).addTo(resultLayerGroup);
      userPin.bindPopup("Dein Tipp");
      L.polyline(
        [
          [guess.lat, guess.lng],
          [spot.lat, spot.lng]
        ],
        {
          color: "#e0b262",
          weight: 3,
          dashArray: "7 7",
          opacity: 0.92
        }
      ).addTo(resultLayerGroup);
      fitPoints.push([guess.lat, guess.lng]);
    }

    if (resultPointsEl) {
      resultPointsEl.textContent = `+${formatPointsDe(points)} Pkt.`;
    }
    if (resultBadgeEl) {
      resultBadgeEl.textContent = getRoundFeedbackBadge(points, timedOutNoPin);
    }
    if (resultDistEl) {
      resultDistEl.textContent = guess ? `Abweichung: ${formatDistanceDe(distance)}` : "Keine Markierung gesetzt";
    }
    if (resultMeterEl) {
      const pct = Math.max(0, Math.min(100, Math.round((points / GUESSR_CONFIG.MAX_ROUND_POINTS) * 100)));
      resultMeterEl.style.width = `${pct}%`;
    }
    if (resultSpotLabelEl) {
      resultSpotLabelEl.textContent = spot.label;
    }
    if (resultSpotSubEl) {
      const hintNote = game.hintUsed ? " · Hinweis genutzt (−400 Pkt.)" : "";
      resultSpotSubEl.textContent = `Ortsteil: ${spot.district}${hintNote}`;
    }
    if (resultMapsLinkEl) {
      resultMapsLinkEl.href = buildGoogleMapsExternalUrl(spot, current.heading);
    }
    if (resultNextBtn) {
      const isLast = game.roundIndex >= game.rounds.length - 1;
      resultNextBtn.textContent = isLast ? "Endergebnis ansehen (Leertaste)" : "Nächste Runde (Leertaste)";
    }

    if (duelRoundPanelEl) {
      duelRoundPanelEl.hidden = game.mode !== "duel";
    }
    if (game.mode === "duel") {
      sendDuel({
        type: "submit_round",
        roundIndex: game.roundIndex,
        points,
        distanceMeters: Number.isFinite(distance) ? Math.round(distance) : null,
        timedOut: timedOutNoPin,
        hintUsed: game.hintUsed
      });
      renderDuelStandings(duelRoundBoardEl, duel.lastStandings);
      if (duelRoundStatusEl) {
        duelRoundStatusEl.textContent = "Dein Tipp wurde gewertet – Live-Zwischenstand wird aktualisiert …";
      }
    }

    window.requestAnimationFrame(() => {
      resultMap.invalidateSize();
      if (fitPoints.length > 1) {
        resultMap.fitBounds(L.latLngBounds(fitPoints), { padding: [52, 52], maxZoom: 16 });
      } else {
        resultMap.setView([spot.lat, spot.lng], 15, { animate: false });
      }
    });
  }

  function ensureSummaryMap() {
    if (!summaryMap) {
      summaryMap = L.map("summary-map", {
        center: GUESSR_CONFIG.CENTER,
        zoom: 13,
        minZoom: 12,
        maxZoom: 18
      });
      createBaseTileLayer().addTo(summaryMap);
      summaryBoundaryLayer = addBoundaryPolygon(summaryMap);
      summaryLayerGroup = L.layerGroup().addTo(summaryMap);
    } else if (!summaryBoundaryLayer && boundaryCache && boundaryCache.length >= 3) {
      summaryBoundaryLayer = addBoundaryPolygon(summaryMap);
    }
  }

  function readSavedNick() {
    try {
      const raw = localStorage.getItem(GUESSR_CONFIG.NICK_KEY);
      if (raw) {
        const cleaned = sanitizeGuessrNickname(raw, "");
        if (cleaned && cleaned.toLowerCase() !== "terfener") return cleaned;
      }
    } catch (_) {}
    return saveNick(pickRandomGuessrNickname());
  }

  function saveNick(val) {
    const clean = sanitizeGuessrNickname(val, "Terfner");
    try {
      localStorage.setItem(GUESSR_CONFIG.NICK_KEY, clean);
    } catch (_) {}
    return clean;
  }

  function syncNickInputs(nick) {
    if (nickInputEl) nickInputEl.value = nick;
    if (dailySubmitNickEl) dailySubmitNickEl.value = nick;
  }

  function shuffleNickname(sourceInputEl) {
    const current = sourceInputEl && sourceInputEl.value ? sourceInputEl.value : readSavedNick();
    const nextNick = saveNick(pickRandomGuessrNickname(current));
    syncNickInputs(nextNick);
    return nextNick;
  }

  function renderDailyRankList(listEl, entries) {
    if (!listEl) return;
    listEl.textContent = "";
    if (!Array.isArray(entries) || entries.length === 0) {
      listEl.hidden = true;
      return;
    }
    listEl.hidden = false;
    entries.forEach((entry) => {
      const li = document.createElement("li");
      li.className = "guessr-rank-item";

      const main = document.createElement("span");
      main.className = "guessr-rank-main";
      main.textContent = `#${entry.rank} ${entry.nickname}`;

      const meta = document.createElement("span");
      meta.className = "guessr-rank-meta";
      const diffTxt = document.createElement("span");
      diffTxt.className = "guessr-pill";
      diffTxt.textContent = diffLabels[entry.difficulty] || "Normal";
      const distTxt = document.createElement("span");
      distTxt.textContent = formatDistanceDe(entry.totalDistanceM);
      const scoreTxt = document.createElement("span");
      scoreTxt.className = "guessr-rank-score";
      scoreTxt.textContent = `${formatPointsDe(entry.score)} Pkt.`;

      meta.appendChild(diffTxt);
      meta.appendChild(distTxt);
      meta.appendChild(scoreTxt);
      li.appendChild(main);
      li.appendChild(meta);
      listEl.appendChild(li);
    });
  }

  function renderDuelStandings(listEl, standings) {
    if (!listEl) return;
    listEl.textContent = "";
    const list = Array.isArray(standings) ? standings : [];
    list.forEach((p, idx) => {
      const li = document.createElement("li");
      li.className = "guessr-rank-item" + (p.id === duel.playerId ? " is-self" : "");

      const main = document.createElement("span");
      main.className = "guessr-rank-main";
      const prefix = idx === 0 && p.totalScore > 0 ? "🏆 " : "";
      main.textContent = `${prefix}#${p.rank || idx + 1} ${p.name}`;

      const meta = document.createElement("span");
      meta.className = "guessr-rank-meta";
      const roundsTxt = document.createElement("span");
      roundsTxt.className = "guessr-pill";
      roundsTxt.textContent = `${p.roundsCompleted || 0}/5 Runden`;
      const scoreTxt = document.createElement("span");
      scoreTxt.className = "guessr-rank-score";
      scoreTxt.textContent = `${formatPointsDe(p.totalScore || 0)} Pkt.`;

      meta.appendChild(roundsTxt);
      meta.appendChild(scoreTxt);
      li.appendChild(main);
      li.appendChild(meta);
      listEl.appendChild(li);
    });
  }

  async function fetchDailyLeaderboard() {
    if (!dailyBoardStatusEl) return;
    const dateKey = getLocalDateKeyDe();
    dailyBoardStatusEl.textContent = "Lade heutige Terfens-Tagesrangliste …";
    if (dailyBoardLoadBtn) dailyBoardLoadBtn.disabled = true;

    try {
      const res = await fetch(`${GUESSR_CONFIG.API_BASE}/api/daily-leaderboard?date=${encodeURIComponent(dateKey)}`, {
        referrerPolicy: "strict-origin-when-cross-origin"
      });
      if (!res.ok) throw new Error("Serverantwort fehlerhaft");
      const json = await res.json();
      const entries = Array.isArray(json.entries) ? json.entries : [];
      if (entries.length === 0) {
        dailyBoardStatusEl.textContent = `Für heute (${formatDateKeyReadable(dateKey)}) gibt es noch keinen Eintrag – sei der Erste!`;
        if (dailyBoardListEl) dailyBoardListEl.hidden = true;
      } else {
        dailyBoardStatusEl.textContent = `Top ${entries.length} für heute (${formatDateKeyReadable(dateKey)}):`;
        renderDailyRankList(dailyBoardListEl, entries);
      }
    } catch (_) {
      dailyBoardStatusEl.textContent = "Tagesrangliste gerade nicht erreichbar – spiele offline einfach weiter!";
    } finally {
      if (dailyBoardLoadBtn) dailyBoardLoadBtn.disabled = false;
    }
  }

  async function submitDailyScoreToServer() {
    if (!game || game.mode !== "daily" || dailySubmittedForKey === game.dateKey) return;
    const nickname = saveNick(dailySubmitNickEl ? dailySubmitNickEl.value : readSavedNick());
    if (nickInputEl) nickInputEl.value = nickname;
    if (dailySubmitNickEl) dailySubmitNickEl.value = nickname;

    const totalDistanceM = game.results.reduce(
      (sum, r) => sum + (Number.isFinite(r.distance) ? Math.round(r.distance) : 5000),
      0
    );

    if (dailySubmitBtn) dailySubmitBtn.disabled = true;
    if (dailySubmitStatusEl) dailySubmitStatusEl.textContent = "Trage Ergebnis ein …";

    try {
      const res = await fetch(`${GUESSR_CONFIG.API_BASE}/api/daily-leaderboard`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dateKey: game.dateKey,
          nickname,
          score: game.totalScore,
          difficulty: game.difficulty,
          totalDistanceM
        })
      });
      let json = null;
      try {
        json = await res.json();
      } catch (_) {
        json = null;
      }
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error || "Server gerade nicht erreichbar – dein Score bleibt lokal gespeichert.");
      }
      dailySubmittedForKey = game.dateKey;
      if (dailySubmitStatusEl) {
        dailySubmitStatusEl.textContent = `Eingetragen auf Platz #${json.rank} der heutigen Tagesrangliste!`;
      }
      renderDailyRankList(summaryDailyBoardEl, json.entries);
    } catch (err) {
      if (dailySubmitBtn) dailySubmitBtn.disabled = false;
      if (dailySubmitStatusEl) {
        dailySubmitStatusEl.textContent = err && err.message ? err.message : "Server nicht erreichbar – lokal gespeichert bleibt dein Score.";
      }
    }
  }

  function showDuelError(msg) {
    if (duelEntryErrorEl) {
      duelEntryErrorEl.textContent = msg || "";
      duelEntryErrorEl.hidden = !msg;
    }
    if (duelLobbyErrorEl) {
      duelLobbyErrorEl.textContent = msg || "";
      duelLobbyErrorEl.hidden = !msg;
    }
  }

  function renderDuelLobby(noticeText = "") {
    if (!duel.room) return;
    const room = duel.room;
    const isHost = room.hostId === duel.playerId;
    const inviteUrl = buildGuessrDuelInviteUrl(room.code, window.location.origin);

    if (duelLobbyCodeEl) duelLobbyCodeEl.textContent = room.displayCode || formatGuessrRoomCode(room.code);
    if (duelInviteUrlEl) duelInviteUrlEl.textContent = `Einladungslink: ${inviteUrl}`;
    if (duelDifficultySelectEl) {
      duelDifficultySelectEl.value = room.difficulty || "normal";
      duelDifficultySelectEl.disabled = !isHost;
    }

    if (duelPlayersListEl) {
      duelPlayersListEl.textContent = "";
      room.players.forEach((p) => {
        const li = document.createElement("li");
        li.className = "guessr-rank-item" + (p.id === duel.playerId ? " is-self" : "");

        const main = document.createElement("span");
        main.className = "guessr-rank-main";
        main.textContent = p.name;

        const meta = document.createElement("span");
        meta.className = "guessr-rank-meta";
        if (p.isHost) {
          const h = document.createElement("span");
          h.className = "guessr-pill is-host";
          h.textContent = "HOST";
          meta.appendChild(h);
        }
        const r = document.createElement("span");
        r.className = "guessr-pill" + (p.ready ? " is-ready" : "");
        r.textContent = p.ready ? "Bereit ✓" : "Wartet";
        meta.appendChild(r);

        li.appendChild(main);
        li.appendChild(meta);
        duelPlayersListEl.appendChild(li);
      });
    }

    const me = room.players.find((p) => p.id === duel.playerId);
    const allGuestsReady = room.players.every((p) => p.isHost || p.ready);
    if (duelReadyBtn) {
      duelReadyBtn.hidden = isHost;
      duelReadyBtn.textContent = me && me.ready ? "Nicht mehr bereit" : "Bereit melden";
    }
    if (duelStartBtn) {
      duelStartBtn.hidden = !isHost;
      duelStartBtn.disabled = room.players.length < (room.minPlayers || 2) || !allGuestsReady;
    }
    if (duelLobbyHintEl) {
      if (noticeText) {
        duelLobbyHintEl.textContent = noticeText;
      } else if (room.players.length < (room.minPlayers || 2)) {
        duelLobbyHintEl.textContent = "Teile den Freundschaftscode oder Link – mindestens 2 Spieler nötig.";
      } else if (!allGuestsReady) {
        duelLobbyHintEl.textContent = "Warte darauf, dass alle Mitspieler „Bereit“ drücken.";
      } else {
        duelLobbyHintEl.textContent = isHost ? "Alle bereit – du kannst das Duell starten!" : "Alle bereit – warte auf Start durch den Host.";
      }
    }
    if (duelRematchBtn) {
      duelRematchBtn.hidden = !isHost || !game || game.mode !== "duel";
    }
  }

  function handleDuelMessage(msg) {
    if (!msg || typeof msg.type !== "string") return;
    switch (msg.type) {
      case "error":
        showDuelError(msg.error || "Duell-Fehler.");
        break;
      case "room_joined":
        showDuelError("");
        duel.playerId = msg.playerId;
        duel.room = msg.room;
        duel.lastStandings = [];
        if (duelLobbyEl) showSection(duelLobbyEl);
        renderDuelLobby();
        break;
      case "room_update":
        duel.room = msg.room;
        if (msg.room && msg.room.status === "lobby" && !stageEl.hidden) {
          stopRoundTimer();
          if (svMount) svMount.innerHTML = "";
          game = null;
        }
        if (msg.room && msg.room.status === "lobby") {
          if (duelLobbyEl) showSection(duelLobbyEl);
        }
        renderDuelLobby(msg.notice || "");
        break;
      case "duel_started":
        showDuelError("");
        duel.room = msg.room;
        duel.lastStandings = [];
        startDuelMatch(msg.seed, msg.difficulty || "normal", Array.isArray(msg.rounds) ? msg.rounds : null);
        break;
      case "duel_progress":
        duel.room = msg.room;
        duel.lastStandings = Array.isArray(msg.standings) ? msg.standings : [];
        if (!resultEl.hidden) {
          renderDuelStandings(duelRoundBoardEl, duel.lastStandings);
          if (duelRoundStatusEl) {
            const totalP = duel.room ? duel.room.players.length : duel.lastStandings.length;
            const doneP = duel.lastStandings.filter((p) => (p.roundsCompleted || 0) > (msg.roundIndex || 0)).length;
            duelRoundStatusEl.textContent =
              doneP >= totalP
                ? "Alle Spieler haben diese Runde abgegeben!"
                : `${doneP} / ${totalP} Spieler haben diese Runde abgegeben …`;
          }
        }
        if (!summaryEl.hidden && game && game.mode === "duel") {
          renderDuelStandings(duelFinalBoardEl, duel.lastStandings);
        }
        break;
      case "duel_round_complete":
        duel.lastStandings = Array.isArray(msg.standings) ? msg.standings : duel.lastStandings;
        if (!resultEl.hidden) {
          renderDuelStandings(duelRoundBoardEl, duel.lastStandings);
          if (duelRoundStatusEl) duelRoundStatusEl.textContent = "Alle bereit – weiter zur nächsten Runde!";
        }
        break;
      case "duel_finished":
        duel.room = msg.room;
        duel.lastStandings = Array.isArray(msg.leaderboard) ? msg.leaderboard : duel.lastStandings;
        if (summaryEl && !summaryEl.hidden && game && game.mode === "duel") {
          renderDuelStandings(duelFinalBoardEl, duel.lastStandings);
          if (duelSummaryStatusEl) duelSummaryStatusEl.textContent = "Alle Spieler im Ziel – Endstand fest!";
        }
        break;
      case "left_room":
        duel.room = null;
        duel.playerId = null;
        duel.lastStandings = [];
        break;
      default:
        break;
    }
  }

  function ensureDuelSocket() {
    if (duel.ws && (duel.ws.readyState === WebSocket.OPEN || duel.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    const ws = new WebSocket(GUESSR_CONFIG.WS_URL);
    duel.ws = ws;

    ws.addEventListener("open", () => {
      while (duel.queue.length > 0) {
        ws.send(JSON.stringify(duel.queue.shift()));
      }
    });

    ws.addEventListener("message", (ev) => {
      try {
        handleDuelMessage(JSON.parse(String(ev.data)));
      } catch (_) {}
    });

    ws.addEventListener("close", () => {
      duel.ws = null;
      if (duel.room) {
        showDuelError("Verbindung zum Duell-Server getrennt.");
      }
    });

    ws.addEventListener("error", () => {
      showDuelError("Duell-Server (guessr-api.terfens.me) konnte nicht erreicht werden.");
    });
  }

  function sendDuel(payload) {
    if (duel.ws && duel.ws.readyState === WebSocket.OPEN) {
      duel.ws.send(JSON.stringify(payload));
      return;
    }
    duel.queue.push(payload);
    ensureDuelSocket();
  }

  async function startDuelMatch(seedStr, difficulty, serverRounds = null) {
    try {
      const { spots } = await ensureLocalData();
      let rounds = null;
      if (
        Array.isArray(serverRounds) &&
        serverRounds.length === GUESSR_CONFIG.ROUNDS_PER_GAME &&
        serverRounds.every(isValidRoundEntry)
      ) {
        rounds = serverRounds;
      } else {
        if (!spots || spots.length < GUESSR_CONFIG.ROUNDS_PER_GAME) {
          throw new Error("Zu wenige Street-View-Orte verfügbar.");
        }
        rounds = pickRoundSpots(spots, GUESSR_CONFIG.ROUNDS_PER_GAME, seedStr);
      }
      game = {
        mode: "duel",
        difficulty,
        dateKey: getLocalDateKeyDe(),
        duelSeed: seedStr,
        rounds,
        roundIndex: 0,
        totalScore: 0,
        userGuess: null,
        hintUsed: false,
        results: []
      };
      startRound(0);
    } catch (err) {
      showDuelError(err && err.message ? err.message : "Duell-Start fehlgeschlagen.");
    }
  }

  function showSummary() {
    stopRoundTimer();
    showSection(summaryEl);
    ensureSummaryMap();
    summaryLayerGroup.clearLayers();

    const prevStats = readStats();
    const isNewBest = game.totalScore > prevStats.bestScore && game.totalScore > 0;
    const nextDistrictTotals = Object.assign({}, prevStats.districtTotals || {});
    let addedDistSum = 0;
    let addedDistRounds = 0;
    for (const r of game.results) {
      if (r && r.guess && Number.isFinite(r.distance)) {
        addedDistSum += r.distance;
        addedDistRounds += 1;
      }
      const distName = r && r.spot && r.spot.district ? String(r.spot.district) : "";
      if (distName) {
        const cur = nextDistrictTotals[distName] || { pointsSum: 0, rounds: 0 };
        nextDistrictTotals[distName] = {
          pointsSum: (Number(cur.pointsSum) || 0) + (Number(r.points) || 0),
          rounds: (Number(cur.rounds) || 0) + 1
        };
      }
    }
    const nextStats = {
      gamesPlayed: prevStats.gamesPlayed + 1,
      bestScore: Math.max(prevStats.bestScore, game.totalScore),
      bestDailyScore:
        game.mode === "daily"
          ? Math.max(prevStats.bestDailyScore, game.totalScore)
          : prevStats.bestDailyScore,
      dailyStreak:
        game.mode === "daily"
          ? computeNextDailyStreak(prevStats.dailyStreak, prevStats.lastDailyDate, game.dateKey)
          : prevStats.dailyStreak,
      lastDailyDate: game.mode === "daily" ? game.dateKey : prevStats.lastDailyDate,
      totalDistanceSum: prevStats.totalDistanceSum + addedDistSum,
      totalDistanceRounds: prevStats.totalDistanceRounds + addedDistRounds,
      districtTotals: nextDistrictTotals
    };
    writeStats(nextStats);

    if (game.mode === "daily") {
      writeDailyResult({
        dateKey: game.dateKey,
        totalScore: game.totalScore,
        difficulty: game.difficulty,
        rounds: game.results.map((r) => ({ id: r.spot.id, points: r.points }))
      });
    }
    refreshLobbyStats();

    if (summaryTotalEl) {
      summaryTotalEl.textContent = formatPointsDe(game.totalScore);
    }
    if (summaryRankEl) {
      summaryRankEl.textContent = getRankTitle(game.totalScore);
    }
    if (summaryHighscoreEl) {
      summaryHighscoreEl.hidden = !isNewBest;
    }
    if (summaryModePillEl) {
      const freeLabel =
        game.district && game.district !== "all" ? `Übung: ${game.district} · ` : "Freies Spiel · ";
      const prefix =
        game.mode === "daily"
          ? `Tages-Challenge ${formatDateKeyReadable(game.dateKey)} · `
          : game.mode === "duel"
            ? "Freunde-Duell · "
            : freeLabel;
      summaryModePillEl.textContent = `${prefix}${diffLabels[game.difficulty] || "Normal"}`;
    }
    if (summaryShareBtn) {
      summaryShareBtn.textContent = "Ergebnis kopieren / teilen";
    }

    if (dailySubmitBoxEl) {
      dailySubmitBoxEl.hidden = game.mode !== "daily";
      if (game.mode === "daily") {
        if (dailySubmitNickEl) dailySubmitNickEl.value = readSavedNick();
        if (dailySubmitBtn) dailySubmitBtn.disabled = dailySubmittedForKey === game.dateKey;
        if (dailySubmitStatusEl) {
          dailySubmitStatusEl.textContent =
            dailySubmittedForKey === game.dateKey
              ? "Dein heutiger Score ist bereits eingetragen."
              : "Trage deinen Nickname ein und vergleiche dich mit Terfens!";
        }
        if (summaryDailyBoardEl) summaryDailyBoardEl.hidden = true;
      }
    }

    const isDuel = game.mode === "duel";
    if (duelSummaryBoxEl) {
      duelSummaryBoxEl.hidden = !isDuel;
      if (isDuel) {
        renderDuelStandings(duelFinalBoardEl, duel.lastStandings);
        if (duelSummaryStatusEl) {
          const allDone = duel.lastStandings.length > 0 && duel.lastStandings.every((p) => p.finished);
          duelSummaryStatusEl.textContent = allDone
            ? "Alle Spieler im Ziel – Endstand fest!"
            : "Warte noch auf restliche Mitspieler …";
        }
      }
    }
    if (summaryReplayBtn) summaryReplayBtn.hidden = isDuel;
    if (duelRematchBtn) {
      const isHost = duel.room && duel.room.hostId === duel.playerId;
      duelRematchBtn.hidden = !(isDuel && isHost);
    }

    const fitPoints = [];
    if (summaryRoundListEl) {
      summaryRoundListEl.innerHTML = "";
    }

    game.results.forEach((r, idx) => {
      const roundNum = idx + 1;
      const actual = L.marker([r.spot.lat, r.spot.lng], {
        icon: createDivPin("guessr-pin-actual", String(roundNum))
      }).addTo(summaryLayerGroup);
      const popupEl = document.createElement("strong");
      popupEl.textContent = `Runde ${roundNum}: ${r.spot.label}`;
      actual.bindPopup(popupEl);
      fitPoints.push([r.spot.lat, r.spot.lng]);

      if (r.guess) {
        const guessPin = L.marker([r.guess.lat, r.guess.lng], {
          icon: createDivPin("guessr-pin-user", String(roundNum))
        }).addTo(summaryLayerGroup);
        guessPin.bindPopup(`Tipp Runde ${roundNum} (${formatDistanceDe(r.distance)})`);
        L.polyline(
          [
            [r.guess.lat, r.guess.lng],
            [r.spot.lat, r.spot.lng]
          ],
          {
            color: "#e0b262",
            weight: 2.5,
            dashArray: "6 6",
            opacity: 0.85
          }
        ).addTo(summaryLayerGroup);
        fitPoints.push([r.guess.lat, r.guess.lng]);
      }

      if (summaryRoundListEl) {
        const li = document.createElement("li");
        li.className = "summary-round-item";

        const badge = document.createElement("span");
        badge.className = "summary-round-num";
        badge.textContent = String(roundNum);

        const place = document.createElement("div");
        place.className = "summary-round-place";
        const strong = document.createElement("strong");
        strong.textContent = r.spot.label;
        const sub = document.createElement("span");
        sub.textContent = r.spot.district;
        place.appendChild(strong);
        place.appendChild(sub);

        const distSpan = document.createElement("span");
        distSpan.className = "summary-round-dist";
        distSpan.textContent = r.guess ? formatDistanceDe(r.distance) : "Zeit um";

        const ptsSpan = document.createElement("span");
        ptsSpan.className = "summary-round-pts";
        ptsSpan.textContent = `${getScoreEmoji(r.points)} ${formatPointsDe(r.points)} Pkt.`;

        li.appendChild(badge);
        li.appendChild(place);
        li.appendChild(distSpan);
        li.appendChild(ptsSpan);
        summaryRoundListEl.appendChild(li);
      }
    });

    window.requestAnimationFrame(() => {
      summaryMap.invalidateSize();
      if (fitPoints.length > 0) {
        summaryMap.fitBounds(L.latLngBounds(fitPoints), { padding: [46, 46], maxZoom: 15 });
      }
    });
  }

  async function launchNewGame() {
    if (lobbyErrorEl) {
      lobbyErrorEl.hidden = true;
      lobbyErrorEl.textContent = "";
    }
    if (startBtn) {
      startBtn.disabled = true;
      startBtn.textContent = "Runde wird vorbereitet …";
    }

    try {
      const dateKey = getLocalDateKeyDe();
      const isDaily = selectedMode === "daily";
      const activeDistrict = !isDaily ? selectedDistrict : "all";
      const recentSet = isDaily ? new Set() : readRecentPanoIds();

      const [{ spots }, liveRounds] = await Promise.all([
        ensureLocalData(),
        isDaily || activeDistrict !== "all" ? Promise.resolve(null) : fetchLiveFreeRounds(recentSet)
      ]);

      let rounds = liveRounds;
      if (!rounds) {
        if (!spots || spots.length < GUESSR_CONFIG.ROUNDS_PER_GAME) {
          throw new Error("Zu wenige Street-View-Orte verfügbar.");
        }
        const seedStr = isDaily ? `terfens-daily-${dateKey}` : null;
        rounds = pickRoundSpots(spots, GUESSR_CONFIG.ROUNDS_PER_GAME, seedStr, {
          recentPanoIds: isDaily ? null : recentSet,
          district: activeDistrict
        });
      }

      if (!isDaily) {
        recordRecentPanoIds(rounds);
      }

      game = {
        mode: selectedMode,
        difficulty: selectedDifficulty,
        district: activeDistrict,
        dateKey,
        rounds,
        roundIndex: 0,
        totalScore: 0,
        userGuess: null,
        hintUsed: false,
        results: []
      };

      startRound(0);
    } catch (err) {
      if (lobbyErrorEl) {
        lobbyErrorEl.hidden = false;
        lobbyErrorEl.textContent = err && err.message ? err.message : "Start fehlgeschlagen. Bitte erneut versuchen.";
      }
      showSection(lobbyEl);
    } finally {
      if (startBtn) {
        startBtn.disabled = false;
        startBtn.textContent = "Spiel starten (5 Runden)";
      }
    }
  }

  function returnToLobby() {
    stopRoundTimer();
    if (svMount) svMount.innerHTML = "";
    if (duel.room) {
      sendDuel({ type: "leave_room" });
      duel.room = null;
      duel.playerId = null;
      duel.lastStandings = [];
    }
    game = null;
    refreshLobbyStats();
    showSection(lobbyEl);
  }

  // Option selection bindings
  modeBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      selectedMode = btn.dataset.mode === "daily" ? "daily" : "free";
      modeBtns.forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
      if (districtSelectEl) {
        districtSelectEl.disabled = selectedMode === "daily";
      }
      updatePoolLabel();
    });
  });

  districtSelectEl?.addEventListener("change", () => {
    selectedDistrict = districtSelectEl.value || "all";
    updatePoolLabel();
  });

  diffBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const val = btn.dataset.difficulty;
      selectedDifficulty = val === "pro" || val === "nmpz" ? val : "normal";
      diffBtns.forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
    });
  });

  startBtn?.addEventListener("click", launchNewGame);

  dailyBoardLoadBtn?.addEventListener("click", fetchDailyLeaderboard);
  dailySubmitBtn?.addEventListener("click", submitDailyScoreToServer);

  const initialNick = readSavedNick();
  syncNickInputs(initialNick);
  if (nickInputEl) {
    nickInputEl.addEventListener("change", () => {
      syncNickInputs(saveNick(nickInputEl.value));
    });
  }
  if (dailySubmitNickEl) {
    dailySubmitNickEl.addEventListener("change", () => {
      syncNickInputs(saveNick(dailySubmitNickEl.value));
    });
  }
  nickShuffleBtn?.addEventListener("click", () => {
    shuffleNickname(nickInputEl);
  });
  dailyNickShuffleBtn?.addEventListener("click", () => {
    shuffleNickname(dailySubmitNickEl);
  });

  if (duelJoinCodeEl) {
    duelJoinCodeEl.addEventListener("input", () => {
      const cleaned = duelJoinCodeEl.value
        .toUpperCase()
        .replace(/[\s\-_]+/g, "")
        .split("")
        .filter((ch) => GUESSR_CONFIG.CODE_ALPHABET.includes(ch))
        .slice(0, 6)
        .join("");
      duelJoinCodeEl.value = cleaned.length > 3 ? `${cleaned.slice(0, 3)}-${cleaned.slice(3)}` : cleaned;
    });
  }

  duelCreateBtn?.addEventListener("click", () => {
    showDuelError("");
    const nickname = saveNick(nickInputEl ? nickInputEl.value : readSavedNick());
    if (nickInputEl) nickInputEl.value = nickname;
    sendDuel({
      type: "create_room",
      name: nickname,
      difficulty: selectedDifficulty
    });
  });

  duelJoinBtn?.addEventListener("click", () => {
    showDuelError("");
    const code = normalizeGuessrRoomCode(duelJoinCodeEl ? duelJoinCodeEl.value : "");
    if (!code) {
      showDuelError("Bitte gib einen gültigen 6-stelligen Code ein (z. B. K7P-4M9).");
      return;
    }
    const nickname = saveNick(nickInputEl ? nickInputEl.value : readSavedNick());
    if (nickInputEl) nickInputEl.value = nickname;
    sendDuel({
      type: "join_room",
      code,
      name: nickname
    });
  });

  duelDifficultySelectEl?.addEventListener("change", () => {
    sendDuel({ type: "update_settings", difficulty: duelDifficultySelectEl.value });
  });

  duelReadyBtn?.addEventListener("click", () => {
    if (!duel.room) return;
    const me = duel.room.players.find((p) => p.id === duel.playerId);
    sendDuel({ type: "set_ready", ready: !(me && me.ready) });
  });

  duelStartBtn?.addEventListener("click", () => {
    showDuelError("");
    sendDuel({ type: "start_duel" });
  });

  duelLeaveBtn?.addEventListener("click", returnToLobby);

  duelCopyCodeBtn?.addEventListener("click", async () => {
    if (!duel.room) return;
    const text = formatGuessrRoomCode(duel.room.code);
    try {
      await navigator.clipboard?.writeText(text);
      duelCopyCodeBtn.textContent = "Kopiert ✓";
      window.setTimeout(() => {
        duelCopyCodeBtn.textContent = "Code kopieren";
      }, 2000);
    } catch (_) {}
  });

  duelShareBtn?.addEventListener("click", async () => {
    if (!duel.room) return;
    const url = buildGuessrDuelInviteUrl(duel.room.code, window.location.origin);
    if (navigator.share) {
      try {
        await navigator.share({
          title: "TerfensGuessr – Freunde-Duell",
          text: `Rate mit mir durch Terfens! Code: ${formatGuessrRoomCode(duel.room.code)}`,
          url
        });
        return;
      } catch (_) {}
    }
    try {
      await navigator.clipboard?.writeText(url);
      duelShareBtn.textContent = "Link kopiert ✓";
      window.setTimeout(() => {
        duelShareBtn.textContent = "Einladungslink teilen";
      }, 2000);
    } catch (_) {}
  });

  duelRematchBtn?.addEventListener("click", () => {
    sendDuel({ type: "rematch" });
  });

  resetBtn?.addEventListener("click", () => {
    if (!game) return;
    const current = game.rounds[game.roundIndex];
    loadStreetViewFrame(current.spot, current.heading);
  });

  hintBtn?.addEventListener("click", () => {
    if (!game || game.hintUsed || game.difficulty !== "normal") return;
    const current = game.rounds[game.roundIndex];
    game.hintUsed = true;
    hintBtn.disabled = true;
    hintBtn.textContent = "Hinweis aktiv";
    if (hintBannerEl) {
      hintBannerEl.innerHTML = "";
      const strong = document.createElement("strong");
      strong.textContent = `Hinweis (${current.spot.district}): `;
      const span = document.createElement("span");
      span.textContent = current.spot.hint;
      hintBannerEl.appendChild(strong);
      hintBannerEl.appendChild(span);
      hintBannerEl.hidden = false;
    }
  });

  quitBtn?.addEventListener("click", returnToLobby);

  mobileMapToggleBtn?.addEventListener("click", () => {
    if (!guessMapPanel) return;
    guessMapPanel.classList.add("is-mobile-open");
    if (guessMap) {
      window.requestAnimationFrame(() => guessMap.invalidateSize());
    }
  });

  guessMapCloseBtn?.addEventListener("click", () => {
    guessMapPanel?.classList.remove("is-mobile-open");
  });

  guessMapExpandBtn?.addEventListener("click", () => {
    if (!guessMapPanel) return;
    const next = !guessMapPanel.classList.contains("is-expanded");
    guessMapPanel.classList.toggle("is-expanded", next);
    guessMapExpandBtn.setAttribute("aria-pressed", String(next));
    guessMapExpandBtn.textContent = next ? "Verkleinern" : "Vergrößern";
    if (guessMap) {
      window.setTimeout(() => guessMap.invalidateSize(), 260);
    }
  });

  guessMapPanel?.addEventListener("transitionend", () => {
    if (guessMap && !stageEl.hidden) {
      guessMap.invalidateSize();
    }
  });

  guessSubmitBtn?.addEventListener("click", () => submitActiveRound(false));

  resultNextBtn?.addEventListener("click", () => {
    if (!game) return;
    const nextIdx = game.roundIndex + 1;
    if (nextIdx < game.rounds.length) {
      startRound(nextIdx);
    } else {
      showSummary();
    }
  });

  summaryReplayBtn?.addEventListener("click", launchNewGame);
  summaryLobbyBtn?.addEventListener("click", returnToLobby);

  summaryShareBtn?.addEventListener("click", async () => {
    if (!game) return;
    const text = buildShareText({
      mode: game.mode,
      difficulty: game.difficulty,
      district: game.district,
      dateKey: game.dateKey,
      totalScore: game.totalScore,
      maxScore: GUESSR_CONFIG.ROUNDS_PER_GAME * GUESSR_CONFIG.MAX_ROUND_POINTS,
      rounds: game.results
    });
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: "TerfensGuessr",
          text
        });
        summaryShareBtn.textContent = "Geteilt ✓";
        window.setTimeout(() => {
          summaryShareBtn.textContent = "Ergebnis kopieren / teilen";
        }, 2500);
        return;
      } catch (err) {
        if (err && err.name === "AbortError") return;
      }
    }
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(text);
        summaryShareBtn.textContent = "In Zwischenablage kopiert ✓";
        window.setTimeout(() => {
          summaryShareBtn.textContent = "Ergebnis kopieren / teilen";
        }, 2500);
        return;
      }
    } catch (_) {}
    summaryShareBtn.textContent = "Teilen nicht unterstützt";
  });

  document.getElementById("guess-map-center-btn")?.addEventListener("click", () => {
    if (guessMap) {
      guessMap.setView(GUESSR_CONFIG.CENTER, 13, { animate: true });
    }
  });

  document.getElementById("summary-card-btn")?.addEventListener("click", async () => {
    if (!game || !window.TerfensShareCard) return;
    const cardBtn = document.getElementById("summary-card-btn");
    const maxScore = GUESSR_CONFIG.ROUNDS_PER_GAME * GUESSR_CONFIG.MAX_ROUND_POINTS;
    const emojis = (game.results || []).map((r) => getScoreEmoji(r.points)).join(" ");
    const rank = typeof getRankTitle === "function" ? getRankTitle(game.totalScore) : "";
    const modeText = summaryModePillEl?.textContent || "TerfensGuessr";
    const outcome = await window.TerfensShareCard.shareOrDownload({
      kicker: `TerfensGuessr · ${modeText}`,
      title: rank || "TerfensGuessr Ergebnis",
      score: `${Number(game.totalScore || 0).toLocaleString("de-AT")} / ${maxScore.toLocaleString("de-AT")} Pkt.`,
      emojis,
      subtitle: "5 Panoramen quer durch Terfens",
      filename: "terfensguessr-ergebnis.png",
      footer: "terfens.me/guessr.html — Street-View-Ortsquiz"
    });
    if (cardBtn) {
      if (outcome === "shared") cardBtn.textContent = "Bild geteilt ✓";
      else if (outcome === "downloaded") cardBtn.textContent = "PNG gespeichert ✓";
      else if (outcome === "error") cardBtn.textContent = "Bild nicht verfügbar";
      window.setTimeout(() => { cardBtn.textContent = "Als Bild speichern"; }, 2500);
    }
  });

  // Leertaste als Shortcut (Runde abgeben / nächste Runde), ohne Buttons doppelt auszulösen
  document.addEventListener("keydown", (ev) => {
    if (ev.code !== "Space" && ev.key !== " ") return;
    const tag = (ev.target && ev.target.tagName ? ev.target.tagName : "").toUpperCase();
    if (tag === "BUTTON" || tag === "A" || tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
      return;
    }
    if (game && !stageEl.hidden && game.userGuess) {
      ev.preventDefault();
      submitActiveRound(false);
    } else if (game && !resultEl.hidden) {
      ev.preventDefault();
      resultNextBtn?.click();
    }
  });

  // ?room=XXXXXX Einladungscode nur vorbefüllen (Zwei-Klick-Schutz: kein Auto-Connect!)
  try {
    const queryRoom = normalizeGuessrRoomCode(new URLSearchParams(window.location.search).get("room") || "");
    if (queryRoom && duelJoinCodeEl) {
      duelJoinCodeEl.value = formatGuessrRoomCode(queryRoom);
      if (duelInviteBannerEl) duelInviteBannerEl.hidden = false;
    }
  } catch (_) {}

  // Lokale Spot-Anzahl + persönliche Werte vorladen (keine externen Anfragen!)
  refreshLobbyStats();
  ensureLocalData().catch(() => {});
}

if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
  document.addEventListener("DOMContentLoaded", initTerfensGuessr);
}
