/**
 * Grand Theft Terfens (Terfens GTA) — Pure game data, projection, physics & save helpers.
 * Zero DOM dependencies so it runs cleanly in both browser modules and Node unit tests.
 */

export const GTA_SAVE_KEY = "terfens-gta-save-v1";
export const EARTH_RADIUS_M = 6378137;

export const TERFENS_ORIGIN = {
  lat: 47.3222,
  lng: 11.6423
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
 * 12 authentic Terfens landmarks with verified GPS coordinates.
 */
export const GTA_LANDMARKS = [
  {
    id: "dorfplatz",
    name: "Dorfplatz & Gemeindeamt",
    shortName: "Dorfplatz",
    district: "Terfens Dorf",
    lat: 47.3222,
    lng: 11.6423,
    icon: "🏛️",
    color: "#2a7b57",
    roofColor: "#b84f3c",
    widthM: 22,
    heightM: 15,
    desc: "Das Herz von Terfens – Startpunkt für Missionen und den Steyr Traktor."
  },
  {
    id: "kirche",
    name: "Pfarrkirche St. Juliana",
    shortName: "St. Juliana",
    district: "Terfens Dorf",
    lat: 47.3226,
    lng: 11.6431,
    icon: "⛪",
    color: "#7a5e42",
    roofColor: "#9a4437",
    widthM: 18,
    heightM: 14,
    desc: "Wahrzeichen im Ortskern mit spitzem Turm – hier parkt das Puch Moped."
  },
  {
    id: "feuerwehr",
    name: "Feuerwehrhaus Terfens",
    shortName: "Feuerwehr",
    district: "Terfens Dorf",
    lat: 47.3225,
    lng: 11.6448,
    icon: "🚒",
    color: "#c23b2b",
    roofColor: "#4b5563",
    widthM: 24,
    heightM: 16,
    desc: "Einsatzbasis der Freiwilligen Feuerwehr – hier steht das RLF mit Blaulicht."
  },
  {
    id: "garage",
    name: "Tuning-Garage & Pay 'n' Spray",
    shortName: "Pay 'n' Spray",
    district: "Weißlahn & Forchat",
    lat: 47.3214,
    lng: 11.6495,
    icon: "🔧",
    color: "#d99b38",
    roofColor: "#334155",
    widthM: 22,
    heightM: 15,
    isGarage: true,
    desc: "Sofort-Reparatur, neuer Lack & Fahndungssterne löschen für € 200."
  },
  {
    id: "weisslahn",
    name: "Badesee Weißlahn",
    shortName: "Weißlahn",
    district: "Weißlahn & Forchat",
    lat: 47.3220,
    lng: 11.6570,
    icon: "🏖️",
    color: "#1b8aa8",
    roofColor: "#146c85",
    widthM: 26,
    heightM: 16,
    desc: "Der 4,4 ha große Naturbadesee im Talboden – ideal für schnelle Drift-Rennen."
  },
  {
    id: "hausamkopf",
    name: "Haus am Kopf & Dinoland",
    shortName: "Haus am Kopf",
    district: "Weißlahn & Forchat",
    lat: 47.3234,
    lng: 11.6608,
    icon: "🙃",
    color: "#7e4fb5",
    roofColor: "#633893",
    widthM: 18,
    heightM: 14,
    desc: "Berühmtes Ausflugsziel in Terfens – mit dem Weißlahn Buggy direkt daneben."
  },
  {
    id: "marialarch",
    name: "Wallfahrtskirche Maria Larch",
    shortName: "Maria Larch",
    district: "Eggen & Maria Larch",
    lat: 47.3271,
    lng: 11.6308,
    icon: "🌲",
    color: "#2d6a4f",
    roofColor: "#8c4d3e",
    widthM: 20,
    heightM: 14,
    desc: "Ruhiger Wallfahrtsort am Waldrand oberhalb von Terfens."
  },
  {
    id: "umlberg",
    name: "Umlberg Aussichtspunkt",
    shortName: "Umlberg",
    district: "Umlberg",
    lat: 47.3352,
    lng: 11.6396,
    icon: "⛰️",
    color: "#3f7d4c",
    roofColor: "#2d5d38",
    widthM: 22,
    heightM: 16,
    desc: "Hoch oben über dem Inntal – perfekt für Serpentinen-Drifts."
  },
  {
    id: "vomperbach",
    name: "Vomperbach Christuskirche",
    shortName: "Vomperbach",
    district: "Vomperbach",
    lat: 47.3265,
    lng: 11.6696,
    icon: "🏘️",
    color: "#4361ee",
    roofColor: "#3347a8",
    widthM: 20,
    heightM: 15,
    desc: "Größter Ortsteil von Terfens im Osten mit engen Seitenstraßen."
  },
  {
    id: "bhf_pill",
    name: "Bahnhof Pill-Vomperbach (S4)",
    shortName: "Bhf. Vomperbach",
    district: "Vomperbach",
    lat: 47.3237,
    lng: 11.6769,
    icon: "🚆",
    color: "#0077b6",
    roofColor: "#2b3a4a",
    widthM: 28,
    heightM: 12,
    desc: "S-Bahn-Haltestelle im Osten – Ziel vieler Express-Lieferungen."
  },
  {
    id: "bhf_terfens",
    name: "Bahnhof Terfens-Weer (S4)",
    shortName: "Bhf. Terfens",
    district: "Neu-Terfens",
    lat: 47.3156,
    lng: 11.6337,
    icon: "🚌",
    color: "#e07a24",
    roofColor: "#2b3a4a",
    widthM: 28,
    heightM: 12,
    desc: "Verkehrsknoten im Talboden – hier wartet der VVT Regiobus 4125."
  },
  {
    id: "besi",
    name: "BESI Werk & Gewerbegebiet",
    shortName: "BESI Werk",
    district: "Neu-Terfens",
    lat: 47.3186,
    lng: 11.6420,
    icon: "🏭",
    color: "#475569",
    roofColor: "#1e293b",
    widthM: 34,
    heightM: 20,
    desc: "High-Tech-Zentrum in Neu-Terfens – Heimat des BESI Chip-LKWs."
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
    spawnLandmarkId: "besi"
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
 * 8 authentic Terfens story missions.
 */
export const GTA_MISSIONS = [
  {
    id: "pommes-express",
    number: 1,
    title: "Pommes-Express zur Weißlahn",
    giver: "Kiosk-Sepp",
    district: "Terfens Dorf → Weißlahn",
    summary: "Hol eine heiße Fuhre beim Dorfplatz ab, mach einen kurzen Boxenstopp bei der Garage und liefere sie rechtzeitig zum Badesee Weißlahn!",
    rewardCash: 600,
    rewardRespect: 10,
    timeLimitSec: 95,
    wantedOnStart: 0,
    suggestedVehicle: "sport",
    steps: [
      { landmarkId: "dorfplatz", lat: 47.3222, lng: 11.6423, radiusM: 26, prompt: "Bestellung am Dorfplatz abholen" },
      { landmarkId: "garage", lat: 47.3214, lng: 11.6495, radiusM: 28, prompt: "Kurz bei der Tuning-Garage vorbeischauen" },
      { landmarkId: "weisslahn", lat: 47.3220, lng: 11.6570, radiusM: 32, prompt: "Heiß zum Badesee Weißlahn liefern" }
    ]
  },
  {
    id: "maibaum-eskorte",
    number: 2,
    title: "Maibaum-Eskorte",
    giver: "FF-Kommandant",
    district: "Terfens Dorf",
    summary: "Sichere den Maibaum-Transport vom Feuerwehrhaus über die Pfarrkirche St. Juliana zurück zum Dorfplatz!",
    rewardCash: 800,
    rewardRespect: 15,
    timeLimitSec: 75,
    wantedOnStart: 0,
    suggestedVehicle: "feuerwehr",
    steps: [
      { landmarkId: "feuerwehr", lat: 47.3225, lng: 11.6448, radiusM: 28, prompt: "Beim Feuerwehrhaus starten" },
      { landmarkId: "kirche", lat: 47.3226, lng: 11.6431, radiusM: 25, prompt: "Vorbei an der Pfarrkirche St. Juliana" },
      { landmarkId: "dorfplatz", lat: 47.3222, lng: 11.6423, radiusM: 26, prompt: "Maibaum sicher am Dorfplatz abstellen" }
    ]
  },
  {
    id: "umlberg-drift",
    number: 3,
    title: "Umlberg Drift-Challenge",
    giver: "Drift-Lukas",
    district: "Terfens Dorf → Umlberg",
    summary: "Zeitrennen den Berg rauf! Halte mit der Handbremse (Leertaste) Schwung in den Kurven bis zum Aussichtspunkt am Umlberg.",
    rewardCash: 1100,
    rewardRespect: 20,
    timeLimitSec: 110,
    wantedOnStart: 0,
    suggestedVehicle: "sport",
    steps: [
      { landmarkId: "dorfplatz", lat: 47.3222, lng: 11.6423, radiusM: 28, prompt: "Startlinie am Dorfplatz überqueren" },
      { landmarkId: null, lat: 47.3292, lng: 11.6406, radiusM: 32, prompt: "Zwischenzeit an der Umlbergstraße holen" },
      { landmarkId: "umlberg", lat: 47.3352, lng: 11.6396, radiusM: 34, prompt: "Ziel am Umlberg Aussichtspunkt!" }
    ]
  },
  {
    id: "maria-larch-drop",
    number: 4,
    title: "Geheim-Drop bei Maria Larch",
    giver: "Unbekannter Anrufer",
    district: "Maria Larch → Dorfplatz",
    summary: "Schnapp dir das geheime Paket beim Waldrand von Maria Larch und bring es zum Dorfplatz – Achtung, die Polizei schaut zu!",
    rewardCash: 1300,
    rewardRespect: 25,
    timeLimitSec: 120,
    wantedOnStart: 1,
    suggestedVehicle: "moped",
    steps: [
      { landmarkId: "marialarch", lat: 47.3271, lng: 11.6308, radiusM: 30, prompt: "Geheim-Paket bei Maria Larch aufnehmen" },
      { landmarkId: null, lat: 47.3254, lng: 11.6352, radiusM: 32, prompt: "Über den Eggen-Weg abhauen" },
      { landmarkId: "dorfplatz", lat: 47.3222, lng: 11.6423, radiusM: 28, prompt: "Paket am Dorfplatz übergeben" }
    ]
  },
  {
    id: "besi-chip-run",
    number: 5,
    title: "BESI Chip-Eillieferung",
    giver: "Werkmeister Hans",
    district: "Neu-Terfens → Vomperbach",
    summary: "Hochsensible Wafer-Kiste vom BESI Werk abholen, kurz bei der Garage prüfen lassen und direkt zur S-Bahn Pill-Vomperbach!",
    rewardCash: 1500,
    rewardRespect: 30,
    timeLimitSec: 145,
    wantedOnStart: 0,
    suggestedVehicle: "besilkw",
    steps: [
      { landmarkId: "besi", lat: 47.3186, lng: 11.6420, radiusM: 34, prompt: "Chip-Kiste beim BESI Werk laden" },
      { landmarkId: "garage", lat: 47.3214, lng: 11.6495, radiusM: 30, prompt: "Check-Stopp an der Tuning-Garage" },
      { landmarkId: "bhf_pill", lat: 47.3237, lng: 11.6769, radiusM: 34, prompt: "Vor Abfahrt der S4 in Pill-Vomperbach abgeben" }
    ]
  },
  {
    id: "touristen-shuttle",
    number: 6,
    title: "Haus-am-Kopf Touristen-Shuttle",
    giver: "VVT-Leitstelle",
    district: "Neu-Terfens → Weißlahn",
    summary: "Hole Ausflugsgäste am Bahnhof Terfens-Weer ab, zeig ihnen das Haus am Kopf und setze sie am Badesee Weißlahn ab.",
    rewardCash: 1200,
    rewardRespect: 20,
    timeLimitSec: 140,
    wantedOnStart: 0,
    suggestedVehicle: "vvtbus",
    steps: [
      { landmarkId: "bhf_terfens", lat: 47.3156, lng: 11.6337, radiusM: 34, prompt: "Gäste am Bahnhof Terfens-Weer abholen" },
      { landmarkId: "hausamkopf", lat: 47.3234, lng: 11.6608, radiusM: 34, prompt: "Fotostopp beim Haus am Kopf & Dinoland" },
      { landmarkId: "weisslahn", lat: 47.3220, lng: 11.6570, radiusM: 34, prompt: "Alle sicher am Badesee Weißlahn absetzen" }
    ]
  },
  {
    id: "vomperbach-nachtjagd",
    number: 7,
    title: "Vomperbach-Nachtjagd",
    giver: "Nacht-Crew",
    district: "Vomperbach → Garage",
    summary: "Die Polizei Tirol sucht dich mit 2 Sternen! Rase von der Christuskirche zum Bahnhof und tauche im Pay 'n' Spray unter.",
    rewardCash: 1800,
    rewardRespect: 35,
    timeLimitSec: 130,
    wantedOnStart: 2,
    suggestedVehicle: "sport",
    steps: [
      { landmarkId: "vomperbach", lat: 47.3265, lng: 11.6696, radiusM: 32, prompt: "Treffpunkt Christuskirche Vomperbach" },
      { landmarkId: "bhf_pill", lat: 47.3237, lng: 11.6769, radiusM: 34, prompt: "Polizei am Bahnhof Pill-Vomperbach abschütteln" },
      { landmarkId: "garage", lat: 47.3214, lng: 11.6495, radiusM: 32, prompt: "In die Tuning-Garage (Pay 'n' Spray) retten!" }
    ]
  },
  {
    id: "terfens-grand-prix",
    number: 8,
    title: "Großer Terfens Grand Prix",
    giver: "Bürgermeister-Cup",
    district: "Ganz Terfens",
    summary: "Das große Finale durch alle 6 Ortsteile! Start und Ziel ist der Dorfplatz – knacke die Zeit für den ultimativen Respekt.",
    rewardCash: 3000,
    rewardRespect: 60,
    timeLimitSec: 260,
    wantedOnStart: 0,
    suggestedVehicle: "sport",
    steps: [
      { landmarkId: "dorfplatz", lat: 47.3222, lng: 11.6423, radiusM: 30, prompt: "Start am Dorfplatz" },
      { landmarkId: "bhf_terfens", lat: 47.3156, lng: 11.6337, radiusM: 36, prompt: "Checkpoint 1: Bahnhof Terfens-Weer" },
      { landmarkId: "marialarch", lat: 47.3271, lng: 11.6308, radiusM: 36, prompt: "Checkpoint 2: Maria Larch" },
      { landmarkId: "umlberg", lat: 47.3352, lng: 11.6396, radiusM: 38, prompt: "Checkpoint 3: Umlberg" },
      { landmarkId: "weisslahn", lat: 47.3220, lng: 11.6570, radiusM: 36, prompt: "Checkpoint 4: Badesee Weißlahn" },
      { landmarkId: "vomperbach", lat: 47.3265, lng: 11.6696, radiusM: 36, prompt: "Checkpoint 5: Vomperbach" },
      { landmarkId: "dorfplatz", lat: 47.3222, lng: 11.6423, radiusM: 32, prompt: "Zieleinlauf am Dorfplatz!" }
    ]
  }
];

/**
 * 15 collectible Goldene Eicheln (from the Terfens coat of arms) across all 6 districts.
 */
export const GTA_ACORNS = [
  { id: "acorn-01", label: "Dorfplatz Brunnen", lat: 47.3224, lng: 11.6426 },
  { id: "acorn-02", label: "Pfarrkirche Westmauer", lat: 47.3230, lng: 11.6418 },
  { id: "acorn-03", label: "Feuerwehr-Übungshof", lat: 47.3228, lng: 11.6454 },
  { id: "acorn-04", label: "Forchat Waldrand", lat: 47.3235, lng: 11.6512 },
  { id: "acorn-05", label: "Weißlahn Steg", lat: 47.3216, lng: 11.6578 },
  { id: "acorn-06", label: "Dinoland Parkplatz", lat: 47.3238, lng: 11.6615 },
  { id: "acorn-07", label: "Maria Larch Gnadenbrunnen", lat: 47.3274, lng: 11.6302 },
  { id: "acorn-08", label: "Eggen Höhenweg", lat: 47.3258, lng: 11.6225 },
  { id: "acorn-09", label: "Schlögelsbach Kurve", lat: 47.3225, lng: 11.6175 },
  { id: "acorn-10", label: "Umlberg Kapelle", lat: 47.3345, lng: 11.6392 },
  { id: "acorn-11", label: "Umlberg Nordhang", lat: 47.3372, lng: 11.6418 },
  { id: "acorn-12", label: "Vomperbach Brücke", lat: 47.3269, lng: 11.6682 },
  { id: "acorn-13", label: "Bahnhof Pill-Vomperbach", lat: 47.3241, lng: 11.6758 },
  { id: "acorn-14", label: "Neu-Terfens Siedlung", lat: 47.3170, lng: 11.6318 },
  { id: "acorn-15", label: "BESI Gewerbegebiet Süd", lat: 47.3179, lng: 11.6442 }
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

  const speedAbs = Math.abs(forward);
  const steerFactor = Math.min(1, speedAbs / 4.2);
  const dirSign = forward >= -0.2 ? 1 : -1;
  const driftTurnBoost = drift ? 1.45 : 1;
  veh.angle += steer * def.turnRate * steerFactor * dirSign * driftTurnBoost * dt;

  // Lateral grip: lower when drifting so the tail swings out smoothly
  const grip = drift ? Math.max(0.25, def.driftGrip * 0.36) : def.driftGrip;
  lateral *= Math.pow(1 - grip, dt * 7.5);
  if (drift && Math.abs(steer) > 0.15 && speedAbs > 6) {
    lateral -= steer * speedAbs * 0.55 * dt;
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
  { id: "trap-dorf", name: "Blitzer Dorfstraße", lat: 47.3223, lng: 11.6462, limitKmh: 85 },
  { id: "trap-weisslahn", name: "Blitzer Weißlahn-Gerade", lat: 47.3219, lng: 11.6535, limitKmh: 85 },
  { id: "trap-vomperbach", name: "Blitzer Alte Landstraße", lat: 47.3268, lng: 11.6675, limitKmh: 85 }
];

export const GTA_RAMPS = [
  { id: "ramp-weisslahn", name: "Weißlahn Sprung", lat: 47.3224, lng: 11.6552, angle: 0, lengthM: 12, widthM: 6 },
  { id: "ramp-umlberg", name: "Umlberg Kicker", lat: 47.3338, lng: 11.6398, angle: -Math.PI / 2, lengthM: 12, widthM: 6 },
  { id: "ramp-vomperbach", name: "Vomperbach Brücke", lat: 47.3252, lng: 11.6728, angle: 0.4, lengthM: 12, widthM: 6 },
  { id: "ramp-besi", name: "BESI Rampe", lat: 47.3195, lng: 11.6445, angle: -0.3, lengthM: 12, widthM: 6 },
  { id: "ramp-larch", name: "Maria-Larch Schanze", lat: 47.3264, lng: 11.6335, angle: 2.6, lengthM: 12, widthM: 6 }
];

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
