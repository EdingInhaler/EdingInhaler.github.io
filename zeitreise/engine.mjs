export const MIN_YEAR = 1900;
export const MAX_YEAR = 2026;
export const MAX_ROUND_SCORE = 5000;
export const MAX_LOCATION_BONUS = 1000;
export const HINT_PENALTY = 500;
export const ROUNDS_PER_GAME = 5;
export const ENDLESS_MAX_LIVES = 3;
export const ENDLESS_MAX_DIFF = 20;
export const DAILY_EPOCH_KEY = "2026-12-25";

/**
 * Clamp a year value to the playable range.
 * @param {number} year
 * @returns {number}
 */
export function clampYear(year) {
  const n = Math.round(Number(year));
  if (!Number.isFinite(n)) return Math.round((MIN_YEAR + MAX_YEAR) / 2);
  return Math.min(MAX_YEAR, Math.max(MIN_YEAR, n));
}

/**
 * Returns the absolute deviation in years between the guessed year and the target photo.
 * If the photo specifies a yearRange [min, max], any guess inside it has diff = 0.
 * @param {number} guessYear
 * @param {{ year: number, yearRange?: [number, number] | null }} photo
 * @returns {number}
 */
export function getYearDiff(guessYear, photo) {
  const guess = Math.round(Number(guessYear));
  if (Array.isArray(photo.yearRange) && photo.yearRange.length === 2) {
    const min = Math.min(photo.yearRange[0], photo.yearRange[1]);
    const max = Math.max(photo.yearRange[0], photo.yearRange[1]);
    if (guess >= min && guess <= max) return 0;
    return guess < min ? min - guess : guess - max;
  }
  return Math.abs(guess - Math.round(Number(photo.year)));
}

/**
 * Calculates the round score (0..5000) based on year accuracy and optional hint penalty.
 * @param {number} guessYear
 * @param {{ year: number, yearRange?: [number, number] | null }} photo
 * @param {{ usedHint?: boolean }} [options]
 * @returns {number}
 */
export function calculateYearScore(guessYear, photo, options = {}) {
  const diff = getYearDiff(guessYear, photo);
  let base;
  if (diff === 0) {
    base = MAX_ROUND_SCORE;
  } else if (diff === 1) {
    base = 4850;
  } else {
    base = Math.round(MAX_ROUND_SCORE * Math.exp(-diff / 18));
  }
  const penalty = options.usedHint ? HINT_PENALTY : 0;
  return Math.max(0, Math.min(MAX_ROUND_SCORE, base - penalty));
}

/**
 * Haversine distance in kilometers between two WGS84 coordinate pairs.
 * @param {number} lat1
 * @param {number} lon1
 * @param {number} lat2
 * @param {number} lon2
 * @returns {number}
 */
export function distanceKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Optional Pro-Mode location bonus (0..1000 points).
 * @param {[number, number] | null | undefined} guessCoords
 * @param {[number, number] | null | undefined} photoCoords
 * @returns {{ bonus: number, distanceKm: number | null }}
 */
export function calculateLocationBonus(guessCoords, photoCoords) {
  if (
    !Array.isArray(guessCoords) || guessCoords.length !== 2 ||
    !Array.isArray(photoCoords) || photoCoords.length !== 2
  ) {
    return { bonus: 0, distanceKm: null };
  }
  const dist = distanceKm(guessCoords[0], guessCoords[1], photoCoords[0], photoCoords[1]);
  if (!Number.isFinite(dist) || dist > 8) {
    return { bonus: 0, distanceKm: Number.isFinite(dist) ? dist : null };
  }
  if (dist <= 0.15) {
    return { bonus: MAX_LOCATION_BONUS, distanceKm: dist };
  }
  return {
    bonus: Math.round(MAX_LOCATION_BONUS * Math.exp(-dist / 1.5)),
    distanceKm: dist
  };
}

/**
 * Returns the current date string YYYY-MM-DD in Europe/Vienna timezone.
 * @param {Date} [date]
 * @returns {string}
 */
export function getViennaDateKey(date = new Date()) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Vienna",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  });
  return formatter.format(date);
}

/**
 * Returns a 1-based daily challenge index relative to epochKey.
 * @param {string} dateKey YYYY-MM-DD
 * @param {string} [epochKey] YYYY-MM-DD
 * @returns {number}
 */
export function getDailyNumber(dateKey, epochKey = DAILY_EPOCH_KEY) {
  const parseUtc = (k) => {
    const [y, m, d] = String(k).split("-").map(Number);
    return Date.UTC(y, (m || 1) - 1, d || 1);
  };
  const diffDays = Math.floor((parseUtc(dateKey) - parseUtc(epochKey)) / 86400000);
  return Math.max(1, diffDays + 1);
}

/**
 * FNV-1a 32-bit hash for deterministic PRNG seeding.
 * @param {string} str
 * @returns {number}
 */
function hashSeed(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Mulberry32 deterministic PRNG.
 * @param {number} seed
 * @returns {() => number}
 */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Returns a deterministically shuffled copy of items based on seedStr.
 * @template T
 * @param {T[]} items
 * @param {string} seedStr
 * @returns {T[]}
 */
export function seededShuffle(items, seedStr) {
  const rng = mulberry32(hashSeed(String(seedStr)));
  const arr = items.slice();
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/**
 * Selects up to `count` items from an already-ordered list while prioritizing
 * distinct `location` areas and distinct `year` values for more varied rounds.
 * Preserves determinism when `ordered` is deterministically shuffled.
 * @template {{ location?: string, year?: number }} T
 * @param {T[]} ordered
 * @param {number} count
 * @returns {T[]}
 */
export function selectDiversePhotos(ordered, count) {
  const target = Math.min(count, ordered.length);
  if (target <= 0) return [];

  const picked = [];
  const usedIdx = new Set();
  const seenLoc = new Set();
  const seenYear = new Set();

  // Pass 1: prefer both unseen location and unseen year
  for (let i = 0; i < ordered.length && picked.length < target; i += 1) {
    const item = ordered[i];
    const loc = item?.location || "";
    const yr = item?.year ?? null;
    if (!seenLoc.has(loc) && !seenYear.has(yr)) {
      picked.push(item);
      usedIdx.add(i);
      seenLoc.add(loc);
      seenYear.add(yr);
    }
  }

  // Pass 2: prefer unseen location
  for (let i = 0; i < ordered.length && picked.length < target; i += 1) {
    if (usedIdx.has(i)) continue;
    const item = ordered[i];
    const loc = item?.location || "";
    if (!seenLoc.has(loc)) {
      picked.push(item);
      usedIdx.add(i);
      seenLoc.add(loc);
      if (item?.year !== undefined && item?.year !== null) seenYear.add(item.year);
    }
  }

  // Pass 3: prefer unseen year
  for (let i = 0; i < ordered.length && picked.length < target; i += 1) {
    if (usedIdx.has(i)) continue;
    const item = ordered[i];
    const yr = item?.year ?? null;
    if (!seenYear.has(yr)) {
      picked.push(item);
      usedIdx.add(i);
      seenYear.add(yr);
    }
  }

  // Pass 4: fill remaining slots in order
  for (let i = 0; i < ordered.length && picked.length < target; i += 1) {
    if (usedIdx.has(i)) continue;
    picked.push(ordered[i]);
    usedIdx.add(i);
  }

  return picked;
}

/**
 * Filters a catalog to photos matching a specific location label.
 * Returns the full catalog when location is empty or "all".
 * @template {{ location?: string }} T
 * @param {T[]} catalog
 * @param {string} location
 * @returns {T[]}
 */
export function filterPhotosByLocation(catalog, location) {
  if (!location || location === "all") return catalog.slice();
  return catalog.filter((item) => item && item.location === location);
}

/**
 * Selects the deterministic daily set of photos for a given YYYY-MM-DD key.
 * @template T
 * @param {T[]} catalog
 * @param {string} dateKey
 * @param {number} [count]
 * @returns {T[]}
 */
export function getDailyPhotos(catalog, dateKey, count = ROUNDS_PER_GAME) {
  const sorted = catalog.slice().sort((a, b) => String(a.id).localeCompare(String(b.id)));
  const shuffled = seededShuffle(sorted, `terfens-zeitreise:${dateKey}`);
  return selectDiversePhotos(shuffled, count);
}

export const DUEL_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/**
 * Normalizes a 6-character duel code (strips separators/whitespace, uppercases).
 * Returns null if invalid.
 * @param {string} raw
 * @returns {string | null}
 */
export function normalizeDuelCode(raw) {
  const cleaned = String(raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (cleaned.length !== 6) return null;
  for (let i = 0; i < cleaned.length; i += 1) {
    if (!DUEL_ALPHABET.includes(cleaned[i])) return null;
  }
  return cleaned;
}

/**
 * Generates a random 6-character duel code from an unambiguous alphabet.
 * @param {() => number} [rng]
 * @returns {string}
 */
export function generateDuelCode(rng = Math.random) {
  let code = "";
  for (let i = 0; i < 6; i += 1) {
    const idx = Math.floor(rng() * DUEL_ALPHABET.length);
    code += DUEL_ALPHABET[idx % DUEL_ALPHABET.length];
  }
  return code;
}

/**
 * Selects a deterministic set of photos for a friend duel code.
 * @template T
 * @param {T[]} catalog
 * @param {string} duelCode
 * @param {number} [count]
 * @returns {T[]}
 */
export function getDuelPhotos(catalog, duelCode, count = ROUNDS_PER_GAME) {
  const code = normalizeDuelCode(duelCode);
  if (!code) {
    throw new Error("Ungültiger Duell-Code");
  }
  const sorted = catalog.slice().sort((a, b) => String(a.id).localeCompare(String(b.id)));
  const shuffled = seededShuffle(sorted, `terfens-zeitreise-duel:${code}`);
  return selectDiversePhotos(shuffled, count);
}

/**
 * Selects a shuffled list of photos for Classic or Endless mode.
 * @template T
 * @param {T[]} catalog
 * @param {number} [count]
 * @param {() => number} [rng]
 * @returns {T[]}
 */
export function pickRandomPhotos(catalog, count = ROUNDS_PER_GAME, rng = Math.random) {
  const arr = catalog.slice();
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  if (count >= arr.length) return arr;
  return selectDiversePhotos(arr, count);
}

/**
 * Returns a color-coded emoji square representing accuracy for one round.
 * @param {number} diff
 * @returns {string}
 */
export function scoreEmoji(diff) {
  if (diff === 0) return "🟩";
  if (diff <= 5) return "🟨";
  if (diff <= 15) return "🟧";
  return "🟥";
}

/**
 * Formats an integer with German thousands separator (e.g. 21.850).
 * @param {number} n
 * @returns {string}
 */
export function formatPoints(n) {
  return Math.round(Number(n) || 0).toLocaleString("de-AT");
}

/**
 * Formats a photo's target year or range for display.
 * @param {{ year: number, yearRange?: [number, number] | null }} photo
 * @returns {string}
 */
export function formatTargetYear(photo) {
  if (Array.isArray(photo.yearRange) && photo.yearRange.length === 2) {
    const [min, max] = photo.yearRange;
    if (min !== max) return `${min}–${max}`;
  }
  return String(photo.year);
}

/**
 * Builds a compact shareable text summary for WhatsApp / Terfens Chat.
 * @param {{ mode: string, dailyNumber?: number, dateKey?: string, duelCode?: string | null, rounds: Array<{ diff: number }>, totalScore: number, maxScore: number }} params
 * @returns {string}
 */
export function buildShareText({ mode, dailyNumber, dateKey, duelCode, rounds, totalScore, maxScore }) {
  const emojis = rounds.map((r) => scoreEmoji(r.diff)).join("");
  const scoreStr = `${formatPoints(totalScore)} / ${formatPoints(maxScore)}`;
  let header;
  if (mode === "daily") {
    const label = dailyNumber ? `#${dailyNumber}` : (dateKey || "");
    header = `🕰️ Terfens Zeitreise ${label} · ${scoreStr}`;
  } else if (mode === "duel" && duelCode) {
    const code = normalizeDuelCode(duelCode) || duelCode;
    return `🕰️ Terfens Zeitreise Duell (${code}) · ${scoreStr}\n${emojis}\nFordere mich heraus: https://terfens.me/zeitreise.html?duel=${code}`;
  } else if (mode === "endless") {
    header = `🕰️ Terfens Zeitreise (Endlos) · ${rounds.length} Runden · ${scoreStr}`;
  } else {
    header = `🕰️ Terfens Zeitreise (Klassik) · ${scoreStr}`;
  }
  return `${header}\n${emojis}\nhttps://terfens.me/zeitreise.html`;
}

/**
 * Validates the photo catalog schema and optionally checks image existence.
 * @param {unknown} catalog
 * @param {((imagePath: string) => boolean) | null} [existsFn]
 * @returns {{ ok: boolean, errors: string[] }}
 */
export function validatePhotosCatalog(catalog, existsFn = null) {
  const errors = [];
  if (!Array.isArray(catalog)) {
    return { ok: false, errors: ["Katalog muss ein JSON-Array sein."] };
  }
  if (catalog.length < ROUNDS_PER_GAME) {
    errors.push(`Katalog benötigt mindestens ${ROUNDS_PER_GAME} Fotos (aktuell: ${catalog.length}).`);
  }

  const seenIds = new Set();
  for (let i = 0; i < catalog.length; i += 1) {
    const item = catalog[i];
    const prefix = `Eintrag #${i + 1}`;
    if (!item || typeof item !== "object") {
      errors.push(`${prefix}: muss ein Objekt sein.`);
      continue;
    }

    if (typeof item.id !== "string" || !/^[a-z0-9][a-z0-9-]*$/.test(item.id)) {
      errors.push(`${prefix}: ungültige id "${item.id}" (nur Kleinbuchstaben, Zahlen, Bindestriche).`);
    } else if (seenIds.has(item.id)) {
      errors.push(`${prefix}: doppelte id "${item.id}".`);
    } else {
      seenIds.add(item.id);
    }

    for (const field of ["title", "location", "story", "credit", "image"]) {
      if (typeof item[field] !== "string" || item[field].trim().length === 0) {
        errors.push(`${prefix} (${item.id || "?"}): Pflichtfeld "${field}" fehlt oder ist leer.`);
      }
    }

    if (typeof item.year !== "number" || !Number.isInteger(item.year) || item.year < 1850 || item.year > 2030) {
      errors.push(`${prefix} (${item.id || "?"}): ungültiges Jahr "${item.year}" (1850–2030).`);
    }

    if (item.yearRange !== null && item.yearRange !== undefined) {
      if (
        !Array.isArray(item.yearRange) ||
        item.yearRange.length !== 2 ||
        !Number.isInteger(item.yearRange[0]) ||
        !Number.isInteger(item.yearRange[1]) ||
        item.yearRange[0] > item.yearRange[1] ||
        item.yearRange[0] < 1850 ||
        item.yearRange[1] > 2030
      ) {
        errors.push(`${prefix} (${item.id || "?"}): ungültiges yearRange (erwartet [min, max]).`);
      }
    }

    if (item.coords !== null && item.coords !== undefined) {
      if (
        !Array.isArray(item.coords) ||
        item.coords.length !== 2 ||
        typeof item.coords[0] !== "number" ||
        typeof item.coords[1] !== "number" ||
        item.coords[0] < 46 || item.coords[0] > 49 ||
        item.coords[1] < 9 || item.coords[1] > 14
      ) {
        errors.push(`${prefix} (${item.id || "?"}): ungültige Koordinaten [lat, lon] für Tirol.`);
      }
    }

    if (item.todayImage !== null && item.todayImage !== undefined && typeof item.todayImage !== "string") {
      errors.push(`${prefix} (${item.id || "?"}): todayImage muss String oder null sein.`);
    }

    if (typeof existsFn === "function") {
      if (typeof item.image === "string" && item.image.trim() && !existsFn(item.image)) {
        errors.push(`${prefix} (${item.id || "?"}): Bilddatei nicht gefunden "${item.image}".`);
      }
      if (typeof item.todayImage === "string" && item.todayImage.trim() && !existsFn(item.todayImage)) {
        errors.push(`${prefix} (${item.id || "?"}): todayImage nicht gefunden "${item.todayImage}".`);
      }
    }
  }

  return { ok: errors.length === 0, errors };
}
