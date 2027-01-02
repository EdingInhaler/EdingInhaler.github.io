import {
  GTA_ACORNS,
  GTA_LANDMARKS,
  GTA_MISSIONS,
  GTA_SAVE_KEY,
  GTA_VEHICLES,
  TERFENS_BOUNDS,
  createDefaultSave,
  distanceMeters,
  getLandmarkDef,
  getNearestDistrict,
  getTileBoundsForViewport,
  getVehicleDef,
  latLngToWorld,
  sanitizeSave,
  stepVehiclePhysics,
  worldToLatLng
} from "./gta/engine.mjs";

const BOUNDARY_URL = "./assets/data/terfens-boundary.json";
const SPOTS_URL = "./assets/data/terfens-spots.json";
const MAX_TILES_CACHE = 140;
const TIME_MODES = ["day", "dusk", "night"];
const TIME_ICONS = { day: "☀️", dusk: "🌇", night: "🌙" };
const PAY_N_SPRAY_COST = 200;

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
function createTileCache() {
  const map = new Map();

  const touch = (key, entry) => {
    map.delete(key);
    map.set(key, entry);
  };

  return {
    get(z, tx, ty) {
      const key = `${z}/${tx}/${ty}`;
      const existing = map.get(key);
      if (existing) {
        touch(key, existing);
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
    }
  };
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
  const radarCanvas = document.getElementById("gta-radar");
  if (!introEl || !stageEl || !canvas || !radarCanvas) return;

  const ctx = canvas.getContext("2d");
  const radarCtx = radarCanvas.getContext("2d");

  const startBtn = document.getElementById("gta-start-btn");
  const fsStartBtn = document.getElementById("gta-fullscreen-start-btn");
  const introMissionsEl = document.getElementById("gta-intro-missions");
  const introAcornsEl = document.getElementById("gta-intro-acorns");
  const introCashEl = document.getElementById("gta-intro-cash");

  const hudCashEl = document.getElementById("gta-hud-cash");
  const hudStarsEl = document.getElementById("gta-hud-stars");
  const hudDistrictEl = document.getElementById("gta-hud-district");
  const hudVehicleEl = document.getElementById("gta-hud-vehicle");
  const hudSpeedEl = document.getElementById("gta-hud-speed");
  const hudHpBarEl = document.getElementById("gta-hud-hp-bar");

  const phoneBtn = document.getElementById("gta-phone-btn");
  const timeBtn = document.getElementById("gta-time-btn");
  const soundBtn = document.getElementById("gta-sound-btn");
  const fsBtn = document.getElementById("gta-fs-btn");
  const exitBtn = document.getElementById("gta-exit-btn");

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

  const joystickEl = document.getElementById("gta-joystick");
  const joystickKnobEl = document.getElementById("gta-joystick-knob");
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
  let nextVehUid = 1;
  let dataLoaded = false;

  // World data (real Terfens coordinates)
  let boundaryWorld = [];
  let roadPointsWorld = [];
  const landmarksWorld = GTA_LANDMARKS.map((lm) => {
    const pos = latLngToWorld(lm.lat, lm.lng);
    return { ...lm, x: pos.x, y: pos.y };
  });
  const acornsWorld = GTA_ACORNS.map((a) => {
    const pos = latLngToWorld(a.lat, a.lng);
    return { ...a, x: pos.x, y: pos.y };
  });

  // Bounds in world meters
  const worldMin = latLngToWorld(TERFENS_BOUNDS.maxLat, TERFENS_BOUNDS.minLng);
  const worldMax = latLngToWorld(TERFENS_BOUNDS.minLat, TERFENS_BOUNDS.maxLng);

  // Entities
  const vehicles = [];
  const particles = [];
  const tireMarks = [];

  const dorfplatz = getLandmarkDef("dorfplatz");
  const startPos = latLngToWorld(dorfplatz.lat, dorfplatz.lng);

  const player = {
    x: startPos.x + 14,
    y: startPos.y + 10,
    angle: 0,
    speed: 0,
    vehicle: null,
    onFootSpeed: 6.4
  };

  const cam = {
    x: player.x,
    y: player.y,
    pxPerMeter: 3.8
  };

  let wantedStars = 0;
  let evadeTimer = 0;
  let activeMission = null; // { def, stepIndex, timeLeft }
  let interactTarget = null; // { type: "vehicle" | "garage" | "mission", ... }

  // Input state
  const keys = new Set();
  const touchState = {
    joyActive: false,
    joyId: null,
    joyX: 0,
    joyY: 0,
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
      angle,
      speed: 0,
      forwardSpeed: 0,
      lateralSlip: 0,
      isDrifting: false,
      isBoosting: false,
      hp: def.hp,
      maxHp: def.hp,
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
      if (particles.length > 260) particles.shift();
      const ang = Math.random() * Math.PI * 2;
      const spd = Math.random() * spread;
      particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0.35 + Math.random() * 0.35,
        maxLife: 0.7,
        size: 1.8 + Math.random() * 2.5,
        color
      });
    }
  };

  const pickNearbyRoadPoint = (x, y, minD = 60, maxD = 260) => {
    if (!roadPointsWorld.length) return { x: startPos.x + (Math.random() - 0.5) * 400, y: startPos.y + (Math.random() - 0.5) * 400 };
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

  const seedWorldVehicles = () => {
    vehicles.length = 0;

    // Signature parked vehicles at authentic Terfens landmarks
    for (const def of GTA_VEHICLES) {
      if (!def.spawnLandmarkId) continue;
      const lm = landmarksWorld.find((l) => l.id === def.spawnLandmarkId);
      if (!lm) continue;
      const offset = def.id === "sport" ? { x: 18, y: 12 } : { x: 16, y: 10 };
      makeVehicle(def.id, lm.x + offset.x, lm.y + offset.y, Math.PI * 0.1, {
        isParkedSignature: true
      });
    }

    // Put player right beside the starter Tirol GT Sport at Dorfplatz too
    const starter = makeVehicle("sport", startPos.x + 12, startPos.y + 18, 0, {
      color: "#1ea87a",
      isParkedSignature: true
    });
    player.vehicle = starter;
    player.x = starter.x;
    player.y = starter.y;
    player.angle = starter.angle;

    // Ambient AI traffic on real Terfens road points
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
      const spawnPt = pickNearbyRoadPoint(player.x, player.y, 170, 320);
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
      const [bRes, sRes] = await Promise.all([
        fetch(BOUNDARY_URL).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch(SPOTS_URL).then((r) => (r.ok ? r.json() : null)).catch(() => null)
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
    } catch {}
    seedWorldVehicles();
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
      // Offer quick start near the mission giver if very far away
      const w = latLngToWorld(first.lat, first.lng);
      if (player.vehicle) {
        player.vehicle.x = w.x + 14;
        player.vehicle.y = w.y + 12;
        player.vehicle.vx = 0;
        player.vehicle.vy = 0;
        player.x = player.vehicle.x;
        player.y = player.vehicle.y;
      } else {
        player.x = w.x + 14;
        player.y = w.y + 12;
      }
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
    spawnParticles(player.x, player.y, "#f6c453", 26, 9);
    activeMission = null;
  };

  const usePayNSpray = () => {
    if (!player.vehicle) {
      showToast("Fahrzeug zum Reparieren nötig!", 2);
      return;
    }
    if (save.cash < PAY_N_SPRAY_COST && wantedStars === 0 && player.vehicle.hp >= player.vehicle.maxHp) {
      showToast("Fahrzeug ist schon top!", 1.8);
      return;
    }
    const cost = save.cash >= PAY_N_SPRAY_COST ? PAY_N_SPRAY_COST : 0;
    save.cash -= cost;
    player.vehicle.hp = player.vehicle.maxHp;
    const palette = ["#1ea87a", "#e8b438", "#2563eb", "#d63b2f", "#f97316", "#8b5cf6", "#f8fafc"];
    player.vehicle.color = palette[Math.floor(Math.random() * palette.length)];
    const cleared = wantedStars > 0;
    if (cleared) {
      save.stats.starsEvaded += wantedStars;
      wantedStars = 0;
      evadeTimer = 0;
      ensurePoliceCount();
    }
    persistSave(save);
    updateIntroStats();
    sound.playRepair();
    spawnParticles(player.vehicle.x, player.vehicle.y, "#6cd9ad", 18, 7);
    showToast(cleared ? "FAHNDUNG GELÖSCHT & LACKIERT!" : "REPARIERT & NEU LACKIERT!", 2.8);
  };

  const fastTravelTo = (landmarkId) => {
    const lm = landmarksWorld.find((l) => l.id === landmarkId);
    if (!lm) return;
    const tx = lm.x + 16;
    const ty = lm.y + 14;
    if (player.vehicle) {
      player.vehicle.x = tx;
      player.vehicle.y = ty;
      player.vehicle.vx = 0;
      player.vehicle.vy = 0;
      player.vehicle.speed = 0;
    }
    player.x = tx;
    player.y = ty;
    cam.x = tx;
    cam.y = ty;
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
    const sx = player.x + Math.cos(player.angle + 0.8) * 6;
    const sy = player.y + Math.sin(player.angle + 0.8) * 6;
    const v = makeVehicle(def.id, sx, sy, player.angle, { isParkedSignature: true });
    player.vehicle = v;
    player.x = v.x;
    player.y = v.y;
    sound.playMissionStart();
    closePhone();
    showToast(`${def.name} bereit!`, 2);
  };

  const handleInteract = () => {
    if (!running || (phoneModalEl && !phoneModalEl.hidden)) return;

    if (interactTarget?.type === "garage" && player.vehicle) {
      usePayNSpray();
      return;
    }

    if (player.vehicle) {
      // Exit vehicle
      const v = player.vehicle;
      player.x = v.x - Math.sin(v.angle) * (v.def.widthM + 1.4);
      player.y = v.y + Math.cos(v.angle) * (v.def.widthM + 1.4);
      player.angle = v.angle;
      player.vehicle = null;
      player.speed = 0;
      return;
    }

    // Enter nearest vehicle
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

    // Eicheln & Stats
    phoneBodyEl.appendChild(
      el("div", { className: "gta-phone-card" }, [
        el("div", { className: "gta-phone-card-head" }, [
          el("strong", { text: "Dein Fortschritt" }),
          el("span", { className: "gta-phone-badge", text: `${save.respect} Respekt` })
        ]),
        el("p", {
          className: "gta-phone-meta",
          text: `Geld: ${formatEuro(save.cash)} · Missionen: ${save.completedMissions.length}/${GTA_MISSIONS.length} · Goldene Eicheln: ${save.collectedAcorns.length}/${GTA_ACORNS.length}`
        }),
        el("p", {
          className: "gta-phone-meta",
          text: `Rekord-Tempo: ${Math.round(save.stats.topSpeedKmh)} km/h · Strecke: ${save.stats.distanceKm.toFixed(1)} km · Gekapert: ${save.stats.carsStolen}`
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
              wantedStars = 0;
              activeMission = null;
              ensurePoliceCount();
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
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  /* ==================== Update Step ==================== */
  const getControlsInput = () => {
    let throttle = 0;
    let steer = 0;
    if (keys.has("KeyW") || keys.has("ArrowUp") || touchState.gas) throttle += 1;
    if (keys.has("KeyS") || keys.has("ArrowDown") || touchState.brake) throttle -= 1;
    if (keys.has("KeyA") || keys.has("ArrowLeft")) steer -= 1;
    if (keys.has("KeyD") || keys.has("ArrowRight")) steer += 1;

    if (touchState.joyActive) {
      steer += touchState.joyX;
      if (!touchState.gas && !touchState.brake && Math.abs(touchState.joyY) > 0.2) {
        throttle -= touchState.joyY;
      }
    }

    return {
      throttle: Math.max(-1, Math.min(1, throttle)),
      steer: Math.max(-1, Math.min(1, steer)),
      drift: keys.has("Space") || touchState.drift,
      boost: keys.has("ShiftLeft") || keys.has("ShiftRight") || touchState.boost
    };
  };

  const stepSimulation = (dt) => {
    simTime += dt;
    if (toastTimer > 0) {
      toastTimer -= dt;
      if (toastTimer <= 0 && toastEl) toastEl.hidden = true;
    }

    const phoneOpen = Boolean(phoneModalEl && !phoneModalEl.hidden);
    const input = phoneOpen ? { throttle: 0, steer: 0, drift: false, boost: false } : getControlsInput();

    // Player movement
    const prevX = player.x;
    const prevY = player.y;

    if (player.vehicle) {
      const v = player.vehicle;
      stepVehiclePhysics(v, input, dt);

      // Keep inside Terfens bounds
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

      if (v.isDrifting) {
        if (tireMarks.length > 260) tireMarks.shift();
        const backX = v.x - Math.cos(v.angle) * (v.def.lengthM * 0.35);
        const backY = v.y - Math.sin(v.angle) * (v.def.lengthM * 0.35);
        tireMarks.push({ x: backX, y: backY, life: 5 });
        spawnParticles(backX, backY, "#d1d5db", 1, 2);
      }
      if (v.isBoosting && Math.random() < 0.7) {
        const backX = v.x - Math.cos(v.angle) * (v.def.lengthM * 0.5);
        const backY = v.y - Math.sin(v.angle) * (v.def.lengthM * 0.5);
        spawnParticles(backX, backY, "#f6c453", 2, 3);
      }
      if (v.hp < v.maxHp * 0.4 && Math.random() < 0.25) {
        spawnParticles(v.x, v.y, "#6b7280", 1, 2);
      }

      sound.updateEngine(true, v.speed / v.def.maxSpeed, v.isBoosting);
    } else {
      let mx = 0;
      let my = 0;
      if (keys.has("KeyW") || keys.has("ArrowUp")) my -= 1;
      if (keys.has("KeyS") || keys.has("ArrowDown")) my += 1;
      if (keys.has("KeyA") || keys.has("ArrowLeft")) mx -= 1;
      if (keys.has("KeyD") || keys.has("ArrowRight")) mx += 1;
      if (touchState.joyActive) {
        mx += touchState.joyX;
        my += touchState.joyY;
      }
      const len = Math.hypot(mx, my);
      if (len > 0.1) {
        const nx = mx / Math.max(1, len);
        const ny = my / Math.max(1, len);
        const spd = input.boost ? player.onFootSpeed * 1.45 : player.onFootSpeed;
        player.x += nx * spd * dt;
        player.y += ny * spd * dt;
        player.angle = Math.atan2(ny, nx);
        player.speed = spd;
      } else {
        player.speed = 0;
      }
      player.x = Math.max(worldMin.x, Math.min(worldMax.x, player.x));
      player.y = Math.max(worldMin.y, Math.min(worldMax.y, player.y));
      sound.updateEngine(false, 0, false);
    }

    const movedM = Math.hypot(player.x - prevX, player.y - prevY);
    if (movedM > 0 && movedM < 50) {
      save.stats.distanceKm += movedM / 1000;
    }

    // AI traffic & police
    let nearestPoliceDist = Infinity;
    for (const v of vehicles) {
      if (v === player.vehicle || !v.isAI) continue;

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
      }

      // Simple vehicle-to-vehicle collision with player vehicle
      if (player.vehicle) {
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
            pv.hp = Math.max(15, pv.hp - Math.round(relSpeed * 0.7));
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

    // Evade police logic
    if (wantedStars > 0) {
      if (nearestPoliceDist > 210) {
        evadeTimer += dt;
        if (evadeTimer >= 16) {
          save.stats.starsEvaded += wantedStars;
          wantedStars = 0;
          evadeTimer = 0;
          ensurePoliceCount();
          persistSave(save);
          showToast("POLIZEI ABGESCHÜTTELT!", 2.5);
        }
      } else {
        evadeTimer = Math.max(0, evadeTimer - dt * 0.5);
      }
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
            showToast(`CHECKPOINT! Weiter zum nächsten Ziel`, 1.8);
          }
        }
      }
    }

    // Detect contextual interaction prompt
    interactTarget = null;
    const garage = landmarksWorld.find((l) => l.isGarage);
    if (garage && player.vehicle && Math.hypot(player.x - garage.x, player.y - garage.y) < 30) {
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

    // Update particles & tire marks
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

    // Smooth camera follow + slight zoom-out at high speed
    const targetZoom = player.vehicle ? Math.max(2.35, 3.85 - (player.speed / 38) * 1.35) : 4.2;
    cam.pxPerMeter += (targetZoom - cam.pxPerMeter) * Math.min(1, dt * 4.5);
    const lookAhead = player.vehicle ? Math.min(28, player.speed * 0.9) : 0;
    const tx = player.x + Math.cos(player.angle) * lookAhead;
    const ty = player.y + Math.sin(player.angle) * lookAhead;
    cam.x += (tx - cam.x) * Math.min(1, dt * 7);
    cam.y += (ty - cam.y) * Math.min(1, dt * 7);
  };

  /* ==================== Drawing ==================== */
  const drawVehicle = (v, isNight) => {
    const sx = (v.x - cam.x) * cam.pxPerMeter + stageEl.clientWidth / 2;
    const sy = (v.y - cam.y) * cam.pxPerMeter + stageEl.clientHeight / 2;
    const w = v.def.lengthM * cam.pxPerMeter;
    const h = v.def.widthM * cam.pxPerMeter;
    if (sx < -w - 40 || sx > stageEl.clientWidth + w + 40 || sy < -w - 40 || sy > stageEl.clientHeight + w + 40) return;

    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(v.angle);

    // Night headlight cones
    if (isNight || TIME_MODES[timeModeIdx] === "dusk") {
      const coneLen = (isNight ? 48 : 28) * cam.pxPerMeter;
      const grad = ctx.createLinearGradient(w * 0.45, 0, w * 0.45 + coneLen, 0);
      grad.addColorStop(0, isNight ? "rgba(255, 244, 196, 0.55)" : "rgba(255, 240, 190, 0.25)");
      grad.addColorStop(1, "rgba(255, 244, 196, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(w * 0.45, -h * 0.32);
      ctx.lineTo(w * 0.45 + coneLen, -h * 1.9);
      ctx.lineTo(w * 0.45 + coneLen, h * 1.9);
      ctx.lineTo(w * 0.45, h * 0.32);
      ctx.closePath();
      ctx.fill();
    }

    // 2.5D ground shadow
    ctx.fillStyle = "rgba(0, 0, 0, 0.36)";
    ctx.beginPath();
    ctx.roundRect(-w / 2 + 3, -h / 2 + 4, w, h, Math.min(6, h * 0.25));
    ctx.fill();

    // Wheels
    ctx.fillStyle = "#18181b";
    ctx.fillRect(w * 0.18, -h / 2 - 1.5, w * 0.22, h + 3);
    ctx.fillRect(-w * 0.38, -h / 2 - 1.5, w * (v.typeId === "traktor" ? 0.3 : 0.22), h + 3);

    // Body
    ctx.fillStyle = v.color;
    ctx.strokeStyle = "#111827";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, Math.min(6, h * 0.28));
    ctx.fill();
    ctx.stroke();

    // Cabin / Windshield details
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

    // Headlights & Taillights
    ctx.fillStyle = "#fef9c3";
    ctx.fillRect(w / 2 - 2.5, -h * 0.38, 2.5, h * 0.22);
    ctx.fillRect(w / 2 - 2.5, h * 0.16, 2.5, h * 0.22);
    ctx.fillStyle = "#ef4444";
    ctx.fillRect(-w / 2, -h * 0.38, 2.5, h * 0.22);
    ctx.fillRect(-w / 2, h * 0.16, 2.5, h * 0.22);

    // Police / Feuerwehr flashing lightbar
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

  const renderWorld = () => {
    const viewW = stageEl.clientWidth || 800;
    const viewH = stageEl.clientHeight || 600;
    const mode = TIME_MODES[timeModeIdx];
    const isNight = mode === "night";

    ctx.fillStyle = isNight ? "#0d1411" : "#223027";
    ctx.fillRect(0, 0, viewW, viewH);

    // 1. Live OpenStreetMap real Terfens tiles
    const osmZoom = cam.pxPerMeter >= 3.2 ? 17 : 16;
    const tileRects = getTileBoundsForViewport(cam.x, cam.y, viewW, viewH, cam.pxPerMeter, osmZoom);
    for (const t of tileRects) {
      const entry = tiles.get(t.z, t.tx, t.ty);
      if (entry.loaded) {
        ctx.drawImage(entry.img, t.dx, t.dy, t.dw, t.dh);
      }
    }

    // 2. Fallback Terfens boundary outline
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

    // 3. Tire skid marks
    ctx.fillStyle = "rgba(20, 20, 22, 0.42)";
    for (const tm of tireMarks) {
      const sx = (tm.x - cam.x) * cam.pxPerMeter + viewW / 2;
      const sy = (tm.y - cam.y) * cam.pxPerMeter + viewH / 2;
      ctx.fillRect(sx - 2, sy - 2, 4, 4);
    }

    // 4. Landmarks (2.5D roof offset buildings + Garage zone)
    for (const lm of landmarksWorld) {
      const sx = (lm.x - cam.x) * cam.pxPerMeter + viewW / 2;
      const sy = (lm.y - cam.y) * cam.pxPerMeter + viewH / 2;
      const bw = lm.widthM * cam.pxPerMeter;
      const bh = lm.heightM * cam.pxPerMeter;
      if (sx < -bw - 80 || sx > viewW + bw + 80 || sy < -bh - 80 || sy > viewH + bh + 80) continue;

      if (lm.isGarage) {
        const pulse = 0.45 + 0.25 * Math.sin(simTime * 4);
        ctx.strokeStyle = `rgba(246, 196, 83, ${pulse})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(sx, sy, 26 * cam.pxPerMeter, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Shadow
      ctx.fillStyle = "rgba(0, 0, 0, 0.28)";
      ctx.fillRect(sx - bw / 2 + 8, sy - bh / 2 + 10, bw, bh);

      // Base wall
      ctx.fillStyle = lm.color;
      ctx.fillRect(sx - bw / 2, sy - bh / 2, bw, bh);

      // 2.5D Roof offset
      ctx.fillStyle = lm.roofColor;
      ctx.strokeStyle = "rgba(255,255,255,0.4)";
      ctx.lineWidth = 1.5;
      ctx.fillRect(sx - bw / 2 - 4, sy - bh / 2 - 6, bw, bh);
      ctx.strokeRect(sx - bw / 2 - 4, sy - bh / 2 - 6, bw, bh);

      // Label pill
      ctx.font = "700 11px Plus Jakarta Sans, sans-serif";
      const label = `${lm.icon} ${lm.shortName}`;
      const tw = ctx.measureText(label).width;
      ctx.fillStyle = "rgba(12, 18, 15, 0.85)";
      ctx.beginPath();
      ctx.roundRect(sx - tw / 2 - 7, sy - bh / 2 - 28, tw + 14, 19, 9);
      ctx.fill();
      ctx.fillStyle = "#f4f7f5";
      ctx.fillText(label, sx - tw / 2, sy - bh / 2 - 14.5);
    }

    // 5. Golden acorns (Terfens Wappen collectibles)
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

    // 6. Active Mission Checkpoint ring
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

    // 7. Vehicles
    for (const v of vehicles) {
      drawVehicle(v, isNight);
    }

    // 8. Player on foot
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

    // 9. Particles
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

    // 10. Day / Dusk / Night atmospheric tint
    if (mode === "dusk") {
      ctx.fillStyle = "rgba(88, 42, 24, 0.24)";
      ctx.fillRect(0, 0, viewW, viewH);
    } else if (isNight) {
      ctx.fillStyle = "rgba(8, 16, 36, 0.48)";
      ctx.fillRect(0, 0, viewW, viewH);
    }

    // 11. Floating golden GPS arrow around player pointing to active mission step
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

  const renderRadar = () => {
    const rw = radarCanvas.width;
    const rh = radarCanvas.height;
    const scale = 0.085; // px per meter on minimap

    radarCtx.fillStyle = "#121d17";
    radarCtx.fillRect(0, 0, rw, rh);

    const toRadar = (wx, wy) => ({
      x: rw / 2 + (wx - player.x) * scale,
      y: rh / 2 + (wy - player.y) * scale
    });

    // Terfens boundary
    if (boundaryWorld.length > 2) {
      radarCtx.strokeStyle = "rgba(108, 217, 173, 0.55)";
      radarCtx.lineWidth = 1.5;
      radarCtx.beginPath();
      boundaryWorld.forEach((p, idx) => {
        const rp = toRadar(p.x, p.y);
        if (idx === 0) radarCtx.moveTo(rp.x, rp.y);
        else radarCtx.lineTo(rp.x, rp.y);
      });
      radarCtx.closePath();
      radarCtx.stroke();
    }

    // Landmarks
    for (const lm of landmarksWorld) {
      const rp = toRadar(lm.x, lm.y);
      radarCtx.fillStyle = lm.isGarage ? "#f6c453" : "#60a5fa";
      radarCtx.fillRect(rp.x - 2.5, rp.y - 2.5, 5, 5);
    }

    // Uncollected acorns
    radarCtx.fillStyle = "#fbbf24";
    for (const a of acornsWorld) {
      if (save.collectedAcorns.includes(a.id)) continue;
      const rp = toRadar(a.x, a.y);
      radarCtx.beginPath();
      radarCtx.arc(rp.x, rp.y, 2, 0, Math.PI * 2);
      radarCtx.fill();
    }

    // Police cruisers
    for (const v of vehicles) {
      if (!v.isPolice || !v.isAI) continue;
      const rp = toRadar(v.x, v.y);
      radarCtx.fillStyle = Math.floor(simTime * 8) % 2 === 0 ? "#ef4444" : "#3b82f6";
      radarCtx.beginPath();
      radarCtx.arc(rp.x, rp.y, 3.5, 0, Math.PI * 2);
      radarCtx.fill();
    }

    // Active mission target
    if (activeMission) {
      const step = activeMission.def.steps[activeMission.stepIndex];
      const rp = toRadar(...Object.values(latLngToWorld(step.lat, step.lng)));
      const clampedX = Math.max(8, Math.min(rw - 8, rp.x));
      const clampedY = Math.max(8, Math.min(rh - 8, rp.y));
      radarCtx.fillStyle = "#f6c453";
      radarCtx.strokeStyle = "#111827";
      radarCtx.lineWidth = 1.5;
      radarCtx.beginPath();
      radarCtx.arc(clampedX, clampedY, 5, 0, Math.PI * 2);
      radarCtx.fill();
      radarCtx.stroke();
    }

    // Player arrow in center
    radarCtx.save();
    radarCtx.translate(rw / 2, rh / 2);
    radarCtx.rotate(player.angle);
    radarCtx.fillStyle = "#4ade80";
    radarCtx.beginPath();
    radarCtx.moveTo(6, 0);
    radarCtx.lineTo(-4, -4);
    radarCtx.lineTo(-4, 4);
    radarCtx.closePath();
    radarCtx.fill();
    radarCtx.restore();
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

  const loop = (ts) => {
    if (!running) return;
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
    lastTs = ts;

    stepSimulation(dt);
    renderWorld();
    renderRadar();
    updateHud();

    rafId = requestAnimationFrame(loop);
  };

  const startGame = async (requestFs = false) => {
    sound.unlock();
    introEl.hidden = true;
    stageEl.hidden = false;
    mainEl?.classList.add("is-playing");
    await loadWorldData();
    resizeCanvas();
    if (requestFs && stageEl.requestFullscreen) {
      stageEl.requestFullscreen().catch(() => {});
    }
    running = true;
    lastTs = 0;
    showToast("Willkommen in Terfens! (M = Handy)", 2.8);
    rafId = requestAnimationFrame(loop);
  };

  const stopGame = () => {
    running = false;
    cancelAnimationFrame(rafId);
    sound.updateEngine(false, 0, false);
    closePhone();
    persistSave(save);
    updateIntroStats();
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
  phoneBtn?.addEventListener("click", () => openPhone());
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
  });

  window.addEventListener("keydown", (ev) => {
    if (!running) return;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(ev.code)) {
      ev.preventDefault();
    }
    keys.add(ev.code);
    if (ev.repeat) return;
    if (ev.code === "KeyE") handleInteract();
    if (ev.code === "KeyH") sound.playHorn(player.vehicle?.def.hornHz || 360, Boolean(player.vehicle?.def.hasSiren));
    if (ev.code === "KeyM" || ev.code === "Tab") {
      ev.preventDefault();
      if (phoneModalEl && !phoneModalEl.hidden) closePhone();
      else openPhone();
    }
    if (ev.code === "KeyN") {
      timeModeIdx = (timeModeIdx + 1) % TIME_MODES.length;
      if (timeBtn) timeBtn.textContent = TIME_ICONS[TIME_MODES[timeModeIdx]];
    }
    if (ev.code === "Escape" && phoneModalEl && !phoneModalEl.hidden) {
      closePhone();
    }
  });

  window.addEventListener("keyup", (ev) => {
    keys.delete(ev.code);
  });

  // Touch joystick
  if (joystickEl && joystickKnobEl) {
    const updateJoy = (clientX, clientY) => {
      const rect = joystickEl.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const maxR = rect.width * 0.36;
      const dx = clientX - cx;
      const dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      const ratio = dist > maxR ? maxR / dist : 1;
      const ox = dx * ratio;
      const oy = dy * ratio;
      touchState.joyX = ox / maxR;
      touchState.joyY = oy / maxR;
      joystickKnobEl.style.transform = `translate(calc(-50% + ${ox}px), calc(-50% + ${oy}px))`;
    };
    joystickEl.addEventListener("pointerdown", (ev) => {
      ev.preventDefault();
      sound.unlock();
      touchState.joyActive = true;
      touchState.joyId = ev.pointerId;
      joystickEl.setPointerCapture?.(ev.pointerId);
      updateJoy(ev.clientX, ev.clientY);
    });
    joystickEl.addEventListener("pointermove", (ev) => {
      if (!touchState.joyActive || ev.pointerId !== touchState.joyId) return;
      updateJoy(ev.clientX, ev.clientY);
    });
    const endJoy = (ev) => {
      if (ev.pointerId !== touchState.joyId) return;
      touchState.joyActive = false;
      touchState.joyId = null;
      touchState.joyX = 0;
      touchState.joyY = 0;
      joystickKnobEl.style.transform = "translate(-50%, -50%)";
    };
    joystickEl.addEventListener("pointerup", endJoy);
    joystickEl.addEventListener("pointercancel", endJoy);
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
    sound.playHorn(player.vehicle?.def.hornHz || 360, Boolean(player.vehicle?.def.hasSiren));
  });
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initGrandTheftTerfens);
  } else {
    initGrandTheftTerfens();
  }
}
