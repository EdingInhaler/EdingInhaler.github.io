export const VIENNA_TZ = "Europe/Vienna";
export const VALID_CATEGORIES = ["feiern", "brauchtum", "saison", "feiertag"];

export const CATEGORY_LABELS = {
  feiern: "Feste & Jahreswechsel",
  brauchtum: "Brauchtum",
  saison: "Saison & Natur",
  feiertag: "Feiertage"
};

const WEEKDAY_FMT = new Intl.DateTimeFormat("de-AT", {
  timeZone: VIENNA_TZ,
  weekday: "long"
});

const DATE_FMT = new Intl.DateTimeFormat("de-AT", {
  timeZone: VIENNA_TZ,
  day: "2-digit",
  month: "2-digit",
  year: "numeric"
});

const PARTS_FMT = new Intl.DateTimeFormat("en-US", {
  timeZone: VIENNA_TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23"
});

/**
 * Extract calendar & clock parts of a Date in Europe/Vienna timezone.
 * @param {Date | number | string} [date]
 * @returns {{ year: number, month: number, day: number, hour: number, minute: number, second: number }}
 */
export function getViennaParts(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  const raw = PARTS_FMT.formatToParts(d);
  const map = {};
  for (const part of raw) {
    if (part.type !== "literal") map[part.type] = Number(part.value);
  }
  return {
    year: map.year,
    month: map.month,
    day: map.day,
    hour: map.hour === 24 ? 0 : map.hour,
    minute: map.minute,
    second: map.second
  };
}

/**
 * Convert a wall-clock date/time in Europe/Vienna (CET/CEST) to a UTC epoch timestamp in ms.
 * Uses a 2-pass offset correction so DST transitions resolve accurately regardless of host TZ.
 * @param {number} year
 * @param {number} month 1..12
 * @param {number} day 1..31
 * @param {number} [hour]
 * @param {number} [minute]
 * @param {number} [second]
 * @returns {number}
 */
export function viennaDateToUtcMs(year, month, day, hour = 0, minute = 0, second = 0) {
  const targetAsUtc = Date.UTC(year, month - 1, day, hour, minute, second);
  let guess = targetAsUtc;
  for (let i = 0; i < 2; i += 1) {
    const p = getViennaParts(new Date(guess));
    const representedAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    guess += targetAsUtc - representedAsUtc;
  }
  return guess;
}

/**
 * Meeus/Jones/Butcher Gregorian Easter Sunday calculation.
 * @param {number} year
 * @returns {{ year: number, month: number, day: number }}
 */
export function getEasterSunday(year) {
  const y = Math.floor(Number(year));
  const a = y % 19;
  const b = Math.floor(y / 100);
  const c = y % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return { year: y, month, day };
}

/**
 * Add calendar days safely via UTC midnight arithmetic.
 * @param {number} year
 * @param {number} month 1..12
 * @param {number} day 1..31
 * @param {number} offsetDays
 * @returns {{ year: number, month: number, day: number }}
 */
export function addDaysToYmd(year, month, day, offsetDays) {
  const dt = new Date(Date.UTC(year, month - 1, day + offsetDays));
  return {
    year: dt.getUTCFullYear(),
    month: dt.getUTCMonth() + 1,
    day: dt.getUTCDate()
  };
}

function compareYmd(a, b) {
  if (a.year !== b.year) return a.year - b.year;
  if (a.month !== b.month) return a.month - b.month;
  return a.day - b.day;
}

function dayDiffYmd(fromYmd, toYmd) {
  const fromMs = Date.UTC(fromYmd.year, fromYmd.month - 1, fromYmd.day);
  const toMs = Date.UTC(toYmd.year, toYmd.month - 1, toYmd.day);
  return Math.round((toMs - fromMs) / 86400000);
}

/**
 * Resolve the next upcoming (or currently active today) occurrence of an event definition.
 * @param {object} eventDef
 * @param {Date | number} [nowDate]
 * @returns {object | null}
 */
export function resolveEventOccurrence(eventDef, nowDate = new Date()) {
  const now = nowDate instanceof Date ? nowDate : new Date(nowDate);
  const nowMs = now.getTime();
  const nowV = getViennaParts(now);
  const todayYmd = { year: nowV.year, month: nowV.month, day: nowV.day };
  const rule = eventDef && eventDef.rule;
  if (!rule || typeof rule !== "object") return null;

  let targetYmd = null;
  let targetHour = Number.isInteger(rule.hour) ? rule.hour : 0;
  let targetMinute = Number.isInteger(rule.minute) ? rule.minute : 0;
  let isLiveCelebration = false;

  if (rule.type === "newyear") {
    targetHour = 0;
    targetMinute = 0;
    if (nowV.month === 1 && nowV.day === 1) {
      targetYmd = { year: nowV.year, month: 1, day: 1 };
      isLiveCelebration = true;
    } else {
      targetYmd = { year: nowV.year + 1, month: 1, day: 1 };
    }
  } else if (rule.type === "fixed") {
    let candidate = { year: nowV.year, month: rule.month, day: rule.day };
    if (compareYmd(candidate, todayYmd) < 0) {
      candidate = { year: nowV.year + 1, month: rule.month, day: rule.day };
    }
    targetYmd = candidate;
  } else if (rule.type === "easterOffset") {
    const easterThis = getEasterSunday(nowV.year);
    let candidate = addDaysToYmd(easterThis.year, easterThis.month, easterThis.day, rule.offsetDays);
    if (compareYmd(candidate, todayYmd) < 0) {
      const easterNext = getEasterSunday(nowV.year + 1);
      candidate = addDaysToYmd(easterNext.year, easterNext.month, easterNext.day, rule.offsetDays);
    }
    targetYmd = candidate;
  } else if (rule.type === "once") {
    const candidate = { year: rule.year, month: rule.month, day: rule.day };
    if (compareYmd(candidate, todayYmd) < 0) return null;
    targetYmd = candidate;
  } else {
    return null;
  }

  const targetMs = viennaDateToUtcMs(
    targetYmd.year,
    targetYmd.month,
    targetYmd.day,
    targetHour,
    targetMinute,
    0
  );
  const daysUntil = Math.max(0, dayDiffYmd(todayYmd, targetYmd));
  const isToday = daysUntil === 0;
  const formatRef = new Date(viennaDateToUtcMs(targetYmd.year, targetYmd.month, targetYmd.day, 12, 0, 0));

  return {
    ...eventDef,
    targetYear: targetYmd.year,
    targetMonth: targetYmd.month,
    targetDay: targetYmd.day,
    targetHour,
    targetMinute,
    targetMs,
    displayDate: DATE_FMT.format(formatRef),
    weekday: WEEKDAY_FMT.format(formatRef),
    isToday,
    isLiveCelebration,
    daysUntil,
    remainingMs: Math.max(0, targetMs - nowMs)
  };
}

/**
 * Resolve and sort all active/upcoming events chronologically.
 * @param {object[]} catalog
 * @param {Date | number} [nowDate]
 * @returns {object[]}
 */
export function getUpcomingEvents(catalog, nowDate = new Date()) {
  if (!Array.isArray(catalog)) return [];
  const resolved = [];
  for (const item of catalog) {
    const occ = resolveEventOccurrence(item, nowDate);
    if (occ) resolved.push(occ);
  }
  resolved.sort((a, b) => {
    if (a.isLiveCelebration !== b.isLiveCelebration) {
      return a.isLiveCelebration ? -1 : 1;
    }
    if (a.targetMs !== b.targetMs) return a.targetMs - b.targetMs;
    const pa = Number(a.priority || 0);
    const pb = Number(b.priority || 0);
    if (pa !== pb) return pb - pa;
    return String(a.id).localeCompare(String(b.id));
  });
  return resolved;
}

/**
 * Break remaining milliseconds into days, hours, minutes, seconds.
 * @param {number} targetMs
 * @param {number} [nowMs]
 * @returns {{ totalMs: number, days: number, hours: number, minutes: number, seconds: number, finished: boolean }}
 */
export function getCountdownParts(targetMs, nowMs = Date.now()) {
  const diff = Math.max(0, Math.floor(targetMs - nowMs));
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return {
    totalMs: diff,
    days,
    hours,
    minutes,
    seconds,
    finished: diff === 0
  };
}

/**
 * Calculate elapsed progress of the current Europe/Vienna calendar year.
 * @param {Date | number} [nowDate]
 * @returns {{ year: number, percent: number, permille: number }}
 */
export function getYearProgress(nowDate = new Date()) {
  const now = nowDate instanceof Date ? nowDate : new Date(nowDate);
  const nowV = getViennaParts(now);
  const startMs = viennaDateToUtcMs(nowV.year, 1, 1, 0, 0, 0);
  const endMs = viennaDateToUtcMs(nowV.year + 1, 1, 1, 0, 0, 0);
  const ratio = Math.min(1, Math.max(0, (now.getTime() - startMs) / (endMs - startMs)));
  return {
    year: nowV.year,
    percent: Math.round(ratio * 1000) / 10,
    permille: Math.round(ratio * 1000)
  };
}

/**
 * German relative day label for an event card.
 * @param {number} daysUntil
 * @param {boolean} [isToday]
 * @param {boolean} [isLiveCelebration]
 * @returns {string}
 */
export function formatRelativeDays(daysUntil, isToday = false, isLiveCelebration = false) {
  if (isLiveCelebration) return "Jetzt live!";
  if (isToday || daysUntil <= 0) return "Heute";
  if (daysUntil === 1) return "Morgen";
  return `In ${daysUntil} Tagen`;
}

/**
 * Human-readable countdown pill matching live countdown tiles exactly.
 * @param {{ days: number, hours: number, minutes: number, seconds: number, finished: boolean }} parts
 * @param {boolean} [isLiveCelebration]
 * @returns {string}
 */
export function formatCountdownSummary(parts, isLiveCelebration = false) {
  if (isLiveCelebration) return "Jetzt live!";
  if (!parts || parts.finished) return "Heute";
  if (parts.days >= 1) {
    return `Noch ${parts.days} ${parts.days === 1 ? "Tag" : "Tage"} · ${parts.hours} Std.`;
  }
  if (parts.hours >= 1) {
    return `Noch ${parts.hours} Std. · ${parts.minutes} Min.`;
  }
  return `Noch ${parts.minutes} Min. · ${parts.seconds} Sek.`;
}

function escapeIcsText(val) {
  return String(val ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

function formatUtcIcsStamp(ms) {
  const d = new Date(ms);
  return (
    String(d.getUTCFullYear()) +
    pad2(d.getUTCMonth() + 1) +
    pad2(d.getUTCDate()) +
    "T" +
    pad2(d.getUTCHours()) +
    pad2(d.getUTCMinutes()) +
    pad2(d.getUTCSeconds()) +
    "Z"
  );
}

function buildVeventLines(resolvedEvent, stamp) {
  const ymd = `${resolvedEvent.targetYear}${pad2(resolvedEvent.targetMonth)}${pad2(resolvedEvent.targetDay)}`;
  const nextDay = addDaysToYmd(resolvedEvent.targetYear, resolvedEvent.targetMonth, resolvedEvent.targetDay, 1);
  const nextYmd = `${nextDay.year}${pad2(nextDay.month)}${pad2(nextDay.day)}`;
  const uid = `${resolvedEvent.id}-${ymd}@terfens.me`;
  const isNewYear = resolvedEvent.rule && resolvedEvent.rule.type === "newyear";
  const hasTimedRule = Boolean(
    resolvedEvent.rule &&
    resolvedEvent.rule.type === "once" &&
    (resolvedEvent.targetHour > 0 || resolvedEvent.targetMinute > 0)
  );

  const lines = [
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${stamp}`
  ];

  if (isNewYear || hasTimedRule) {
    lines.push(`DTSTART:${formatUtcIcsStamp(resolvedEvent.targetMs)}`);
    lines.push(`DTEND:${formatUtcIcsStamp(resolvedEvent.targetMs + 3600000)}`);
  } else {
    lines.push(`DTSTART;VALUE=DATE:${ymd}`);
    lines.push(`DTEND;VALUE=DATE:${nextYmd}`);
  }

  const loc = resolvedEvent.location || "Terfens";
  const desc = resolvedEvent.description || "Persönlicher Countdown auf terfens.me";
  lines.push(`SUMMARY:${escapeIcsText(resolvedEvent.title)}`);
  lines.push(`LOCATION:${escapeIcsText(`${loc}, 6123 Terfens, Tirol`)}`);
  lines.push(`DESCRIPTION:${escapeIcsText(`${desc}\n\nQuelle: https://terfens.me/events.html`)}`);
  lines.push("URL:https://terfens.me/events.html");
  lines.push("END:VEVENT");
  return lines;
}

/**
 * Generate an RFC 5545 .ics calendar file string for a single resolved event occurrence.
 * @param {object} resolvedEvent
 * @param {Date | number} [nowDate]
 * @returns {string}
 */
export function buildIcsFile(resolvedEvent, nowDate = new Date()) {
  const now = nowDate instanceof Date ? nowDate : new Date(nowDate);
  const stamp = formatUtcIcsStamp(now.getTime());
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//terfens.me//Events & Countdown//DE",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    ...buildVeventLines(resolvedEvent, stamp),
    "END:VCALENDAR"
  ];
  return lines.join("\r\n") + "\r\n";
}

/**
 * Generate a combined RFC 5545 .ics annual calendar file containing all resolved events.
 * @param {object[]} resolvedEvents
 * @param {Date | number} [nowDate]
 * @returns {string}
 */
export function buildAnnualIcsFile(resolvedEvents, nowDate = new Date()) {
  const now = nowDate instanceof Date ? nowDate : new Date(nowDate);
  const stamp = formatUtcIcsStamp(now.getTime());
  const list = Array.isArray(resolvedEvents) ? resolvedEvents : [];
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//terfens.me//Events & Jahreskalender//DE",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:Terfens Events & Feiertage"
  ];
  for (const ev of list) {
    lines.push(...buildVeventLines(ev, stamp));
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}

/**
 * Validate an events.json catalog array.
 * @param {unknown} catalog
 * @returns {{ ok: boolean, errors: string[] }}
 */
export function validateEventsCatalog(catalog) {
  const errors = [];
  if (!Array.isArray(catalog) || catalog.length === 0) {
    return { ok: false, errors: ["Katalog muss ein nicht-leeres Array sein."] };
  }

  const seenIds = new Set();
  for (let i = 0; i < catalog.length; i += 1) {
    const item = catalog[i];
    const prefix = `Eintrag #${i + 1}`;
    if (!item || typeof item !== "object") {
      errors.push(`${prefix}: muss ein Objekt sein.`);
      continue;
    }

    if (typeof item.id !== "string" || !/^[a-z0-9-]+$/.test(item.id)) {
      errors.push(`${prefix}: ungültige ID "${item.id}".`);
    } else if (seenIds.has(item.id)) {
      errors.push(`${prefix}: doppelte ID "${item.id}".`);
    } else {
      seenIds.add(item.id);
    }

    for (const field of ["title", "location", "description"]) {
      if (typeof item[field] !== "string" || !item[field].trim()) {
        errors.push(`${prefix} (${item.id || "?"}): Feld "${field}" fehlt oder ist leer.`);
      }
    }

    if (!VALID_CATEGORIES.includes(item.category)) {
      errors.push(`${prefix} (${item.id || "?"}): ungültige Kategorie "${item.category}".`);
    }

    const r = item.rule;
    if (!r || typeof r !== "object") {
      errors.push(`${prefix} (${item.id || "?"}): rule fehlt.`);
    } else if (r.type === "newyear") {
      // valid
    } else if (r.type === "fixed") {
      if (!Number.isInteger(r.month) || r.month < 1 || r.month > 12 || !Number.isInteger(r.day) || r.day < 1 || r.day > 31) {
        errors.push(`${prefix} (${item.id || "?"}): ungültiges fixes Datum.`);
      }
    } else if (r.type === "easterOffset") {
      if (!Number.isInteger(r.offsetDays)) {
        errors.push(`${prefix} (${item.id || "?"}): offsetDays muss eine Ganzzahl sein.`);
      }
    } else if (r.type === "once") {
      if (!Number.isInteger(r.year) || !Number.isInteger(r.month) || r.month < 1 || r.month > 12 || !Number.isInteger(r.day) || r.day < 1 || r.day > 31) {
        errors.push(`${prefix} (${item.id || "?"}): ungültiges einmaliges Datum.`);
      }
    } else {
      errors.push(`${prefix} (${item.id || "?"}): unbekannter rule.type "${r.type}".`);
    }
  }

  return { ok: errors.length === 0, errors };
}
