import {
  ENDLESS_MAX_DIFF,
  ENDLESS_MAX_LIVES,
  MAX_LOCATION_BONUS,
  MAX_ROUND_SCORE,
  MAX_YEAR,
  MIN_YEAR,
  ROUNDS_PER_GAME,
  buildShareText,
  calculateLocationBonus,
  calculateYearScore,
  clampYear,
  filterPhotosByLocation,
  formatPoints,
  formatTargetYear,
  generateDuelCode,
  getDailyNumber,
  getDailyPhotos,
  getDuelPhotos,
  getViennaDateKey,
  getYearDiff,
  normalizeDuelCode,
  pickRandomPhotos,
  scoreEmoji
} from "./zeitreise/engine.mjs";

const STORAGE_DAILY = "terfens_zeitreise_daily_v1";
const STORAGE_STATS = "terfens_zeitreise_stats_v1";

const el = (id) => document.getElementById(id);

const ui = {
  lobby: el("zr-lobby"),
  play: el("zr-play"),
  reveal: el("zr-reveal"),
  summary: el("zr-summary"),
  loadStatus: el("zr-load-status"),
  duelBanner: el("zr-duel-banner"),
  duelBannerText: el("zr-duel-banner-text"),
  duelBannerStart: el("zr-duel-banner-start"),

  dailyBadge: el("zr-daily-badge"),
  dailyMeta: el("zr-daily-meta"),
  endlessMeta: el("zr-endless-meta"),
  statBest: el("zr-stat-best"),
  statStreak: el("zr-stat-streak"),
  statPlayed: el("zr-stat-played"),
  statCount: el("zr-stat-count"),
  locationFilterBar: el("zr-location-filter"),
  filterNote: el("zr-filter-note"),
  proToggle: el("zr-pro-toggle"),
  startDaily: el("zr-start-daily"),
  startClassic: el("zr-start-classic"),
  startEndless: el("zr-start-endless"),
  createDuel: el("zr-create-duel"),
  duelInput: el("zr-duel-input"),
  joinDuel: el("zr-join-duel"),
  duelError: el("zr-duel-error"),

  hudMode: el("zr-hud-mode"),
  hudRound: el("zr-hud-round"),
  hudLives: el("zr-hud-lives"),
  hudScore: el("zr-hud-score"),
  quitBtn: el("zr-quit-btn"),

  photoZoomBtn: el("zr-photo-zoom-btn"),
  photoImg: el("zr-photo-img"),
  hintBtn: el("zr-hint-btn"),
  hintBox: el("zr-hint-box"),

  yearSlider: el("zr-year-slider"),
  yearOutput: el("zr-year-output"),
  mapPanel: el("zr-map-panel"),
  mapCoords: el("zr-map-coords"),
  mapDiv: el("zr-map"),
  submitBtn: el("zr-submit-btn"),

  revealRoundLabel: el("zr-reveal-round-label"),
  revealTitle: el("zr-reveal-title"),
  revealPoints: el("zr-reveal-points"),
  revealBadge: el("zr-reveal-badge"),
  revealGuessYear: el("zr-reveal-guess-year"),
  revealActualYear: el("zr-reveal-actual-year"),
  revealDiff: el("zr-reveal-diff"),
  revealLocWrap: el("zr-reveal-loc-wrap"),
  revealLocBonus: el("zr-reveal-loc-bonus"),
  trackFill: el("zr-track-fill"),
  markerGuess: el("zr-marker-guess"),
  markerActual: el("zr-marker-actual"),
  baSection: el("zr-ba-section"),
  baContainer: el("zr-ba-container"),
  baBefore: el("zr-ba-before"),
  baAfter: el("zr-ba-after"),
  baRange: el("zr-ba-range"),
  revealLocation: el("zr-reveal-location"),
  revealStory: el("zr-reveal-story"),
  revealCredit: el("zr-reveal-credit"),
  revealSource: el("zr-reveal-source"),
  nextBtn: el("zr-next-btn"),

  summaryKicker: el("zr-summary-kicker"),
  summaryTitle: el("zr-summary-title"),
  summaryScore: el("zr-summary-score"),
  summaryEmojis: el("zr-summary-emojis"),
  summaryList: el("zr-summary-list"),
  shareBtn: el("zr-share-btn"),
  replayBtn: el("zr-replay-btn"),
  lobbyBtn: el("zr-lobby-btn"),
  shareStatus: el("zr-share-status"),

  lightbox: el("zr-lightbox"),
  lightboxBackdrop: el("zr-lightbox-backdrop"),
  lightboxClose: el("zr-lightbox-close"),
  lightboxImg: el("zr-lightbox-img")
};

let catalog = [];
let mapInstance = null;
let mapMarker = null;
let scoreAnimFrame = 0;

let state = {
  view: "lobby",
  mode: "classic",
  duelCode: null,
  locationFilter: "all",
  proMode: false,
  dailyKey: getViennaDateKey(),
  dailyNumber: getDailyNumber(getViennaDateKey()),
  deck: [],
  endlessPool: [],
  roundIndex: 0,
  totalScore: 0,
  lives: ENDLESS_MAX_LIVES,
  usedHint: false,
  guessCoords: null,
  rounds: []
};

function readJsonStorage(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJsonStorage(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage errors (e.g. private browsing quota)
  }
}

function getStats() {
  const s = readJsonStorage(STORAGE_STATS, {});
  return {
    bestClassic: Number(s.bestClassic) || 0,
    bestEndless: Number(s.bestEndless) || 0,
    gamesPlayed: Number(s.gamesPlayed) || 0,
    dailyStreak: Number(s.dailyStreak) || 0,
    lastDailyKey: typeof s.lastDailyKey === "string" ? s.lastDailyKey : ""
  };
}

function getDailyRecord(dateKey) {
  const rec = readJsonStorage(STORAGE_DAILY, null);
  if (rec && rec.dateKey === dateKey) return rec;
  return null;
}

function isYesterdayKey(prevKey, todayKey) {
  if (!prevKey) return false;
  const parseUtc = (k) => {
    const [y, m, d] = String(k).split("-").map(Number);
    return Date.UTC(y, (m || 1) - 1, d || 1);
  };
  return parseUtc(todayKey) - parseUtc(prevKey) === 86400000;
}

function setView(viewName) {
  state.view = viewName;
  ui.lobby.classList.toggle("hidden", viewName !== "lobby");
  ui.play.classList.toggle("hidden", viewName !== "play");
  ui.reveal.classList.toggle("hidden", viewName !== "reveal");
  ui.summary.classList.toggle("hidden", viewName !== "summary");
}

function showLoadError(msg) {
  ui.loadStatus.textContent = msg;
  ui.loadStatus.classList.remove("hidden");
  ui.startDaily.disabled = true;
  ui.startClassic.disabled = true;
  ui.startEndless.disabled = true;
  if (ui.createDuel) ui.createDuel.disabled = true;
  if (ui.joinDuel) ui.joinDuel.disabled = true;
  const explorerBtn = document.getElementById("zr-start-explorer");
  if (explorerBtn) explorerBtn.disabled = true;
}

function updateLobbyStats() {
  state.dailyKey = getViennaDateKey();
  state.dailyNumber = getDailyNumber(state.dailyKey);
  const stats = getStats();
  const dailyRec = getDailyRecord(state.dailyKey);

  ui.dailyBadge.textContent = `Tages-Challenge #${state.dailyNumber} · ${state.dailyKey}`;
  if (dailyRec) {
    ui.dailyMeta.textContent = `Heute abgeschlossen: ${formatPoints(dailyRec.totalScore)} Pkt.`;
    ui.startDaily.textContent = "Ergebnis ansehen →";
  } else {
    ui.dailyMeta.textContent = "Noch nicht gespielt";
    ui.startDaily.textContent = "Daily starten →";
  }

  ui.endlessMeta.textContent = `Beste Serie: ${stats.bestEndless}`;
  ui.statBest.textContent = formatPoints(stats.bestClassic);
  ui.statStreak.textContent = String(stats.dailyStreak);
  ui.statPlayed.textContent = String(stats.gamesPlayed);
  ui.statCount.textContent = String(catalog.length);
}

function yearToPercent(year) {
  const clamped = clampYear(year);
  return ((clamped - MIN_YEAR) / (MAX_YEAR - MIN_YEAR)) * 100;
}

function updateEraActiveState(year) {
  document.querySelectorAll(".zr-era-btn").forEach((btn) => {
    const jumpYear = Number(btn.getAttribute("data-jump-year"));
    btn.classList.toggle("is-active", jumpYear === year);
  });
}

function setGuessYear(year) {
  const val = clampYear(year);
  ui.yearSlider.value = String(val);
  ui.yearOutput.textContent = String(val);
  updateEraActiveState(val);
}

function getFilteredCatalog() {
  return filterPhotosByLocation(catalog, state.locationFilter);
}

function updateFilterNote() {
  if (!ui.filterNote) return;
  const filtered = getFilteredCatalog();
  if (state.locationFilter === "all") {
    ui.filterNote.textContent = "";
    ui.filterNote.classList.add("hidden");
    return;
  }
  if (filtered.length < ROUNDS_PER_GAME) {
    ui.filterNote.textContent = `Filter „${state.locationFilter}“: ${filtered.length} Fotos verfügbar (Klassik spielt ${filtered.length} Runden, Endlos mischt nur diesen Bereich).`;
  } else {
    ui.filterNote.textContent = `Filter aktiv: „${state.locationFilter}“ (${filtered.length} Fotos).`;
  }
  ui.filterNote.classList.remove("hidden");
}

function setLocationFilter(loc) {
  state.locationFilter = loc || "all";
  if (ui.locationFilterBar) {
    ui.locationFilterBar.querySelectorAll(".zr-filter-pill").forEach((btn) => {
      const active = btn.getAttribute("data-location") === state.locationFilter;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });
  }
  updateFilterNote();
}

function renderLocationFilters() {
  if (!ui.locationFilterBar || !catalog.length) return;
  const counts = new Map();
  for (const item of catalog) {
    const loc = item.location || "Sonstige";
    counts.set(loc, (counts.get(loc) || 0) + 1);
  }
  const locations = Array.from(counts.keys()).sort((a, b) => (counts.get(b) || 0) - (counts.get(a) || 0));

  ui.locationFilterBar.textContent = "";
  const allBtn = document.createElement("button");
  allBtn.type = "button";
  allBtn.className = "zr-filter-pill";
  allBtn.setAttribute("data-location", "all");
  allBtn.textContent = `Alle (${catalog.length})`;
  allBtn.addEventListener("click", () => setLocationFilter("all"));
  ui.locationFilterBar.appendChild(allBtn);

  for (const loc of locations) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "zr-filter-pill";
    btn.setAttribute("data-location", loc);
    btn.textContent = `${loc} (${counts.get(loc)})`;
    btn.addEventListener("click", () => setLocationFilter(loc));
    ui.locationFilterBar.appendChild(btn);
  }

  if (state.locationFilter !== "all" && !counts.has(state.locationFilter)) {
    state.locationFilter = "all";
  }
  setLocationFilter(state.locationFilter);
}

function preloadPhoto(photo) {
  if (!photo || !photo.image) return;
  const pre = new Image();
  pre.decoding = "async";
  pre.src = photo.image;
  if (photo.todayImage) {
    const preToday = new Image();
    preToday.decoding = "async";
    preToday.src = photo.todayImage;
  }
}

function animatePoints(node, targetScore) {
  if (scoreAnimFrame) {
    window.cancelAnimationFrame(scoreAnimFrame);
    scoreAnimFrame = 0;
  }
  const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduced || targetScore <= 0) {
    node.textContent = `+${formatPoints(targetScore)} Pkt.`;
    return;
  }
  const duration = 380;
  const start = performance.now();
  const tick = (now) => {
    const progress = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - progress, 3);
    node.textContent = `+${formatPoints(Math.round(targetScore * eased))} Pkt.`;
    if (progress < 1) {
      scoreAnimFrame = window.requestAnimationFrame(tick);
    } else {
      node.textContent = `+${formatPoints(targetScore)} Pkt.`;
      scoreAnimFrame = 0;
    }
  };
  scoreAnimFrame = window.requestAnimationFrame(tick);
}

function ensureMap() {
  if (!ui.proToggle.checked) {
    ui.mapPanel.classList.add("hidden");
    return;
  }
  ui.mapPanel.classList.remove("hidden");
  if (typeof window.L !== "object" || !window.L) {
    ui.mapCoords.textContent = "Karte konnte nicht geladen werden.";
    return;
  }
  if (!mapInstance) {
    mapInstance = window.L.map(ui.mapDiv).setView([47.3258, 11.6465], 13);
    window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 18,
      attribution: "© OpenStreetMap-Mitwirkende"
    }).addTo(mapInstance);
    mapInstance.on("click", (ev) => {
      const lat = Number(ev.latlng.lat.toFixed(5));
      const lon = Number(ev.latlng.lng.toFixed(5));
      state.guessCoords = [lat, lon];
      ui.mapCoords.textContent = `Gewählt: ${lat.toFixed(4)}° N, ${lon.toFixed(4)}° O`;
      if (mapMarker) {
        mapMarker.setLatLng([lat, lon]);
      } else {
        mapMarker = window.L.circleMarker([lat, lon], {
          radius: 8,
          color: "#101311",
          weight: 2,
          fillColor: "#5cd390",
          fillOpacity: 1
        }).addTo(mapInstance);
      }
    });
  }
  window.setTimeout(() => {
    if (mapInstance) mapInstance.invalidateSize();
  }, 60);
}

function clearMapPin() {
  state.guessCoords = null;
  ui.mapCoords.textContent = "Noch kein Punkt gesetzt";
  if (mapMarker && mapInstance) {
    mapInstance.removeLayer(mapMarker);
    mapMarker = null;
  }
}

function getCurrentPhoto() {
  return state.deck[state.roundIndex] || null;
}

function renderLives() {
  if (state.mode !== "endless") {
    ui.hudLives.classList.add("hidden");
    return;
  }
  ui.hudLives.classList.remove("hidden");
  const full = "❤️".repeat(Math.max(0, state.lives));
  const empty = "🖤".repeat(Math.max(0, ENDLESS_MAX_LIVES - state.lives));
  ui.hudLives.textContent = `${full}${empty}`;
  ui.hudLives.setAttribute("aria-label", `${state.lives} von ${ENDLESS_MAX_LIVES} Leben übrig`);
}

function startRound() {
  const photo = getCurrentPhoto();
  if (!photo) {
    showSummary();
    return;
  }
  state.usedHint = false;
  clearMapPin();

  const modeLabel = state.mode === "daily"
    ? `Daily #${state.dailyNumber}`
    : state.mode === "duel" && state.duelCode
      ? `Duell ${state.duelCode}`
      : state.mode === "endless"
        ? "Endlos"
        : "Klassik";
  ui.hudMode.textContent = modeLabel;
  ui.hudRound.textContent = state.mode === "endless"
    ? `Runde ${state.roundIndex + 1}`
    : `Runde ${state.roundIndex + 1} / ${state.deck.length}`;
  ui.hudScore.textContent = `${formatPoints(state.totalScore)} Pkt.`;
  renderLives();

  ui.photoZoomBtn.classList.add("is-loading");
  ui.photoImg.src = photo.image;
  if (ui.photoImg.complete && ui.photoImg.naturalWidth > 0) {
    ui.photoZoomBtn.classList.remove("is-loading");
  }
  ui.photoImg.alt = "Historische oder aktuelle Ansicht aus Terfens – Jahr erraten";
  ui.lightboxImg.src = photo.image;
  ui.lightboxImg.alt = "Vergrößerte Ansicht der aktuellen Runde";

  // Preload comparison image & next round image in background
  if (photo.todayImage) {
    const preToday = new Image();
    preToday.decoding = "async";
    preToday.src = photo.todayImage;
  }
  const upcoming = state.mode === "endless"
    ? state.endlessPool[state.roundIndex + 1]
    : state.deck[state.roundIndex + 1];
  if (upcoming) preloadPhoto(upcoming);

  ui.hintBox.classList.add("hidden");
  ui.hintBox.textContent = "";
  ui.hintBtn.disabled = !photo.hint;
  ui.hintBtn.textContent = "Tipp anzeigen (−500 Pkt.)";

  setGuessYear(1975);
  setView("play");
  ensureMap();
}

function showDuelError(msg) {
  if (!ui.duelError) return;
  ui.duelError.textContent = msg;
  ui.duelError.classList.toggle("hidden", !msg);
}

function startGame(mode, rawDuelCode = null) {
  if (!catalog.length) return;
  showDuelError("");
  if (mode === "daily") {
    const existing = getDailyRecord(state.dailyKey);
    if (existing) {
      state.mode = "daily";
      state.duelCode = null;
      state.proMode = Boolean(existing.proMode);
      state.rounds = existing.rounds;
      state.totalScore = existing.totalScore;
      showSummary(true);
      return;
    }
  }

  let duelCode = null;
  if (mode === "duel") {
    duelCode = normalizeDuelCode(rawDuelCode);
    if (!duelCode) {
      showDuelError("Bitte einen gültigen 6-stelligen Duell-Code eingeben (z. B. TR84K2).");
      return;
    }
  }

  state.mode = mode;
  state.duelCode = duelCode;
  state.proMode = Boolean(ui.proToggle.checked);
  state.roundIndex = 0;
  state.totalScore = 0;
  state.lives = ENDLESS_MAX_LIVES;
  state.rounds = [];
  ui.shareStatus.textContent = "";

  const filteredPool = getFilteredCatalog();
  const activePool = filteredPool.length > 0 ? filteredPool : catalog;

  if (mode === "daily") {
    state.deck = getDailyPhotos(catalog, state.dailyKey, ROUNDS_PER_GAME);
  } else if (mode === "duel") {
    state.deck = getDuelPhotos(catalog, duelCode, ROUNDS_PER_GAME);
  } else if (mode === "endless") {
    state.endlessPool = pickRandomPhotos(activePool, activePool.length);
    state.deck = [state.endlessPool[0]];
  } else {
    state.deck = pickRandomPhotos(activePool, ROUNDS_PER_GAME);
  }
  startRound();
}

function showHint() {
  const photo = getCurrentPhoto();
  if (!photo || !photo.hint || state.usedHint) return;
  state.usedHint = true;
  ui.hintBox.textContent = `Tipp: ${photo.hint}`;
  ui.hintBox.classList.remove("hidden");
  ui.hintBtn.disabled = true;
  ui.hintBtn.textContent = "Tipp aktiv (−500 Pkt.)";
}

function submitGuess() {
  const photo = getCurrentPhoto();
  if (!photo) return;
  const guessYear = clampYear(ui.yearSlider.value);
  const diff = getYearDiff(guessYear, photo);
  const yearScore = calculateYearScore(guessYear, photo, { usedHint: state.usedHint });

  let locBonus = 0;
  let locDistKm = null;
  if (state.proMode && state.guessCoords) {
    const res = calculateLocationBonus(state.guessCoords, photo.coords);
    locBonus = res.bonus;
    locDistKm = res.distanceKm;
  }

  const roundScore = yearScore + locBonus;
  state.totalScore += roundScore;

  let lostLife = false;
  if (state.mode === "endless" && diff > ENDLESS_MAX_DIFF) {
    state.lives = Math.max(0, state.lives - 1);
    lostLife = true;
  }

  state.rounds.push({
    id: photo.id,
    title: photo.title,
    guessYear,
    actualYear: photo.year,
    yearRange: photo.yearRange || null,
    diff,
    usedHint: state.usedHint,
    yearScore,
    locBonus,
    locDistKm,
    roundScore
  });

  renderReveal(photo, { guessYear, diff, yearScore, locBonus, locDistKm, roundScore, lostLife });
}

function renderReveal(photo, res) {
  ui.revealRoundLabel.textContent = state.mode === "endless"
    ? `Auflösung · Runde ${state.roundIndex + 1}`
    : `Auflösung · Runde ${state.roundIndex + 1} / ${state.deck.length}`;
  ui.revealTitle.textContent = photo.title;
  animatePoints(ui.revealPoints, res.roundScore);

  ui.revealBadge.classList.remove("is-perfect", "is-close", "is-mid", "is-far");
  if (res.diff === 0) {
    ui.revealBadge.textContent = "Volltreffer!";
    ui.revealBadge.classList.add("is-perfect");
  } else if (res.lostLife) {
    ui.revealBadge.textContent = `−1 Leben (>${ENDLESS_MAX_DIFF} J.)`;
    ui.revealBadge.classList.add("is-far");
  } else if (res.diff <= 5) {
    ui.revealBadge.textContent = "Sehr knapp!";
    ui.revealBadge.classList.add("is-close");
  } else if (res.diff <= 15) {
    ui.revealBadge.textContent = "Gute Schätzung";
    ui.revealBadge.classList.add("is-mid");
  } else {
    ui.revealBadge.textContent = "Knapp daneben";
    ui.revealBadge.classList.add("is-far");
  }

  ui.revealGuessYear.textContent = String(res.guessYear);
  ui.revealActualYear.textContent = formatTargetYear(photo);
  ui.revealDiff.textContent = res.diff === 0
    ? "0 Jahre"
    : res.diff === 1
      ? "1 Jahr"
      : `${res.diff} Jahre`;

  if (state.proMode) {
    ui.revealLocWrap.classList.remove("hidden");
    const distLabel = res.locDistKm !== null ? ` (${res.locDistKm.toFixed(2)} km)` : "";
    ui.revealLocBonus.textContent = `+${formatPoints(res.locBonus)} Pkt.${distLabel}`;
  } else {
    ui.revealLocWrap.classList.add("hidden");
  }

  const guessPct = yearToPercent(res.guessYear);
  const actualPct = yearToPercent(photo.year);
  const startPct = Math.min(guessPct, actualPct);
  const widthPct = Math.abs(actualPct - guessPct);
  ui.markerGuess.style.setProperty("--guess-pct", `${guessPct}%`);
  ui.markerActual.style.setProperty("--actual-pct", `${actualPct}%`);
  ui.trackFill.style.setProperty("--range-start", `${startPct}%`);
  ui.trackFill.style.setProperty("--range-width", `${widthPct}%`);

  if (photo.todayImage) {
    ui.baBefore.src = photo.image;
    ui.baBefore.alt = `${photo.title} (${formatTargetYear(photo)})`;
    ui.baAfter.src = photo.todayImage;
    ui.baAfter.alt = `${photo.title} – Vergleichsansicht heute`;
    ui.baRange.value = "50";
    ui.baContainer.style.setProperty("--split", "50%");
    ui.baSection.classList.remove("hidden");
  } else {
    ui.baSection.classList.add("hidden");
  }

  ui.revealLocation.textContent = photo.location;
  ui.revealStory.textContent = photo.story;
  ui.revealCredit.textContent = photo.credit;
  if (photo.sourceUrl) {
    ui.revealSource.href = photo.sourceUrl;
    ui.revealSource.classList.remove("hidden");
  } else {
    ui.revealSource.classList.add("hidden");
  }

  const isFinished = state.mode === "endless"
    ? state.lives <= 0
    : state.roundIndex + 1 >= state.deck.length;
  ui.nextBtn.textContent = isFinished ? "Ergebnis ansehen →" : "Nächste Runde →";

  setView("reveal");
}

function advanceAfterReveal() {
  if (state.mode === "endless") {
    if (state.lives <= 0) {
      showSummary();
      return;
    }
    state.roundIndex += 1;
    let nextPhoto = state.endlessPool[state.roundIndex];
    if (!nextPhoto) {
      const filteredPool = getFilteredCatalog();
      const activePool = filteredPool.length > 0 ? filteredPool : catalog;
      const reshuffled = pickRandomPhotos(activePool, activePool.length);
      state.endlessPool = state.endlessPool.concat(reshuffled);
      nextPhoto = state.endlessPool[state.roundIndex];
    }
    state.deck.push(nextPhoto);
    startRound();
    return;
  }

  if (state.roundIndex + 1 >= state.deck.length) {
    showSummary();
  } else {
    state.roundIndex += 1;
    startRound();
  }
}

function getMaxScore() {
  const perRound = MAX_ROUND_SCORE + (state.proMode ? MAX_LOCATION_BONUS : 0);
  return state.rounds.length * perRound;
}

function persistEndOfGame() {
  const stats = getStats();
  stats.gamesPlayed += 1;

  if (state.mode === "classic") {
    if (state.totalScore > stats.bestClassic) {
      stats.bestClassic = state.totalScore;
    }
  } else if (state.mode === "endless") {
    if (state.rounds.length > stats.bestEndless) {
      stats.bestEndless = state.rounds.length;
    }
  } else if (state.mode === "daily") {
    if (stats.lastDailyKey !== state.dailyKey) {
      stats.dailyStreak = isYesterdayKey(stats.lastDailyKey, state.dailyKey)
        ? stats.dailyStreak + 1
        : 1;
      stats.lastDailyKey = state.dailyKey;
    }
    writeJsonStorage(STORAGE_DAILY, {
      dateKey: state.dailyKey,
      dailyNumber: state.dailyNumber,
      proMode: state.proMode,
      totalScore: state.totalScore,
      rounds: state.rounds
    });
  }
  writeJsonStorage(STORAGE_STATS, stats);
}

function showSummary(isReplayView = false) {
  if (!isReplayView) {
    persistEndOfGame();
  }
  const maxScore = getMaxScore();
  ui.summaryKicker.textContent = state.mode === "daily"
    ? `Tages-Challenge #${state.dailyNumber} · ${state.dailyKey}`
    : state.mode === "duel" && state.duelCode
      ? `Freunde-Duell · Code ${state.duelCode}`
      : state.mode === "endless"
        ? `Endlos-Modus · ${state.rounds.length} Runden überstanden`
        : "Klassik-Runde beendet";
  ui.summaryTitle.textContent = state.mode === "daily"
    ? "Heutige Zeitreise abgeschlossen"
    : state.mode === "duel"
      ? `Duell ${state.duelCode || ""} beendet`
      : "Dein Zeitreise-Ergebnis";
  ui.summaryScore.textContent = `${formatPoints(state.totalScore)} / ${formatPoints(maxScore)}`;
  ui.summaryEmojis.textContent = state.rounds.map((r) => scoreEmoji(r.diff)).join("");

  ui.summaryList.textContent = "";
  for (let i = 0; i < state.rounds.length; i += 1) {
    const r = state.rounds[i];
    const li = document.createElement("li");
    li.className = "zr-summary-item";

    const title = document.createElement("span");
    title.className = "zr-summary-item-title";
    title.textContent = `${scoreEmoji(r.diff)} ${i + 1}. ${r.title}`;

    const meta = document.createElement("span");
    meta.className = "zr-summary-item-meta";
    const target = formatTargetYear({ year: r.actualYear, yearRange: r.yearRange });
    meta.textContent = `Tipp ${r.guessYear} · Echt ${target} · +${formatPoints(r.roundScore)} Pkt.`;

    li.appendChild(title);
    li.appendChild(meta);
    ui.summaryList.appendChild(li);
  }

  ui.replayBtn.classList.toggle("hidden", state.mode === "daily");
  updateLobbyStats();
  setView("summary");
}

async function copyShareText() {
  const text = buildShareText({
    mode: state.mode,
    dailyNumber: state.dailyNumber,
    dateKey: state.dailyKey,
    duelCode: state.duelCode,
    rounds: state.rounds,
    totalScore: state.totalScore,
    maxScore: getMaxScore()
  });
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      await navigator.clipboard.writeText(text);
    } else {
      throw new Error("clipboard unavailable");
    }
    ui.shareStatus.textContent = "Ergebnis in die Zwischenablage kopiert!";
  } catch {
    ui.shareStatus.textContent = text;
  }
}

function openLightbox() {
  ui.lightbox.classList.remove("hidden");
  ui.lightboxClose.focus();
}

function closeLightbox() {
  if (ui.lightbox.classList.contains("hidden")) return;
  ui.lightbox.classList.add("hidden");
  ui.photoZoomBtn.focus();
}

function bindEvents() {
  ui.startDaily.addEventListener("click", () => startGame("daily"));
  ui.startClassic.addEventListener("click", () => startGame("classic"));
  ui.startEndless.addEventListener("click", () => startGame("endless"));
  ui.createDuel.addEventListener("click", () => startGame("duel", generateDuelCode()));
  ui.joinDuel.addEventListener("click", () => startGame("duel", ui.duelInput.value));
  ui.duelInput.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter") {
      ev.preventDefault();
      startGame("duel", ui.duelInput.value);
    }
  });
  ui.duelBannerStart.addEventListener("click", () => startGame("duel", ui.duelInput.value));
  ui.quitBtn.addEventListener("click", () => {
    updateLobbyStats();
    setView("lobby");
  });

  ui.photoImg.addEventListener("load", () => ui.photoZoomBtn.classList.remove("is-loading"));
  ui.photoImg.addEventListener("error", () => ui.photoZoomBtn.classList.remove("is-loading"));
  ui.photoZoomBtn.addEventListener("click", openLightbox);
  ui.lightboxClose.addEventListener("click", closeLightbox);
  ui.lightboxBackdrop.addEventListener("click", closeLightbox);

  ui.hintBtn.addEventListener("click", showHint);
  ui.yearSlider.addEventListener("input", () => setGuessYear(ui.yearSlider.value));
  document.querySelectorAll(".zr-era-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetYear = Number(btn.getAttribute("data-jump-year"));
      if (Number.isFinite(targetYear)) setGuessYear(targetYear);
    });
  });
  document.querySelectorAll(".zr-nudge-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const delta = Number(btn.getAttribute("data-nudge")) || 0;
      setGuessYear(Number(ui.yearSlider.value) + delta);
    });
  });

  ui.submitBtn.addEventListener("click", submitGuess);
  ui.nextBtn.addEventListener("click", advanceAfterReveal);
  ui.baRange.addEventListener("input", () => {
    ui.baContainer.style.setProperty("--split", `${ui.baRange.value}%`);
  });

  ui.shareBtn.addEventListener("click", copyShareText);
  ui.replayBtn.addEventListener("click", () => {
    if (state.mode === "duel") {
      startGame("duel", generateDuelCode());
    } else if (state.mode === "endless") {
      startGame("endless");
    } else {
      startGame("classic");
    }
  });
  ui.lobbyBtn.addEventListener("click", () => {
    updateLobbyStats();
    setView("lobby");
  });

  document.addEventListener("keydown", (ev) => {
    const searchModal = document.getElementById("site-search-modal");
    if (searchModal && !searchModal.hidden) return;
    if (ev.key === "Escape") {
      closeLightbox();
      return;
    }
    if (!ui.lightbox.classList.contains("hidden")) return;

    const target = ev.target;
    const tag = target && target.tagName ? target.tagName.toLowerCase() : "";
    const isFormField =
      tag === "textarea" ||
      tag === "select" ||
      (tag === "input" && target !== ui.yearSlider);
    if (isFormField) return;
    const isInteractive = tag === "button" || tag === "a" || tag === "summary";

    if (state.view === "play") {
      if (ev.key === "ArrowLeft" || ev.key === "ArrowRight") {
        if (tag === "input" && target === ui.yearSlider && !ev.shiftKey) return;
        ev.preventDefault();
        const step = ev.shiftKey ? 10 : 1;
        const delta = ev.key === "ArrowLeft" ? -step : step;
        setGuessYear(Number(ui.yearSlider.value) + delta);
      } else if (ev.key === "Enter" && !isInteractive) {
        ev.preventDefault();
        submitGuess();
      }
    } else if (state.view === "reveal" && ev.key === "Enter" && !isInteractive) {
      ev.preventDefault();
      advanceAfterReveal();
    }
  });
}

async function init() {
  bindEvents();
  updateLobbyStats();
  try {
    const res = await fetch("zeitreise/data/photos.json", { cache: "no-cache" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!Array.isArray(data) || data.length < ROUNDS_PER_GAME) {
      throw new Error("Zu wenige Fotos im Katalog");
    }
    catalog = data;
    renderLocationFilters();
    updateLobbyStats();
    initExplorerMode(catalog);
    const params = new URLSearchParams(window.location.search);
    const urlDuel = normalizeDuelCode(params.get("duel"));
    if (urlDuel) {
      ui.duelInput.value = urlDuel;
      ui.duelBannerText.textContent = `Duell-Einladung (${urlDuel}) – exakt 5 gleiche Fotos!`;
      ui.duelBanner.classList.remove("hidden");
    }
  } catch (err) {
    showLoadError(`Foto-Archiv konnte nicht geladen werden (${err.message}).`);
  }
}

function initExplorerMode(allPhotos) {
  const pairs = allPhotos.filter((p) => p && p.todayImage);
  const metaEl = el("zr-explorer-meta");
  const startBtn = el("zr-start-explorer");
  const sec = el("zr-explorer");
  if (metaEl) metaEl.textContent = `${pairs.length} Vergleichspaare`;
  if (!startBtn || !sec || !pairs.length) return;

  const backBtn = el("zr-explorer-back");
  const prevBtn = el("zr-explorer-prev");
  const nextBtn = el("zr-explorer-next");
  const titleEl = el("zr-explorer-title");
  const yearEl = el("zr-explorer-year");
  const stageEl = el("zr-explorer-stage");
  const beforeImg = el("zr-explorer-before");
  const afterImg = el("zr-explorer-after");
  const slider = el("zr-explorer-slider");
  const storyEl = el("zr-explorer-story");
  const creditEl = el("zr-explorer-credit");
  const counterEl = el("zr-explorer-counter");
  let pairIdx = 0;

  const renderPair = () => {
    const p = pairs[pairIdx];
    titleEl.textContent = p.title;
    yearEl.textContent = `${p.location} · ${p.year} vs. heute`;
    beforeImg.src = p.image;
    beforeImg.alt = `${p.title} (${p.year})`;
    afterImg.src = p.todayImage;
    afterImg.alt = `${p.title} (heute)`;
    storyEl.textContent = p.story || p.hint || "";
    creditEl.textContent = p.credit ? `Quelle: ${p.credit}` : "";
    counterEl.textContent = `${pairIdx + 1} / ${pairs.length}`;
    slider.value = "50";
    stageEl.style.setProperty("--zr-split", "50%");
  };

  startBtn.addEventListener("click", () => {
    ui.lobby.classList.add("hidden");
    sec.classList.remove("hidden");
    pairIdx = 0;
    renderPair();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  backBtn?.addEventListener("click", () => {
    sec.classList.add("hidden");
    ui.lobby.classList.remove("hidden");
  });

  prevBtn?.addEventListener("click", () => {
    pairIdx = (pairIdx - 1 + pairs.length) % pairs.length;
    renderPair();
  });

  nextBtn?.addEventListener("click", () => {
    pairIdx = (pairIdx + 1) % pairs.length;
    renderPair();
  });

  slider?.addEventListener("input", () => {
    stageEl.style.setProperty("--zr-split", `${slider.value}%`);
  });

  if (stageEl && slider) {
    let dragging = false;
    const updateFromClientX = (clientX) => {
      const rect = stageEl.getBoundingClientRect();
      if (!rect.width) return;
      const pct = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
      const rounded = Math.round(pct * 10) / 10;
      stageEl.style.setProperty("--zr-split", `${rounded}%`);
      slider.value = String(Math.round(pct));
    };
    stageEl.addEventListener("pointerdown", (ev) => {
      dragging = true;
      stageEl.setPointerCapture?.(ev.pointerId);
      updateFromClientX(ev.clientX);
    });
    stageEl.addEventListener("pointermove", (ev) => {
      if (!dragging) return;
      updateFromClientX(ev.clientX);
    });
    const endDrag = (ev) => {
      if (!dragging) return;
      dragging = false;
      try { stageEl.releasePointerCapture?.(ev.pointerId); } catch (_) {}
    };
    stageEl.addEventListener("pointerup", endDrag);
    stageEl.addEventListener("pointercancel", endDrag);
  }
}

el("zr-card-btn")?.addEventListener("click", async () => {
  if (!window.TerfensShareCard) return;
  const outcome = await window.TerfensShareCard.shareOrDownload({
    kicker: ui.summaryKicker?.textContent || "Terfens Zeitreise",
    title: ui.summaryTitle?.textContent || "Dein Zeitreise-Ergebnis",
    score: ui.summaryScore?.textContent || "",
    emojis: ui.summaryEmojis?.textContent || "",
    subtitle: "Historische Fotos aus Terfens erraten",
    filename: "terfens-zeitreise.png",
    footer: "terfens.me/zeitreise.html — 46 Fotos · 12 Damals/Heute"
  });
  if (ui.shareStatus) {
    if (outcome === "shared") ui.shareStatus.textContent = "Ergebniskarte geteilt!";
    else if (outcome === "downloaded") ui.shareStatus.textContent = "Ergebniskarte als PNG gespeichert!";
    else if (outcome === "error") ui.shareStatus.textContent = "Bild-Export nicht verfügbar.";
  }
});

init();
