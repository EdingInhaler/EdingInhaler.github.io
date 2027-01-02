import {
  GTA_ACORNS,
  GTA_LANDMARKS,
  GTA_MISSIONS,
  GTA_RAMPS,
  GTA_SAVE_KEY,
  GTA_SPEED_TRAPS,
  GTA_VEHICLES,
  GTA_WATER_ZONES,
  TERFENS_BOUNDS,
  buildBuildingGrid,
  buildRoadGraph,
  buildRoadGrid,
  createDefaultSave,
  distanceMeters,
  findNearestRoadPoint,
  findNearestRoadSegmentPoint,
  findRoadPath,
  getLandmarkDef,
  getNearestDistrict,
  getTileBoundsForViewport,
  getTileCoordsForWorldRadius,
  getVehicleDef,
  isPointInWater,
  isPointOnRealRoad,
  latLngToMercatorPx,
  latLngToWorld,
  mercatorPxToLatLng,
  resolveRealBuildingsCollision,
  sanitizeSave,
  stepVehiclePhysics,
  worldToLatLng
} from "./gta/engine.mjs?v=66";
import {
  CAMERA_LABELS,
  CAMERA_MODES,
  createWebGLRenderer,
  projectWorldToScreen
} from "./gta/renderer3d.mjs?v=66";

const BOUNDARY_URL = "./assets/data/terfens-boundary.json";
const SPOTS_URL = "./assets/data/terfens-spots.json";
const BUILDINGS_URL = "./assets/data/terfens-buildings.json";
const ROADS_URL = "./assets/data/terfens-roads.json";
const MAX_TILES_CACHE = 180;
const TIME_MODES = ["day", "dusk", "night"];
const TIME_ICONS = { day: "☀️", dusk: "🌇", night: "🌙" };
const PAY_N_SPRAY_COST = 200;
const BAIL_COST = 250;

/* ==================== Web Audio Synthesizer ==================== */
function createSoundEngine() {
  let ctx = null;
  let muted = false;
  let engineOsc = null;
  let engineGain = null;

  const ensureCtx = () => {
    if (muted) return null;
    if (!ctx && typeof window !== "undefined") {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
      } catch {
        return null;
      }
    }
    if (ctx && ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    return ctx;
  };

  const ensureEngine = () => {
    const c = ensureCtx();
    if (!c || engineOsc) return;
    try {
      engineOsc = c.createOscillator();
      engineGain = c.createGain();
      engineOsc.type = "sawtooth";
      engineOsc.frequency.value = 55;
      engineGain.gain.value = 0;

      const filter = c.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 210;

      engineOsc.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(c.destination);
      engineOsc.start();
    } catch {
      engineOsc = null;
      engineGain = null;
    }
  };

  const updateEngine = (active, speedRatio, boosting) => {
    if (muted || !engineOsc || !engineGain || !ctx) {
      if (engineGain && ctx) {
        engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
      }
      return;
    }
    if (!active) {
      engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
      return;
    }
    const freq = 52 + Math.min(1.4, speedRatio) * 115 + (boosting ? 28 : 0);
    const vol = 0.02 + Math.min(1, speedRatio) * 0.028;
    engineOsc.frequency.setTargetAtTime(freq, ctx.currentTime, 0.06);
    engineGain.gain.setTargetAtTime(vol, ctx.currentTime, 0.08);
  };

  const playTone = (freq, dur = 0.14, type = "triangle", gainPeak = 0.09, endFreq = null) => {
    const c = ensureCtx();
    if (!c) return;
    try {
      const now = c.currentTime;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + dur);
      }
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } catch {}
  };

  return {
    unlock() {
      ensureEngine();
    },
    setMuted(next) {
      muted = Boolean(next);
      if (muted && engineGain && ctx) {
        engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.04);
      }
    },
    isMuted() {
      return muted;
    },
    updateEngine,
    playHorn(hz = 340, isSiren = false) {
      if (isSiren) {
        playTone(620, 0.22, "square", 0.045, 860);
        setTimeout(() => playTone(860, 0.22, "square", 0.04, 620), 220);
      } else {
        playTone(hz, 0.18, "sawtooth", 0.05);
      }
    },
    playCrash() {
      playTone(135, 0.18, "sawtooth", 0.09, 45);
    },
    playExplosion() {
      playTone(110, 0.55, "sawtooth", 0.14, 28);
      setTimeout(() => playTone(75, 0.45, "square", 0.08, 22), 60);
    },
    playCamera() {
      playTone(1450, 0.07, "square", 0.06, 900);
      setTimeout(() => playTone(1100, 0.09, "triangle", 0.05, 500), 50);
    },
    playJump() {
      playTone(260, 0.28, "triangle", 0.08, 620);
    },
    playAcorn() {
      playTone(587.33, 0.12, "triangle", 0.09);
      setTimeout(() => playTone(880, 0.24, "triangle", 0.09), 90);
    },
    playMissionStart() {
      playTone(392, 0.12, "triangle", 0.08);
      setTimeout(() => playTone(523.25, 0.2, "triangle", 0.08), 100);
    },
    playMissionComplete() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, i) => setTimeout(() => playTone(n, 0.24, "triangle", 0.095), i * 110));
    },
    playFail() {
      playTone(260, 0.22, "sawtooth", 0.07, 175);
      setTimeout(() => playTone(185, 0.34, "sawtooth", 0.07, 110), 200);
    },
    playRepair() {
      playTone(440, 0.12, "sine", 0.08, 660);
      setTimeout(() => playTone(660, 0.18, "sine", 0.08, 880), 110);
    }
  };
}

/* ==================== OSM Tile Cache ==================== */
const SAMPLE_OFFSETS = [
  [0, 0],
  [-3, 0],
  [3, 0],
  [0, -3],
  [0, 3],
  [-6, 0],
  [6, 0],
  [0, -6],
  [0, 6],
  [-4, -4],
  [4, 4],
  [-4, 4],
  [4, -4]
];

function createTileCache() {
  const map = new Map();
  const satMap = new Map();

  const touchIn = (cache, key, entry) => {
    cache.delete(key);
    cache.set(key, entry);
  };

  const get = (z, tx, ty) => {
    const key = `${z}/${tx}/${ty}`;
    const existing = map.get(key);
    if (existing) {
      touchIn(map, key, existing);
      return existing;
    }
    if (map.size >= MAX_TILES_CACHE) {
      const oldestKey = map.keys().next().value;
      if (oldestKey !== undefined) map.delete(oldestKey);
    }
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.referrerPolicy = "strict-origin-when-cross-origin";
    const entry = { img, loaded: false, failed: false };
    img.onload = () => {
      entry.loaded = true;
    };
    img.onerror = () => {
      entry.failed = true;
    };
    img.src = `https://tile.openstreetmap.org/${z}/${tx}/${ty}.png`;
    map.set(key, entry);
    return entry;
  };

  const getSat = (z, tx, ty) => {
    const key = `${z}/${tx}/${ty}`;
    const existing = satMap.get(key);
    if (existing) {
      touchIn(satMap, key, existing);
      return existing;
    }
    if (satMap.size >= MAX_TILES_CACHE) {
      const oldestKey = satMap.keys().next().value;
      if (oldestKey !== undefined) satMap.delete(oldestKey);
    }
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.referrerPolicy = "strict-origin-when-cross-origin";
    const entry = { img, loaded: false, failed: false, usedFallback: false };
    img.onload = () => {
      entry.loaded = true;
    };
    img.onerror = () => {
      if (!entry.usedFallback) {
        entry.usedFallback = true;
        img.src = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${ty}/${tx}`;
      } else {
        entry.failed = true;
      }
    };
    // Austrian high-res 30cm orthofoto (note: ty before tx!)
    img.src = `https://mapsneu.wien.gv.at/basemap/bmaporthofoto30cm/normal/google3857/${z}/${ty}/${tx}.jpeg`;
    satMap.set(key, entry);
    return entry;
  };

  return { get, getSat };
}

/* ==================== Save Storage ==================== */
function loadSave() {
  try {
    const raw = localStorage.getItem(GTA_SAVE_KEY);
    if (!raw) return createDefaultSave();
    return sanitizeSave(JSON.parse(raw));
  } catch {
    return createDefaultSave();
  }
}

function persistSave(save) {
  try {
    localStorage.setItem(GTA_SAVE_KEY, JSON.stringify(save));
  } catch {}
}

function formatEuro(val) {
  return `€\u00a0${Math.round(Number(val) || 0).toLocaleString("de-AT")}`;
}

function formatTimer(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}

function initGrandTheftTerfens() {
  const mainEl = document.getElementById("main-content");
  const introEl = document.getElementById("gta-intro");
  const stageEl = document.getElementById("gta-stage");
  const canvas = document.getElementById("gta-canvas");
  const overlayCanvas = document.getElementById("gta-overlay-canvas");
  const radarCanvas = document.getElementById("gta-radar");
  if (!introEl || !stageEl || !canvas || !radarCanvas) return;

  const renderer3d = createWebGLRenderer(canvas);
  const ctx = renderer3d ? null : canvas.getContext("2d");
  const overlayCtx = overlayCanvas ? overlayCanvas.getContext("2d") : null;
  const radarCtx = radarCanvas.getContext("2d");

  const startBtn = document.getElementById("gta-start-btn");
  const fsStartBtn = document.getElementById("gta-fullscreen-start-btn");
  const introMissionsEl = document.getElementById("gta-intro-missions");
  const introAcornsEl = document.getElementById("gta-intro-acorns");
  const introCashEl = document.getElementById("gta-intro-cash");

  const flashOverlayEl = document.getElementById("gta-flash-overlay");
  const hudCashEl = document.getElementById("gta-hud-cash");
  const hudStarsEl = document.getElementById("gta-hud-stars");
  const hudDistrictEl = document.getElementById("gta-hud-district");
  const hudVehicleEl = document.getElementById("gta-hud-vehicle");
  const hudSpeedEl = document.getElementById("gta-hud-speed");
  const hudHpBarEl = document.getElementById("gta-hud-hp-bar");
  const hudNitroBarEl = document.getElementById("gta-hud-nitro-bar");

  const mapBtn = document.getElementById("gta-map-btn");
  const phoneBtn = document.getElementById("gta-phone-btn");
  const camBtn = document.getElementById("gta-cam-btn");
  const roadBtn = document.getElementById("gta-road-btn");
  const timeBtn = document.getElementById("gta-time-btn");
  const soundBtn = document.getElementById("gta-sound-btn");
  const fsBtn = document.getElementById("gta-fs-btn");
  const exitBtn = document.getElementById("gta-exit-btn");

  const radarWrapEl = document.getElementById("gta-radar-wrap");

  const missionHudEl = document.getElementById("gta-mission-hud");
  const missionTitleEl = document.getElementById("gta-mission-title");
  const missionPromptEl = document.getElementById("gta-mission-prompt");
  const missionDistEl = document.getElementById("gta-mission-dist");
  const missionTimerEl = document.getElementById("gta-mission-timer");
  const missionAbortBtn = document.getElementById("gta-mission-abort-btn");

  const toastEl = document.getElementById("gta-toast");
  const promptEl = document.getElementById("gta-prompt");

  const phoneModalEl = document.getElementById("gta-phone-modal");
  const phoneCloseBtn = document.getElementById("gta-phone-close-btn");
  const phoneBodyEl = document.getElementById("gta-phone-body");
  const phoneTabs = Array.from(document.querySelectorAll("[data-phone-tab]"));

  const mapModalEl = document.getElementById("gta-map-modal");
  const mapCanvas = document.getElementById("gta-map-canvas");
  const mapCtx = mapCanvas ? mapCanvas.getContext("2d") : null;
  const mapLayerBtn = document.getElementById("gta-map-layer-btn");
  const mapCenterBtn = document.getElementById("gta-map-center-btn");
  const mapClearWpBtn = document.getElementById("gta-map-clear-wp-btn");
  const mapCloseBtn = document.getElementById("gta-map-close-btn");
  const mapZoomInBtn = document.getElementById("gta-map-zoom-in");
  const mapZoomOutBtn = document.getElementById("gta-map-zoom-out");
  const mapInfoEl = document.getElementById("gta-map-info");

  const steerPadEl = document.getElementById("gta-steer-pad");
  const steerLeftEl = document.getElementById("gta-btn-left");
  const steerRightEl = document.getElementById("gta-btn-right");
  const steerThumbEl = document.getElementById("gta-steer-thumb");
  const touchGasBtn = document.getElementById("gta-btn-gas");
  const touchBrakeBtn = document.getElementById("gta-btn-brake");
  const touchDriftBtn = document.getElementById("gta-btn-drift");
  const touchBoostBtn = document.getElementById("gta-btn-boost");
  const touchEnterBtn = document.getElementById("gta-btn-enter");
  const touchHornBtn = document.getElementById("gta-btn-horn");

  const sound = createSoundEngine();
  const tiles = createTileCache();

  let save = loadSave();
  let running = false;
  let rafId = 0;
  let lastTs = 0;
  let simTime = 0;
  let timeModeIdx = 0;
  let activePhoneTab = "missions";
  let toastTimer = 0;
  let cameraFlash = 0;
  let nextVehUid = 1;
  let dataLoaded = false;

  // World data (real Terfens coordinates)
  let boundaryWorld = [];
  let roadPointsWorld = [];
  let buildingGrid = null;
  let roadGrid = null;
  let roadGraph = null;
  let customWaypoint = null;
  let gpsRoute = [];
  let lastGpsRecompute = -10;
  let lastGpsTargetKey = "";
  const mapState = {
    x: 0,
    y: 0,
    pxPerMeter: 0.42,
    layer: "sat",
    selectedLandmark: null,
    dragging: false,
    moved: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0
  };
  const treesWorld = [];
  const landmarksWorld = GTA_LANDMARKS.map((lm) => {
    const pos = latLngToWorld(lm.lat, lm.lng);
    return { ...lm, x: pos.x, y: pos.y };
  });
  const acornsWorld = GTA_ACORNS.map((a) => {
    const pos = latLngToWorld(a.lat, a.lng);
    return { ...a, x: pos.x, y: pos.y };
  });
  const trapsWorld = GTA_SPEED_TRAPS.map((t) => {
    const pos = latLngToWorld(t.lat, t.lng);
    return { ...t, x: pos.x, y: pos.y, cooldown: 0 };
  });
  const rampsWorld = GTA_RAMPS.map((r) => {
    const pos = latLngToWorld(r.lat, r.lng);
    return { ...r, x: pos.x, y: pos.y };
  });
  const waterZonesWorld = GTA_WATER_ZONES.map((z) => {
    const pos = latLngToWorld(z.lat, z.lng);
    return { ...z, x: pos.x, y: pos.y };
  });

  const worldMin = latLngToWorld(TERFENS_BOUNDS.maxLat, TERFENS_BOUNDS.minLng);
  const worldMax = latLngToWorld(TERFENS_BOUNDS.minLat, TERFENS_BOUNDS.maxLng);

  // Entities
  const vehicles = [];
  const pedestrians = [];
  const particles = [];
  const tireMarks = [];

  const dorfplatz = getLandmarkDef("dorfplatz");
  const startPos = latLngToWorld(dorfplatz.lat, dorfplatz.lng);

  const player = {
    x: startPos.x + 14,
    y: startPos.y + 16,
    angle: 0,
    speed: 0,
    vehicle: null,
    onFootSpeed: 6.6
  };

  const cam = {
    x: player.x,
    y: player.y,
    yaw: 0,
    modeIdx: 0,
    pxPerMeter: 3.8
  };

  let wantedStars = 0;
  let evadeTimer = 0;
  let arrestTimer = 0;
  let driftDistance = 0;
  let wasDrifting = false;
  let activeMission = null;
  let interactTarget = null;

  const keys = new Set();
  const touchState = {
    steerActive: false,
    steerId: null,
    steer: 0,
    gas: false,
    brake: false,
    drift: false,
    boost: false
  };

  const updateIntroStats = () => {
    if (introMissionsEl) introMissionsEl.textContent = `${save.completedMissions.length} / ${GTA_MISSIONS.length}`;
    if (introAcornsEl) introAcornsEl.textContent = `${save.collectedAcorns.length} / ${GTA_ACORNS.length}`;
    if (introCashEl) introCashEl.textContent = formatEuro(save.cash);
  };
  updateIntroStats();

  const showToast = (text, durationSec = 2.6) => {
    if (!toastEl) return;
    toastEl.textContent = text;
    toastEl.hidden = false;
    toastTimer = durationSec;
  };

  const makeVehicle = (typeId, x, y, angle = 0, options = {}) => {
    const def = getVehicleDef(typeId);
    const v = {
      uid: nextVehUid++,
      typeId: def.id,
      def,
      x,
      y,
      vx: 0,
      vy: 0,
      z: 0,
      vz: 0,
      jumpStart: null,
      angle,
      speed: 0,
      forwardSpeed: 0,
      lateralSlip: 0,
      isDrifting: false,
      isBoosting: false,
      steerAngle: 0,
      nitro: 100,
      hp: def.hp,
      maxHp: def.hp,
      burning: false,
      burnTimer: 0,
      color: options.color || def.color,
      isAI: Boolean(options.isAI),
      isPolice: Boolean(options.isPolice || def.id === "polizei"),
      aiTarget: options.aiTarget || null,
      aiSpeed: options.aiSpeed || Math.min(13, def.maxSpeed * 0.45),
      sirenOn: Boolean(options.isPolice),
      isParkedSignature: Boolean(options.isParkedSignature)
    };
    vehicles.push(v);
    return v;
  };

  const spawnParticles = (x, y, color, count = 6, spread = 4) => {
    for (let i = 0; i < count; i += 1) {
      if (particles.length > 300) particles.shift();
      const ang = Math.random() * Math.PI * 2;
      const spd = Math.random() * spread;
      particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0.35 + Math.random() * 0.4,
        maxLife: 0.75,
        size: 1.8 + Math.random() * 2.8,
        color
      });
    }
  };

  const pickNearbyRoadPoint = (x, y, minD = 60, maxD = 260) => {
    if (!roadPointsWorld.length) {
      return { x: startPos.x + (Math.random() - 0.5) * 400, y: startPos.y + (Math.random() - 0.5) * 400 };
    }
    const candidates = [];
    for (let i = 0; i < roadPointsWorld.length; i += 1) {
      const p = roadPointsWorld[i];
      const d = Math.hypot(p.x - x, p.y - y);
      if (d >= minD && d <= maxD) candidates.push(p);
    }
    if (candidates.length > 0) {
      return candidates[Math.floor(Math.random() * candidates.length)];
    }
    return roadPointsWorld[Math.floor(Math.random() * roadPointsWorld.length)];
  };

  const seedPedestrians = () => {
    pedestrians.length = 0;
    const hubs = ["dorfplatz", "kirche", "weisslahn", "hausamkopf", "vomperbach", "bhf_terfens"];
    const shirtPalette = ["#f87171", "#60a5fa", "#fbbf24", "#34d399", "#a78bfa", "#f472b6", "#e2e8f0"];
    for (let i = 0; i < 18; i += 1) {
      const lm = landmarksWorld.find((l) => l.id === hubs[i % hubs.length]) || landmarksWorld[0];
      const ang = (i * 2.1) % (Math.PI * 2);
      const dist = 20 + (i % 4) * 9;
      pedestrians.push({
        x: lm.x + Math.cos(ang) * dist,
        y: lm.y + Math.sin(ang) * dist,
        homeX: lm.x,
        homeY: lm.y,
        angle: Math.random() * Math.PI * 2,
        speed: 1.3 + Math.random() * 0.8,
        wanderTimer: 1 + Math.random() * 3,
        scaredTimer: 0,
        color: shirtPalette[i % shirtPalette.length]
      });
    }
  };

  const snapToNearestRoad = () => {
    const pt = findNearestRoadSegmentPoint(player.x, player.y, roadGrid, roadPointsWorld);
    if (player.vehicle) {
      player.vehicle.x = pt.x;
      player.vehicle.y = pt.y;
      player.vehicle.vx = 0;
      player.vehicle.vy = 0;
      player.vehicle.speed = 0;
      player.vehicle.steerAngle = 0;
      player.vehicle.angle = pt.angle || player.vehicle.angle;
      player.vehicle.z = 0;
      player.vehicle.vz = 0;
      player.vehicle.jumpStart = null;
    }
    player.x = pt.x;
    player.y = pt.y;
    player.angle = pt.angle || player.angle;
    player.speed = 0;
    cam.x = pt.x;
    cam.y = pt.y;
    cam.yaw = player.angle;
    showToast("Zurück auf der Straße", 1.8);
  };

  const seedTrees = () => {
    treesWorld.length = 0;
    const hubs = ["marialarch", "weisslahn", "umlberg", "dorfplatz", "hausamkopf", "vomperbach", "garage"];
    let seed = 61231337;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 120; i += 1) {
      const lm = landmarksWorld.find((l) => l.id === hubs[i % hubs.length]) || landmarksWorld[0];
      const ang = rand() * Math.PI * 2;
      const dist = 28 + rand() * 205;
      const tx = lm.x + Math.cos(ang) * dist;
      const ty = lm.y + Math.sin(ang) * dist;
      if (isPointInWater(tx, ty)) continue;
      // Avoid spawning trees on real roads or inside real buildings
      if (roadGrid && isPointOnRealRoad(tx, ty, roadGrid, 4.5)) continue;
      if (buildingGrid) {
        const probe = { x: tx, y: ty };
        if (resolveRealBuildingsCollision(probe, buildingGrid, 3.2).hit) continue;
      }
      let tooClose = false;
      for (let j = 0; j < landmarksWorld.length; j += 1) {
        if (Math.hypot(tx - landmarksWorld[j].x, ty - landmarksWorld[j].y) < 16) { tooClose = true; break; }
      }
      if (tooClose) continue;
      treesWorld.push({ x: tx, y: ty, h: 7.5 + rand() * 5.5, a: rand() * Math.PI * 2 });
    }
  };

  const seedWorldVehicles = () => {
    vehicles.length = 0;
    seedTrees();

    for (const def of GTA_VEHICLES) {
      if (!def.spawnLandmarkId) continue;
      const lm = landmarksWorld.find((l) => l.id === def.spawnLandmarkId);
      if (!lm) continue;
      const roadPt = findNearestRoadSegmentPoint(lm.x, lm.y, roadGrid, roadPointsWorld);
      makeVehicle(def.id, roadPt.x, roadPt.y, roadPt.angle || 0, {
        isParkedSignature: true
      });
    }

    const startRoad = findNearestRoadSegmentPoint(startPos.x + 22, startPos.y + 18, roadGrid, roadPointsWorld);
    const starter = makeVehicle("sport", startRoad.x, startRoad.y, startRoad.angle || 0, {
      color: "#1ea87a",
      isParkedSignature: true
    });
    player.vehicle = starter;
    player.x = starter.x;
    player.y = starter.y;
    player.angle = starter.angle;
    cam.x = starter.x;
    cam.y = starter.y;
    cam.yaw = starter.angle;

    const aiTypes = ["traktor", "moped", "sport", "vvtbus", "besilkw", "buggy"];
    for (let i = 0; i < 16; i += 1) {
      const pt = roadPointsWorld.length
        ? roadPointsWorld[Math.floor((i * roadPointsWorld.length) / 16)]
        : { x: startPos.x + (i - 8) * 90, y: startPos.y + ((i % 3) - 1) * 60 };
      const t = aiTypes[i % aiTypes.length];
      const nextPt = pickNearbyRoadPoint(pt.x, pt.y, 40, 220);
      const ang = Math.atan2(nextPt.y - pt.y, nextPt.x - pt.x);
      makeVehicle(t, pt.x, pt.y, ang, {
        isAI: true,
        aiTarget: nextPt,
        aiSpeed: 8 + (i % 5) * 1.8
      });
    }
    seedPedestrians();
  };

  const ensurePoliceCount = () => {
    const policeAlive = vehicles.filter((v) => v.isPolice && v.isAI);
    const targetCount = wantedStars === 0 ? 0 : Math.min(4, wantedStars);

    if (targetCount === 0) {
      for (let i = vehicles.length - 1; i >= 0; i -= 1) {
        if (vehicles[i].isPolice && vehicles[i].isAI && vehicles[i] !== player.vehicle) {
          vehicles.splice(i, 1);
        }
      }
      return;
    }

    while (policeAlive.length < targetCount) {
      const spawnPt = pickNearbyRoadPoint(player.x, player.y, 160, 300);
      const ang = Math.atan2(player.y - spawnPt.y, player.x - spawnPt.x);
      const p = makeVehicle("polizei", spawnPt.x, spawnPt.y, ang, {
        isAI: true,
        isPolice: true,
        aiSpeed: 20 + wantedStars * 2.5
      });
      policeAlive.push(p);
    }
  };

  const loadWorldData = async () => {
    if (dataLoaded) return;
    dataLoaded = true;
    try {
      const [bRes, sRes, bldRes, rdRes] = await Promise.all([
        fetch(BOUNDARY_URL).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch(SPOTS_URL).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch(BUILDINGS_URL).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch(ROADS_URL).then((r) => (r.ok ? r.json() : null)).catch(() => null)
      ]);
      if (Array.isArray(bRes)) {
        boundaryWorld = bRes
          .filter((pair) => Array.isArray(pair) && pair.length >= 2)
          .map(([lat, lng]) => latLngToWorld(lat, lng));
      }
      if (Array.isArray(sRes)) {
        roadPointsWorld = sRes
          .filter((s) => typeof s?.lat === "number" && typeof s?.lng === "number")
          .map((s) => latLngToWorld(s.lat, s.lng));
      }
      if (Array.isArray(bldRes)) {
        buildingGrid = buildBuildingGrid(bldRes, 64);
      }
      if (Array.isArray(rdRes)) {
        roadGrid = buildRoadGrid(rdRes, 64);
        roadGraph = buildRoadGraph(rdRes, 1.5, 64);
      }
    } catch {}
    seedWorldVehicles();
  };

  const respawnAtDorfplatz = (spawnCar = false) => {
    const roadPt = findNearestRoadSegmentPoint(startPos.x + 8, startPos.y + 8, roadGrid, roadPointsWorld);
    const rx = roadPt.x;
    const ry = roadPt.y;
    player.vehicle = null;
    player.x = rx;
    player.y = ry;
    player.angle = roadPt.angle || 0;
    player.speed = 0;
    cam.x = rx;
    cam.y = ry;
    cam.yaw = player.angle;
    wantedStars = 0;
    evadeTimer = 0;
    arrestTimer = 0;
    ensurePoliceCount();
    if (spawnCar) {
      const v = makeVehicle("sport", rx, ry, player.angle, { color: "#1ea87a", isParkedSignature: true });
      player.vehicle = v;
    }
  };

  /* ==================== Mission & Economy Logic ==================== */
  const startMission = (missionId) => {
    const def = GTA_MISSIONS.find((m) => m.id === missionId);
    if (!def) return;
    activeMission = {
      def,
      stepIndex: 0,
      timeLeft: def.timeLimitSec
    };
    if (def.wantedOnStart > wantedStars) {
      wantedStars = def.wantedOnStart;
      evadeTimer = 0;
      ensurePoliceCount();
    }
    const first = def.steps[0];
    if (first && distanceMeters({ x: player.x, y: player.y }, latLngToWorld(first.lat, first.lng)) > 550) {
      const w = latLngToWorld(first.lat, first.lng);
      const roadPt = findNearestRoadSegmentPoint(w.x, w.y, roadGrid, roadPointsWorld);
      const tx = roadPt.x;
      const ty = roadPt.y;
      if (player.vehicle) {
        player.vehicle.x = tx;
        player.vehicle.y = ty;
        player.vehicle.vx = 0;
        player.vehicle.vy = 0;
        player.vehicle.speed = 0;
        player.vehicle.steerAngle = 0;
        player.vehicle.angle = roadPt.angle || player.vehicle.angle;
        player.vehicle.z = 0;
        player.vehicle.vz = 0;
        player.vehicle.jumpStart = null;
      }
      player.x = tx;
      player.y = ty;
      player.angle = roadPt.angle || player.angle;
      cam.x = tx;
      cam.y = ty;
      cam.yaw = player.angle;
    }
    sound.playMissionStart();
    showToast(`MISSION: ${def.title}`, 2.8);
    closePhone();
  };

  const failMission = (reason = "Zeit abgelaufen!") => {
    if (!activeMission) return;
    sound.playFail();
    showToast(`GESCHEITERT: ${reason}`, 3);
    activeMission = null;
  };

  const completeMission = () => {
    if (!activeMission) return;
    const def = activeMission.def;
    save.cash += def.rewardCash;
    save.respect += def.rewardRespect;
    if (!save.completedMissions.includes(def.id)) {
      save.completedMissions.push(def.id);
    }
    persistSave(save);
    updateIntroStats();
    sound.playMissionComplete();
    showToast(`MISSION ERFÜLLT! +${formatEuro(def.rewardCash)}`, 3.6);
    spawnParticles(player.x, player.y, "#f6c453", 28, 9);
    activeMission = null;
  };

  const usePayNSpray = () => {
    if (!player.vehicle) {
      showToast("Fahrzeug zum Reparieren nötig!", 2);
      return;
    }
    if (save.cash < PAY_N_SPRAY_COST && wantedStars === 0 && player.vehicle.hp >= player.vehicle.maxHp && !player.vehicle.burning) {
      showToast("Fahrzeug ist schon top!", 1.8);
      return;
    }
    const cost = save.cash >= PAY_N_SPRAY_COST ? PAY_N_SPRAY_COST : 0;
    save.cash -= cost;
    player.vehicle.hp = player.vehicle.maxHp;
    player.vehicle.burning = false;
    player.vehicle.burnTimer = 0;
    player.vehicle.nitro = 100;
    const palette = ["#1ea87a", "#e8b438", "#2563eb", "#d63b2f", "#f97316", "#8b5cf6", "#f8fafc"];
    player.vehicle.color = palette[Math.floor(Math.random() * palette.length)];
    const cleared = wantedStars > 0;
    if (cleared) {
      save.stats.starsEvaded += wantedStars;
      wantedStars = 0;
      evadeTimer = 0;
      arrestTimer = 0;
      ensurePoliceCount();
    }
    persistSave(save);
    updateIntroStats();
    sound.playRepair();
    spawnParticles(player.vehicle.x, player.vehicle.y, "#6cd9ad", 18, 7);
    showToast(cleared ? "FAHNDUNG GELÖSCHT & LACKIERT!" : "REPARIERT, NITRO VOLL & LACKIERT!", 2.8);
  };

  const fastTravelTo = (landmarkId) => {
    const lm = landmarksWorld.find((l) => l.id === landmarkId);
    if (!lm) return;
    const roadPt = findNearestRoadSegmentPoint(lm.x, lm.y, roadGrid, roadPointsWorld);
    const tx = roadPt.x;
    const ty = roadPt.y;
    if (player.vehicle) {
      player.vehicle.x = tx;
      player.vehicle.y = ty;
      player.vehicle.vx = 0;
      player.vehicle.vy = 0;
      player.vehicle.speed = 0;
      player.vehicle.steerAngle = 0;
      player.vehicle.angle = roadPt.angle || player.vehicle.angle;
      player.vehicle.z = 0;
      player.vehicle.vz = 0;
      player.vehicle.jumpStart = null;
    }
    player.x = tx;
    player.y = ty;
    player.angle = roadPt.angle || player.angle;
    cam.x = tx;
    cam.y = ty;
    cam.yaw = player.angle;
    closePhone();
    showToast(`📍 ${lm.shortName}`, 1.8);
  };

  const spawnOrBuyVehicle = (typeId) => {
    const def = getVehicleDef(typeId);
    const owned = save.ownedVehicles.includes(def.id);
    if (!owned) {
      if (save.cash < def.unlockCost) {
        showToast(`Noch ${formatEuro(def.unlockCost - save.cash)} nötig`, 2.2);
        return;
      }
      save.cash -= def.unlockCost;
      save.ownedVehicles.push(def.id);
      persistSave(save);
      updateIntroStats();
    }
    const roadPt = findNearestRoadSegmentPoint(player.x, player.y, roadGrid, roadPointsWorld);
    const v = makeVehicle(def.id, roadPt.x, roadPt.y, roadPt.angle || player.angle, { isParkedSignature: true });
    player.vehicle = v;
    player.x = v.x;
    player.y = v.y;
    cam.x = v.x;
    cam.y = v.y;
    sound.playMissionStart();
    closePhone();
    showToast(`${def.name} bereit!`, 2);
  };

  const triggerHorn = () => {
    sound.playHorn(player.vehicle?.def.hornHz || 360, Boolean(player.vehicle?.def.hasSiren));
    for (const ped of pedestrians) {
      if (Math.hypot(ped.x - player.x, ped.y - player.y) < 35) {
        ped.scaredTimer = 2.4;
        ped.angle = Math.atan2(ped.y - player.y, ped.x - player.x);
      }
    }
  };

  const handleInteract = () => {
    if (!running || (phoneModalEl && !phoneModalEl.hidden)) return;

    if (interactTarget?.type === "mission" && interactTarget.mission) {
      startMission(interactTarget.mission.id);
      return;
    }

    if (interactTarget?.type === "garage" && player.vehicle) {
      usePayNSpray();
      return;
    }

    if (player.vehicle) {
      const v = player.vehicle;
      player.x = v.x - Math.sin(v.angle) * (v.def.widthM + 1.8);
      player.y = v.y + Math.cos(v.angle) * (v.def.widthM + 1.8);
      player.angle = v.angle;
      player.vehicle = null;
      player.speed = 0;
      driftDistance = 0;
      wasDrifting = false;
      return;
    }

    let nearest = null;
    let bestD = 9;
    for (const v of vehicles) {
      const d = Math.hypot(v.x - player.x, v.y - player.y);
      if (d < bestD) {
        bestD = d;
        nearest = v;
      }
    }
    if (nearest) {
      if (nearest.isPolice || nearest.isAI) {
        save.stats.carsStolen += 1;
        if (wantedStars < 3) {
          wantedStars = Math.max(wantedStars, nearest.isPolice ? 2 : 1);
          evadeTimer = 0;
          ensurePoliceCount();
        }
        nearest.isAI = false;
        persistSave(save);
        showToast(nearest.isPolice ? "POLIZEIAUTO GEKAPERT! ★★" : `${nearest.def.name} gekapert!`, 2.2);
      }
      player.vehicle = nearest;
      player.x = nearest.x;
      player.y = nearest.y;
      sound.playHorn(nearest.def.hornHz, nearest.def.hasSiren);
    }
  };

  /* ==================== Terfens-Handy Modal ==================== */
  const el = (tag, attrs = {}, children = []) => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "text") node.textContent = String(v ?? "");
      else if (k === "className") node.className = v;
      else if (k === "onClick") node.addEventListener("click", v);
      else if (v !== undefined && v !== null) node.setAttribute(k, String(v));
    }
    for (const c of children) {
      if (c === null || c === undefined) continue;
      node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    }
    return node;
  };

  const renderPhone = () => {
    if (!phoneBodyEl) return;
    phoneBodyEl.replaceChildren();
    phoneTabs.forEach((t) => {
      const active = t.getAttribute("data-phone-tab") === activePhoneTab;
      t.classList.toggle("is-active", active);
      t.setAttribute("aria-selected", active ? "true" : "false");
    });

    if (activePhoneTab === "missions") {
      GTA_MISSIONS.forEach((m) => {
        const done = save.completedMissions.includes(m.id);
        const isCurrent = activeMission?.def.id === m.id;
        phoneBodyEl.appendChild(
          el("div", { className: "gta-phone-card" }, [
            el("div", { className: "gta-phone-card-head" }, [
              el("strong", { text: `#${m.number} ${m.title}` }),
              el("span", {
                className: done ? "gta-phone-badge is-done" : "gta-phone-badge",
                text: isCurrent ? "Aktiv" : done ? "Erledigt ✓" : formatEuro(m.rewardCash)
              })
            ]),
            el("p", { className: "gta-phone-meta", text: `${m.giver} · ${m.district} · ${m.timeLimitSec}s` }),
            el("p", { className: "gta-phone-meta", text: m.summary }),
            el("div", { className: "gta-phone-actions" }, [
              el("button", {
                type: "button",
                className: isCurrent ? "gta-phone-btn is-danger" : "gta-phone-btn",
                text: isCurrent ? "Abbrechen" : done ? "Nochmal spielen" : "Mission starten",
                onClick: () => {
                  if (isCurrent) {
                    failMission("Abgebrochen");
                    renderPhone();
                  } else {
                    startMission(m.id);
                  }
                }
              })
            ])
          ])
        );
      });
      return;
    }

    if (activePhoneTab === "garage") {
      GTA_VEHICLES.filter((v) => v.id !== "polizei").forEach((v) => {
        const owned = save.ownedVehicles.includes(v.id);
        const kmh = Math.round(v.maxSpeed * 3.6);
        phoneBodyEl.appendChild(
          el("div", { className: "gta-phone-card" }, [
            el("div", { className: "gta-phone-card-head" }, [
              el("strong", { text: v.name }),
              el("span", {
                className: owned ? "gta-phone-badge is-done" : "gta-phone-badge",
                text: owned ? v.category : formatEuro(v.unlockCost)
              })
            ]),
            el("p", { className: "gta-phone-meta", text: `Top-Speed: ca. ${kmh} km/h · Robustheit: ${v.hp} HP` }),
            el("div", { className: "gta-phone-actions" }, [
              el("button", {
                type: "button",
                className: "gta-phone-btn",
                text: owned ? "Hier liefern" : `Kaufen (${formatEuro(v.unlockCost)})`,
                onClick: () => spawnOrBuyVehicle(v.id)
              })
            ])
          ])
        );
      });
      return;
    }

    if (activePhoneTab === "map") {
      GTA_LANDMARKS.forEach((lm) => {
        phoneBodyEl.appendChild(
          el("div", { className: "gta-phone-card" }, [
            el("div", { className: "gta-phone-card-head" }, [
              el("strong", { text: `${lm.icon} ${lm.name}` }),
              el("span", { className: "gta-phone-badge", text: lm.district })
            ]),
            el("p", { className: "gta-phone-meta", text: lm.desc }),
            el("div", { className: "gta-phone-actions" }, [
              el("button", {
                type: "button",
                className: "gta-phone-btn",
                text: "Schnellreise",
                onClick: () => fastTravelTo(lm.id)
              })
            ])
          ])
        );
      });
      return;
    }

    phoneBodyEl.appendChild(
      el("div", { className: "gta-phone-card" }, [
        el("div", { className: "gta-phone-card-head" }, [
          el("strong", { text: "Dein Fortschritt" }),
          el("span", { className: "gta-phone-badge", text: `${save.respect} Respekt` })
        ]),
        el("p", {
          className: "gta-phone-meta",
          text: `Geld: ${formatEuro(save.cash)} · Missionen: ${save.completedMissions.length}/${GTA_MISSIONS.length} · Eicheln: ${save.collectedAcorns.length}/${GTA_ACORNS.length}`
        }),
        el("p", {
          className: "gta-phone-meta",
          text: `Top-Speed: ${Math.round(save.stats.topSpeedKmh)} km/h · Blitzer-Rekord: ${Math.round(save.stats.bestTrapKmh)} km/h · Weitester Sprung: ${Math.round(save.stats.bestJumpM)} m`
        }),
        el("p", {
          className: "gta-phone-meta",
          text: `Strecke: ${save.stats.distanceKm.toFixed(1)} km · Gekapert: ${save.stats.carsStolen} · Entkommen: ${save.stats.starsEvaded}★`
        }),
        el("div", { className: "gta-phone-actions" }, [
          el("button", {
            type: "button",
            className: "gta-phone-btn is-danger",
            text: "Spielstand zurücksetzen",
            onClick: () => {
              save = createDefaultSave();
              persistSave(save);
              updateIntroStats();
              activeMission = null;
              respawnAtDorfplatz(true);
              renderPhone();
              showToast("Spielstand zurückgesetzt", 2);
            }
          })
        ])
      ])
    );

    GTA_ACORNS.forEach((a) => {
      const found = save.collectedAcorns.includes(a.id);
      phoneBodyEl.appendChild(
        el("div", { className: "gta-phone-card" }, [
          el("div", { className: "gta-phone-card-head" }, [
            el("strong", { text: `${found ? "🌰" : "❔"} ${a.label}` }),
            el("span", { className: found ? "gta-phone-badge is-done" : "gta-phone-badge", text: found ? "Gefunden ✓" : "+€ 500" })
          ])
        ])
      );
    });
  };

  const openPhone = (tab) => {
    if (mapModalEl && !mapModalEl.hidden) mapModalEl.hidden = true;
    if (tab) activePhoneTab = tab;
    if (!phoneModalEl) return;
    phoneModalEl.hidden = false;
    renderPhone();
  };

  const closePhone = () => {
    if (phoneModalEl) phoneModalEl.hidden = true;
  };

  /* ==================== Resize ==================== */
  const resizeCanvas = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = stageEl.getBoundingClientRect();
    const w = Math.max(320, Math.round(rect.width));
    const h = Math.max(320, Math.round(rect.height));
    if (ctx) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    if (overlayCanvas && overlayCtx) {
      overlayCanvas.width = Math.round(w * dpr);
      overlayCanvas.height = Math.round(h * dpr);
      overlayCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  };

  const getControlsInput = () => {
    let throttle = 0;
    let steer = 0;
    if (keys.has("KeyW") || keys.has("ArrowUp") || touchState.gas) throttle += 1;
    if (keys.has("KeyS") || keys.has("ArrowDown") || touchState.brake) throttle -= 1;
    if (keys.has("KeyA") || keys.has("ArrowLeft")) steer -= 1;
    if (keys.has("KeyD") || keys.has("ArrowRight")) steer += 1;

    if (touchState.steerActive) {
      steer += touchState.steer;
    }

    return {
      throttle: Math.max(-1, Math.min(1, throttle)),
      steer: Math.max(-1, Math.min(1, steer)),
      drift: keys.has("Space") || touchState.drift,
      boost: keys.has("ShiftLeft") || keys.has("ShiftRight") || touchState.boost
    };
  };

  const getMissionBeacons = () => {
    if (activeMission) return [];
    const seen = new Set();
    const beacons = [];
    for (const m of GTA_MISSIONS) {
      if (save.completedMissions.includes(m.id)) continue;
      const first = m.steps[0];
      if (!first) continue;
      const key = first.landmarkId || m.id;
      if (seen.has(key)) continue;
      seen.add(key);
      const pos = latLngToWorld(first.lat, first.lng);
      const roadPt = findNearestRoadSegmentPoint(pos.x, pos.y, roadGrid, roadPointsWorld);
      beacons.push({ mission: m, x: roadPt.x, y: roadPt.y, radiusM: 22 });
    }
    return beacons;
  };

  const getActiveGpsTarget = () => {
    if (activeMission) {
      const step = activeMission.def.steps[activeMission.stepIndex];
      const w = latLngToWorld(step.lat, step.lng);
      return { x: w.x, y: w.y, key: `m:${activeMission.def.id}:${activeMission.stepIndex}`, isMission: true };
    }
    if (customWaypoint) {
      return { x: customWaypoint.x, y: customWaypoint.y, key: `w:${Math.round(customWaypoint.x)},${Math.round(customWaypoint.y)}`, isMission: false };
    }
    return null;
  };

  const updateGpsRoute = (force = false) => {
    const target = getActiveGpsTarget();
    if (!target) {
      gpsRoute = [];
      lastGpsTargetKey = "";
      return;
    }
    const targetChanged = target.key !== lastGpsTargetKey;
    if (!force && !targetChanged && simTime - lastGpsRecompute < 0.85) return;
    if (!force && !targetChanged && gpsRoute.length >= 2) {
      const p0 = gpsRoute[0];
      if (Math.hypot(player.x - p0.x, player.y - p0.y) < 30) return;
    }
    gpsRoute = findRoadPath(player.x, player.y, target.x, target.y, roadGraph);
    lastGpsTargetKey = target.key;
    lastGpsRecompute = simTime;
  };

  const setCustomWaypoint = (wx, wy, label = "GPS-Wegpunkt") => {
    const snapped = findNearestRoadSegmentPoint(wx, wy, roadGrid, roadPointsWorld);
    customWaypoint = { x: snapped.x, y: snapped.y, label };
    if (mapClearWpBtn) mapClearWpBtn.hidden = false;
    updateGpsRoute(true);
    sound.playMissionStart();
    const d = Math.round(Math.hypot(snapped.x - player.x, snapped.y - player.y));
    showToast(`📍 ${label} · ${d} m`, 2.4);
  };

  const clearCustomWaypoint = () => {
    customWaypoint = null;
    if (mapClearWpBtn) mapClearWpBtn.hidden = true;
    updateGpsRoute(true);
  };

  const stepSimulation = (dt) => {
    simTime += dt;
    if (toastTimer > 0) {
      toastTimer -= dt;
      if (toastTimer <= 0 && toastEl) toastEl.hidden = true;
    }
    if (cameraFlash > 0) {
      cameraFlash = Math.max(0, cameraFlash - dt * 1.4);
      if (flashOverlayEl) flashOverlayEl.style.opacity = String(cameraFlash.toFixed(2));
    }

    const phoneOpen = Boolean(phoneModalEl && !phoneModalEl.hidden);
    const mapOpen = Boolean(mapModalEl && !mapModalEl.hidden);
    const input = phoneOpen || mapOpen ? { throttle: 0, steer: 0, drift: false, boost: false } : getControlsInput();

    // Update street-following GPS route & auto-clear custom waypoint upon arrival
    updateGpsRoute(false);
    if (customWaypoint && Math.hypot(player.x - customWaypoint.x, player.y - customWaypoint.y) < 20) {
      const label = customWaypoint.label;
      clearCustomWaypoint();
      sound.playAcorn();
      showToast(`Ziel erreicht: ${label} ✓`, 2.4);
    }
    const prevX = player.x;
    const prevY = player.y;

    // Player movement
    if (player.vehicle) {
      const v = player.vehicle;
      const oldX = v.x;
      const oldY = v.y;
      const canBoost = input.boost && v.nitro > 2 && input.throttle > 0.05;
      stepVehiclePhysics(v, { ...input, boost: canBoost }, dt);

      // Nitro drain / recharge
      if (v.isBoosting) {
        v.nitro = Math.max(0, v.nitro - 32 * dt);
      } else {
        const rate = v.isDrifting ? 28 : 8;
        v.nitro = Math.min(100, v.nitro + rate * dt);
      }

      // Stunt jump arc
      if (v.z > 0 || v.vz > 0) {
        v.z += v.vz * dt;
        v.vz -= 22 * dt;
        if (v.z <= 0) {
          v.z = 0;
          v.vz = 0;
          if (v.jumpStart) {
            const distM = Math.hypot(v.x - v.jumpStart.x, v.y - v.jumpStart.y);
            if (distM >= 15) {
              const bonus = Math.min(600, Math.round(distM * 5));
              save.cash += bonus;
              if (distM > save.stats.bestJumpM) save.stats.bestJumpM = distM;
              persistSave(save);
              updateIntroStats();
              sound.playAcorn();
              spawnParticles(v.x, v.y, "#f6c453", 14, 6);
              showToast(`STUNT-SPRUNG ${Math.round(distM)} m! +${formatEuro(bonus)}`, 2.6);
            }
            v.jumpStart = null;
          }
        }
      } else {
        // Exact geometric circle-vs-polygon building collision with smooth tangential wall sliding
        const bCol = resolveRealBuildingsCollision(v, buildingGrid, Math.max(1.5, v.def.widthM * 0.65));
        if (bCol.hit && bCol.impactSpeed > 8) {
          sound.playCrash();
          spawnParticles(v.x, v.y, "#f6c453", 6, 5);
          v.hp = Math.max(0, v.hp - Math.round(bCol.impactSpeed * 0.55));
        }
        v.speed = Math.hypot(v.vx, v.vy);

        // Water drag (Badesee Weißlahn) or gentle offroad meadow drag (never hard-locks at 0 km/h)
        if (isPointInWater(v.x, v.y)) {
          const wDrag = Math.pow(0.18, dt);
          v.vx *= wDrag;
          v.vy *= wDrag;
          v.speed = Math.hypot(v.vx, v.vy);
          if (v.speed > 3 && Math.random() < 0.6) {
            spawnParticles(v.x, v.y, "#38bdf8", 2, 4);
          }
        } else if (!isPointOnRealRoad(v.x, v.y, roadGrid, 2.5) && v.speed > 10) {
          const drag = Math.pow(0.35, dt);
          v.vx *= drag;
          v.vy *= drag;
          v.speed = Math.hypot(v.vx, v.vy);
        }
        // Check stunt ramps
        const kmhNow = v.speed * 3.6;
        if (kmhNow >= 42) {
          for (const ramp of rampsWorld) {
            if (Math.hypot(v.x - ramp.x, v.y - ramp.y) < 10) {
              v.vz = Math.min(18, v.speed * 0.44);
              v.z = 0.2;
              v.jumpStart = { x: v.x, y: v.y };
              sound.playJump();
              spawnParticles(v.x, v.y, "#fb923c", 10, 5);
              break;
            }
          }
        }
      }

      // Bounds clamp
      if (v.x < worldMin.x) { v.x = worldMin.x; v.vx = Math.abs(v.vx) * 0.4; }
      if (v.x > worldMax.x) { v.x = worldMax.x; v.vx = -Math.abs(v.vx) * 0.4; }
      if (v.y < worldMin.y) { v.y = worldMin.y; v.vy = Math.abs(v.vy) * 0.4; }
      if (v.y > worldMax.y) { v.y = worldMax.y; v.vy = -Math.abs(v.vy) * 0.4; }

      player.x = v.x;
      player.y = v.y;
      player.angle = v.angle;
      player.speed = v.speed;

      const kmh = v.speed * 3.6;
      if (kmh > save.stats.topSpeedKmh) save.stats.topSpeedKmh = kmh;

      // Drift bonus tracking
      if (v.isDrifting && v.z <= 0.1) {
        driftDistance += v.speed * dt;
        wasDrifting = true;
        if (tireMarks.length > 260) tireMarks.shift();
        const backX = v.x - Math.cos(v.angle) * (v.def.lengthM * 0.35);
        const backY = v.y - Math.sin(v.angle) * (v.def.lengthM * 0.35);
        tireMarks.push({ x: backX, y: backY, life: 5 });
        spawnParticles(backX, backY, "#d1d5db", 1, 2);
      } else if (wasDrifting) {
        if (driftDistance >= 18) {
          const bonus = Math.min(350, Math.round(driftDistance * 2.2));
          save.cash += bonus;
          persistSave(save);
          updateIntroStats();
          sound.playAcorn();
          showToast(`DRIFT-BONUS! ${Math.round(driftDistance)} m · +${formatEuro(bonus)}`, 2.2);
        }
        driftDistance = 0;
        wasDrifting = false;
      }

      if (v.isBoosting && Math.random() < 0.7) {
        const backX = v.x - Math.cos(v.angle) * (v.def.lengthM * 0.5);
        const backY = v.y - Math.sin(v.angle) * (v.def.lengthM * 0.5);
        spawnParticles(backX, backY, "#f6c453", 2, 3);
      }
      if (v.hp < v.maxHp * 0.4 && Math.random() < 0.3) {
        spawnParticles(v.x, v.y, "#6b7280", 1, 2);
      }

      // Speed traps
      for (const trap of trapsWorld) {
        if (trap.cooldown > 0) trap.cooldown -= dt;
        else if (kmh >= trap.limitKmh && Math.hypot(v.x - trap.x, v.y - trap.y) < 18) {
          trap.cooldown = 12;
          cameraFlash = 0.78;
          if (flashOverlayEl) flashOverlayEl.style.opacity = "0.78";
          sound.playCamera();
          if (kmh > save.stats.bestTrapKmh) save.stats.bestTrapKmh = kmh;
          wantedStars = Math.max(wantedStars, 1);
          evadeTimer = 0;
          ensurePoliceCount();
          persistSave(save);
          showToast(`BLITZER! ${Math.round(kmh)} km/h · ★`, 2.4);
        }
      }

      sound.updateEngine(true, v.speed / v.def.maxSpeed, v.isBoosting);
    } else {
      const footOldX = player.x;
      const footOldY = player.y;
      let moveX = 0;
      let moveY = 0;
      if (renderer3d && CAMERA_MODES[cam.modeIdx] !== "bird") {
        let turn = 0;
        let walk = 0;
        if (keys.has("KeyW") || keys.has("ArrowUp") || touchState.gas) walk += 1;
        if (keys.has("KeyS") || keys.has("ArrowDown") || touchState.brake) walk -= 1;
        if (keys.has("KeyA") || keys.has("ArrowLeft")) turn -= 1;
        if (keys.has("KeyD") || keys.has("ArrowRight")) turn += 1;
        if (touchState.steerActive) turn += touchState.steer;
        player.angle += Math.max(-1, Math.min(1, turn)) * 2.8 * dt;
        const clampedWalk = Math.max(-1, Math.min(1, walk));
        moveX = Math.cos(player.angle) * clampedWalk;
        moveY = Math.sin(player.angle) * clampedWalk;
      } else {
        if (keys.has("KeyW") || keys.has("ArrowUp") || touchState.gas) moveY -= 1;
        if (keys.has("KeyS") || keys.has("ArrowDown") || touchState.brake) moveY += 1;
        if (keys.has("KeyA") || keys.has("ArrowLeft")) moveX -= 1;
        if (keys.has("KeyD") || keys.has("ArrowRight")) moveX += 1;
        if (touchState.steerActive) moveX += touchState.steer;
        if (Math.hypot(moveX, moveY) > 0.1) player.angle = Math.atan2(moveY, moveX);
      }
      const len = Math.hypot(moveX, moveY);
      if (len > 0.1) {
        const nx = moveX / Math.max(1, len);
        const ny = moveY / Math.max(1, len);
        const spd = input.boost ? player.onFootSpeed * 1.45 : player.onFootSpeed;
        player.x += nx * spd * dt;
        player.y += ny * spd * dt;
        resolveRealBuildingsCollision(player, buildingGrid, 0.8);
        if (isPointInWater(player.x, player.y)) {
          if (!isPointInWater(player.x, footOldY)) {
            player.y = footOldY;
          } else if (!isPointInWater(footOldX, player.y)) {
            player.x = footOldX;
          } else {
            player.x = footOldX;
            player.y = footOldY;
          }
        }
        player.speed = Math.hypot(player.x - footOldX, player.y - footOldY) / Math.max(0.001, dt);
      } else {
        player.speed = 0;
      }
      player.x = Math.max(worldMin.x, Math.min(worldMax.x, player.x));
      player.y = Math.max(worldMin.y, Math.min(worldMax.y, player.y));
      sound.updateEngine(false, 0, false);
    }

    // Burning & explosion countdown for wrecked vehicles
    for (let i = vehicles.length - 1; i >= 0; i -= 1) {
      const v = vehicles[i];
      if (v.hp <= 0 && !v.burning) {
        v.burning = true;
        v.burnTimer = 3.2;
        if (v === player.vehicle) showToast("MOTOR BRENNT! AUSSTEIGEN (E)!", 2.8);
      }
      if (v.burning) {
        v.burnTimer -= dt;
        if (Math.random() < 0.7) {
          spawnParticles(v.x + (Math.random() - 0.5) * 2, v.y + (Math.random() - 0.5) * 2, Math.random() < 0.5 ? "#f97316" : "#ef4444", 2, 4);
        }
        if (v.burnTimer <= 0) {
          sound.playExplosion();
          spawnParticles(v.x, v.y, "#f97316", 26, 12);
          spawnParticles(v.x, v.y, "#fde047", 14, 9);
          const wasPlayerCar = v === player.vehicle;
          vehicles.splice(i, 1);
          if (wasPlayerCar) {
            save.cash = Math.max(0, save.cash - 150);
            persistSave(save);
            updateIntroStats();
            failMission("Fahrzeug explodiert!");
            respawnAtDorfplatz(true);
            showToast("TOTALSCHADEN! -€ 150", 3);
          }
        }
      }
    }

    const movedM = Math.hypot(player.x - prevX, player.y - prevY);
    if (movedM > 0 && movedM < 50) {
      save.stats.distanceKm += movedM / 1000;
    }

    // Pedestrians
    for (const ped of pedestrians) {
      if (ped.scaredTimer > 0) {
        ped.scaredTimer -= dt;
        ped.x += Math.cos(ped.angle) * ped.speed * 2.9 * dt;
        ped.y += Math.sin(ped.angle) * ped.speed * 2.9 * dt;
      } else {
        ped.wanderTimer -= dt;
        if (ped.wanderTimer <= 0) {
          ped.wanderTimer = 1.5 + Math.random() * 3.5;
          const distHome = Math.hypot(ped.x - ped.homeX, ped.y - ped.homeY);
          if (distHome > 45) {
            ped.angle = Math.atan2(ped.homeY - ped.y, ped.homeX - ped.x);
          } else {
            ped.angle += (Math.random() - 0.5) * 2;
          }
        }
        ped.x += Math.cos(ped.angle) * ped.speed * dt;
        ped.y += Math.sin(ped.angle) * ped.speed * dt;
        if (player.vehicle && player.speed > 7 && Math.hypot(ped.x - player.x, ped.y - player.y) < 14) {
          ped.scaredTimer = 2.0;
          ped.angle = Math.atan2(ped.y - player.y, ped.x - player.x);
        }
      }
    }

    // AI traffic & police
    let nearestPoliceDist = Infinity;
    for (const v of vehicles) {
      if (v === player.vehicle || !v.isAI) continue;
      const aiOldX = v.x;
      const aiOldY = v.y;

      if (v.isPolice && wantedStars > 0) {
        const dx = player.x - v.x;
        const dy = player.y - v.y;
        const d = Math.hypot(dx, dy);
        if (d < nearestPoliceDist) nearestPoliceDist = d;
        const targetAngle = Math.atan2(dy, dx);
        let diff = targetAngle - v.angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const steer = Math.max(-1, Math.min(1, diff * 2.2));
        stepVehiclePhysics(v, { throttle: d > 8 ? 0.92 : 0.25, steer, drift: Math.abs(diff) > 1.1, boost: d > 70 }, dt);
        resolveRealBuildingsCollision(v, buildingGrid, Math.max(1.4, v.def.widthM * 0.6));
        if (isPointInWater(v.x, v.y)) {
          v.x = aiOldX;
          v.y = aiOldY;
          v.vx *= -0.3;
          v.vy *= -0.3;
        }
        v.speed = Math.hypot(v.vx, v.vy);
        v.sirenOn = true;
      } else {
        if (!v.aiTarget || Math.hypot(v.aiTarget.x - v.x, v.aiTarget.y - v.y) < 16) {
          v.aiTarget = pickNearbyRoadPoint(v.x, v.y, 40, 240);
        }
        const targetAngle = Math.atan2(v.aiTarget.y - v.y, v.aiTarget.x - v.x);
        let diff = targetAngle - v.angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const steer = Math.max(-1, Math.min(1, diff * 1.8));
        stepVehiclePhysics(v, { throttle: Math.abs(diff) > 1.2 ? 0.2 : 0.48, steer, drift: false, boost: false }, dt);
        const aiCol = resolveRealBuildingsCollision(v, buildingGrid, Math.max(1.4, v.def.widthM * 0.6));
        if (aiCol.hit || isPointInWater(v.x, v.y)) {
          if (isPointInWater(v.x, v.y)) {
            v.x = aiOldX;
            v.y = aiOldY;
            v.vx *= -0.25;
            v.vy *= -0.25;
          }
          v.aiTarget = pickNearbyRoadPoint(v.x, v.y, 40, 240);
        } else if (!isPointOnRealRoad(v.x, v.y, roadGrid, 3.5)) {
          v.aiTarget = pickNearbyRoadPoint(v.x, v.y, 40, 240);
        }
        v.speed = Math.hypot(v.vx, v.vy);
      }

      if (player.vehicle && player.vehicle.z <= 1.2) {
        const pv = player.vehicle;
        const dx = pv.x - v.x;
        const dy = pv.y - v.y;
        const dist = Math.hypot(dx, dy);
        const minDist = (pv.def.widthM + v.def.widthM) * 0.95;
        if (dist > 0.01 && dist < minDist) {
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = minDist - dist;
          pv.x += nx * overlap * 0.5;
          pv.y += ny * overlap * 0.5;
          v.x -= nx * overlap * 0.5;
          v.y -= ny * overlap * 0.5;
          const relSpeed = Math.hypot(pv.vx - v.vx, pv.vy - v.vy);
          if (relSpeed > 6) {
            sound.playCrash();
            spawnParticles((pv.x + v.x) / 2, (pv.y + v.y) / 2, "#f6c453", 7, 5);
            pv.hp = Math.max(0, pv.hp - Math.round(relSpeed * 0.7));
            if (v.isPolice && wantedStars < 4) {
              wantedStars = Math.min(4, wantedStars + 1);
              evadeTimer = 0;
              ensurePoliceCount();
            } else if (!v.isPolice && relSpeed > 18 && wantedStars === 0) {
              wantedStars = 1;
              evadeTimer = 0;
              ensurePoliceCount();
              showToast("POLIZEI ALARMIERT! ★", 2.4);
            }
          }
          pv.vx *= 0.72;
          pv.vy *= 0.72;
          v.vx *= 0.65;
          v.vy *= 0.65;
        }
      }
    }

    // Police arrest & evade
    if (wantedStars > 0) {
      if (nearestPoliceDist < 15 && player.speed * 3.6 < 9) {
        arrestTimer += dt;
        if (arrestTimer >= 3.0) {
          const bail = Math.min(save.cash, BAIL_COST);
          save.cash -= bail;
          persistSave(save);
          updateIntroStats();
          failMission("Verhaftet!");
          respawnAtDorfplatz(true);
          sound.playFail();
          showToast(`VERHAFTET! -${formatEuro(bail)} Kaution`, 3.2);
        }
      } else {
        arrestTimer = Math.max(0, arrestTimer - dt * 1.2);
      }

      if (nearestPoliceDist > 210) {
        evadeTimer += dt;
        if (evadeTimer >= 16) {
          save.stats.starsEvaded += wantedStars;
          wantedStars = 0;
          evadeTimer = 0;
          arrestTimer = 0;
          ensurePoliceCount();
          persistSave(save);
          showToast("POLIZEI ABGESCHÜTTELT!", 2.5);
        }
      } else {
        evadeTimer = Math.max(0, evadeTimer - dt * 0.5);
      }
    } else {
      arrestTimer = 0;
    }

    // Golden acorns collection
    for (const a of acornsWorld) {
      if (save.collectedAcorns.includes(a.id)) continue;
      if (Math.hypot(player.x - a.x, player.y - a.y) < 16) {
        save.collectedAcorns.push(a.id);
        save.cash += 500;
        save.respect += 10;
        persistSave(save);
        updateIntroStats();
        sound.playAcorn();
        spawnParticles(a.x, a.y, "#f6c453", 20, 7);
        showToast(`GOLDENE EICHEL (${save.collectedAcorns.length}/${GTA_ACORNS.length}) +€ 500`, 3);
      }
    }

    // Active mission step tracking
    if (activeMission) {
      activeMission.timeLeft -= dt;
      if (activeMission.timeLeft <= 0) {
        failMission("Zeit abgelaufen!");
      } else {
        const step = activeMission.def.steps[activeMission.stepIndex];
        const target = latLngToWorld(step.lat, step.lng);
        const dist = Math.hypot(player.x - target.x, player.y - target.y);
        if (dist <= step.radiusM) {
          if (activeMission.stepIndex >= activeMission.def.steps.length - 1) {
            completeMission();
          } else {
            activeMission.stepIndex += 1;
            sound.playAcorn();
            showToast("CHECKPOINT! Weiter zum nächsten Ziel", 1.8);
          }
        }
      }
    }

    // Contextual interaction prompt
    interactTarget = null;
    const garage = landmarksWorld.find((l) => l.isGarage);
    if (arrestTimer > 0.25 && wantedStars > 0) {
      interactTarget = { type: "arrest", label: `VERHAFTUNG IN ${(3 - arrestTimer).toFixed(1)}s – GIB GAS!` };
    } else if (garage && player.vehicle && Math.hypot(player.x - garage.x, player.y - garage.y) < 30) {
      interactTarget = { type: "garage", label: `E: Pay 'n' Spray (${formatEuro(PAY_N_SPRAY_COST)}) – Reparatur & Fahndung weg` };
    } else if (!player.vehicle) {
      let nearest = null;
      let bestD = 9;
      for (const v of vehicles) {
        const d = Math.hypot(v.x - player.x, v.y - player.y);
        if (d < bestD) { bestD = d; nearest = v; }
      }
      if (nearest) {
        interactTarget = { type: "vehicle", veh: nearest, label: `E: In ${nearest.def.name} einsteigen` };
      }
    }
    if (!interactTarget && !activeMission) {
      for (const b of getMissionBeacons()) {
        if (Math.hypot(player.x - b.x, player.y - b.y) < b.radiusM) {
          interactTarget = { type: "mission", mission: b.mission, label: `E: Mission starten – ${b.mission.title}` };
          break;
        }
      }
    }

    // Particles & tire marks
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
      else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
    }
    for (let i = tireMarks.length - 1; i >= 0; i -= 1) {
      tireMarks[i].life -= dt;
      if (tireMarks[i].life <= 0) tireMarks.splice(i, 1);
    }

    // Smooth camera follow (3D chase yaw + 2D look-ahead fallback)
    const targetZoom = player.vehicle ? Math.max(2.35, 3.85 - (player.speed / 38) * 1.35) : 4.2;
    cam.pxPerMeter += (targetZoom - cam.pxPerMeter) * Math.min(1, dt * 4.5);
    const lookAhead = player.vehicle ? Math.min(28, player.speed * 0.9) : 0;
    const tx = player.x + Math.cos(player.angle) * lookAhead;
    const ty = player.y + Math.sin(player.angle) * lookAhead;
    cam.x += (tx - cam.x) * Math.min(1, dt * 7);
    cam.y += (ty - cam.y) * Math.min(1, dt * 7);

    let yawDiff = player.angle - cam.yaw;
    while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
    while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
    const reversing = player.vehicle && player.vehicle.forwardSpeed < -1.0;
    const yawRate = player.vehicle ? (reversing ? 1.4 : 6.5) : 9.0;
    cam.yaw += yawDiff * Math.min(1, dt * yawRate);
  };

  /* ==================== Drawing ==================== */
  const drawVehicle = (v) => {
    const viewW = stageEl.clientWidth || 800;
    const viewH = stageEl.clientHeight || 600;
    const sx = (v.x - cam.x) * cam.pxPerMeter + viewW / 2;
    const sy = (v.y - cam.y) * cam.pxPerMeter + viewH / 2;
    const jumpScale = 1 + (v.z || 0) * 0.045;
    const w = v.def.lengthM * cam.pxPerMeter * jumpScale;
    const h = v.def.widthM * cam.pxPerMeter * jumpScale;
    if (sx < -w - 40 || sx > viewW + w + 40 || sy < -w - 40 || sy > viewH + w + 40) return;

    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(v.angle);

    const shadowOff = 3 + (v.z || 0) * 1.8;
    ctx.fillStyle = "rgba(0, 0, 0, 0.36)";
    ctx.beginPath();
    ctx.roundRect(-w / 2 + shadowOff, -h / 2 + shadowOff + 1, w, h, Math.min(6, h * 0.25));
    ctx.fill();

    ctx.fillStyle = "#18181b";
    ctx.fillRect(w * 0.18, -h / 2 - 1.5, w * 0.22, h + 3);
    ctx.fillRect(-w * 0.38, -h / 2 - 1.5, w * (v.typeId === "traktor" ? 0.3 : 0.22), h + 3);

    ctx.fillStyle = v.burning ? "#3f1d1d" : v.color;
    ctx.strokeStyle = "#111827";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, Math.min(6, h * 0.28));
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
    ctx.fillRect(w * 0.08, -h * 0.38, w * 0.22, h * 0.76);
    if (v.typeId === "feuerwehr") {
      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(-w * 0.42, -h * 0.14, w * 0.48, h * 0.28);
    } else if (v.typeId === "vvtbus" || v.typeId === "besilkw") {
      ctx.fillStyle = v.def.accent;
      ctx.fillRect(-w * 0.44, -h * 0.38, w * 0.5, h * 0.76);
    } else if (v.typeId === "sport") {
      ctx.fillStyle = v.def.accent;
      ctx.fillRect(-w * 0.45, -h * 0.09, w * 0.9, h * 0.18);
    }

    ctx.fillStyle = "#fef9c3";
    ctx.fillRect(w / 2 - 2.5, -h * 0.38, 2.5, h * 0.22);
    ctx.fillRect(w / 2 - 2.5, h * 0.16, 2.5, h * 0.22);
    ctx.fillStyle = "#ef4444";
    ctx.fillRect(-w / 2, -h * 0.38, 2.5, h * 0.22);
    ctx.fillRect(-w / 2, h * 0.16, 2.5, h * 0.22);

    if (v.def.hasSiren && (v.sirenOn || v === player.vehicle)) {
      const flash = Math.floor(simTime * 8) % 2 === 0;
      ctx.fillStyle = flash ? "#3b82f6" : "#ef4444";
      ctx.beginPath();
      ctx.arc(0, -h * 0.22, Math.max(2.5, h * 0.16), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = flash ? "#ef4444" : "#3b82f6";
      ctx.beginPath();
      ctx.arc(0, h * 0.22, Math.max(2.5, h * 0.16), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  };

  const drawNightLights = (isNight, isDusk) => {
    const viewW = stageEl.clientWidth || 800;
    const viewH = stageEl.clientHeight || 600;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    for (const v of vehicles) {
      const sx = (v.x - cam.x) * cam.pxPerMeter + viewW / 2;
      const sy = (v.y - cam.y) * cam.pxPerMeter + viewH / 2;
      if (sx < -220 || sx > viewW + 220 || sy < -220 || sy > viewH + 220) continue;

      const w = v.def.lengthM * cam.pxPerMeter;
      const h = v.def.widthM * cam.pxPerMeter;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(v.angle);

      const coneLen = (isNight ? 62 : 34) * cam.pxPerMeter;
      const grad = ctx.createLinearGradient(w * 0.45, 0, w * 0.45 + coneLen, 0);
      grad.addColorStop(0, isNight ? "rgba(255, 244, 190, 0.58)" : "rgba(255, 236, 170, 0.25)");
      grad.addColorStop(1, "rgba(255, 244, 190, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(w * 0.45, -h * 0.34);
      ctx.lineTo(w * 0.45 + coneLen, -h * 2.2);
      ctx.lineTo(w * 0.45 + coneLen, h * 2.2);
      ctx.lineTo(w * 0.45, h * 0.34);
      ctx.closePath();
      ctx.fill();

      // Taillight glow
      if (isNight || isDusk) {
        const tg = ctx.createRadialGradient(-w / 2, 0, 1, -w / 2, 0, h * 1.6);
        tg.addColorStop(0, "rgba(239, 68, 68, 0.42)");
        tg.addColorStop(1, "rgba(239, 68, 68, 0)");
        ctx.fillStyle = tg;
        ctx.beginPath();
        ctx.arc(-w / 2, 0, h * 1.6, 0, Math.PI * 2);
        ctx.fill();
      }

      // Police/Fire strobe glow
      if (v.def.hasSiren && (v.sirenOn || v === player.vehicle)) {
        const flash = Math.floor(simTime * 8) % 2 === 0;
        const glowR = (isNight ? 36 : 20) * cam.pxPerMeter * 0.45;
        const sg = ctx.createRadialGradient(0, 0, 2, 0, 0, glowR);
        sg.addColorStop(0, flash ? "rgba(59, 130, 246, 0.65)" : "rgba(239, 68, 68, 0.65)");
        sg.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(0, 0, glowR, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.restore();
  };

  const renderWorld = () => {
    const viewW = stageEl.clientWidth || 800;
    const viewH = stageEl.clientHeight || 600;
    const mode = TIME_MODES[timeModeIdx];
    const isNight = mode === "night";
    const isDusk = mode === "dusk";

    ctx.fillStyle = isNight ? "#0d1411" : "#223027";
    ctx.fillRect(0, 0, viewW, viewH);

    // 1. Zero-flash layered OSM tiles (base zoom 16, overlay loaded zoom 17)
    const baseTiles = getTileBoundsForViewport(cam.x, cam.y, viewW, viewH, cam.pxPerMeter, 16);
    for (const t of baseTiles) {
      const entry = tiles.get(t.z, t.tx, t.ty);
      if (entry.loaded) ctx.drawImage(entry.img, t.dx, t.dy, t.dw, t.dh);
    }
    if (cam.pxPerMeter >= 3.2) {
      const hiTiles = getTileBoundsForViewport(cam.x, cam.y, viewW, viewH, cam.pxPerMeter, 17);
      for (const t of hiTiles) {
        const entry = tiles.get(t.z, t.tx, t.ty);
        if (entry.loaded) ctx.drawImage(entry.img, t.dx, t.dy, t.dw, t.dh);
      }
    }

    // 2. Water zone tint (Badesee Weißlahn)
    for (const z of waterZonesWorld) {
      const sx = (z.x - cam.x) * cam.pxPerMeter + viewW / 2;
      const sy = (z.y - cam.y) * cam.pxPerMeter + viewH / 2;
      ctx.save();
      ctx.fillStyle = "rgba(14, 165, 233, 0.22)";
      ctx.strokeStyle = "rgba(56, 189, 248, 0.55)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(sx, sy, z.radiusX * cam.pxPerMeter, z.radiusY * cam.pxPerMeter, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 3. Terfens boundary outline
    if (boundaryWorld.length > 2) {
      ctx.save();
      ctx.beginPath();
      boundaryWorld.forEach((p, idx) => {
        const sx = (p.x - cam.x) * cam.pxPerMeter + viewW / 2;
        const sy = (p.y - cam.y) * cam.pxPerMeter + viewH / 2;
        if (idx === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.closePath();
      ctx.strokeStyle = "rgba(29, 90, 67, 0.72)";
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 6]);
      ctx.stroke();
      ctx.restore();
    }

    // 4. Tire skid marks
    ctx.fillStyle = "rgba(20, 20, 22, 0.42)";
    for (const tm of tireMarks) {
      const sx = (tm.x - cam.x) * cam.pxPerMeter + viewW / 2;
      const sy = (tm.y - cam.y) * cam.pxPerMeter + viewH / 2;
      ctx.fillRect(sx - 2, sy - 2, 4, 4);
    }

    // 5. Speed Traps & Stunt Ramps
    for (const trap of trapsWorld) {
      const sx = (trap.x - cam.x) * cam.pxPerMeter + viewW / 2;
      const sy = (trap.y - cam.y) * cam.pxPerMeter + viewH / 2;
      if (sx < -60 || sx > viewW + 60 || sy < -60 || sy > viewH + 60) continue;
      ctx.save();
      ctx.strokeStyle = "rgba(239, 68, 68, 0.75)";
      ctx.lineWidth = 2.5;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(sx, sy, 14 * cam.pxPerMeter * 0.65, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = "16px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("📸", sx, sy);
      ctx.restore();
    }

    for (const ramp of rampsWorld) {
      const sx = (ramp.x - cam.x) * cam.pxPerMeter + viewW / 2;
      const sy = (ramp.y - cam.y) * cam.pxPerMeter + viewH / 2;
      if (sx < -80 || sx > viewW + 80 || sy < -80 || sy > viewH + 80) continue;
      const rw = ramp.lengthM * cam.pxPerMeter;
      const rh = ramp.widthM * cam.pxPerMeter;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(ramp.angle);
      ctx.fillStyle = "#f59e0b";
      ctx.strokeStyle = "#18181b";
      ctx.lineWidth = 2;
      ctx.fillRect(-rw / 2, -rh / 2, rw, rh);
      ctx.strokeRect(-rw / 2, -rh / 2, rw, rh);
      ctx.fillStyle = "#18181b";
      ctx.beginPath();
      ctx.moveTo(rw * 0.25, 0);
      ctx.lineTo(-rw * 0.18, -rh * 0.3);
      ctx.lineTo(-rw * 0.18, rh * 0.3);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 6. On-map mission start beacons
    for (const b of getMissionBeacons()) {
      const sx = (b.x - cam.x) * cam.pxPerMeter + viewW / 2;
      const sy = (b.y - cam.y) * cam.pxPerMeter + viewH / 2;
      const pulse = 0.85 + 0.15 * Math.sin(simTime * 5);
      ctx.save();
      ctx.fillStyle = "rgba(16, 185, 129, 0.24)";
      ctx.strokeStyle = "#34d399";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(sx, sy, 18 * cam.pxPerMeter * 0.45 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 7. Landmarks (floating real-map pins so actual OSM buildings remain visible)
    for (const lm of landmarksWorld) {
      const sx = (lm.x - cam.x) * cam.pxPerMeter + viewW / 2;
      const sy = (lm.y - cam.y) * cam.pxPerMeter + viewH / 2;
      if (sx < -120 || sx > viewW + 120 || sy < -120 || sy > viewH + 120) continue;

      if (lm.isGarage) {
        const pulse = 0.45 + 0.25 * Math.sin(simTime * 4);
        ctx.strokeStyle = `rgba(246, 196, 83, ${pulse})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(sx, sy, 26 * cam.pxPerMeter, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Ground pin dot
      ctx.fillStyle = lm.color;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Floating map badge
      ctx.font = "700 11px Plus Jakarta Sans, sans-serif";
      const label = `${lm.icon} ${lm.shortName}`;
      const tw = ctx.measureText(label).width;
      const bx = sx - tw / 2 - 8;
      const by = sy - 30;
      ctx.fillStyle = "rgba(12, 18, 15, 0.88)";
      ctx.strokeStyle = lm.isGarage ? "#f6c453" : "rgba(255, 255, 255, 0.28)";
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.roundRect(bx, by, tw + 16, 20, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#f4f7f5";
      ctx.fillText(label, sx - tw / 2, by + 13.8);
    }

    // 8. Golden acorns
    for (const a of acornsWorld) {
      if (save.collectedAcorns.includes(a.id)) continue;
      const sx = (a.x - cam.x) * cam.pxPerMeter + viewW / 2;
      const sy = (a.y - cam.y) * cam.pxPerMeter + viewH / 2;
      if (sx < -30 || sx > viewW + 30 || sy < -30 || sy > viewH + 30) continue;
      const pulse = 1 + 0.16 * Math.sin(simTime * 5 + sx);
      ctx.fillStyle = "rgba(246, 196, 83, 0.28)";
      ctx.beginPath();
      ctx.arc(sx, sy, 15 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = "18px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("🌰", sx, sy);
      ctx.textAlign = "start";
      ctx.textBaseline = "alphabetic";
    }

    // 9. Active mission checkpoint
    let missionTargetW = null;
    if (activeMission) {
      const step = activeMission.def.steps[activeMission.stepIndex];
      missionTargetW = latLngToWorld(step.lat, step.lng);
      const sx = (missionTargetW.x - cam.x) * cam.pxPerMeter + viewW / 2;
      const sy = (missionTargetW.y - cam.y) * cam.pxPerMeter + viewH / 2;
      const r = step.radiusM * cam.pxPerMeter;
      const pulse = 0.85 + 0.15 * Math.sin(simTime * 6);
      ctx.fillStyle = "rgba(246, 196, 83, 0.22)";
      ctx.strokeStyle = "#f6c453";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(sx, sy, r * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 10. Pedestrians
    for (const ped of pedestrians) {
      const sx = (ped.x - cam.x) * cam.pxPerMeter + viewW / 2;
      const sy = (ped.y - cam.y) * cam.pxPerMeter + viewH / 2;
      if (sx < -20 || sx > viewW + 20 || sy < -20 || sy > viewH + 20) continue;
      ctx.fillStyle = ped.color;
      ctx.strokeStyle = "#111827";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(sx, sy, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (ped.scaredTimer > 0) {
        ctx.fillStyle = "#fde047";
        ctx.font = "700 11px sans-serif";
        ctx.fillText("!", sx - 2, sy - 7);
      }
    }

    // 11. Vehicles
    for (const v of vehicles) {
      drawVehicle(v);
    }

    // 12. Player on foot
    if (!player.vehicle) {
      const sx = (player.x - cam.x) * cam.pxPerMeter + viewW / 2;
      const sy = (player.y - cam.y) * cam.pxPerMeter + viewH / 2;
      ctx.fillStyle = "#10b981";
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(sx, sy, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 13. Particles
    for (const p of particles) {
      const sx = (p.x - cam.x) * cam.pxPerMeter + viewW / 2;
      const sy = (p.y - cam.y) * cam.pxPerMeter + viewH / 2;
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(sx, sy, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 14. Atmospheric overlay BEFORE additive night lights
    if (isDusk) {
      ctx.fillStyle = "rgba(88, 42, 24, 0.28)";
      ctx.fillRect(0, 0, viewW, viewH);
    } else if (isNight) {
      ctx.fillStyle = "rgba(6, 12, 32, 0.6)";
      ctx.fillRect(0, 0, viewW, viewH);
    }

    // 15. Additive neon night lights & flashing strobes
    if (isNight || isDusk) {
      drawNightLights(isNight, isDusk);
    }

    // 16. Floating golden GPS arrow
    if (missionTargetW) {
      const dx = missionTargetW.x - player.x;
      const dy = missionTargetW.y - player.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 25) {
        const ang = Math.atan2(dy, dx);
        const px = (player.x - cam.x) * cam.pxPerMeter + viewW / 2;
        const py = (player.y - cam.y) * cam.pxPerMeter + viewH / 2;
        ctx.save();
        ctx.translate(px + Math.cos(ang) * 44, py + Math.sin(ang) * 44);
        ctx.rotate(ang);
        ctx.fillStyle = "#f6c453";
        ctx.strokeStyle = "#111827";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(14, 0);
        ctx.lineTo(-9, -8);
        ctx.lineTo(-5, 0);
        ctx.lineTo(-9, 8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
  };

  const renderOverlay = (proj) => {
    if (!overlayCtx || !overlayCanvas) return;
    const viewW = stageEl.clientWidth || 800;
    const viewH = stageEl.clientHeight || 600;
    overlayCtx.clearRect(0, 0, viewW, viewH);
    if (!proj || !proj.viewProj) return;

    // 1. Projected 3D landmark badges within 420m
    overlayCtx.font = "700 11px Plus Jakarta Sans, sans-serif";
    overlayCtx.textBaseline = "middle";
    for (const lm of landmarksWorld) {
      const dist = Math.hypot(lm.x - player.x, lm.y - player.y);
      if (dist > 420) continue;
      const heightY = lm.id === "kirche" || lm.id === "marialarch" || lm.id === "vomperbach" ? 21 : lm.id === "feuerwehr" || lm.id === "ff_vomperbach" ? 15 : 10.5;
      const p = projectWorldToScreen(lm.x, heightY, lm.y, proj.viewProj, viewW, viewH);
      if (!p.visible || p.x < -40 || p.x > viewW + 40 || p.y < 16 || p.y > viewH - 20) continue;
      const label = `${lm.icon} ${lm.shortName} · ${Math.round(dist)} m`;
      const tw = overlayCtx.measureText(label).width;
      const bx = p.x - tw / 2 - 8;
      const by = p.y - 11;
      overlayCtx.fillStyle = "rgba(12, 18, 15, 0.82)";
      overlayCtx.strokeStyle = lm.isGarage ? "#f6c453" : "rgba(255, 255, 255, 0.25)";
      overlayCtx.lineWidth = 1.2;
      overlayCtx.beginPath();
      overlayCtx.roundRect(bx, by, tw + 16, 22, 11);
      overlayCtx.fill();
      overlayCtx.stroke();
      overlayCtx.fillStyle = "#f4f7f5";
      overlayCtx.fillText(label, p.x - tw / 2, p.y);
    }

    // 2. Active mission checkpoint OR custom map waypoint badge + top-center compass arrow
    const navTarget = activeMission
      ? (() => {
          const step = activeMission.def.steps[activeMission.stepIndex];
          const w = latLngToWorld(step.lat, step.lng);
          return { x: w.x, y: w.y, color: "#f6c453", bg: "rgba(246, 196, 83, 0.94)", icon: "🎯" };
        })()
      : customWaypoint
        ? { x: customWaypoint.x, y: customWaypoint.y, color: "#38bdf8", bg: "rgba(56, 189, 248, 0.94)", icon: "📍" }
        : null;

    if (navTarget) {
      const dist = Math.hypot(navTarget.x - player.x, navTarget.y - player.y);
      const pt = projectWorldToScreen(navTarget.x, 12, navTarget.y, proj.viewProj, viewW, viewH);
      if (pt.visible && pt.x > 0 && pt.x < viewW && pt.y > 0 && pt.y < viewH) {
        const badge = `${navTarget.icon} ${Math.round(dist)} m`;
        const bw = overlayCtx.measureText(badge).width;
        overlayCtx.fillStyle = navTarget.bg;
        overlayCtx.beginPath();
        overlayCtx.roundRect(pt.x - bw / 2 - 9, pt.y - 12, bw + 18, 24, 12);
        overlayCtx.fill();
        overlayCtx.fillStyle = "#111827";
        overlayCtx.fillText(badge, pt.x - bw / 2, pt.y);
      }

      // Top-center 3D compass arrow relative to camera forward direction (clears mobile toolbar/mission banner)
      const targetAng = Math.atan2(navTarget.y - player.y, navTarget.x - player.x);
      const relAng = targetAng - cam.yaw;
      const compassY = viewW < 640 ? (activeMission ? 232 : 128) : 74;
      overlayCtx.save();
      overlayCtx.translate(viewW / 2, compassY);
      overlayCtx.fillStyle = "rgba(12, 18, 15, 0.80)";
      overlayCtx.strokeStyle = navTarget.color;
      overlayCtx.lineWidth = 2;
      overlayCtx.beginPath();
      overlayCtx.arc(0, 0, 22, 0, Math.PI * 2);
      overlayCtx.fill();
      overlayCtx.stroke();
      overlayCtx.rotate(relAng - Math.PI / 2);
      overlayCtx.fillStyle = navTarget.color;
      overlayCtx.beginPath();
      overlayCtx.moveTo(0, -14);
      overlayCtx.lineTo(8, 8);
      overlayCtx.lineTo(0, 3);
      overlayCtx.lineTo(-8, 8);
      overlayCtx.closePath();
      overlayCtx.fill();
      overlayCtx.restore();
    }
  };

  const renderRadar = () => {
    const rw = radarCanvas.width;
    const rh = radarCanvas.height;
    const scale = 0.22; // ~650m live view across minimap
    const headingUp = Boolean(renderer3d);
    const rot = headingUp ? -cam.yaw - Math.PI / 2 : 0;
    const rc = Math.cos(rot);
    const rs = Math.sin(rot);

    radarCtx.clearRect(0, 0, rw, rh);
    radarCtx.fillStyle = "#121d17";
    radarCtx.fillRect(0, 0, rw, rh);

    const toRadar = (wx, wy) => {
      const dx = (wx - player.x) * scale;
      const dy = (wy - player.y) * scale;
      return {
        x: rw / 2 + dx * rc - dy * rs,
        y: rh / 2 + dx * rs + dy * rc
      };
    };

    // 1. Live rotated Basemap.at satellite tiles (Zoom 16)
    radarCtx.save();
    radarCtx.translate(rw / 2, rh / 2);
    radarCtx.rotate(rot);
    const radTiles = getTileCoordsForWorldRadius(player.x, player.y, 440, 16);
    for (let i = 0; i < radTiles.length; i += 1) {
      const t = radTiles[i];
      const satEntry = tiles.getSat(16, t.tx, t.ty);
      let img = satEntry?.loaded ? satEntry.img : null;
      if (!img && satEntry?.failed) {
        const osmEntry = tiles.get(16, t.tx, t.ty);
        if (osmEntry?.loaded) img = osmEntry.img;
      }
      if (!img) continue;
      const dx = (t.minX - player.x) * scale;
      const dy = (t.minY - player.y) * scale;
      const sz = t.sizeWorld * scale;
      radarCtx.drawImage(img, dx, dy, sz + 0.5, sz + 0.5);
    }
    radarCtx.restore();

    // Subtle dark wash so vector roads & GPS route pop crisply
    radarCtx.fillStyle = "rgba(10, 16, 13, 0.28)";
    radarCtx.fillRect(0, 0, rw, rh);

    // 2. Crisp nearby vector roads from roadGrid
    if (roadGrid && roadGrid.grid) {
      const gx = Math.floor(player.x / roadGrid.cellSize);
      const gy = Math.floor(player.y / roadGrid.cellSize);
      const drawnSegs = new Set();
      radarCtx.strokeStyle = "rgba(255, 255, 255, 0.58)";
      radarCtx.lineWidth = 2.1;
      radarCtx.lineCap = "round";
      radarCtx.beginPath();
      for (let dy = -6; dy <= 6; dy += 1) {
        for (let dx = -6; dx <= 6; dx += 1) {
          const cell = roadGrid.grid.get(`${gx + dx},${gy + dy}`);
          if (!cell) continue;
          for (let i = 0; i < cell.length; i += 1) {
            const s = cell[i];
            if (drawnSegs.has(s)) continue;
            drawnSegs.add(s);
            const a = toRadar(s.x1, s.y1);
            const b = toRadar(s.x2, s.y2);
            if ((a.x < -12 && b.x < -12) || (a.x > rw + 12 && b.x > rw + 12) || (a.y < -12 && b.y < -12) || (a.y > rh + 12 && b.y > rh + 12)) continue;
            radarCtx.moveTo(a.x, a.y);
            radarCtx.lineTo(b.x, b.y);
          }
        }
      }
      radarCtx.stroke();
    }

    // 3. Subtle nearby building footprints from buildingGrid
    if (buildingGrid && buildingGrid.grid) {
      const gx = Math.floor(player.x / buildingGrid.cellSize);
      const gy = Math.floor(player.y / buildingGrid.cellSize);
      const seenB = new Set();
      radarCtx.fillStyle = "rgba(220, 232, 224, 0.34)";
      for (let dy = -5; dy <= 5; dy += 1) {
        for (let dx = -5; dx <= 5; dx += 1) {
          const cell = buildingGrid.grid.get(`${gx + dx},${gy + dy}`);
          if (!cell) continue;
          for (let i = 0; i < cell.length; i += 1) {
            const b = cell[i];
            if (seenB.has(b.id)) continue;
            seenB.add(b.id);
            const pts = b.pts;
            if (!pts || pts.length < 3) continue;
            radarCtx.beginPath();
            for (let k = 0; k < pts.length; k += 1) {
              const rp = toRadar(pts[k][0], pts[k][1]);
              if (k === 0) radarCtx.moveTo(rp.x, rp.y);
              else radarCtx.lineTo(rp.x, rp.y);
            }
            radarCtx.closePath();
            radarCtx.fill();
          }
        }
      }
    }

    // 4. Active street-following GPS route polyline
    if (gpsRoute.length >= 2) {
      radarCtx.strokeStyle = activeMission ? "#f6c453" : "#38bdf8";
      radarCtx.lineWidth = 3.2;
      radarCtx.lineJoin = "round";
      radarCtx.lineCap = "round";
      radarCtx.beginPath();
      gpsRoute.forEach((p, idx) => {
        const rp = toRadar(p.x, p.y);
        if (idx === 0) radarCtx.moveTo(rp.x, rp.y);
        else radarCtx.lineTo(rp.x, rp.y);
      });
      radarCtx.stroke();
    }

    if (boundaryWorld.length > 2) {
      radarCtx.strokeStyle = "rgba(108, 217, 173, 0.65)";
      radarCtx.lineWidth = 1.4;
      radarCtx.beginPath();
      boundaryWorld.forEach((p, idx) => {
        const rp = toRadar(p.x, p.y);
        if (idx === 0) radarCtx.moveTo(rp.x, rp.y);
        else radarCtx.lineTo(rp.x, rp.y);
      });
      radarCtx.closePath();
      radarCtx.stroke();
    }

    for (const lm of landmarksWorld) {
      const rp = toRadar(lm.x, lm.y);
      if (rp.x < -8 || rp.x > rw + 8 || rp.y < -8 || rp.y > rh + 8) continue;
      radarCtx.fillStyle = lm.isGarage ? "#f6c453" : "#60a5fa";
      radarCtx.strokeStyle = "#0b120e";
      radarCtx.lineWidth = 1;
      radarCtx.fillRect(rp.x - 2.6, rp.y - 2.6, 5.2, 5.2);
      radarCtx.strokeRect(rp.x - 2.6, rp.y - 2.6, 5.2, 5.2);
    }

    radarCtx.fillStyle = "#34d399";
    for (const b of getMissionBeacons()) {
      const rp = toRadar(b.x, b.y);
      radarCtx.beginPath();
      radarCtx.arc(rp.x, rp.y, 3.2, 0, Math.PI * 2);
      radarCtx.fill();
    }

    radarCtx.fillStyle = "#fbbf24";
    for (const a of acornsWorld) {
      if (save.collectedAcorns.includes(a.id)) continue;
      const rp = toRadar(a.x, a.y);
      if (rp.x < -6 || rp.x > rw + 6 || rp.y < -6 || rp.y > rh + 6) continue;
      radarCtx.beginPath();
      radarCtx.arc(rp.x, rp.y, 2.2, 0, Math.PI * 2);
      radarCtx.fill();
    }

    for (const v of vehicles) {
      if (!v.isPolice || !v.isAI) continue;
      const rp = toRadar(v.x, v.y);
      radarCtx.fillStyle = Math.floor(simTime * 8) % 2 === 0 ? "#ef4444" : "#3b82f6";
      radarCtx.beginPath();
      radarCtx.arc(rp.x, rp.y, 3.6, 0, Math.PI * 2);
      radarCtx.fill();
    }

    // Active mission target OR custom waypoint clamped to rim
    const rimTarget = getActiveGpsTarget();
    if (rimTarget) {
      const rp = toRadar(rimTarget.x, rimTarget.y);
      const clampedX = Math.max(9, Math.min(rw - 9, rp.x));
      const clampedY = Math.max(9, Math.min(rh - 9, rp.y));
      radarCtx.fillStyle = rimTarget.isMission ? "#f6c453" : "#38bdf8";
      radarCtx.strokeStyle = "#111827";
      radarCtx.lineWidth = 1.6;
      radarCtx.beginPath();
      radarCtx.arc(clampedX, clampedY, 5, 0, Math.PI * 2);
      radarCtx.fill();
      radarCtx.stroke();
    }

    // North marker on rim
    const nAng = headingUp ? -Math.PI / 2 + rot : -Math.PI / 2;
    const nx = rw / 2 + Math.cos(nAng) * (rw * 0.43);
    const ny = rh / 2 + Math.sin(nAng) * (rh * 0.43);
    radarCtx.fillStyle = "#ef4444";
    radarCtx.font = "800 10px sans-serif";
    radarCtx.textAlign = "center";
    radarCtx.textBaseline = "middle";
    radarCtx.fillText("N", nx, ny);

    // Player green directional arrow
    radarCtx.save();
    radarCtx.translate(rw / 2, rh / 2);
    radarCtx.rotate(headingUp ? player.angle + rot : player.angle);
    radarCtx.fillStyle = "#4ade80";
    radarCtx.strokeStyle = "#0b120e";
    radarCtx.lineWidth = 1.2;
    radarCtx.beginPath();
    radarCtx.moveTo(7, 0);
    radarCtx.lineTo(-4.5, -4.5);
    radarCtx.lineTo(-4.5, 4.5);
    radarCtx.closePath();
    radarCtx.fill();
    radarCtx.stroke();
    radarCtx.restore();
  };

  /* ==================== Full-Screen Interactive Terfens Map & GPS ==================== */
  const resizeMapCanvas = () => {
    if (!mapCanvas) return;
    const parent = mapCanvas.parentElement;
    if (!parent) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = parent.getBoundingClientRect();
    const w = Math.max(240, Math.round(rect.width));
    const h = Math.max(200, Math.round(rect.height));
    if (mapCanvas.width !== Math.round(w * dpr) || mapCanvas.height !== Math.round(h * dpr)) {
      mapCanvas.width = Math.round(w * dpr);
      mapCanvas.height = Math.round(h * dpr);
    }
    if (mapCtx) mapCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  const renderMapInfo = () => {
    if (!mapInfoEl) return;
    mapInfoEl.replaceChildren();
    if (mapState.selectedLandmark) {
      const lm = mapState.selectedLandmark;
      const dist = Math.round(Math.hypot(lm.x - player.x, lm.y - player.y));
      mapInfoEl.appendChild(
        el("div", {}, [
          el("strong", { text: `${lm.icon} ${lm.name}` }),
          el("span", { className: "gta-map-hint", text: ` · ${lm.district} · ${dist} m entfernt` })
        ])
      );
      mapInfoEl.appendChild(
        el("div", { className: "gta-map-info-actions" }, [
          el("button", {
            type: "button",
            className: "gta-map-btn is-primary",
            text: "📍 GPS-Route",
            onClick: () => {
              setCustomWaypoint(lm.x, lm.y, lm.shortName);
              closeMap();
            }
          }),
          el("button", {
            type: "button",
            className: "gta-map-btn",
            text: "⚡ Schnellreise",
            onClick: () => {
              fastTravelTo(lm.id);
              closeMap();
            }
          })
        ])
      );
      return;
    }

    if (customWaypoint) {
      const dist = Math.round(Math.hypot(customWaypoint.x - player.x, customWaypoint.y - player.y));
      mapInfoEl.appendChild(
        el("span", { text: `📍 Aktiver Wegpunkt: ${customWaypoint.label} (${dist} m)` })
      );
      mapInfoEl.appendChild(
        el("button", {
          type: "button",
          className: "gta-map-btn is-danger",
          text: "Wegpunkt löschen",
          onClick: () => {
            clearCustomWaypoint();
            renderMapInfo();
            renderFullMap();
          }
        })
      );
      return;
    }

    mapInfoEl.appendChild(
      el("span", {
        className: "gta-map-hint",
        text: "Tippe auf die Karte für GPS-Wegpunkt · Tippe auf ein Wahrzeichen für Schnellreise"
      })
    );
  };

  const openMap = () => {
    if (!mapModalEl) return;
    closePhone();
    mapState.x = player.x;
    mapState.y = player.y;
    mapState.selectedLandmark = null;
    mapModalEl.hidden = false;
    if (mapClearWpBtn) mapClearWpBtn.hidden = !customWaypoint;
    if (mapLayerBtn) mapLayerBtn.textContent = mapState.layer === "sat" ? "Satellit 30cm" : "OSM Karte";
    resizeMapCanvas();
    renderMapInfo();
    renderFullMap();
  };

  const closeMap = () => {
    if (!mapModalEl) return;
    mapModalEl.hidden = true;
    mapState.dragging = false;
    mapState.pointerId = null;
  };

  const renderFullMap = () => {
    if (!mapCtx || !mapCanvas || !mapModalEl || mapModalEl.hidden) return;
    resizeMapCanvas();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = mapCanvas.width / dpr;
    const h = mapCanvas.height / dpr;
    const ppm = mapState.pxPerMeter;

    mapCtx.fillStyle = "#121b16";
    mapCtx.fillRect(0, 0, w, h);

    // 1. Live satellite or OSM tiles
    const z = ppm >= 1.1 ? 17 : ppm >= 0.45 ? 16 : 15;
    const tileRects = getTileBoundsForViewport(mapState.x, mapState.y, w, h, ppm, z);
    for (let i = 0; i < tileRects.length; i += 1) {
      const t = tileRects[i];
      let entry = mapState.layer === "sat" ? tiles.getSat(t.z, t.tx, t.ty) : tiles.get(t.z, t.tx, t.ty);
      if (mapState.layer === "sat" && entry?.failed) {
        entry = tiles.get(t.z, t.tx, t.ty);
      }
      if (entry?.loaded) {
        mapCtx.drawImage(entry.img, t.dx, t.dy, t.dw, t.dh);
      }
    }

    const toScreen = (wx, wy) => ({
      x: (wx - mapState.x) * ppm + w / 2,
      y: (wy - mapState.y) * ppm + h / 2
    });

    // 2. Water tint (Badesee Weißlahn)
    for (const wz of waterZonesWorld) {
      const sp = toScreen(wz.x, wz.y);
      mapCtx.fillStyle = "rgba(14, 165, 233, 0.28)";
      mapCtx.strokeStyle = "rgba(56, 189, 248, 0.85)";
      mapCtx.lineWidth = 1.8;
      mapCtx.beginPath();
      mapCtx.ellipse(sp.x, sp.y, wz.radiusX * ppm, wz.radiusY * ppm, 0, 0, Math.PI * 2);
      mapCtx.fill();
      mapCtx.stroke();
    }

    // 3. Terfens municipal boundary
    if (boundaryWorld.length > 2) {
      mapCtx.save();
      mapCtx.strokeStyle = "rgba(108, 217, 173, 0.82)";
      mapCtx.lineWidth = 2.4;
      mapCtx.setLineDash([8, 6]);
      mapCtx.beginPath();
      boundaryWorld.forEach((p, idx) => {
        const sp = toScreen(p.x, p.y);
        if (idx === 0) mapCtx.moveTo(sp.x, sp.y);
        else mapCtx.lineTo(sp.x, sp.y);
      });
      mapCtx.closePath();
      mapCtx.stroke();
      mapCtx.restore();
    }

    // 4. Real vector roads
    if (roadGrid && roadGrid.segments) {
      mapCtx.strokeStyle = mapState.layer === "sat" ? "rgba(255, 255, 255, 0.42)" : "rgba(30, 41, 59, 0.28)";
      mapCtx.lineWidth = Math.max(1.2, Math.min(3.5, ppm * 2.2));
      mapCtx.lineCap = "round";
      mapCtx.beginPath();
      const segs = roadGrid.segments;
      for (let i = 0; i < segs.length; i += 1) {
        const s = segs[i];
        const a = toScreen(s.x1, s.y1);
        const b = toScreen(s.x2, s.y2);
        if ((a.x < -20 && b.x < -20) || (a.x > w + 20 && b.x > w + 20) || (a.y < -20 && b.y < -20) || (a.y > h + 20 && b.y > h + 20)) continue;
        mapCtx.moveTo(a.x, a.y);
        mapCtx.lineTo(b.x, b.y);
      }
      mapCtx.stroke();
    }

    // 5. Real building footprints when zoomed in
    if (buildingGrid && buildingGrid.list && ppm >= 0.35) {
      mapCtx.fillStyle = mapState.layer === "sat" ? "rgba(248, 250, 252, 0.24)" : "rgba(100, 116, 139, 0.35)";
      mapCtx.strokeStyle = "rgba(15, 23, 42, 0.35)";
      mapCtx.lineWidth = 0.8;
      for (let i = 0; i < buildingGrid.list.length; i += 1) {
        const b = buildingGrid.list[i];
        const sc = toScreen(b.cx, b.cy);
        if (sc.x < -40 || sc.x > w + 40 || sc.y < -40 || sc.y > h + 40) continue;
        const pts = b.pts;
        mapCtx.beginPath();
        for (let k = 0; k < pts.length; k += 1) {
          const sp = toScreen(pts[k][0], pts[k][1]);
          if (k === 0) mapCtx.moveTo(sp.x, sp.y);
          else mapCtx.lineTo(sp.x, sp.y);
        }
        mapCtx.closePath();
        mapCtx.fill();
        mapCtx.stroke();
      }
    }

    // 6. Active A* GPS Route polyline
    if (gpsRoute.length >= 2) {
      mapCtx.save();
      mapCtx.strokeStyle = activeMission ? "#f6c453" : "#38bdf8";
      mapCtx.lineWidth = 4.5;
      mapCtx.lineJoin = "round";
      mapCtx.lineCap = "round";
      mapCtx.shadowColor = "rgba(0,0,0,0.55)";
      mapCtx.shadowBlur = 4;
      mapCtx.beginPath();
      gpsRoute.forEach((p, idx) => {
        const sp = toScreen(p.x, p.y);
        if (idx === 0) mapCtx.moveTo(sp.x, sp.y);
        else mapCtx.lineTo(sp.x, sp.y);
      });
      mapCtx.stroke();
      mapCtx.restore();
    }

    // 7. Speed traps & stunt ramps
    mapCtx.font = "11px sans-serif";
    mapCtx.textAlign = "center";
    mapCtx.textBaseline = "middle";
    for (const trap of trapsWorld) {
      const sp = toScreen(trap.x, trap.y);
      if (sp.x < -20 || sp.x > w + 20 || sp.y < -20 || sp.y > h + 20) continue;
      mapCtx.fillText("📸", sp.x, sp.y);
    }
    for (const ramp of rampsWorld) {
      const sp = toScreen(ramp.x, ramp.y);
      if (sp.x < -20 || sp.x > w + 20 || sp.y < -20 || sp.y > h + 20) continue;
      mapCtx.fillStyle = "#f59e0b";
      mapCtx.fillRect(sp.x - 4, sp.y - 4, 8, 8);
    }

    // 8. Uncollected Golden Acorns
    for (const a of acornsWorld) {
      if (save.collectedAcorns.includes(a.id)) continue;
      const sp = toScreen(a.x, a.y);
      if (sp.x < -16 || sp.x > w + 16 || sp.y < -16 || sp.y > h + 16) continue;
      mapCtx.fillStyle = "#fbbf24";
      mapCtx.strokeStyle = "#111827";
      mapCtx.lineWidth = 1.2;
      mapCtx.beginPath();
      mapCtx.arc(sp.x, sp.y, 4.2, 0, Math.PI * 2);
      mapCtx.fill();
      mapCtx.stroke();
    }

    // 9. Available mission start circles
    for (const b of getMissionBeacons()) {
      const sp = toScreen(b.x, b.y);
      mapCtx.fillStyle = "rgba(52, 211, 153, 0.9)";
      mapCtx.strokeStyle = "#0b120e";
      mapCtx.lineWidth = 1.5;
      mapCtx.beginPath();
      mapCtx.arc(sp.x, sp.y, 6.5, 0, Math.PI * 2);
      mapCtx.fill();
      mapCtx.stroke();
    }

    // 10. Flashing police units
    for (const v of vehicles) {
      if (!v.isPolice || !v.isAI) continue;
      const sp = toScreen(v.x, v.y);
      mapCtx.fillStyle = Math.floor(simTime * 8) % 2 === 0 ? "#ef4444" : "#3b82f6";
      mapCtx.beginPath();
      mapCtx.arc(sp.x, sp.y, 5.5, 0, Math.PI * 2);
      mapCtx.fill();
    }

    // 11. Active Mission Target or Custom Waypoint Pin
    if (activeMission) {
      const step = activeMission.def.steps[activeMission.stepIndex];
      const tw = latLngToWorld(step.lat, step.lng);
      const sp = toScreen(tw.x, tw.y);
      mapCtx.fillStyle = "#f6c453";
      mapCtx.strokeStyle = "#111827";
      mapCtx.lineWidth = 2;
      mapCtx.beginPath();
      mapCtx.arc(sp.x, sp.y, 9, 0, Math.PI * 2);
      mapCtx.fill();
      mapCtx.stroke();
      mapCtx.fillText("🎯", sp.x, sp.y);
    }
    if (customWaypoint) {
      const sp = toScreen(customWaypoint.x, customWaypoint.y);
      mapCtx.fillStyle = "#38bdf8";
      mapCtx.strokeStyle = "#082f49";
      mapCtx.lineWidth = 2;
      mapCtx.beginPath();
      mapCtx.arc(sp.x, sp.y, 8.5, 0, Math.PI * 2);
      mapCtx.fill();
      mapCtx.stroke();
      mapCtx.fillText("📍", sp.x, sp.y - 1);
    }

    // 12. All 13 Landmarks with crisp clickable pills
    mapCtx.font = "700 11px Plus Jakarta Sans, sans-serif";
    mapCtx.textAlign = "center";
    mapCtx.textBaseline = "middle";
    for (const lm of landmarksWorld) {
      const sp = toScreen(lm.x, lm.y);
      if (sp.x < -80 || sp.x > w + 80 || sp.y < -30 || sp.y > h + 30) continue;
      const isSel = mapState.selectedLandmark?.id === lm.id;
      const label = `${lm.icon} ${lm.shortName}`;
      const tw = mapCtx.measureText(label).width;
      mapCtx.fillStyle = isSel ? "#1d5a43" : "rgba(12, 18, 15, 0.86)";
      mapCtx.strokeStyle = isSel ? "#6cd9ad" : lm.isGarage ? "#f6c453" : "rgba(255, 255, 255, 0.35)";
      mapCtx.lineWidth = isSel ? 2 : 1.1;
      mapCtx.beginPath();
      mapCtx.roundRect(sp.x - tw / 2 - 7, sp.y - 10, tw + 14, 20, 10);
      mapCtx.fill();
      mapCtx.stroke();
      mapCtx.fillStyle = "#f4f7f5";
      mapCtx.fillText(label, sp.x, sp.y);
    }

    // 13. Player directional arrow
    const pp = toScreen(player.x, player.y);
    mapCtx.save();
    mapCtx.translate(pp.x, pp.y);
    mapCtx.rotate(player.angle);
    mapCtx.fillStyle = "#4ade80";
    mapCtx.strokeStyle = "#0b120e";
    mapCtx.lineWidth = 2;
    mapCtx.beginPath();
    mapCtx.moveTo(11, 0);
    mapCtx.lineTo(-7, -7);
    mapCtx.lineTo(-4, 0);
    mapCtx.lineTo(-7, 7);
    mapCtx.closePath();
    mapCtx.fill();
    mapCtx.stroke();
    mapCtx.restore();
  };

  const updateHud = () => {
    if (hudCashEl) hudCashEl.textContent = formatEuro(save.cash);
    if (hudStarsEl) {
      hudStarsEl.textContent = "★".repeat(wantedStars) + "☆".repeat(Math.max(0, 5 - wantedStars));
      hudStarsEl.classList.toggle("is-wanted", wantedStars > 0);
    }
    if (hudDistrictEl) {
      const ll = worldToLatLng(player.x, player.y);
      hudDistrictEl.textContent = getNearestDistrict(ll.lat, ll.lng);
    }
    if (hudVehicleEl) hudVehicleEl.textContent = player.vehicle ? player.vehicle.def.name : "Zu Fuß";
    if (hudSpeedEl) hudSpeedEl.textContent = `${Math.round(player.speed * 3.6)} km/h`;
    if (hudHpBarEl) {
      const ratio = player.vehicle ? Math.max(0, Math.min(1, player.vehicle.hp / player.vehicle.maxHp)) : 1;
      hudHpBarEl.style.width = `${Math.round(ratio * 100)}%`;
      hudHpBarEl.style.backgroundColor = ratio > 0.5 ? "#4ade80" : ratio > 0.25 ? "#f59e0b" : "#ef4444";
    }
    if (hudNitroBarEl) {
      const nRatio = player.vehicle ? Math.max(0, Math.min(1, player.vehicle.nitro / 100)) : 1;
      hudNitroBarEl.style.width = `${Math.round(nRatio * 100)}%`;
    }
    if (activeMission && missionHudEl) {
      missionHudEl.hidden = false;
      const step = activeMission.def.steps[activeMission.stepIndex];
      const d = distanceMeters({ x: player.x, y: player.y }, latLngToWorld(step.lat, step.lng));
      if (missionTitleEl) missionTitleEl.textContent = `${activeMission.def.title} (${activeMission.stepIndex + 1}/${activeMission.def.steps.length})`;
      if (missionPromptEl) missionPromptEl.textContent = step.prompt;
      if (missionDistEl) missionDistEl.textContent = `${Math.round(d)} m`;
      if (missionTimerEl) missionTimerEl.textContent = formatTimer(activeMission.timeLeft);
    } else if (missionHudEl) {
      missionHudEl.hidden = true;
    }
    if (promptEl) {
      if (interactTarget) {
        promptEl.textContent = interactTarget.label;
        promptEl.hidden = false;
      } else {
        promptEl.hidden = true;
      }
    }
  };

  const cycleCameraMode = () => {
    cam.modeIdx = (cam.modeIdx + 1) % CAMERA_MODES.length;
    const mode = CAMERA_MODES[cam.modeIdx];
    showToast(`🎥 ${CAMERA_LABELS[mode]}`, 1.8);
  };

  const loop = (ts) => {
    if (!running) return;
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
    lastTs = ts;

    stepSimulation(dt);
    if (renderer3d) {
      const viewW = stageEl.clientWidth || 800;
      const viewH = stageEl.clientHeight || 600;
      let activeMissionTarget = null;
      if (activeMission) {
        const step = activeMission.def.steps[activeMission.stepIndex];
        activeMissionTarget = latLngToWorld(step.lat, step.lng);
      }
      const proj = renderer3d.render({
        viewW,
        viewH,
        cam,
        timeMode: TIME_MODES[timeModeIdx],
        simTime,
        tiles,
        landmarksWorld,
        buildingGrid,
        roadGrid,
        gpsRoute,
        gpsColor: activeMission ? [0.96, 0.77, 0.32] : [0.22, 0.82, 0.96],
        customWaypoint,
        vehicles,
        player,
        pedestrians,
        acornsWorld,
        collectedAcorns: save.collectedAcorns,
        trapsWorld,
        rampsWorld,
        waterZonesWorld,
        missionBeacons: getMissionBeacons(),
        activeMissionTarget,
        particles,
        tireMarks,
        treesWorld
      });
      renderOverlay(proj);
    } else if (ctx) {
      renderWorld();
    }
    renderRadar();
    if (mapModalEl && !mapModalEl.hidden) renderFullMap();
    updateHud();

    rafId = requestAnimationFrame(loop);
  };

  const startGame = async (requestFs = false) => {
    sound.unlock();
    introEl.hidden = true;
    stageEl.hidden = false;
    mainEl?.classList.add("is-playing");
    const isMobile = typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse), (max-width: 900px)").matches;
    if (isMobile) stageEl.classList.add("is-immersive");
    await loadWorldData();
    cam.yaw = player.angle;
    resizeCanvas();
    if (requestFs && stageEl.requestFullscreen) {
      stageEl.requestFullscreen().catch(() => {});
    }
    running = true;
    lastTs = 0;
    showToast(renderer3d ? "Terfens 3D bereit! · Tab = Karte · M = Handy" : "Willkommen in Terfens! · Tab = Karte", 2.8);
    rafId = requestAnimationFrame(loop);
  };

  const stopGame = () => {
    running = false;
    cancelAnimationFrame(rafId);
    sound.updateEngine(false, 0, false);
    closePhone();
    closeMap();
    persistSave(save);
    updateIntroStats();
    stageEl.classList.remove("is-immersive");
    stageEl.hidden = true;
    introEl.hidden = false;
    mainEl?.classList.remove("is-playing");
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
  };

  /* ==================== Event Bindings ==================== */
  startBtn?.addEventListener("click", () => startGame(false));
  fsStartBtn?.addEventListener("click", () => startGame(true));
  exitBtn?.addEventListener("click", stopGame);
  mapBtn?.addEventListener("click", () => (mapModalEl && !mapModalEl.hidden ? closeMap() : openMap()));
  radarWrapEl?.addEventListener("click", () => openMap());
  radarWrapEl?.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" || ev.key === " ") {
      ev.preventDefault();
      openMap();
    }
  });
  mapCloseBtn?.addEventListener("click", closeMap);
  mapLayerBtn?.addEventListener("click", () => {
    mapState.layer = mapState.layer === "sat" ? "osm" : "sat";
    mapLayerBtn.textContent = mapState.layer === "sat" ? "Satellit 30cm" : "OSM Karte";
    renderFullMap();
  });
  mapCenterBtn?.addEventListener("click", () => {
    mapState.x = player.x;
    mapState.y = player.y;
    renderFullMap();
  });
  mapClearWpBtn?.addEventListener("click", () => {
    clearCustomWaypoint();
    renderMapInfo();
    renderFullMap();
  });
  mapZoomInBtn?.addEventListener("click", () => {
    mapState.pxPerMeter = Math.min(3.2, mapState.pxPerMeter * 1.45);
    renderFullMap();
  });
  mapZoomOutBtn?.addEventListener("click", () => {
    mapState.pxPerMeter = Math.max(0.14, mapState.pxPerMeter / 1.45);
    renderFullMap();
  });
  if (mapCanvas) {
    mapCanvas.addEventListener("wheel", (ev) => {
      ev.preventDefault();
      const factor = ev.deltaY < 0 ? 1.2 : 1 / 1.2;
      mapState.pxPerMeter = Math.max(0.14, Math.min(3.2, mapState.pxPerMeter * factor));
      renderFullMap();
    }, { passive: false });
    mapCanvas.addEventListener("pointerdown", (ev) => {
      ev.preventDefault();
      mapState.dragging = true;
      mapState.moved = false;
      mapState.pointerId = ev.pointerId;
      mapState.startX = ev.clientX;
      mapState.startY = ev.clientY;
      mapState.originX = mapState.x;
      mapState.originY = mapState.y;
      mapCanvas.setPointerCapture?.(ev.pointerId);
    });
    mapCanvas.addEventListener("pointermove", (ev) => {
      if (!mapState.dragging || ev.pointerId !== mapState.pointerId) return;
      const dx = ev.clientX - mapState.startX;
      const dy = ev.clientY - mapState.startY;
      if (Math.hypot(dx, dy) > 7) mapState.moved = true;
      mapState.x = mapState.originX - dx / mapState.pxPerMeter;
      mapState.y = mapState.originY - dy / mapState.pxPerMeter;
      renderFullMap();
    });
    const endMapPointer = (ev) => {
      if (!mapState.dragging || ev.pointerId !== mapState.pointerId) return;
      mapState.dragging = false;
      mapState.pointerId = null;
      if (!mapState.moved) {
        const rect = mapCanvas.getBoundingClientRect();
        const sx = ev.clientX - rect.left;
        const sy = ev.clientY - rect.top;
        const wx = (sx - rect.width / 2) / mapState.pxPerMeter + mapState.x;
        const wy = (sy - rect.height / 2) / mapState.pxPerMeter + mapState.y;
        let hitLm = null;
        let bestPx = 28;
        for (const lm of landmarksWorld) {
          const lx = (lm.x - mapState.x) * mapState.pxPerMeter + rect.width / 2;
          const ly = (lm.y - mapState.y) * mapState.pxPerMeter + rect.height / 2;
          const d = Math.hypot(sx - lx, sy - ly);
          if (d < bestPx) {
            bestPx = d;
            hitLm = lm;
          }
        }
        if (hitLm) {
          mapState.selectedLandmark = hitLm;
        } else {
          mapState.selectedLandmark = null;
          setCustomWaypoint(wx, wy, "Markierter Punkt");
        }
        renderMapInfo();
        renderFullMap();
      }
    };
    mapCanvas.addEventListener("pointerup", endMapPointer);
    mapCanvas.addEventListener("pointercancel", endMapPointer);
  }
  phoneBtn?.addEventListener("click", () => openPhone());
  camBtn?.addEventListener("click", cycleCameraMode);
  roadBtn?.addEventListener("click", snapToNearestRoad);
  phoneCloseBtn?.addEventListener("click", closePhone);
  missionAbortBtn?.addEventListener("click", () => failMission("Abgebrochen"));

  timeBtn?.addEventListener("click", () => {
    timeModeIdx = (timeModeIdx + 1) % TIME_MODES.length;
    timeBtn.textContent = TIME_ICONS[TIME_MODES[timeModeIdx]];
  });
  soundBtn?.addEventListener("click", () => {
    const next = !sound.isMuted();
    sound.setMuted(next);
    soundBtn.textContent = next ? "🔇" : "🔊";
  });
  fsBtn?.addEventListener("click", () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else if (stageEl.requestFullscreen) stageEl.requestFullscreen().catch(() => {});
    else stageEl.classList.toggle("is-immersive");
    setTimeout(resizeCanvas, 120);
  });

  phoneTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      activePhoneTab = tab.getAttribute("data-phone-tab") || "missions";
      renderPhone();
    });
  });

  window.addEventListener("resize", () => {
    if (running) resizeCanvas();
    if (mapModalEl && !mapModalEl.hidden) renderFullMap();
  });

  window.addEventListener("keydown", (ev) => {
    if (!running) return;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(ev.code)) {
      ev.preventDefault();
    }
    keys.add(ev.code);
    if (ev.repeat) return;
    if (ev.code === "KeyE") handleInteract();
    if (ev.code === "KeyH") triggerHorn();
    if (ev.code === "KeyC") cycleCameraMode();
    if (ev.code === "KeyR") snapToNearestRoad();
    if (ev.code === "Tab" || ev.code === "KeyG") {
      ev.preventDefault();
      if (mapModalEl && !mapModalEl.hidden) closeMap();
      else openMap();
    }
    if (ev.code === "KeyM") {
      ev.preventDefault();
      if (phoneModalEl && !phoneModalEl.hidden) closePhone();
      else openPhone();
    }
    if (ev.code === "KeyN") {
      timeModeIdx = (timeModeIdx + 1) % TIME_MODES.length;
      if (timeBtn) timeBtn.textContent = TIME_ICONS[TIME_MODES[timeModeIdx]];
    }
    if (ev.code === "Escape") {
      if (mapModalEl && !mapModalEl.hidden) closeMap();
      else if (phoneModalEl && !phoneModalEl.hidden) closePhone();
    }
  });

  window.addEventListener("keyup", (ev) => {
    keys.delete(ev.code);
  });

  if (steerPadEl) {
    const updateSteer = (clientX) => {
      const rect = steerPadEl.getBoundingClientRect();
      const norm = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      const clamped = Math.max(-1, Math.min(1, norm));
      // Small deadzone in center, progressive analog steering toward edges
      const dz = 0.08;
      let val = 0;
      if (Math.abs(clamped) > dz) {
        const s = (Math.abs(clamped) - dz) / (1 - dz);
        val = Math.sign(clamped) * Math.min(1, s * 1.18);
      }
      touchState.steer = val;
      steerLeftEl?.classList.toggle("is-active", val < -0.1);
      steerRightEl?.classList.toggle("is-active", val > 0.1);
      if (steerThumbEl) {
        const pxOffset = clamped * (rect.width * 0.36);
        steerThumbEl.style.transform = `translate(calc(-50% + ${pxOffset.toFixed(1)}px), -50%)`;
      }
    };
    steerPadEl.addEventListener("pointerdown", (ev) => {
      ev.preventDefault();
      sound.unlock();
      touchState.steerActive = true;
      touchState.steerId = ev.pointerId;
      steerPadEl.setPointerCapture?.(ev.pointerId);
      updateSteer(ev.clientX);
    });
    steerPadEl.addEventListener("pointermove", (ev) => {
      if (!touchState.steerActive || ev.pointerId !== touchState.steerId) return;
      updateSteer(ev.clientX);
    });
    const endSteer = (ev) => {
      if (ev.pointerId !== touchState.steerId) return;
      touchState.steerActive = false;
      touchState.steerId = null;
      touchState.steer = 0;
      steerLeftEl?.classList.remove("is-active");
      steerRightEl?.classList.remove("is-active");
      if (steerThumbEl) steerThumbEl.style.transform = "translate(-50%, -50%)";
    };
    steerPadEl.addEventListener("pointerup", endSteer);
    steerPadEl.addEventListener("pointercancel", endSteer);
  }

  const bindHold = (btn, key) => {
    if (!btn) return;
    const on = (ev) => {
      ev.preventDefault();
      sound.unlock();
      touchState[key] = true;
      btn.classList.add("is-active");
    };
    const off = () => {
      touchState[key] = false;
      btn.classList.remove("is-active");
    };
    btn.addEventListener("pointerdown", on);
    btn.addEventListener("pointerup", off);
    btn.addEventListener("pointercancel", off);
    btn.addEventListener("pointerleave", off);
  };

  bindHold(touchGasBtn, "gas");
  bindHold(touchBrakeBtn, "brake");
  bindHold(touchDriftBtn, "drift");
  bindHold(touchBoostBtn, "boost");
  touchEnterBtn?.addEventListener("pointerdown", (ev) => {
    ev.preventDefault();
    sound.unlock();
    handleInteract();
  });
  touchHornBtn?.addEventListener("pointerdown", (ev) => {
    ev.preventDefault();
    sound.unlock();
    triggerHorn();
  });
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initGrandTheftTerfens);
  } else {
    initGrandTheftTerfens();
  }
}
