/**
 * Grand Theft Terfens (Terfens GTA) — Pure game data, projection, physics & save helpers.
 * Zero DOM dependencies so it runs cleanly in both browser modules and Node unit tests.
 */

export const GTA_SAVE_KEY = "terfens-gta-save-v1";
export const EARTH_RADIUS_M = 6378137;

export const TERFENS_ORIGIN = {
  lat: 47.322376,
  lng: 11.642967
};

const ORIGIN_COS = Math.cos((TERFENS_ORIGIN.lat * Math.PI) / 180);

export const TERFENS_BOUNDS = {
  minLat: 47.308,
  maxLat: 47.349,
  minLng: 11.594,
  maxLng: 11.685
};

/**
 * Exact Web Mercator pixel coordinate at zoom z.
 */
export function latLngToMercatorPx(lat, lng, zoom) {
  const scale = 256 * Math.pow(2, zoom);
  const clampedLat = Math.max(-85.05112878, Math.min(85.05112878, Number(lat) || 0));
  const sinLat = Math.sin((clampedLat * Math.PI) / 180);
  const px = (((Number(lng) || 0) + 180) / 360) * scale;
  const py = (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * scale;
  return { px, py };
}

/**
 * Inverse Web Mercator pixel coordinate to lat/lng.
 */
export function mercatorPxToLatLng(px, py, zoom) {
  const scale = 256 * Math.pow(2, zoom);
  const lng = (px / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * py) / scale;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return { lat, lng };
}

const ORIGIN_WORLD_X = ((TERFENS_ORIGIN.lng * Math.PI) / 180) * EARTH_RADIUS_M * ORIGIN_COS;
const ORIGIN_WORLD_Y =
  -Math.log(Math.tan(Math.PI / 4 + (TERFENS_ORIGIN.lat * Math.PI) / 360)) *
  EARTH_RADIUS_M *
  ORIGIN_COS;

/**
 * Convert GPS lat/lng to local Web-Mercator-aligned world meters relative to Dorfplatz Terfens.
 * +X = East, +Y = South (matches canvas & OSM tile axes 1:1).
 */
export function latLngToWorld(lat, lng) {
  const radLat = (Math.max(-85.05112878, Math.min(85.05112878, Number(lat) || 0)) * Math.PI) / 180;
  const radLng = ((Number(lng) || 0) * Math.PI) / 180;
  const x = radLng * EARTH_RADIUS_M * ORIGIN_COS - ORIGIN_WORLD_X;
  const y = -Math.log(Math.tan(Math.PI / 4 + radLat / 2)) * EARTH_RADIUS_M * ORIGIN_COS - ORIGIN_WORLD_Y;
  return { x, y };
}

/**
 * Convert local world meters back to GPS lat/lng.
 */
export function worldToLatLng(x, y) {
  const lng = ((x + ORIGIN_WORLD_X) / (EARTH_RADIUS_M * ORIGIN_COS)) * (180 / Math.PI);
  const mercY = -(y + ORIGIN_WORLD_Y) / (EARTH_RADIUS_M * ORIGIN_COS);
  const lat = (2 * Math.atan(Math.exp(mercY)) - Math.PI / 2) * (180 / Math.PI);
  return { lat, lng };
}

/**
 * Compute exact OSM tile indices and screen draw rectangles for the current camera viewport.
 */
export function getTileBoundsForViewport(camX, camY, viewW, viewH, pxPerMeter, zoom = 17) {
  const z = Math.max(12, Math.min(19, Math.round(zoom)));
  const maxIdx = Math.pow(2, z) - 1;
  const halfW = viewW / (2 * pxPerMeter);
  const halfH = viewH / (2 * pxPerMeter);

  const tlLL = worldToLatLng(camX - halfW, camY - halfH);
  const brLL = worldToLatLng(camX + halfW, camY + halfH);

  const tlPx = latLngToMercatorPx(tlLL.lat, tlLL.lng, z);
  const brPx = latLngToMercatorPx(brLL.lat, brLL.lng, z);

  const minTx = Math.max(0, Math.floor(tlPx.px / 256) - 1);
  const maxTx = Math.min(maxIdx, Math.floor(brPx.px / 256) + 1);
  const minTy = Math.max(0, Math.floor(tlPx.py / 256) - 1);
  const maxTy = Math.min(maxIdx, Math.floor(brPx.py / 256) + 1);

  const metersPerTilePx = ((2 * Math.PI * EARTH_RADIUS_M) / (256 * Math.pow(2, z))) * ORIGIN_COS;
  const tileSizeWorld = 256 * metersPerTilePx;
  const tileSizeScreen = tileSizeWorld * pxPerMeter;

  const tiles = [];
  for (let ty = minTy; ty <= maxTy; ty += 1) {
    for (let tx = minTx; tx <= maxTx; tx += 1) {
      const tileOriginLL = mercatorPxToLatLng(tx * 256, ty * 256, z);
      const tileOriginWorld = latLngToWorld(tileOriginLL.lat, tileOriginLL.lng);
      const dx = (tileOriginWorld.x - camX) * pxPerMeter + viewW / 2;
      const dy = (tileOriginWorld.y - camY) * pxPerMeter + viewH / 2;
      tiles.push({
        z,
        tx,
        ty,
        dx,
        dy,
        dw: tileSizeScreen + 0.6,
        dh: tileSizeScreen + 0.6
      });
    }
  }
  return tiles;
}

/**
 * Return exact OSM tile coordinates and world-meter origins covering a square radius around (centerX, centerY).
 */
export function getTileCoordsForWorldRadius(centerX, centerY, radiusM = 360, zoom = 17) {
  const z = Math.max(12, Math.min(19, Math.round(zoom)));
  const maxIdx = Math.pow(2, z) - 1;
  const r = Math.max(50, Number(radiusM) || 360);

  const tlLL = worldToLatLng(centerX - r, centerY - r);
  const brLL = worldToLatLng(centerX + r, centerY + r);

  const tlPx = latLngToMercatorPx(tlLL.lat, tlLL.lng, z);
  const brPx = latLngToMercatorPx(brLL.lat, brLL.lng, z);

  const minTx = Math.max(0, Math.floor(tlPx.px / 256));
  const maxTx = Math.min(maxIdx, Math.floor(brPx.px / 256));
  const minTy = Math.max(0, Math.floor(tlPx.py / 256));
  const maxTy = Math.min(maxIdx, Math.floor(brPx.py / 256));

  const metersPerTilePx = ((2 * Math.PI * EARTH_RADIUS_M) / (256 * Math.pow(2, z))) * ORIGIN_COS;
  const sizeWorld = 256 * metersPerTilePx;

  const tiles = [];
  for (let ty = minTy; ty <= maxTy; ty += 1) {
    for (let tx = minTx; tx <= maxTx; tx += 1) {
      const originLL = mercatorPxToLatLng(tx * 256, ty * 256, z);
      const originW = latLngToWorld(originLL.lat, originLL.lng);
      tiles.push({
        z,
        tx,
        ty,
        minX: originW.x,
        minY: originW.y,
        sizeWorld
      });
    }
  }
  return tiles;
}

/**
 * Great-circle / planar distance between two { x, y } points or { lat, lng } points (in meters).
 */
export function distanceMeters(a, b) {
  if (!a || !b) return Infinity;
  if (typeof a.x === "number" && typeof b.x === "number") {
    return Math.hypot(b.x - a.x, b.y - a.y);
  }
  const wa = latLngToWorld(a.lat, a.lng);
  const wb = latLngToWorld(b.lat, b.lng);
  return Math.hypot(wb.x - wa.x, wb.y - wa.y);
}

/**
 * 13 authentic Terfens landmarks with exact Nominatim/OpenStreetMap coordinates.
 */
export const GTA_LANDMARKS = [
  {
    id: "dorfplatz",
    name: "Gemeindeamt & Dorfplatz",
    shortName: "Dorfplatz",
    district: "Terfens Dorf",
    lat: 47.322376,
    lng: 11.642967,
    icon: "🏛️",
    color: "#2a7b57",
    roofColor: "#b84f3c",
    widthM: 18,
    heightM: 13,
    desc: "Dorfplatz 1 – Das Herz von Terfens mit Steyr Traktor & Missions-Start."
  },
  {
    id: "kirche",
    name: "Pfarrkirche St. Juliana",
    shortName: "St. Juliana",
    district: "Terfens Dorf",
    lat: 47.322227,
    lng: 11.642298,
    icon: "⛪",
    color: "#7a5e42",
    roofColor: "#9a4437",
    widthM: 16,
    heightM: 12,
    desc: "Dorfplatz 4 – Pfarrkirche von Terfens, direkt daneben das Puch Moped."
  },
  {
    id: "feuerwehr",
    name: "FF Terfens (Feuerwehrhaus)",
    shortName: "FF Terfens",
    district: "Terfens Dorf",
    lat: 47.323056,
    lng: 11.641599,
    icon: "🚒",
    color: "#c23b2b",
    roofColor: "#4b5563",
    widthM: 20,
    heightM: 14,
    desc: "Schmiedweg 2 – Einsatzbasis der Freiwilligen Feuerwehr Terfens."
  },
  {
    id: "volksschule",
    name: "Volksschule Terfens",
    shortName: "Volksschule",
    district: "Terfens Dorf",
    lat: 47.321245,
    lng: 11.640820,
    icon: "🏫",
    color: "#b45309",
    roofColor: "#78350f",
    widthM: 20,
    heightM: 14,
    desc: "Kirchstraße 9 – Volksschule im Terfner Ortskern."
  },
  {
    id: "garage",
    name: "Kfz-Werkstatt & Pay 'n' Spray",
    shortName: "Pay 'n' Spray",
    district: "Neu-Terfens",
    lat: 47.313790,
    lng: 11.633649,
    icon: "🔧",
    color: "#d99b38",
    roofColor: "#334155",
    widthM: 22,
    heightM: 15,
    isGarage: true,
    desc: "Auweg 8 – Reparatur, neuer Lack & Fahndungssterne löschen (€ 200)."
  },
  {
    id: "bhf_terfens",
    name: "Bahnhof Terfens-Weer (S4)",
    shortName: "Bhf. Terfens",
    district: "Neu-Terfens",
    lat: 47.315624,
    lng: 11.633703,
    icon: "🚌",
    color: "#e07a24",
    roofColor: "#2b3a4a",
    widthM: 24,
    heightM: 12,
    desc: "S-Bahn-Haltestelle im Talboden – hier wartet der VVT Regiobus 4125."
  },
  {
    id: "weisslahn",
    name: "Badesee Weißlahn",
    shortName: "Weißlahn",
    district: "Weißlahn & Forchat",
    lat: 47.322000,
    lng: 11.656400,
    icon: "🏖️",
    color: "#1b8aa8",
    roofColor: "#146c85",
    widthM: 24,
    heightM: 15,
    desc: "Der 4,4 ha große Naturbadesee im Talboden von Terfens."
  },
  {
    id: "marialarch",
    name: "Wallfahrtskirche Maria Larch",
    shortName: "Maria Larch",
    district: "Eggen & Maria Larch",
    lat: 47.327036,
    lng: 11.630876,
    icon: "🌲",
    color: "#2d6a4f",
    roofColor: "#8c4d3e",
    widthM: 18,
    heightM: 13,
    desc: "Wallfahrtskirche am Waldrand oberhalb von Terfens."
  },
  {
    id: "umlberg",
    name: "Umlberg",
    shortName: "Umlberg",
    district: "Umlberg",
    lat: 47.335150,
    lng: 11.639645,
    icon: "⛰️",
    color: "#3f7d4c",
    roofColor: "#2d5d38",
    widthM: 20,
    heightM: 14,
    desc: "Hoch oben über dem Inntal – perfekt für Serpentinen-Drifts."
  },
  {
    id: "ff_vomperbach",
    name: "FF Vomperbach (Feuerwehr)",
    shortName: "FF Vomperbach",
    district: "Vomperbach",
    lat: 47.325481,
    lng: 11.669908,
    icon: "🚒",
    color: "#c23b2b",
    roofColor: "#4b5563",
    widthM: 18,
    heightM: 13,
    desc: "Forchat 122 – Zweite Feuerwehrwache im Ortsteil Vomperbach."
  },
  {
    id: "vomperbach",
    name: "Christuskirche Vomperbach",
    shortName: "Christuskirche",
    district: "Vomperbach",
    lat: 47.326538,
    lng: 11.669623,
    icon: "🏘️",
    color: "#4361ee",
    roofColor: "#3347a8",
    widthM: 18,
    heightM: 13,
    desc: "Kirchboden 24 – Kirche im größten Ortsteil von Terfens."
  },
  {
    id: "hausamkopf",
    name: "Haus steht Kopf & Dinoland",
    shortName: "Haus steht Kopf",
    district: "Vomperbach",
    lat: 47.325723,
    lng: 11.674077,
    icon: "🙃",
    color: "#7e4fb5",
    roofColor: "#633893",
    widthM: 22,
    heightM: 14,
    desc: "Stublerfeld 1 – Tirolland mit Haus steht Kopf & Dinoland."
  },
  {
    id: "bhf_pill",
    name: "Bahnhof Pill-Vomperbach (S4)",
    shortName: "Bhf. Vomperbach",
    district: "Vomperbach",
    lat: 47.323741,
    lng: 11.676940,
    icon: "🚆",
    color: "#0077b6",
    roofColor: "#2b3a4a",
    widthM: 24,
    heightM: 12,
    desc: "S-Bahn-Haltestelle im Osten – Ziel vieler Express-Lieferungen."
  }
];

/**
 * 8 authentic Terfens vehicles.
 */
export const GTA_VEHICLES = [
  {
    id: "traktor",
    name: "Steyr Traktor",
    category: "Klassiker",
    color: "#d63b2f",
    accent: "#f7f3eb",
    widthM: 2.35,
    lengthM: 4.3,
    maxSpeed: 19,
    accel: 16,
    brake: 24,
    turnRate: 2.8,
    driftGrip: 0.9,
    mass: 2.4,
    hp: 160,
    hasSiren: false,
    hornHz: 210,
    unlockCost: 0,
    spawnLandmarkId: "dorfplatz"
  },
  {
    id: "moped",
    name: "Puch Moped",
    category: "Zweirad",
    color: "#e8b438",
    accent: "#24302a",
    widthM: 1.15,
    lengthM: 2.4,
    maxSpeed: 23,
    accel: 24,
    brake: 26,
    turnRate: 3.7,
    driftGrip: 0.85,
    mass: 0.7,
    hp: 75,
    hasSiren: false,
    hornHz: 460,
    unlockCost: 0,
    spawnLandmarkId: "kirche"
  },
  {
    id: "sport",
    name: "Tirol GT Sport",
    category: "Sportwagen",
    color: "#1ea87a",
    accent: "#f4f7f5",
    widthM: 2.05,
    lengthM: 4.6,
    maxSpeed: 37,
    accel: 28,
    brake: 32,
    turnRate: 3.1,
    driftGrip: 0.76,
    mass: 1.25,
    hp: 110,
    hasSiren: false,
    hornHz: 390,
    unlockCost: 0,
    spawnLandmarkId: "weisslahn"
  },
  {
    id: "feuerwehr",
    name: "FF Terfens RLF",
    category: "Einsatz",
    color: "#d12a22",
    accent: "#f8fafc",
    widthM: 2.55,
    lengthM: 6.4,
    maxSpeed: 28,
    accel: 19,
    brake: 25,
    turnRate: 2.4,
    driftGrip: 0.88,
    mass: 3.5,
    hp: 210,
    hasSiren: true,
    hornHz: 440,
    unlockCost: 0,
    spawnLandmarkId: "feuerwehr"
  },
  {
    id: "vvtbus",
    name: "VVT Regiobus 4125",
    category: "Bus",
    color: "#f2c335",
    accent: "#1f2937",
    widthM: 2.65,
    lengthM: 8.6,
    maxSpeed: 26,
    accel: 14,
    brake: 22,
    turnRate: 2.1,
    driftGrip: 0.91,
    mass: 4.6,
    hp: 240,
    hasSiren: false,
    hornHz: 180,
    unlockCost: 1200,
    spawnLandmarkId: "bhf_terfens"
  },
  {
    id: "besilkw",
    name: "BESI Chip-LKW",
    category: "Truck",
    color: "#2563eb",
    accent: "#e2e8f0",
    widthM: 2.65,
    lengthM: 7.9,
    maxSpeed: 27,
    accel: 15,
    brake: 23,
    turnRate: 2.2,
    driftGrip: 0.89,
    mass: 4.2,
    hp: 230,
    hasSiren: false,
    hornHz: 165,
    unlockCost: 1800,
    spawnLandmarkId: "garage"
  },
  {
    id: "buggy",
    name: "Weißlahn Buggy",
    category: "Offroad",
    color: "#f97316",
    accent: "#18181b",
    widthM: 2.1,
    lengthM: 3.9,
    maxSpeed: 33,
    accel: 30,
    brake: 30,
    turnRate: 3.6,
    driftGrip: 0.72,
    mass: 1.0,
    hp: 120,
    hasSiren: false,
    hornHz: 420,
    unlockCost: 2500,
    spawnLandmarkId: "hausamkopf"
  },
  {
    id: "polizei",
    name: "Polizei Tirol Streife",
    category: "Einsatz",
    color: "#1e3a5f",
    accent: "#dc2626",
    widthM: 2.05,
    lengthM: 4.7,
    maxSpeed: 34,
    accel: 25,
    brake: 30,
    turnRate: 3.05,
    driftGrip: 0.8,
    mass: 1.5,
    hp: 150,
    hasSiren: true,
    hornHz: 520,
    unlockCost: 0,
    spawnLandmarkId: null
  }
];

/**
 * 8 authentic Terfens story missions aligned to exact OSM/Maps coordinates.
 */
export const GTA_MISSIONS = [
  {
    id: "pommes-express",
    number: 1,
    title: "Pommes-Express zur Weißlahn",
    giver: "Kiosk-Sepp",
    district: "Terfens Dorf → Weißlahn",
    summary: "Hol eine heiße Fuhre beim Dorfplatz 1 ab, mach einen kurzen Check in der Kfz-Werkstatt Auweg 8 und liefere sie zum Badesee Weißlahn!",
    rewardCash: 600,
    rewardRespect: 10,
    timeLimitSec: 125,
    wantedOnStart: 0,
    suggestedVehicle: "sport",
    steps: [
      { landmarkId: "dorfplatz", lat: 47.322376, lng: 11.642967, radiusM: 28, prompt: "Bestellung am Gemeindeamt / Dorfplatz 1 abholen" },
      { landmarkId: "garage", lat: 47.313790, lng: 11.633649, radiusM: 32, prompt: "Kurz bei der Kfz-Werkstatt Auweg 8 vorbeischauen" },
      { landmarkId: "weisslahn", lat: 47.322162, lng: 11.655696, radiusM: 34, prompt: "Heiß zum Badesee Weißlahn liefern" }
    ]
  },
  {
    id: "maibaum-eskorte",
    number: 2,
    title: "Maibaum-Eskorte",
    giver: "FF-Kommandant",
    district: "Terfens Dorf",
    summary: "Sichere den Maibaum-Transport von der FF Terfens (Schmiedweg 2) über die Pfarrkirche St. Juliana zurück zum Dorfplatz!",
    rewardCash: 800,
    rewardRespect: 15,
    timeLimitSec: 80,
    wantedOnStart: 0,
    suggestedVehicle: "feuerwehr",
    steps: [
      { landmarkId: "feuerwehr", lat: 47.323056, lng: 11.641599, radiusM: 28, prompt: "Bei der FF Terfens (Schmiedweg 2) starten" },
      { landmarkId: "kirche", lat: 47.322227, lng: 11.642298, radiusM: 26, prompt: "Vorbei an der Pfarrkirche St. Juliana" },
      { landmarkId: "dorfplatz", lat: 47.322376, lng: 11.642967, radiusM: 28, prompt: "Maibaum sicher am Dorfplatz abstellen" }
    ]
  },
  {
    id: "umlberg-drift",
    number: 3,
    title: "Umlberg Drift-Challenge",
    giver: "Drift-Lukas",
    district: "Terfens Dorf → Umlberg",
    summary: "Zeitrennen den Berg rauf! Halte mit der Handbremse (Leertaste) Schwung in den Kurven bis zum Umlberg.",
    rewardCash: 1100,
    rewardRespect: 20,
    timeLimitSec: 115,
    wantedOnStart: 0,
    suggestedVehicle: "sport",
    steps: [
      { landmarkId: "dorfplatz", lat: 47.322376, lng: 11.642967, radiusM: 28, prompt: "Startlinie am Dorfplatz überqueren" },
      { landmarkId: null, lat: 47.3292, lng: 11.6406, radiusM: 32, prompt: "Zwischenzeit an der Umlbergstraße holen" },
      { landmarkId: "umlberg", lat: 47.335150, lng: 11.639645, radiusM: 36, prompt: "Ziel am Umlberg!" }
    ]
  },
  {
    id: "maria-larch-drop",
    number: 4,
    title: "Geheim-Drop bei Maria Larch",
    giver: "Unbekannter Anrufer",
    district: "Maria Larch → Dorfplatz",
    summary: "Schnapp dir das geheime Paket bei der Wallfahrtskirche Maria Larch und bring es zum Dorfplatz – Achtung, die Polizei schaut zu!",
    rewardCash: 1300,
    rewardRespect: 25,
    timeLimitSec: 120,
    wantedOnStart: 1,
    suggestedVehicle: "moped",
    steps: [
      { landmarkId: "marialarch", lat: 47.327036, lng: 11.630876, radiusM: 32, prompt: "Geheim-Paket bei Maria Larch aufnehmen" },
      { landmarkId: null, lat: 47.325159, lng: 11.637712, radiusM: 34, prompt: "Über den Westrand von Terfens abhauen" },
      { landmarkId: "dorfplatz", lat: 47.322376, lng: 11.642967, radiusM: 28, prompt: "Paket am Dorfplatz übergeben" }
    ]
  },
  {
    id: "gewerbe-express",
    number: 5,
    title: "Gewerbe-Express nach Vomperbach",
    giver: "Werkmeister Hans",
    district: "Neu-Terfens → Vomperbach",
    summary: "Schwere Ersatzteil-Lieferung von der Kfz-Werkstatt Auweg 8 über die Weißlahn-Zufahrt bis zum Bahnhof Pill-Vomperbach (S4)!",
    rewardCash: 1500,
    rewardRespect: 30,
    timeLimitSec: 155,
    wantedOnStart: 0,
    suggestedVehicle: "besilkw",
    steps: [
      { landmarkId: "garage", lat: 47.313790, lng: 11.633649, radiusM: 34, prompt: "Ladung bei der Kfz-Werkstatt Auweg 8 abholen" },
      { landmarkId: "weisslahn", lat: 47.322162, lng: 11.655696, radiusM: 34, prompt: "Durchfahrt beim Badesee Weißlahn" },
      { landmarkId: "bhf_pill", lat: 47.323741, lng: 11.676940, radiusM: 36, prompt: "Vor Abfahrt der S4 in Pill-Vomperbach abgeben" }
    ]
  },
  {
    id: "touristen-shuttle",
    number: 6,
    title: "Haus-steht-Kopf Touristen-Shuttle",
    giver: "VVT-Leitstelle",
    district: "Neu-Terfens → Vomperbach",
    summary: "Hole Ausflugsgäste am Bahnhof Terfens-Weer ab, zeig ihnen das Haus steht Kopf (Stublerfeld 1) und bring sie zum Badesee Weißlahn.",
    rewardCash: 1200,
    rewardRespect: 20,
    timeLimitSec: 165,
    wantedOnStart: 0,
    suggestedVehicle: "vvtbus",
    steps: [
      { landmarkId: "bhf_terfens", lat: 47.315624, lng: 11.633703, radiusM: 36, prompt: "Gäste am Bahnhof Terfens-Weer abholen" },
      { landmarkId: "hausamkopf", lat: 47.325723, lng: 11.674077, radiusM: 36, prompt: "Fotostopp beim Haus steht Kopf (Stublerfeld 1)" },
      { landmarkId: "weisslahn", lat: 47.322162, lng: 11.655696, radiusM: 36, prompt: "Alle sicher am Badesee Weißlahn absetzen" }
    ]
  },
  {
    id: "vomperbach-nachtjagd",
    number: 7,
    title: "Vomperbach-Nachtjagd",
    giver: "Nacht-Crew",
    district: "Vomperbach → Neu-Terfens",
    summary: "Die Polizei Tirol sucht dich mit 2 Sternen! Rase von der Christuskirche über die FF Vomperbach zur Kfz-Werkstatt Auweg 8.",
    rewardCash: 1800,
    rewardRespect: 35,
    timeLimitSec: 155,
    wantedOnStart: 2,
    suggestedVehicle: "sport",
    steps: [
      { landmarkId: "vomperbach", lat: 47.326538, lng: 11.669623, radiusM: 32, prompt: "Treffpunkt Christuskirche (Kirchboden 24)" },
      { landmarkId: "ff_vomperbach", lat: 47.325481, lng: 11.669908, radiusM: 34, prompt: "Vorbei an der FF Vomperbach (Forchat 122)" },
      { landmarkId: "garage", lat: 47.313790, lng: 11.633649, radiusM: 34, prompt: "In die Kfz-Werkstatt (Pay 'n' Spray) retten!" }
    ]
  },
  {
    id: "terfens-grand-prix",
    number: 8,
    title: "Großer Terfens Grand Prix",
    giver: "Bürgermeister-Cup",
    district: "Ganz Terfens",
    summary: "Das große Finale durch alle 6 Ortsteile! Start und Ziel ist der Dorfplatz 1 – knacke die Zeit für den ultimativen Respekt.",
    rewardCash: 3000,
    rewardRespect: 60,
    timeLimitSec: 280,
    wantedOnStart: 0,
    suggestedVehicle: "sport",
    steps: [
      { landmarkId: "dorfplatz", lat: 47.322376, lng: 11.642967, radiusM: 30, prompt: "Start am Dorfplatz 1" },
      { landmarkId: "bhf_terfens", lat: 47.315624, lng: 11.633703, radiusM: 36, prompt: "Checkpoint 1: Bahnhof Terfens-Weer" },
      { landmarkId: "marialarch", lat: 47.327036, lng: 11.630876, radiusM: 36, prompt: "Checkpoint 2: Maria Larch" },
      { landmarkId: "umlberg", lat: 47.335150, lng: 11.639645, radiusM: 38, prompt: "Checkpoint 3: Umlberg" },
      { landmarkId: "weisslahn", lat: 47.322162, lng: 11.655696, radiusM: 36, prompt: "Checkpoint 4: Badesee Weißlahn" },
      { landmarkId: "hausamkopf", lat: 47.325723, lng: 11.674077, radiusM: 36, prompt: "Checkpoint 5: Haus steht Kopf" },
      { landmarkId: "dorfplatz", lat: 47.322376, lng: 11.642967, radiusM: 32, prompt: "Zieleinlauf am Dorfplatz 1!" }
    ]
  }
];

/**
 * 15 collectible Goldene Eicheln (from the Terfens coat of arms) across all 6 districts.
 */
export const GTA_ACORNS = [
  { id: "acorn-01", label: "Dorfplatz Brunnen", lat: 47.3224, lng: 11.6426 },
  { id: "acorn-02", label: "FF Terfens / Schmiedweg", lat: 47.3230, lng: 11.6418 },
  { id: "acorn-03", label: "Volksschule Kirchstraße", lat: 47.3213, lng: 11.6409 },
  { id: "acorn-04", label: "Forchat Waldrand", lat: 47.3249, lng: 11.6538 },
  { id: "acorn-05", label: "Weißlahn Zufahrt", lat: 47.3221, lng: 11.6557 },
  { id: "acorn-06", label: "Stublerfeld / Haus steht Kopf", lat: 47.3257, lng: 11.6738 },
  { id: "acorn-07", label: "Maria Larch Gnadenbrunnen", lat: 47.3270, lng: 11.6311 },
  { id: "acorn-08", label: "Eggen Höhenweg", lat: 47.3258, lng: 11.6225 },
  { id: "acorn-09", label: "Schlögelsbach Kurve", lat: 47.3272, lng: 11.6190 },
  { id: "acorn-10", label: "Umlberg Straße", lat: 47.3326, lng: 11.6396 },
  { id: "acorn-11", label: "Umlberg Aussicht", lat: 47.3352, lng: 11.6396 },
  { id: "acorn-12", label: "FF Vomperbach / Forchat 122", lat: 47.3255, lng: 11.6699 },
  { id: "acorn-13", label: "Bahnhof Pill-Vomperbach", lat: 47.3237, lng: 11.6768 },
  { id: "acorn-14", label: "Bahnhof Terfens-Weer", lat: 47.3156, lng: 11.6337 },
  { id: "acorn-15", label: "Auweg / Neu-Terfens", lat: 47.3138, lng: 11.6337 }
];

const DISTRICT_CENTERS = [
  { name: "Terfens Dorf", lat: 47.3225, lng: 11.6432 },
  { name: "Weißlahn & Forchat", lat: 47.3225, lng: 11.6565 },
  { name: "Vomperbach", lat: 47.3260, lng: 11.6710 },
  { name: "Eggen & Maria Larch", lat: 47.3265, lng: 11.6285 },
  { name: "Umlberg", lat: 47.3348, lng: 11.6396 },
  { name: "Neu-Terfens", lat: 47.3168, lng: 11.6365 }
];

export function getNearestDistrict(lat, lng) {
  let best = DISTRICT_CENTERS[0].name;
  let bestD = Infinity;
  for (const d of DISTRICT_CENTERS) {
    const dist = distanceMeters({ lat, lng }, d);
    if (dist < bestD) {
      bestD = dist;
      best = d.name;
    }
  }
  return best;
}

export function getVehicleDef(id) {
  return GTA_VEHICLES.find((v) => v.id === id) || GTA_VEHICLES[0];
}

export function getLandmarkDef(id) {
  return GTA_LANDMARKS.find((l) => l.id === id) || GTA_LANDMARKS[0];
}

/**
 * Step arcade 2D vehicle physics with realistic forward/lateral velocity split for drifting.
 * Mutates and returns veh.
 */
export function stepVehiclePhysics(veh, input, rawDt) {
  const dt = Math.max(0, Math.min(0.05, Number(rawDt) || 0));
  if (dt <= 0) return veh;

  const def = veh.def || getVehicleDef(veh.typeId);
  const cos = Math.cos(veh.angle);
  const sin = Math.sin(veh.angle);

  let forward = veh.vx * cos + veh.vy * sin;
  let lateral = -veh.vx * sin + veh.vy * cos;

  const throttle = Math.max(-1, Math.min(1, Number(input?.throttle) || 0));
  const steer = Math.max(-1, Math.min(1, Number(input?.steer) || 0));
  const drift = Boolean(input?.drift);
  const boost = Boolean(input?.boost) && throttle > 0.05;

  const boostMult = boost ? 1.38 : 1;
  const maxFwd = def.maxSpeed * boostMult;
  const maxRev = -def.maxSpeed * 0.42;

  if (throttle > 0.02) {
    forward += def.accel * boostMult * throttle * dt;
  } else if (throttle < -0.02) {
    if (forward > 2.5) {
      forward -= def.brake * Math.abs(throttle) * dt;
    } else {
      forward += def.accel * 0.65 * throttle * dt;
    }
  } else {
    forward *= Math.pow(0.28, dt);
    if (Math.abs(forward) < 0.08) forward = 0;
  }

  if (drift) {
    forward *= Math.pow(0.55, dt);
  }

  forward = Math.max(maxRev, Math.min(maxFwd, forward));

  const rawSteer = Math.max(-1, Math.min(1, Number(input?.steer) || 0));
  const prevSteer = Number.isFinite(veh.steerAngle) ? veh.steerAngle : 0;
  const steerLerp = Math.min(1, dt * (Math.abs(rawSteer) > 0.05 ? 11 : 14));
  veh.steerAngle = prevSteer + (rawSteer - prevSteer) * steerLerp;
  if (Math.abs(rawSteer) <= 0.01 && Math.abs(veh.steerAngle) < 0.01) {
    veh.steerAngle = 0;
  }

  const speedAbs = Math.abs(forward);
  const speedRatio = Math.min(1, speedAbs / Math.max(10, def.maxSpeed));
  const speedDamp = 1 - speedRatio * 0.42;
  const steerFactor = speedAbs > 0.15 ? Math.min(1, (speedAbs + 0.8) / 3.4) : 0;
  const dirSign = forward >= -0.2 ? 1 : -1;
  const driftTurnBoost = drift ? 1.45 : 1;
  veh.angle += veh.steerAngle * def.turnRate * steerFactor * speedDamp * dirSign * driftTurnBoost * dt;

  // Lateral grip: lower when drifting so the tail swings out smoothly
  const grip = drift ? Math.max(0.25, def.driftGrip * 0.36) : def.driftGrip;
  lateral *= Math.pow(1 - grip, dt * 7.5);
  if (drift && Math.abs(veh.steerAngle) > 0.15 && speedAbs > 6) {
    lateral -= veh.steerAngle * speedAbs * 0.55 * dt;
  }
  const maxLat = drift ? 22 : 12;
  lateral = Math.max(-maxLat, Math.min(maxLat, lateral));

  const ncos = Math.cos(veh.angle);
  const nsin = Math.sin(veh.angle);
  veh.vx = forward * ncos - lateral * nsin;
  veh.vy = forward * nsin + lateral * ncos;

  veh.x += veh.vx * dt;
  veh.y += veh.vy * dt;
  veh.speed = Math.hypot(veh.vx, veh.vy);
  veh.forwardSpeed = forward;
  veh.lateralSlip = Math.abs(lateral);
  veh.isDrifting = drift && veh.lateralSlip > 2.2 && veh.speed > 5.5;
  veh.isBoosting = boost;

  return veh;
}

export const GTA_WATER_ZONES = [
  {
    id: "weisslahn-see",
    name: "Badesee Weißlahn",
    lat: 47.3216,
    lng: 11.6562,
    radiusX: 95,
    radiusY: 55
  }
];

export const GTA_SPEED_TRAPS = [
  { id: "trap-dorf", name: "Blitzer Dorfstraße", lat: 47.322949, lng: 11.643640, limitKmh: 85 },
  { id: "trap-weisslahn", name: "Blitzer Zufahrt Weißlahn", lat: 47.321242, lng: 11.652935, limitKmh: 85 },
  { id: "trap-vomperbach", name: "Blitzer Alte Landstraße", lat: 47.327330, lng: 11.670505, limitKmh: 85 }
];

export const GTA_RAMPS = [
  { id: "ramp-weisslahn", name: "Weißlahn Sprung", lat: 47.322162, lng: 11.655696, angle: 0, lengthM: 12, widthM: 6 },
  { id: "ramp-umlberg", name: "Umlberg Kicker", lat: 47.332582, lng: 11.639658, angle: -Math.PI / 2, lengthM: 12, widthM: 6 },
  { id: "ramp-vomperbach", name: "Forchat Rampe", lat: 47.326889, lng: 11.663016, angle: 0.4, lengthM: 12, widthM: 6 },
  { id: "ramp-neu", name: "Neu-Terfens Rampe", lat: 47.316800, lng: 11.635200, angle: -0.3, lengthM: 12, widthM: 6 },
  { id: "ramp-larch", name: "Maria-Larch Schanze", lat: 47.326936, lng: 11.631457, angle: 2.6, lengthM: 12, widthM: 6 }
];

/**
 * Classify an OpenStreetMap Carto (Mapnik) Zoom-17 pixel into road, building, water, or offroad.
 */
export function classifyOsmPixel(r, g, b) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const diff = max - min;

  // Water (#aad3df — Badesee Weißlahn, Inn, Vomperbach)
  if (b >= 190 && b > g && g > r && b - r >= 22 && r < 195) {
    return "water";
  }

  // Real OSM Buildings (#d9d0c9, #c3b6ab, #c8bcb4, #d4cbc4)
  if (r >= 175 && r <= 232 && g >= 165 && g <= 220 && b >= 158 && b <= 212 && r - b >= 7 && r - g >= 3) {
    return "building";
  }

  // White residential/unclassified/service roads (#ffffff) & neutral grey parking/service (#eeeeee, #e0dfdf, #dddcdb)
  if (r >= 246 && g >= 246 && b >= 244 && diff <= 5) return "road";
  if (r >= 218 && r <= 242 && diff <= 5) return "road";
  // Yellow secondary road (L225 / Vomper Landesstraße #f7fabf)
  if (r >= 232 && g >= 232 && b >= 155 && b <= 215 && g - b >= 28) return "road";
  // Orange primary road (B171 #fcd6a4 / #f9b29c)
  if (r >= 235 && g >= 160 && g <= 228 && b >= 130 && b <= 190 && r - b >= 45) return "road";
  // Motorway A12 (#e892a2)
  if (r >= 210 && g >= 115 && g <= 170 && b >= 135 && b <= 185 && r - g >= 50) return "road";
  // Track / gravel road (#ac8331)
  if (r >= 145 && r <= 195 && g >= 105 && g <= 155 && b >= 35 && b <= 85 && r - b >= 75) return "road";

  // Meadow, forest, farmland, land (#cdebb0, #add19e, #eef0d5, #f2efe9)
  return "offroad";
}

/**
 * Find the closest real road point from an array of { x, y } coordinates.
 */
export function findNearestRoadPoint(x, y, roadPointsWorld) {
  if (!Array.isArray(roadPointsWorld) || roadPointsWorld.length === 0) {
    return { x, y };
  }
  let best = roadPointsWorld[0];
  let bestD2 = Infinity;
  for (let i = 0; i < roadPointsWorld.length; i += 1) {
    const p = roadPointsWorld[i];
    const dx = p.x - x;
    const dy = p.y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = p;
    }
  }
  return best;
}

const WALL_PALETTE_RGB = [
  [0.93, 0.91, 0.86],
  [0.91, 0.87, 0.80],
  [0.89, 0.88, 0.85],
  [0.94, 0.89, 0.79]
];

const ROOF_FALLBACK_RGB = [
  [0.64, 0.27, 0.21],
  [0.45, 0.30, 0.24],
  [0.36, 0.38, 0.41],
  [0.54, 0.24, 0.19]
];

/**
 * Extract discrete real building footprints from a 256×256 Zoom-17 OSM RGBA pixel array.
 * Zero DOM dependencies so it runs in both browser and Node unit tests.
 */
export function extractBuildingsFromOsmPixels(rgbaData, tileMinX, tileMinY, sizeWorld) {
  if (!rgbaData || rgbaData.length < 256 * 256 * 4) return [];
  const STEP = 4;
  const G = 256 / STEP; // 64
  const isBld = new Uint8Array(G * G);
  const visited = new Uint8Array(G * G);

  for (let gy = 0; gy < G; gy += 1) {
    const py = gy * STEP + 2;
    for (let gx = 0; gx < G; gx += 1) {
      const px = gx * STEP + 2;
      const idx = (py * 256 + px) * 4;
      if (classifyOsmPixel(rgbaData[idx], rgbaData[idx + 1], rgbaData[idx + 2]) === "building") {
        isBld[gy * G + gx] = 1;
      }
    }
  }

  const buildings = [];
  const queue = [];
  const cellWorld = sizeWorld / G;

  for (let gy = 0; gy < G; gy += 1) {
    for (let gx = 0; gx < G; gx += 1) {
      const start = gy * G + gx;
      if (!isBld[start] || visited[start]) continue;

      visited[start] = 1;
      queue.length = 0;
      queue.push(start);
      let head = 0;
      let minGx = gx, maxGx = gx, minGy = gy, maxGy = gy;

      while (head < queue.length) {
        const cur = queue[head++];
        const cx = cur % G;
        const cy = (cur - cx) / G;
        if (cx < minGx) minGx = cx;
        if (cx > maxGx) maxGx = cx;
        if (cy < minGy) minGy = cy;
        if (cy > maxGy) maxGy = cy;

        if (cx > 0) {
          const n = cur - 1;
          if (isBld[n] && !visited[n]) { visited[n] = 1; queue.push(n); }
        }
        if (cx < G - 1) {
          const n = cur + 1;
          if (isBld[n] && !visited[n]) { visited[n] = 1; queue.push(n); }
        }
        if (cy > 0) {
          const n = cur - G;
          if (isBld[n] && !visited[n]) { visited[n] = 1; queue.push(n); }
        }
        if (cy < G - 1) {
          const n = cur + G;
          if (isBld[n] && !visited[n]) { visited[n] = 1; queue.push(n); }
        }
      }

      const cellCount = queue.length;
      if (cellCount < 2 || cellCount > 140) continue;

      const u = (minGx + maxGx + 1) / (2 * G);
      const v = (minGy + maxGy + 1) / (2 * G);
      const w = Math.max(4.5, (maxGx - minGx + 1) * cellWorld);
      const d = Math.max(4.5, (maxGy - minGy + 1) * cellWorld);
      const area = cellCount * cellWorld * cellWorld;
      const h = Math.max(4.6, Math.min(9.8, 4.4 + Math.sqrt(area) * 0.24));
      const hash = (minGx * 31 + minGy * 17 + cellCount * 7) & 3;

      buildings.push({
        x: tileMinX + u * sizeWorld,
        y: tileMinY + v * sizeWorld,
        w,
        d,
        h,
        u,
        v,
        yaw: w >= d ? 0 : Math.PI / 2,
        wallRgb: WALL_PALETTE_RGB[hash],
        roofRgb: ROOF_FALLBACK_RGB[(hash + 1) & 3],
        satSampled: false
      });

      if (buildings.length >= 120) return buildings;
    }
  }

  return buildings;
}

function closestPointOnSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  if (l2 < 1e-8) return { x: x1, y: y1, t: 0 };
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / l2));
  return { x: x1 + t * dx, y: y1 + t * dy, t };
}

function pointInPolygon(px, py, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0], yi = pts[i][1];
    const xj = pts[j][0], yj = pts[j][1];
    const intersect = (yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Index compact [pts, h, rh, style] building polygons into a fast spatial hash grid.
 * Precomputes centroid Zoom-17 tile (tx17, ty17) for batched satellite-textured 3D roof rendering.
 */
export function buildBuildingGrid(rawBuildings, cellSize = 64) {
  const list = [];
  const grid = new Map();
  const tiles = new Map();
  if (!Array.isArray(rawBuildings)) return { list, grid, tiles, cellSize };

  for (let i = 0; i < rawBuildings.length; i += 1) {
    const rec = rawBuildings[i];
    if (!Array.isArray(rec) || !Array.isArray(rec[0]) || rec[0].length < 3) continue;
    const pts = rec[0];
    const h = Number(rec[1]) || 5.8;
    const rh = Number(rec[2]) || 0;
    const style = Number(rec[3]) || 0;

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    let sumX = 0, sumY = 0;
    for (let j = 0; j < pts.length; j += 1) {
      const px = pts[j][0];
      const py = pts[j][1];
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
      sumX += px;
      sumY += py;
    }
    const cx = sumX / pts.length;
    const cy = sumY / pts.length;
    const ll = worldToLatLng(cx, cy);
    const mpx = latLngToMercatorPx(ll.lat, ll.lng, 17);
    const tx17 = Math.floor(mpx.px / 256);
    const ty17 = Math.floor(mpx.py / 256);

    const b = { id: i, pts, h, rh, style, cx, cy, minX, maxX, minY, maxY, tx17, ty17 };
    list.push(b);

    const tKey = `${tx17}/${ty17}`;
    let bucket = tiles.get(tKey);
    if (!bucket) {
      bucket = { tx: tx17, ty: ty17, cx, cy, buildings: [] };
      tiles.set(tKey, bucket);
    }
    bucket.buildings.push(b);

    const gx0 = Math.floor(minX / cellSize);
    const gx1 = Math.floor(maxX / cellSize);
    const gy0 = Math.floor(minY / cellSize);
    const gy1 = Math.floor(maxY / cellSize);
    for (let gy = gy0; gy <= gy1; gy += 1) {
      for (let gx = gx0; gx <= gx1; gx += 1) {
        const key = `${gx},${gy}`;
        let cell = grid.get(key);
        if (!cell) {
          cell = [];
          grid.set(key, cell);
        }
        cell.push(b);
      }
    }
  }

  return { list, grid, tiles, cellSize };
}

/**
 * Exact geometric circle-vs-polygon building collision with smooth tangential wall sliding.
 * Assumes CCW winding in (x, y) where outward normal of edge (p0 -> p1) is (dy, -dx)/len.
 */
export function resolveRealBuildingsCollision(entity, buildingGrid, radiusM = 2.0) {
  if (!buildingGrid || !buildingGrid.grid || buildingGrid.grid.size === 0) {
    return { hit: false, impactSpeed: 0 };
  }
  const { grid, cellSize } = buildingGrid;
  const r = Math.max(0.2, Number(radiusM) || 2.0);
  const gx0 = Math.floor((entity.x - r) / cellSize);
  const gx1 = Math.floor((entity.x + r) / cellSize);
  const gy0 = Math.floor((entity.y - r) / cellSize);
  const gy1 = Math.floor((entity.y + r) / cellSize);

  const seen = new Set();
  let hit = false;
  let impactSpeed = 0;

  for (let gy = gy0; gy <= gy1; gy += 1) {
    for (let gx = gx0; gx <= gx1; gx += 1) {
      const cell = grid.get(`${gx},${gy}`);
      if (!cell) continue;
      for (let ci = 0; ci < cell.length; ci += 1) {
        const b = cell[ci];
        if (seen.has(b.id)) continue;
        seen.add(b.id);

        if (
          entity.x + r < b.minX ||
          entity.x - r > b.maxX ||
          entity.y + r < b.minY ||
          entity.y - r > b.maxY
        ) {
          continue;
        }

        const pts = b.pts;
        const n = pts.length;
        const inside = pointInPolygon(entity.x, entity.y, pts);

        let bestDistSq = Infinity;
        let bestCx = entity.x;
        let bestCy = entity.y;
        let bestNx = 0;
        let bestNy = -1;

        for (let i = 0; i < n; i += 1) {
          const p0 = pts[i];
          const p1 = pts[(i + 1) % n];
          const cp = closestPointOnSegment(entity.x, entity.y, p0[0], p0[1], p1[0], p1[1]);
          const dx = entity.x - cp.x;
          const dy = entity.y - cp.y;
          const dSq = dx * dx + dy * dy;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestCx = cp.x;
            bestCy = cp.y;
            const ex = p1[0] - p0[0];
            const ey = p1[1] - p0[1];
            const el = Math.hypot(ex, ey) || 1;
            bestNx = ey / el;
            bestNy = -ex / el;
          }
        }

        const dist = Math.sqrt(bestDistSq);
        if (!inside && dist >= r) continue;

        hit = true;
        let nx = bestNx;
        let ny = bestNy;
        if (inside && dist > 1e-4) {
          nx = (bestCx - entity.x) / dist;
          ny = (bestCy - entity.y) / dist;
        } else if (!inside && dist > 1e-4) {
          nx = (entity.x - bestCx) / dist;
          ny = (entity.y - bestCy) / dist;
        }
        const push = (inside ? dist + r : r - dist) + 0.05;
        entity.x += nx * push;
        entity.y += ny * push;

        if (typeof entity.vx === "number" && typeof entity.vy === "number") {
          const vn = entity.vx * nx + entity.vy * ny;
          if (vn < 0) {
            impactSpeed = Math.max(impactSpeed, Math.abs(vn));
            // Tangential slide: remove inward component (tiny bounce 0.15), keep 92% tangential glide!
            const tx = -ny;
            const ty = nx;
            const vt = entity.vx * tx + entity.vy * ty;
            const bounce = Math.abs(vn) * 0.15;
            entity.vx = tx * vt * 0.92 + nx * bounce;
            entity.vy = ty * vt * 0.92 + ny * bounce;
          }
        }
      }
    }
  }

  return { hit, impactSpeed };
}

/**
 * Index compact [halfWidth, pts] road polylines into a spatial hash grid for fast lookup & snapping.
 */
export function buildRoadGrid(rawRoads, cellSize = 64) {
  const segments = [];
  const grid = new Map();
  if (!Array.isArray(rawRoads)) return { segments, grid, cellSize };

  for (let i = 0; i < rawRoads.length; i += 1) {
    const rec = rawRoads[i];
    if (!Array.isArray(rec) || !Array.isArray(rec[1]) || rec[1].length < 2) continue;
    const hw = Number(rec[0]) || 4.8;
    const pts = rec[1];
    for (let j = 0; j < pts.length - 1; j += 1) {
      const x1 = pts[j][0];
      const y1 = pts[j][1];
      const x2 = pts[j + 1][0];
      const y2 = pts[j + 1][1];
      const seg = { x1, y1, x2, y2, hw };
      segments.push(seg);

      const pad = hw + 3;
      const gx0 = Math.floor((Math.min(x1, x2) - pad) / cellSize);
      const gx1 = Math.floor((Math.max(x1, x2) + pad) / cellSize);
      const gy0 = Math.floor((Math.min(y1, y2) - pad) / cellSize);
      const gy1 = Math.floor((Math.max(y1, y2) + pad) / cellSize);
      for (let gy = gy0; gy <= gy1; gy += 1) {
        for (let gx = gx0; gx <= gx1; gx += 1) {
          const key = `${gx},${gy}`;
          let cell = grid.get(key);
          if (!cell) {
            cell = [];
            grid.set(key, cell);
          }
          cell.push(seg);
        }
      }
    }
  }

  return { segments, grid, cellSize };
}

/**
 * Fast spatial check whether (x, y) lies on any real Terfens vector road (+ margin).
 */
export function isPointOnRealRoad(x, y, roadGrid, marginM = 2.5) {
  if (!roadGrid || !roadGrid.segments || roadGrid.segments.length === 0) return true;
  const { grid, cellSize } = roadGrid;
  const gx = Math.floor(x / cellSize);
  const gy = Math.floor(y / cellSize);

  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      const cell = grid.get(`${gx + dx},${gy + dy}`);
      if (!cell) continue;
      for (let i = 0; i < cell.length; i += 1) {
        const s = cell[i];
        const cp = closestPointOnSegment(x, y, s.x1, s.y1, s.x2, s.y2);
        const maxD = s.hw + marginM;
        const ddx = x - cp.x;
        const ddy = y - cp.y;
        if (ddx * ddx + ddy * ddy <= maxD * maxD) return true;
      }
    }
  }
  return false;
}

/**
 * Find the exact closest point and tangent heading on the nearest real vector road segment.
 */
export function findNearestRoadSegmentPoint(x, y, roadGrid, fallbackPoints = []) {
  if (!roadGrid || !roadGrid.segments || roadGrid.segments.length === 0) {
    const pt = findNearestRoadPoint(x, y, fallbackPoints);
    return { x: pt.x, y: pt.y, angle: 0 };
  }
  const segs = roadGrid.segments;
  let bestD2 = Infinity;
  let bestX = x;
  let bestY = y;
  let bestAng = 0;
  for (let i = 0; i < segs.length; i += 1) {
    const s = segs[i];
    const cp = closestPointOnSegment(x, y, s.x1, s.y1, s.x2, s.y2);
    const dx = x - cp.x;
    const dy = y - cp.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      bestX = cp.x;
      bestY = cp.y;
      bestAng = Math.atan2(s.y2 - s.y1, s.x2 - s.x1);
    }
  }
  return { x: bestX, y: bestY, angle: bestAng };
}

/**
 * Check whether a simple polygon (positive signed area convention in +X East, +Y South) is convex.
 */
export function isConvexPolygon(pts) {
  const n = Array.isArray(pts) ? pts.length : 0;
  if (n < 3) return false;
  if (n === 3) return true;
  for (let i = 0; i < n; i += 1) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const c = pts[(i + 2) % n];
    const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (cross < -1e-4) return false;
  }
  return true;
}

function pointInTri2D(px, py, ax, ay, bx, by, cx, cy) {
  const c1 = (bx - ax) * (py - ay) - (by - ay) * (px - ax);
  const c2 = (cx - bx) * (py - by) - (cy - by) * (px - bx);
  const c3 = (ax - cx) * (py - cy) - (ay - cy) * (px - cx);
  return c1 >= -1e-5 && c2 >= -1e-5 && c3 >= -1e-5;
}

/**
 * Robust ear-clipping triangulation for simple polygons (positive signed area).
 * Returns array of [i0, i1, i2] index triples strictly inside the polygon.
 */
export function triangulatePolygon2D(pts) {
  const n = Array.isArray(pts) ? pts.length : 0;
  if (n < 3) return [];
  if (n === 3) return [[0, 1, 2]];

  const idx = [];
  for (let i = 0; i < n; i += 1) idx.push(i);
  const tris = [];
  let guard = n * n + 8;

  while (idx.length > 3 && guard > 0) {
    guard -= 1;
    let clipped = false;
    const len = idx.length;
    for (let i = 0; i < len; i += 1) {
      const iPrev = idx[(i - 1 + len) % len];
      const iCurr = idx[i];
      const iNext = idx[(i + 1) % len];
      const a = pts[iPrev];
      const b = pts[iCurr];
      const c = pts[iNext];
      const cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (cross <= 1e-6) continue;

      let containsOther = false;
      for (let j = 0; j < len; j += 1) {
        const k = idx[j];
        if (k === iPrev || k === iCurr || k === iNext) continue;
        const p = pts[k];
        if (pointInTri2D(p[0], p[1], a[0], a[1], b[0], b[1], c[0], c[1])) {
          containsOther = true;
          break;
        }
      }
      if (!containsOther) {
        tris.push([iPrev, iCurr, iNext]);
        idx.splice(i, 1);
        clipped = true;
        break;
      }
    }
    if (!clipped) break;
  }

  if (idx.length === 3) {
    tris.push([idx[0], idx[1], idx[2]]);
  } else if (tris.length === 0) {
    // Degenerate safety fallback fan
    for (let i = 1; i < n - 1; i += 1) {
      tris.push([0, i, i + 1]);
    }
  }
  return tris;
}

/**
 * Build a connected road navigation graph from compact [halfWidth, pts] road polylines
 * for real street-following A* GPS navigation.
 */
export function buildRoadGraph(rawRoads, snapM = 1.5, cellSize = 64) {
  const nodes = [];
  const keyMap = new Map();
  const grid = new Map();
  const edgeSeen = new Set();

  if (!Array.isArray(rawRoads)) return { nodes, grid, cellSize };

  const getNode = (x, y) => {
    const qx = Math.round(x / snapM);
    const qy = Math.round(y / snapM);
    const k = `${qx},${qy}`;
    let id = keyMap.get(k);
    if (id !== undefined) return id;
    id = nodes.length;
    keyMap.set(k, id);
    nodes.push({ id, x, y, edges: [] });
    const gx = Math.floor(x / cellSize);
    const gy = Math.floor(y / cellSize);
    const gk = `${gx},${gy}`;
    let cell = grid.get(gk);
    if (!cell) {
      cell = [];
      grid.set(gk, cell);
    }
    cell.push(id);
    return id;
  };

  for (let i = 0; i < rawRoads.length; i += 1) {
    const rec = rawRoads[i];
    if (!Array.isArray(rec) || !Array.isArray(rec[1]) || rec[1].length < 2) continue;
    const pts = rec[1];
    let prevId = getNode(pts[0][0], pts[0][1]);
    for (let j = 1; j < pts.length; j += 1) {
      const nextId = getNode(pts[j][0], pts[j][1]);
      if (nextId !== prevId) {
        const a = Math.min(prevId, nextId);
        const b = Math.max(prevId, nextId);
        const ek = `${a}:${b}`;
        if (!edgeSeen.has(ek)) {
          edgeSeen.add(ek);
          const na = nodes[prevId];
          const nb = nodes[nextId];
          const cost = Math.hypot(nb.x - na.x, nb.y - na.y);
          na.edges.push({ to: nextId, cost });
          nb.edges.push({ to: prevId, cost });
        }
      }
      prevId = nextId;
    }
  }

  return { nodes, grid, cellSize };
}

function findNearestGraphNode(x, y, roadGraph) {
  const { nodes, grid, cellSize } = roadGraph;
  if (!nodes || nodes.length === 0) return -1;
  const gx = Math.floor(x / cellSize);
  const gy = Math.floor(y / cellSize);
  let bestId = -1;
  let bestD2 = Infinity;
  for (let r = 0; r <= 3; r += 1) {
    for (let dy = -r; dy <= r; dy += 1) {
      for (let dx = -r; dx <= r; dx += 1) {
        if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
        const cell = grid.get(`${gx + dx},${gy + dy}`);
        if (!cell) continue;
        for (let i = 0; i < cell.length; i += 1) {
          const n = nodes[cell[i]];
          const ddx = n.x - x;
          const ddy = n.y - y;
          const d2 = ddx * ddx + ddy * ddy;
          if (d2 < bestD2) {
            bestD2 = d2;
            bestId = n.id;
          }
        }
      }
    }
    if (bestId !== -1 && r >= 1) return bestId;
  }
  for (let i = 0; i < nodes.length; i += 1) {
    const n = nodes[i];
    const ddx = n.x - x;
    const ddy = n.y - y;
    const d2 = ddx * ddx + ddy * ddy;
    if (d2 < bestD2) {
      bestD2 = d2;
      bestId = n.id;
    }
  }
  return bestId;
}

/**
 * Find a street-following GPS path using A* search over roadGraph.
 * Falls back cleanly to a direct 2-point line if disconnected or < 30m apart.
 */
export function findRoadPath(startX, startY, endX, endY, roadGraph) {
  const direct = [
    { x: startX, y: startY },
    { x: endX, y: endY }
  ];
  if (!roadGraph || !roadGraph.nodes || roadGraph.nodes.length === 0) return direct;
  if (Math.hypot(endX - startX, endY - startY) < 30) return direct;

  const startId = findNearestGraphNode(startX, startY, roadGraph);
  const goalId = findNearestGraphNode(endX, endY, roadGraph);
  if (startId < 0 || goalId < 0 || startId === goalId) return direct;

  const { nodes } = roadGraph;
  const goalNode = nodes[goalId];
  const gScore = new Map([[startId, 0]]);
  const cameFrom = new Map();
  const closed = new Set();
  const open = [{ id: startId, f: Math.hypot(goalNode.x - nodes[startId].x, goalNode.y - nodes[startId].y) }];

  let pops = 0;
  let found = false;
  while (open.length > 0 && pops < 3000) {
    pops += 1;
    let bestIdx = 0;
    for (let i = 1; i < open.length; i += 1) {
      if (open[i].f < open[bestIdx].f) bestIdx = i;
    }
    const curr = open.splice(bestIdx, 1)[0];
    if (closed.has(curr.id)) continue;
    if (curr.id === goalId) {
      found = true;
      break;
    }
    closed.add(curr.id);
    const currG = gScore.get(curr.id);
    const edges = nodes[curr.id].edges;
    for (let i = 0; i < edges.length; i += 1) {
      const e = edges[i];
      if (closed.has(e.to)) continue;
      const tentativeG = currG + e.cost;
      const prevG = gScore.get(e.to);
      if (prevG === undefined || tentativeG < prevG) {
        cameFrom.set(e.to, curr.id);
        gScore.set(e.to, tentativeG);
        const nb = nodes[e.to];
        const f = tentativeG + Math.hypot(goalNode.x - nb.x, goalNode.y - nb.y);
        open.push({ id: e.to, f });
      }
    }
  }

  if (!found) return direct;

  const path = [];
  let cur = goalId;
  while (cur !== undefined) {
    const n = nodes[cur];
    path.push({ x: n.x, y: n.y });
    if (cur === startId) break;
    cur = cameFrom.get(cur);
  }
  path.reverse();

  const out = [{ x: startX, y: startY }];
  for (let i = 0; i < path.length; i += 1) out.push(path[i]);
  out.push({ x: endX, y: endY });
  return out;
}


const WATER_ZONES_WORLD = GTA_WATER_ZONES.map((z) => {
  const pos = latLngToWorld(z.lat, z.lng);
  return { ...z, x: pos.x, y: pos.y };
});

export function isPointInWater(x, y) {
  for (const z of WATER_ZONES_WORLD) {
    const dx = (x - z.x) / z.radiusX;
    const dy = (y - z.y) / z.radiusY;
    if (dx * dx + dy * dy <= 1) return true;
  }
  return false;
}

/**
 * Push a circular entity out of solid (non-garage) landmark building AABBs.
 * Returns { hit, impactSpeed }.
 */
export function resolveLandmarkCollisions(entity, landmarksWorld, radiusM = 2.4) {
  let hit = false;
  let impactSpeed = 0;
  for (const lm of landmarksWorld) {
    if (lm.isGarage) continue;
    const halfW = (lm.widthM || 18) / 2;
    const halfH = (lm.heightM || 14) / 2;
    const minX = lm.x - halfW;
    const maxX = lm.x + halfW;
    const minY = lm.y - halfH;
    const maxY = lm.y + halfH;

    const closestX = Math.max(minX, Math.min(maxX, entity.x));
    const closestY = Math.max(minY, Math.min(maxY, entity.y));
    const dx = entity.x - closestX;
    const dy = entity.y - closestY;
    const distSq = dx * dx + dy * dy;

    if (distSq < radiusM * radiusM) {
      hit = true;
      let nx = 0;
      let ny = -1;
      let push = radiusM;

      if (distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        nx = dx / dist;
        ny = dy / dist;
        push = radiusM - dist;
      } else {
        // Inside AABB center: push out along nearest edge
        const toLeft = entity.x - minX;
        const toRight = maxX - entity.x;
        const toTop = entity.y - minY;
        const toBottom = maxY - entity.y;
        const m = Math.min(toLeft, toRight, toTop, toBottom);
        if (m === toLeft) { nx = -1; ny = 0; push = toLeft + radiusM; }
        else if (m === toRight) { nx = 1; ny = 0; push = toRight + radiusM; }
        else if (m === toTop) { nx = 0; ny = -1; push = toTop + radiusM; }
        else { nx = 0; ny = 1; push = toBottom + radiusM; }
      }

      entity.x += nx * push;
      entity.y += ny * push;

      if (typeof entity.vx === "number" && typeof entity.vy === "number") {
        const vn = entity.vx * nx + entity.vy * ny;
        if (vn < 0) {
          impactSpeed = Math.max(impactSpeed, Math.abs(vn));
          entity.vx -= nx * vn * 1.35;
          entity.vy -= ny * vn * 1.35;
          entity.vx *= 0.85;
          entity.vy *= 0.85;
        }
      }
    }
  }
  return { hit, impactSpeed };
}

export function createDefaultSave() {
  return {
    cash: 500,
    respect: 0,
    completedMissions: [],
    collectedAcorns: [],
    ownedVehicles: ["traktor", "moped", "sport", "feuerwehr"],
    stats: {
      topSpeedKmh: 0,
      distanceKm: 0,
      carsStolen: 0,
      starsEvaded: 0,
      bestTrapKmh: 0,
      bestJumpM: 0
    }
  };
}

export function sanitizeSave(raw) {
  const base = createDefaultSave();
  if (!raw || typeof raw !== "object") return base;

  const validMissionIds = new Set(GTA_MISSIONS.map((m) => m.id));
  const validAcornIds = new Set(GTA_ACORNS.map((a) => a.id));
  const validVehicleIds = new Set(GTA_VEHICLES.map((v) => v.id));

  const cash = Number(raw.cash);
  base.cash = Number.isFinite(cash) && cash >= 0 ? Math.min(9999999, Math.round(cash)) : 500;

  const respect = Number(raw.respect);
  base.respect = Number.isFinite(respect) && respect >= 0 ? Math.min(99999, Math.round(respect)) : 0;

  if (Array.isArray(raw.completedMissions)) {
    base.completedMissions = Array.from(new Set(raw.completedMissions.filter((id) => validMissionIds.has(id))));
  }
  if (Array.isArray(raw.collectedAcorns)) {
    base.collectedAcorns = Array.from(new Set(raw.collectedAcorns.filter((id) => validAcornIds.has(id))));
  }
  if (Array.isArray(raw.ownedVehicles)) {
    const merged = new Set(["traktor", "moped", "sport", "feuerwehr"]);
    for (const id of raw.ownedVehicles) {
      if (validVehicleIds.has(id)) merged.add(id);
    }
    base.ownedVehicles = Array.from(merged);
  }

  if (raw.stats && typeof raw.stats === "object") {
    base.stats.topSpeedKmh = Math.max(0, Math.min(400, Number(raw.stats.topSpeedKmh) || 0));
    base.stats.distanceKm = Math.max(0, Math.min(99999, Number(raw.stats.distanceKm) || 0));
    base.stats.carsStolen = Math.max(0, Math.min(99999, Math.round(Number(raw.stats.carsStolen) || 0)));
    base.stats.starsEvaded = Math.max(0, Math.min(99999, Math.round(Number(raw.stats.starsEvaded) || 0)));
    base.stats.bestTrapKmh = Math.max(0, Math.min(400, Number(raw.stats.bestTrapKmh) || 0));
    base.stats.bestJumpM = Math.max(0, Math.min(500, Number(raw.stats.bestJumpM) || 0));
  }

  return base;
}
