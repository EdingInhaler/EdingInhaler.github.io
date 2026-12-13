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

function pickRoundSpots(spots, count = 5, seedStr = null) {
  if (!Array.isArray(spots) || spots.length === 0) return [];
  const targetCount = Math.max(0, Math.min(Number(count) || 5, spots.length));
  if (targetCount === 0) return [];

  const rng = seedStr ? seededRng(String(seedStr)) : Math.random;
  const copy = spots.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }

  return copy.slice(0, targetCount).map((spot) => {
    const baseHeading = Number(spot.heading) || 0;
    const flip = !seedStr && rng() >= 0.5 ? 180 : 0;
    const heading = ((Math.round(baseHeading + flip) % 360) + 360) % 360;
    return { spot, heading };
  });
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
  const mode = params.mode === "daily" ? "daily" : "free";
  const diffMap = { normal: "Normal", pro: "Profi", nmpz: "Standbild" };
  const diffLabel = diffMap[params.difficulty] || "Normal";
  const dateLabel = params.dateKey ? ` ${formatDateKeyReadable(params.dateKey)}` : "";
  const modeHeader = mode === "daily" ? `Tages-Challenge${dateLabel}` : "Freies Spiel";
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

function initTerfensGuessr() {
  const lobbyEl = document.getElementById("guessr-lobby");
  const stageEl = document.getElementById("guessr-stage");
  const resultEl = document.getElementById("guessr-round-result");
  const summaryEl = document.getElementById("guessr-summary");
  if (!lobbyEl || !stageEl || !resultEl || !summaryEl) return;

  const startBtn = document.getElementById("guessr-start-btn");
  const lobbyErrorEl = document.getElementById("guessr-lobby-error");
  const lobbyBestEl = document.getElementById("lobby-stat-best");
  const lobbyGamesEl = document.getElementById("lobby-stat-games");
  const lobbyPoolEl = document.getElementById("lobby-stat-pool");
  const lobbyDailyBannerEl = document.getElementById("lobby-daily-banner");
  const modeBtns = Array.from(document.querySelectorAll("[data-mode]"));
  const diffBtns = Array.from(document.querySelectorAll("[data-difficulty]"));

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

  const summaryTotalEl = document.getElementById("summary-total-points");
  const summaryRankEl = document.getElementById("summary-rank-title");
  const summaryHighscoreEl = document.getElementById("summary-highscore-pill");
  const summaryModePillEl = document.getElementById("summary-mode-pill");
  const summaryRoundListEl = document.getElementById("summary-round-list");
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
  let timerInterval = null;
  let timeRemaining = 0;

  let game = null;

  const diffLabels = { normal: "Normal", pro: "Profi", nmpz: "Standbild" };

  function readStats() {
    try {
      const raw = localStorage.getItem(GUESSR_CONFIG.STATS_KEY);
      if (!raw) return { gamesPlayed: 0, bestScore: 0, bestDailyScore: 0 };
      const parsed = JSON.parse(raw);
      return {
        gamesPlayed: Number(parsed.gamesPlayed) || 0,
        bestScore: Number(parsed.bestScore) || 0,
        bestDailyScore: Number(parsed.bestDailyScore) || 0
      };
    } catch (_) {
      return { gamesPlayed: 0, bestScore: 0, bestDailyScore: 0 };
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

  function refreshLobbyStats() {
    const stats = readStats();
    if (lobbyBestEl) {
      lobbyBestEl.textContent = stats.bestScore > 0 ? `${formatPointsDe(stats.bestScore)} / 25.000` : "– / 25.000";
    }
    if (lobbyGamesEl) {
      lobbyGamesEl.textContent = String(stats.gamesPlayed);
    }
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
        if (lobbyPoolEl && spotsCache.length > 0) {
          lobbyPoolEl.textContent = `${spotsCache.length} Orte`;
        }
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
      const prefix = game.mode === "daily" ? "Tages-Challenge · " : "";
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
    actualPin.bindPopup(`<strong>${spot.label}</strong>`);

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

  function showSummary() {
    stopRoundTimer();
    showSection(summaryEl);
    ensureSummaryMap();
    summaryLayerGroup.clearLayers();

    const prevStats = readStats();
    const isNewBest = game.totalScore > prevStats.bestScore && game.totalScore > 0;
    const nextStats = {
      gamesPlayed: prevStats.gamesPlayed + 1,
      bestScore: Math.max(prevStats.bestScore, game.totalScore),
      bestDailyScore:
        game.mode === "daily"
          ? Math.max(prevStats.bestDailyScore, game.totalScore)
          : prevStats.bestDailyScore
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
      const prefix =
        game.mode === "daily"
          ? `Tages-Challenge ${formatDateKeyReadable(game.dateKey)} · `
          : "Freies Spiel · ";
      summaryModePillEl.textContent = `${prefix}${diffLabels[game.difficulty] || "Normal"}`;
    }
    if (summaryShareBtn) {
      summaryShareBtn.textContent = "Ergebnis teilen";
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
      actual.bindPopup(`<strong>Runde ${roundNum}: ${r.spot.label}</strong>`);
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
      const { spots } = await ensureLocalData();
      if (!spots || spots.length < GUESSR_CONFIG.ROUNDS_PER_GAME) {
        throw new Error("Zu wenige Street-View-Orte verfügbar.");
      }

      const dateKey = getLocalDateKeyDe();
      const seedStr = selectedMode === "daily" ? `terfens-daily-${dateKey}` : null;
      const rounds = pickRoundSpots(spots, GUESSR_CONFIG.ROUNDS_PER_GAME, seedStr);

      game = {
        mode: selectedMode,
        difficulty: selectedDifficulty,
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
    game = null;
    refreshLobbyStats();
    showSection(lobbyEl);
  }

  // Option selection bindings
  modeBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      selectedMode = btn.dataset.mode === "daily" ? "daily" : "free";
      modeBtns.forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
    });
  });

  diffBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const val = btn.dataset.difficulty;
      selectedDifficulty = val === "pro" || val === "nmpz" ? val : "normal";
      diffBtns.forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
    });
  });

  startBtn?.addEventListener("click", launchNewGame);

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
      dateKey: game.dateKey,
      totalScore: game.totalScore,
      maxScore: GUESSR_CONFIG.ROUNDS_PER_GAME * GUESSR_CONFIG.MAX_ROUND_POINTS,
      rounds: game.results
    });
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(text);
        summaryShareBtn.textContent = "In Zwischenablage kopiert ✓";
        window.setTimeout(() => {
          summaryShareBtn.textContent = "Ergebnis teilen";
        }, 2500);
        return;
      }
    } catch (_) {}
    summaryShareBtn.textContent = "Teilen nicht unterstützt";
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

  // Lokale Spot-Anzahl + persönliche Werte vorladen (keine externen Anfragen!)
  refreshLobbyStats();
  ensureLocalData().catch(() => {});
}

if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
  document.addEventListener("DOMContentLoaded", initTerfensGuessr);
}
