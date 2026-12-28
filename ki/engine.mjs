import {
  VIENNA_TZ,
  formatCountdownSummary,
  formatRelativeDays,
  getCountdownParts,
  getUpcomingEvents,
  getViennaParts,
  getYearProgress
} from "../events/engine.mjs";

const STOP_WORDS = new Set([
  "der", "die", "das", "den", "dem", "des", "ein", "eine", "einer", "eines", "einem", "einen",
  "in", "im", "ins", "an", "am", "auf", "aus", "bei", "bis", "fuer", "fur", "mit", "nach",
  "von", "vom", "vor", "zu", "zum", "zur", "ueber", "uber", "rund", "um", "und", "oder",
  "ist", "sind", "war", "wird", "werden", "hat", "haben", "kann", "kannst", "man", "mir",
  "mich", "ich", "du", "wir", "ihr", "es", "sie", "er", "so", "wie", "was", "wo", "wann",
  "wer", "welche", "welcher", "welches", "gibt", "bitte", "mal", "noch", "schon", "auch",
  "sehr", "viel", "mehr", "ueberhaupt", "denn", "hier", "dort", "da", "ja", "nein", "alles",
  "alle", "erzaehl", "sag", "zeige", "zeig", "info", "infos"
]);

const UMBRELLA_TOKENS = new Set([
  "terfens", "terfner", "terfener", "tirol", "tiroler", "gemeinde", "ort"
]);

const SYNONYMS = {
  see: ["badesee", "weisslahn"],
  baden: ["badesee", "weisslahn", "badesaison"],
  schwimmen: ["badesee", "weisslahn", "badesaison"],
  zug: ["sbahn", "anreise", "haltestelle"],
  bahn: ["sbahn", "anreise", "haltestelle"],
  sbahn: ["sbahn", "anreise", "haltestelle", "terfens-weer", "pill-vomperbach"],
  bus: ["vvt", "anreise"],
  anfahrt: ["anreise", "a12", "sbahn"],
  auto: ["anreise", "a12"],
  kirche: ["pfarrkirche", "juliana", "maria", "larch"],
  kapelle: ["totenkapelle", "pfarrkirche", "larch"],
  wallfahrt: ["maria", "larch", "gnadenbrunnen"],
  berg: ["karwendel", "kellerjoch", "gilfert", "ganalm", "umlberg"],
  berge: ["karwendel", "kellerjoch", "gilfert", "tuxer"],
  wandern: ["ausfluege", "ganalm", "vomper", "loch", "umlberg"],
  tour: ["ausfluege", "ganalm", "vomper", "maria", "larch"],
  touren: ["ausfluege", "ganalm", "vomper", "maria", "larch"],
  alm: ["ganalm", "vomper", "loch"],
  rad: ["innradweg", "fahrrad"],
  bike: ["innradweg", "fahrrad"],
  feuer: ["bergfeuer", "herz-jesu", "sonnwendfeuer"],
  neujahr: ["silvester"],
  countdown: ["silvester", "events"],
  termin: ["events", "brauchtum"],
  termine: ["events", "brauchtum"],
  veranstaltung: ["events", "brauchtum"],
  veranstaltungen: ["events", "brauchtum"],
  fest: ["events", "brauchtum"],
  feste: ["events", "brauchtum"],
  spiel: ["spiele", "projekte", "quiz", "guessr", "zeitreise"],
  games: ["spiele", "projekte"],
  raten: ["guessr", "zeitreise", "quiz"],
  historisch: ["geschichte", "chronik", "zeitreise"],
  frueher: ["geschichte", "zeitreise"],
  kalt: ["wetter", "temperatur"],
  warm: ["wetter", "temperatur"],
  regen: ["wetter", "temperatur"],
  schnee: ["wetter", "temperatur"],
  sonne: ["wetter", "sonnenuntergang"],
  grad: ["wetter", "temperatur"],
  einwohner: ["basisdaten", "einwohnerzahl"],
  bevoelkerung: ["einwohner", "basisdaten"],
  hoch: ["seehoehe", "hoehe"],
  gross: ["flaeche", "basisdaten"],
  kopf: ["haus", "steht", "kopf"],
  buergermeister: ["buergermeister", "politik", "gemeinderat", "gartlacher"],
  politik: ["buergermeister", "gemeinderat", "politik"],
  person: ["persoenlichkeiten", "bekannte", "beruehmt"],
  personen: ["persoenlichkeiten", "bekannte", "beruehmt"],
  beruehmt: ["persoenlichkeiten", "bekannte"],
  beruehmteste: ["persoenlichkeiten", "bekannte"],
  prominent: ["persoenlichkeiten", "bekannte"],
  menschen: ["persoenlichkeiten", "einwohner"],
  heizwerk: ["biomasse", "nahwaerme", "wirtschaft"],
  fernwaerme: ["biomasse", "nahwaerme", "wirtschaft"],
  blumen: ["blumendorf", "basisdaten"]
};

const WEATHER_CODES = {
  0: "Klar",
  1: "Überwiegend klar",
  2: "Teilweise bewölkt",
  3: "Bedeckt",
  45: "Nebel",
  48: "Reifnebel",
  51: "Leichter Nieselregen",
  53: "Mäßiger Nieselregen",
  55: "Starker Nieselregen",
  61: "Leichter Regen",
  63: "Mäßiger Regen",
  65: "Starker Regen",
  71: "Leichter Schneefall",
  73: "Mäßiger Schneefall",
  75: "Starker Schneefall",
  77: "Schneegriesel",
  80: "Leichte Regenschauer",
  81: "Mäßige Regenschauer",
  82: "Starke Regenschauer",
  85: "Leichte Schneeschauer",
  86: "Starke Schneeschauer",
  95: "Gewitter",
  96: "Gewitter mit Hagel",
  99: "Starkes Gewitter mit Hagel"
};

const EVENT_KEYWORDS = [
  { id: "silvester", terms: ["silvester", "neujahr", "jahreswechsel", "prosit", "2027", "2028"] },
  { id: "heilige-drei-koenige", terms: ["drei koenige", "dreikoenig", "sternsingen", "epiphanie"] },
  { id: "faschingsdienstag", terms: ["fasching", "faschingsdienstag", "fasnacht", "karneval"] },
  { id: "ostersonntag", terms: ["ostern", "ostersonntag", "osterbraeuche", "ostereier"] },
  { id: "ostermontag", terms: ["ostermontag"] },
  { id: "grasauslaeuten", terms: ["grasauslaeuten", "grasauslauten", "kuhglocken", "georgi"] },
  { id: "maibaum-staatsfeiertag", terms: ["maibaum", "staatsfeiertag", "1. mai", "erster mai"] },
  { id: "weisslahn-saison", terms: ["badesaison", "saisonstart", "badesee oeffnet", "wann oeffnet der see", "wann oeffnet der badesee", "wann oeffnet weisslahn", "wann startet die badesaison"] },
  { id: "christi-himmelfahrt", terms: ["himmelfahrt", "christi himmelfahrt"] },
  { id: "pfingsten", terms: ["pfingsten", "pfingstsonntag", "pfingstmontag"] },
  { id: "fronleichnam", terms: ["fronleichnam", "prozession"] },
  { id: "herz-jesu-bergfeuer", terms: ["herz-jesu", "herz jesu", "bergfeuer"] },
  { id: "sonnwendfeuer", terms: ["sonnwend", "sonnwende", "sommersonnenwende", "sonnwendfeuer"] },
  { id: "mariae-himmelfahrt", terms: ["mariae himmelfahrt", "hoher frauentag", "15. august", "kraeuterweihe"] },
  { id: "ganalm-herbst", terms: ["almabtrieb", "almabtriebszeit"] },
  { id: "nationalfeiertag", terms: ["nationalfeiertag", "26. oktober"] },
  { id: "allerheiligen", terms: ["allerheiligen"] },
  { id: "nikolaus-krampus", terms: ["nikolaus", "krampus", "krampuslauf"] },
  { id: "heiligabend", terms: ["heiligabend", "christmette", "24. dezember"] },
  { id: "weihnachten", terms: ["weihnachten", "christtag", "stefanitag"] }
];

const GREETING_RE = /^(hallo|hi|hey|servus|moin|grias\s*di|gruess\s*gott|gruss\s*gott|guten\s+(morgen|tag|abend))[\s!.?,]*$/i;
const HELP_RE = /\b(hilfe|was\s+kannst\s+du|themen|woruber|worueber|uebersicht|ubersicht|funktionen)\b/i;
const TIME_RE = /\b(wie\s+spaet|wie\s+spat|uhrzeit|welcher\s+tag|welches\s+datum|datum\s+heute|wieviel\s+uhr)\b/i;
const WEATHER_RE = /\b(wetter|temperatur|grad|regen|regnet|schnee|schneit|sonnenuntergang|sonnenaufgang|vorhersage|wetterbericht|wind|kalt|warm|hitze|frost)\b/i;
const ACTIVITY_RE = /\b(unternehmen|machen|ausflug|ausfluege|tipps|aktivitaet|aktivitaeten|regenprogramm)\b/i;
const STATUS_RE = /\b(server\s*(status|online|offline|an|aus|laeuft|lauft)|status\s*(der\s+)?((?:server[\s-]*)?projekte|server)|(?:sind|laeuft|laufen)\s+(?:die\s+)?server[\s-]*projekte?|server[\s-]*projekte?\s+(?:gerade\s+)?(?:online|offline|an|aus|erreichbar)|ist\s+(der\s+)?(server|chat|schach|besi|odyssey)|laeuft\s+(chat|schach|besi|odyssey|server)|online\s+status)\b/i;
const TRANSIT_RE = /\b(abfahrt|abfahrten|abfahrtsmonitor|fahrplan|oebb|oebb\s*scotty|scotty|vvt|smartride|naechste[rn]?\s+(?:zug|s-?bahn|sbahn|bus)|wann\s+faehrt\s+(?:der|die)?\s*(?:naechste\s+)?(?:zug|s-?bahn|sbahn|bus))\b/i;
const WEB_FORCE_RE = /^(?:suche\s+(?:bitte\s+)?(?:im\s+internet|im\s+web|online|auf\s+wikipedia|bei\s+google)\s+(?:nach\s+)?|schau\s+(?:bitte\s+)?(?:im\s+internet|im\s+web|online)\s+(?:nach\s+)?|google\s+|wikipedia\s+)(.+)$/i;
const BRIEFING_RE = /\b(tagesueberblick|tagesuberblick|heute\s+in\s+terfens|was\s+steht\s+heute\s+an|was\s+ist\s+heute\s+los|briefing|guten\s+morgen\s+terfens|tages-?briefing)\b/i;
const DAILYPASS_RE = /\b(tages[\s-]?pass|meine\s+(?:dailies|daily|rekorde|abzeichen|badges)|wie\s+steht\s+mein\s+tages|abzeichen[\s-]?status|daily[\s-]?check)\b/i;

function extractForcedWebQuery(query) {
  const m = String(query || "").trim().match(WEB_FORCE_RE);
  return m && m[1] ? m[1].trim() : null;
}

/**
 * Format a response from /api/web-search (Wikipedia DE / DuckDuckGo) into a chatbot reply.
 * @param {string} originalQuery
 * @param {object | null} payload
 */
export function formatWebSearchAnswer(originalQuery, payload) {
  const q = String(originalQuery || "").trim();
  const ddgSearchUrl = `https://duckduckgo.com/?q=${encodeURIComponent(q)}`;
  const wikiSearchUrl = `https://de.wikipedia.org/w/index.php?search=${encodeURIComponent(q)}`;

  if (payload && payload.ok && payload.found && payload.extract) {
    const sectionTitle = typeof payload.sectionTitle === "string" && payload.sectionTitle.trim()
      ? payload.sectionTitle.trim()
      : "";
    const title = payload.title
      ? sectionTitle
        ? `${payload.title} – ${sectionTitle}\n\n`
        : `${payload.title}\n\n`
      : "";
    const links = [];
    if (payload.url) {
      links.push({
        label: payload.source === "DuckDuckGo" ? "Quelle öffnen" : "Artikel auf Wikipedia",
        url: payload.url,
        external: true
      });
    }
    links.push({ label: "Weiter auf DuckDuckGo", url: ddgSearchUrl, external: true });
    const followUps = Array.isArray(payload.related) && payload.related.length > 0
      ? payload.related.slice(0, 2).map((r) => `Suche im Internet nach ${r}`)
      : ["Welche Ortsteile gibt es?", "Wie lange noch bis Silvester?"];
    const sourceBase = `Internet-Suche · ${payload.source || "Web"}`;
    return {
      text: `${title}${payload.extract}`,
      links,
      followUps,
      intent: "web",
      needsLiveFetch: null,
      isFallback: false,
      sourceLabel: sectionTitle ? `${sourceBase} · ${sectionTitle}` : sourceBase
    };
  }

  return {
    text: `Im Internet habe ich für „${q}“ leider keinen direkten Kurz-Treffer gefunden. Über die Links unten kannst du direkt kostenlos bei Wikipedia oder DuckDuckGo weitersuchen.`,
    links: [
      { label: "Auf Wikipedia suchen", url: wikiSearchUrl, external: true },
      { label: "Auf DuckDuckGo suchen", url: ddgSearchUrl, external: true }
    ],
    followUps: ["Wie ist das Wetter in Terfens?", "Welche Ortsteile gibt es?"],
    intent: "web",
    needsLiveFetch: null,
    isFallback: false,
    sourceLabel: "Internet-Suche"
  };
}

/**
 * Normalize German text (case-fold, umlauts -> ascii digraphs, strip punctuation).
 * @param {string} input
 * @returns {string}
 */
export function normalizeDe(input) {
  return String(input || "")
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/[„“"'`´()[\]{}?!.,:;–—/\\|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenize(input) {
  const norm = normalizeDe(input);
  if (!norm) return [];
  return norm
    .split(" ")
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
}

function formatDeNum(val, digits = 1) {
  const n = Number(val);
  if (!Number.isFinite(n)) return "–";
  return n.toLocaleString("de-AT", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  });
}

function formatSunClock(isoStr) {
  if (!isoStr || typeof isoStr !== "string") return "–";
  const m = isoStr.match(/T(\d{2}:\d{2})/);
  return m ? m[1] : isoStr;
}

/**
 * Detect primary intent of a German Terfens question.
 * @param {string} query
 * @returns {"greeting" | "help" | "time" | "weather" | "status" | "transit" | "events" | "web" | "knowledge"}
 */
export function detectIntent(query) {
  if (extractForcedWebQuery(query)) return "web";
  const norm = normalizeDe(query);
  if (!norm) return "help";
  if (GREETING_RE.test(norm)) return "greeting";
  if (HELP_RE.test(norm)) return "help";
  if (TIME_RE.test(norm)) return "time";
  if (BRIEFING_RE.test(norm)) return "briefing";
  if (DAILYPASS_RE.test(norm)) return "dailypass";
  if (WEATHER_RE.test(norm) && !ACTIVITY_RE.test(norm)) return "weather";
  if (STATUS_RE.test(norm)) return "status";
  if (TRANSIT_RE.test(norm)) return "transit";

  if (
    /\b(event|events|termin|termine|kalender|countdown|feiertag|feiertage|naechstes\s+event|wie\s+lange\s+noch)\b/.test(norm) ||
    (/\bwann\s+ist\b/.test(norm) &&
      !/\b(gemeindeamt|rathaus|offen|geoeffnet|oeffnungszeiten|amtszeiten|spar|geschaeft|supermarkt|laden|arzt|apotheke|schule|kindergarten)\b/.test(norm))
  ) {
    return "events";
  }
  for (const ek of EVENT_KEYWORDS) {
    for (const term of ek.terms) {
      if (norm.includes(normalizeDe(term))) {
        return "events";
      }
    }
  }
  return "knowledge";
}

function scoreKnowledgeEntry(entry, rawNorm, specificTokens, expandedTokens) {
  let score = 0;
  let kwOrTitleHits = 0;
  const titleNorm = normalizeDe(entry.title);
  const ansNorm = normalizeDe(entry.answer);
  const kws = (entry.keywords || []).map(normalizeDe);

  for (const kw of kws) {
    if (!kw || UMBRELLA_TOKENS.has(kw)) continue;
    if (rawNorm.includes(kw) && kw.length >= 4) {
      score += kw.includes(" ") ? 14 : 9;
      kwOrTitleHits += 1;
    } else if (specificTokens.includes(kw)) {
      score += 8;
      kwOrTitleHits += 1;
    }
  }

  for (const t of expandedTokens) {
    if (!t || UMBRELLA_TOKENS.has(t)) continue;
    if (kws.some((kw) => kw === t)) {
      score += 5;
      kwOrTitleHits += 1;
    } else if (kws.some((kw) => kw.length >= 4 && t.length >= 4 && (kw.startsWith(t) || t.startsWith(kw)))) {
      score += 3;
      kwOrTitleHits += 1;
    }
    if (t.length >= 4 && titleNorm.includes(t)) {
      score += 4;
      kwOrTitleHits += 1;
    } else if (t.length >= 4 && ansNorm.includes(t)) {
      score += 1.5;
    }
  }

  return kwOrTitleHits > 0 ? score : 0;
}

function formatWeatherAnswer(liveData) {
  const weather = liveData && liveData.weather;
  const cur = weather && weather.current;
  if (!cur) {
    return {
      text:
        "Das Live-Wetter für Terfens konnte gerade nicht geladen werden (möglicherweise bist du offline oder der Wetter-Endpunkt pausiert). Du kannst es jederzeit direkt im Wetter-Widget auf der Startseite oder über den Server-Wecker prüfen.",
      links: [
        { label: "Wetter-Widget öffnen", url: "index.html#wetter" },
        { label: "Server-Wecker", url: "index.html#server-wecker" }
      ],
      followUps: ["Wie lange noch bis Silvester?", "Was kann man bei Regen unternehmen?"],
      intent: "weather",
      needsLiveFetch: "weather",
      sourceLabel: "Offline-Hinweis"
    };
  }

  const cond = WEATHER_CODES[cur.weatherCode] || "Wechselhaft";
  const sunrise = formatSunClock(weather.today && weather.today.sunrise);
  const sunset = formatSunClock(weather.today && weather.today.sunset);
  const lines = [
    `Aktuell in Terfens: ${formatDeNum(cur.temperature, 1)} °C (${cond}), gefühlt ${formatDeNum(cur.apparentTemperature, 1)} °C.`,
    `Wind: ${Math.round(Number(cur.windSpeed || 0))} km/h · Sonne: ${sunrise}–${sunset} Uhr.`
  ];

  if (Array.isArray(weather.forecast) && weather.forecast.length > 0) {
    const fc = weather.forecast.slice(0, 3).map((d) => {
      const lbl = WEATHER_CODES[d.weatherCode] || "";
      const rain = Number.isFinite(Number(d.precipitationProbability)) ? `, Regen ${Math.round(Number(d.precipitationProbability))} %` : "";
      return `• ${d.date}: ${formatDeNum(d.tempMax, 0)}° / ${formatDeNum(d.tempMin, 0)}°${lbl ? ` (${lbl}${rain})` : ""}`;
    });
    lines.push("3-Tage-Vorschau:\n" + fc.join("\n"));
  }

  return {
    text: lines.join("\n\n"),
    links: [{ label: "Vollständiges Live-Wetter", url: "index.html#wetter" }],
    followUps: ["Was kann man in Terfens unternehmen?", "Wie lange noch bis Silvester?"],
    intent: "weather",
    needsLiveFetch: null,
    isFallback: false,
    sourceLabel: liveData.source === "Open-Meteo" ? "Live-Wetter (Open-Meteo)" : "Live-Wetter (guessr-api.terfens.me)"
  };
}

function formatStatusAnswer(liveData, statusData) {
  const items = liveData && liveData.services && Array.isArray(liveData.services.items) ? liveData.services.items : [];
  if (items.length > 0) {
    const list = items.map((s) => {
      const st = s.status === "online" ? "🟢 Online" : "🟡 Eingeschränkt";
      const ms = Number.isFinite(Number(s.latencyMs)) ? ` (${Math.round(Number(s.latencyMs))} ms)` : "";
      return `• ${s.name || s.id}: ${st}${ms}`;
    });
    return {
      text: "Aktueller Projekt-Status:\n" + list.join("\n"),
      links: [
        { label: "Live-Status auf Startseite", url: "index.html#wetter" },
        { label: "Server-Wecker", url: "index.html#server-wecker" }
      ],
      followUps: ["Welche Spiele laufen komplett offline?", "Wie ist das Wetter in Terfens?"],
      intent: "status",
      needsLiveFetch: null,
      sourceLabel: "Live-Status"
    };
  }

  const statusOnline =
    statusData && typeof statusData.serverOnline === "boolean"
      ? statusData.serverOnline
      : statusData && typeof statusData.online === "boolean"
        ? statusData.online
        : null;
  if (statusOnline !== null) {
    const msg = statusOnline
      ? "Der Terfens-Homelab-Server ist aktuell 🟢 online. Terfens Chat, Schach, BESI Super Run & Odyssey 9 sollten erreichbar sein."
      : "Der Terfens-Homelab-Server ist aktuell 🟡 im Ruhezustand oder offline. Die statischen Seiten (Startseite, Quiz, Zeitreise, Events & dieser KI-Chat) funktionieren trotzdem normal – über den Server-Wecker kannst du den Betreiber benachrichtigen.";
    return {
      text: msg,
      links: [
        { label: "Server-Wecker", url: "index.html#server-wecker" },
        { label: "Live-Status", url: "index.html#wetter" }
      ],
      followUps: ["Welche Spiele laufen komplett offline?", "Wann sind die nächsten Events?"],
      intent: "status",
      needsLiveFetch: null,
      sourceLabel: "Edge-Status (/api/status)"
    };
  }

  return {
    text: "Der Live-Server-Status konnte gerade nicht abgefragt werden. Offline-Bereiche wie Startseite, Terfens Quiz, Zeitreise, Events & dieser KI-Chat laufen jederzeit unabhängig vom Server.",
    links: [
      { label: "Server-Wecker", url: "index.html#server-wecker" },
      { label: "Terfens Quiz starten", url: "quiz.html" }
    ],
    followUps: ["Wann sind die nächsten Events?", "Welche Ortsteile gibt es?"],
    intent: "status",
    needsLiveFetch: "status",
    sourceLabel: "Offline-Hinweis"
  };
}

function formatTransitAnswer(norm) {
  const mentionsPill = /pill|vomperbach/.test(norm);
  const mentionsWeer = /terfens\s*weer|neu\s*terfens|\bweer\b/.test(norm);

  let intro = "Die nächsten Live-Abfahrten für Terfens findest du direkt im offiziellen Abfahrtsmonitor (S-Bahn Tirol & VVT-Regiobusse):";
  if (mentionsPill && !mentionsWeer) {
    intro = "Die nächsten Live-Abfahrten ab **Pill-Vomperbach** (Osten / Ortsteil Vomperbach) findest du direkt bei ÖBB Scotty & VVT SmartRide:";
  } else if (mentionsWeer && !mentionsPill) {
    intro = "Die nächsten Live-Abfahrten ab **Terfens-Weer** (Westen / Neu-Terfens) findest du direkt bei ÖBB Scotty & VVT SmartRide:";
  }

  return {
    text:
      `${intro.replace(/\*\*/g, "")}\n` +
      "• Terfens-Weer (Westen / Neu-Terfens) – S-Bahn Tirol tagsüber im Halbstundentakt Richtung Innsbruck Hbf sowie Schwaz / Jenbach / Wörgl\n" +
      "• Pill-Vomperbach (Osten / Vomperbach) – S-Bahn Tirol tagsüber im Halbstundentakt + direkte Nähe zu A12 & Innradweg\n" +
      "• Ergänzend fahren VVT-Regiobusse zwischen Dorf, Vomperbach, Schwaz und Innsbruck.\n\n" +
      "Tipp: Im Abfahrtsmonitor einfach „Terfens-Weer“ oder „Pill-Vomperbach“ eingeben.",
    links: [
      { label: "ÖBB Scotty Abfahrten", url: "https://fahrplan.oebb.at/", external: true },
      { label: "VVT SmartRide Fahrplan", url: "https://smartride.vvt.at/", external: true },
      { label: "S-Bahn auf Terfens-Karte", url: "index.html?poi=sbahn-terfens-weer#karte" }
    ],
    followUps: ["Wie komme ich mit dem Auto nach Terfens?", "Wie ist das Wetter in Terfens?", "Wann sind die nächsten Events?"],
    intent: "transit",
    needsLiveFetch: null,
    isFallback: false,
    sourceLabel: "Fahrplan & ÖPNV · Terfens"
  };
}

function formatEventsAnswer(norm, eventsCatalog, now) {
  const upcoming = getUpcomingEvents(eventsCatalog, now);
  if (!upcoming.length) {
    return {
      text: "Im Moment sind keine Termine geladen. Schau direkt auf events.html vorbei!",
      links: [{ label: "Events & Countdown", url: "events.html" }],
      followUps: ["Welche Ortsteile gibt es?"],
      intent: "events",
      needsLiveFetch: null,
      sourceLabel: "Event-Kalender"
    };
  }

  // Check if user asked for a specific event
  let matched = null;
  for (const ek of EVENT_KEYWORDS) {
    if (ek.terms.some((term) => norm.includes(normalizeDe(term)))) {
      matched = upcoming.find((e) => e.id === ek.id) || null;
      if (matched) break;
    }
  }

  if (matched) {
    const parts = getCountdownParts(matched.targetMs, now.getTime());
    const summary = formatCountdownSummary(parts, matched.isLiveCelebration);
    const titlePrefix = matched.id === "silvester" && matched.isLiveCelebration
      ? `Prosit Neujahr ${matched.targetYear}!`
      : `${matched.icon ? matched.icon + " " : ""}${matched.title}`;
    const yp = getYearProgress(now);
    const extra = matched.id === "silvester" && !matched.isLiveCelebration
      ? ` Das Jahr ${yp.year} ist bereits zu ${formatDeNum(yp.percent, 1)} % geschafft.`
      : "";
    return {
      text: `${titlePrefix}\nDatum: ${matched.weekday}, ${matched.displayDate} · ${matched.location}\nCountdown: ${summary} (${parts.days} T, ${String(parts.hours).padStart(2, "0")} Std, ${String(parts.minutes).padStart(2, "0")} Min).\n\n${matched.description}${extra}`,
      links: [
        { label: "Live-Countdown öffnen", url: `events.html?event=${encodeURIComponent(matched.id)}` },
        { label: "Alle Events & .ics", url: "events.html" }
      ],
      followUps: ["Wann sind die nächsten Events?", "Wie ist das Wetter in Terfens?"],
      intent: "events",
      needsLiveFetch: null,
      sourceLabel: "Live-Event-Engine (Europe/Vienna)"
    };
  }

  // Default: list the next 4 upcoming events
  const lines = upcoming.slice(0, 4).map((e) => {
    const rel = formatRelativeDays(e.daysUntil, e.isToday, e.isLiveCelebration);
    return `• ${e.icon ? e.icon + " " : ""}${e.title} – ${e.weekday}, ${e.displayDate} (${rel})`;
  });

  return {
    text:
      "Die nächsten Termine & Highlights rund um Terfens:\n" +
      lines.join("\n") +
      "\n\nHinweis: Kurzfristige Vereins- und Gemeinderatstermine veröffentlicht die Gemeinde auf terfens.tirol.gv.at.",
    links: [
      { label: "Alle 20 Events & .ics", url: "events.html" },
      { label: "Gemeinde Terfens", url: "https://www.terfens.tirol.gv.at", external: true }
    ],
    followUps: ["Wie lange noch bis Silvester?", "Wann ist der nächste Herz-Jesu-Sonntag?", "Wann startet die Badesaison?"],
    intent: "events",
    needsLiveFetch: null,
    sourceLabel: "Live-Event-Engine (Europe/Vienna)"
  };
}

function searchZeitreisePhotos(photosCatalog, tokens) {
  if (!Array.isArray(photosCatalog) || !tokens.length) return null;
  let best = null;
  let bestScore = 0;
  for (const p of photosCatalog) {
    const hay = normalizeDe(`${p.title || ""} ${p.location || ""} ${p.story || ""}`);
    let sc = 0;
    for (const t of tokens) {
      if (t.length >= 4 && hay.includes(t)) sc += 3;
    }
    if (sc > bestScore) {
      bestScore = sc;
      best = p;
    }
  }
  return bestScore >= 6 ? best : null;
}

function formatDailyPassAnswer(dailyPassData) {
  const defaultItems = [
    { id: "guessr", label: "TerfensGuessr", url: "guessr.html", done: false },
    { id: "quiz", label: "Terfens Quiz", url: "quiz.html", done: false },
    { id: "wort", label: "Terfens-Wort", url: "wort.html", done: false },
    { id: "zeitreise", label: "Terfens Zeitreise", url: "zeitreise.html", done: false }
  ];
  const items = dailyPassData && Array.isArray(dailyPassData.items) && dailyPassData.items.length
    ? dailyPassData.items
    : defaultItems;
  const doneCount = items.filter((i) => i.done).length;
  const lines = items.map((i) => `${i.done ? "✓" : "○"} ${i.label} – ${i.done ? "heute erledigt" : "noch offen"}`);
  const summary = doneCount === items.length
    ? `Stark! Du hast heute alle ${items.length}/${items.length} Tages-Challenges geschafft (Abzeichen „Tages-Pass 4/4“ freigeschaltet).`
    : `Dein Terfens Tages-Pass steht heute bei ${doneCount}/${items.length}.`;
  const openLinks = items
    .filter((i) => !i.done)
    .slice(0, 4)
    .map((i) => ({ label: i.label, url: i.url }));
  openLinks.push({ label: "Hall of Fame & Wochen-Liga", url: "index.html#projekte" });
  return {
    text: `${summary}\n\n${lines.join("\n")}`,
    links: openLinks.slice(0, 5),
    followUps: ["Was steht heute in Terfens an?", "Welche Spiele gibt es hier?"],
    intent: "dailypass",
    needsLiveFetch: null,
    sourceLabel: "Terfens Tages-Pass (lokal)"
  };
}

function formatBriefingAnswer(liveData, eventsCatalog, dailyPassData, now) {
  const vp = getViennaParts(now);
  const dateFmt = new Intl.DateTimeFormat("de-AT", {
    timeZone: VIENNA_TZ,
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric"
  });
  const timeStr = `${String(vp.hour).padStart(2, "0")}:${String(vp.minute).padStart(2, "0")} Uhr`;
  const cur = liveData?.weather?.current;
  const weatherLine = cur
    ? `• Wetter: ${formatDeNum(cur.temperature, 1)} °C, ${WEATHER_CODES[cur.weatherCode] || "Aktuell"} (Wind ${Math.round(Number(cur.windSpeed) || 0)} km/h)`
    : "• Wetter: Live-Daten werden abgerufen (oder offline).";

  const upcoming = getUpcomingEvents(eventsCatalog, now);
  const nextEv = upcoming[0];
  const eventLine = nextEv
    ? `• Nächstes Event: ${nextEv.icon ? nextEv.icon + " " : ""}${nextEv.title} – ${nextEv.displayDate} (${formatRelativeDays(nextEv.daysUntil, nextEv.isToday, nextEv.isLiveCelebration)})`
    : "• Nächstes Event: siehe Event-Kalender";

  const items = dailyPassData && Array.isArray(dailyPassData.items) ? dailyPassData.items : [];
  const doneCount = items.filter((i) => i.done).length;
  const totalCount = items.length || 4;
  const dailyLine = `• Tages-Pass: ${doneCount}/${totalCount} erledigt`;

  return {
    text: `Dein Terfens-Briefing für ${dateFmt.format(now)} (${timeStr}):\n${weatherLine}\n${eventLine}\n${dailyLine}`,
    links: [
      { label: "Hall of Fame & Wochen-Liga", url: "index.html#projekte" },
      { label: "Events & Countdown", url: "events.html" },
      { label: "TerfensGuessr", url: "guessr.html" },
      { label: "Terfens Quiz", url: "quiz.html" }
    ],
    followUps: ["Wie steht mein Tages-Pass?", "Wann fährt die nächste S-Bahn ab Terfens-Weer?", "Welche Ausflüge gibt es?"],
    intent: "briefing",
    needsLiveFetch: cur ? null : "weather",
    sourceLabel: "Terfens Tages-Briefing"
  };
}

/**
 * Answer a German user question about Terfens using verified local knowledge,
 * live event/countdown calculations, and optional live weather/status payloads.
 * @param {string} query
 * @param {{ knowledge?: object[], eventsCatalog?: object[], photosCatalog?: object[], now?: Date, liveData?: object | null, statusData?: object | null, dailyPassData?: object | null }} [context]
 */
export function answerQuestion(query, context = {}) {
  const knowledge = Array.isArray(context.knowledge) ? context.knowledge : [];
  const eventsCatalog = Array.isArray(context.eventsCatalog) ? context.eventsCatalog : [];
  const photosCatalog = Array.isArray(context.photosCatalog) ? context.photosCatalog : [];
  const now = context.now instanceof Date ? context.now : new Date(context.now || Date.now());
  const liveData = context.liveData || null;
  const statusData = context.statusData || null;

  const norm = normalizeDe(query);
  const intent = detectIntent(query);

  if (intent === "greeting") {
    const upcoming = getUpcomingEvents(eventsCatalog, now);
    const nextHint = upcoming[0]
      ? ` Als nächstes Highlight steht „${upcoming[0].title}“ (${upcoming[0].displayDate}) an.`
      : "";
    return {
      text: `Servus! Ich bin der Terfens KI-Assistent und kenne alle Fakten, Ortsteile, Ausflüge, Geschichte, Events & das Live-Wetter rund um 6123 Terfens.${nextHint} Frag mich einfach los!`,
      links: [
        { label: "Events & Countdown", url: "events.html" },
        { label: "Terfens Quiz", url: "quiz.html" }
      ],
      followUps: ["Wie lange noch bis Silvester?", "Wie ist das Wetter in Terfens?", "Welche Ortsteile gibt es?"],
      intent: "greeting",
      needsLiveFetch: null,
      sourceLabel: "Terfens Assistent"
    };
  }

  if (intent === "help") {
    return {
      text: "Ich kann dir bei fast allem rund um Terfens weiterhelfen:\n• Live-Wetter, 3-Tage-Vorschau & Sonnenzeiten\n• Live-Countdown (Silvester, Herz-Jesu-Bergfeuer, Grasausläuten, Weißlahn-Saison, Feiertage)\n• Ortsteile (Dorf, Vomperbach, Neu-Terfens, Umlberg, Weißlahn, Eggen)\n• Ausflüge (Maria Larch, Badesee Weißlahn, Vomper Loch, Ganalm, Planetenlehrpfad, Haus steht Kopf)\n• Geschichte, Wappen, S-Bahn/Anreise & Server-Status",
      links: [
        { label: "Startseite", url: "index.html" },
        { label: "Events & Countdown", url: "events.html" },
        { label: "Ausflüge", url: "ausfluege.html" }
      ],
      followUps: ["Wie lange noch bis Silvester?", "Was kann man rund um Terfens unternehmen?", "Wie ist das Wetter in Terfens?"],
      intent: "help",
      needsLiveFetch: null,
      sourceLabel: "Terfens Assistent"
    };
  }

  if (intent === "time") {
    const vp = getViennaParts(now);
    const dateFmt = new Intl.DateTimeFormat("de-AT", {
      timeZone: VIENNA_TZ,
      weekday: "long",
      day: "2-digit",
      month: "long",
      year: "numeric"
    });
    const yp = getYearProgress(now);
    return {
      text: `In Terfens (Ortszeit Europe/Vienna) ist es gerade ${String(vp.hour).padStart(2, "0")}:${String(vp.minute).padStart(2, "0")} Uhr am ${dateFmt.format(now)}. Das Jahr ${yp.year} ist zu ${formatDeNum(yp.percent, 1)} % geschafft.`,
      links: [{ label: "Jahreskalender & Countdowns", url: "events.html" }],
      followUps: ["Wie lange noch bis Silvester?", "Wann sind die nächsten Events?"],
      intent: "time",
      needsLiveFetch: null,
      sourceLabel: "Ortszeit Europe/Vienna"
    };
  }

  if (intent === "weather") {
    const res = formatWeatherAnswer(liveData);
    if (!liveData || !liveData.weather || !liveData.weather.current) {
      res.needsLiveFetch = "weather";
    }
    return res;
  }

  if (intent === "status") {
    const res = formatStatusAnswer(liveData, statusData);
    const hasServices = liveData && liveData.services && Array.isArray(liveData.services.items) && liveData.services.items.length > 0;
    const hasStatusBool =
      statusData && (typeof statusData.serverOnline === "boolean" || typeof statusData.online === "boolean");
    if (!hasServices && !hasStatusBool) {
      res.needsLiveFetch = "status";
    }
    return res;
  }

  if (intent === "transit") {
    return formatTransitAnswer(norm);
  }

  if (intent === "dailypass") {
    return formatDailyPassAnswer(context.dailyPassData || null);
  }

  if (intent === "briefing") {
    return formatBriefingAnswer(liveData, eventsCatalog, context.dailyPassData || null, now);
  }

  if (intent === "events") {
    return formatEventsAnswer(norm, eventsCatalog, now);
  }

  if (intent === "web") {
    const webQuery = extractForcedWebQuery(query) || query.trim();
    return {
      text: `Ich suche im Internet nach „${webQuery}“ …`,
      links: [],
      followUps: [],
      intent: "web",
      needsLiveFetch: null,
      forceWebSearch: true,
      webQuery,
      isFallback: false,
      sourceLabel: "Internet-Suche"
    };
  }

  // Knowledge base retrieval with synonym expansion (ignore bare umbrella words)
  const tokens = tokenize(query);
  const specificTokens = tokens.filter((t) => !UMBRELLA_TOKENS.has(t));

  if (specificTokens.length === 0 && tokens.length > 0) {
    const overview = knowledge.find((e) => e.id === "basisdaten");
    if (overview) {
      return {
        text: overview.answer,
        links: Array.isArray(overview.links) ? overview.links.slice(0, 6) : [],
        followUps: Array.isArray(overview.followUps) && overview.followUps.length
          ? overview.followUps.slice(0, 3)
          : ["Welche Ortsteile gibt es?", "Wann sind die nächsten Events?"],
        intent: "knowledge",
        needsLiveFetch: null,
        sourceLabel: `Terfens-Wissen · ${overview.category}`
      };
    }
  }

  const expanded = new Set(specificTokens);
  for (const t of specificTokens) {
    if (SYNONYMS[t]) {
      for (const s of SYNONYMS[t]) {
        const sn = normalizeDe(s);
        if (sn && !UMBRELLA_TOKENS.has(sn)) expanded.add(sn);
      }
    }
  }
  const expandedList = Array.from(expanded);

  const mentionsOtherCity =
    /\b(innsbruck|wien|salzburg|graz|linz|klagenfurt|bregenz|muenchen|berlin|zuerich)\b/.test(norm) &&
    !/\bterfens\b/.test(norm) &&
    !/\bnach innsbruck\b/.test(norm);

  const ranked = mentionsOtherCity
    ? []
    : knowledge
        .map((entry) => ({
          entry,
          score: scoreKnowledgeEntry(entry, norm, specificTokens, expandedList)
        }))
        .filter((r) => r.score > 0)
        .sort((a, b) => b.score - a.score);

  if (ranked.length > 0 && ranked[0].score >= 7) {
    const best = ranked[0].entry;
    let text = best.answer;
    const links = Array.isArray(best.links) ? best.links.slice(0, 6) : [];
    const followUps = Array.isArray(best.followUps) ? best.followUps.slice(0, 3) : [];

    // Optionally add a concise related note when second result is also strong
    if (ranked.length > 1 && ranked[1].score >= ranked[0].score * 0.72 && ranked[1].entry.id !== best.id) {
      text += `\n\nDazu passend – ${ranked[1].entry.title}: ${ranked[1].entry.answer}`;
    }

    return {
      text,
      links,
      followUps: followUps.length ? followUps : ["Wann sind die nächsten Events?", "Wie ist das Wetter in Terfens?"],
      intent: "knowledge",
      needsLiveFetch: null,
      sourceLabel: `Terfens-Wissen · ${best.category}`
    };
  }

  // Fallback check against the 46 Zeitreise archive photos (e.g. Widum, Mesnerhaus, Terfner Tunnel)
  const photoMatch = searchZeitreisePhotos(photosCatalog, specificTokens);
  if (photoMatch) {
    const yr = Array.isArray(photoMatch.yearRange)
      ? `${photoMatch.yearRange[0]}–${photoMatch.yearRange[1]}`
      : String(photoMatch.year);
    return {
      text: `Aus dem Terfens-Fotoarchiv („${photoMatch.title}“, ${yr}, ${photoMatch.location}):\n${photoMatch.story}`,
      links: [{ label: "Im Zeitreise-Archiv ansehen", url: "zeitreise.html" }],
      followUps: ["Welche Ortsteile gibt es?", "Erzähl mir von der Geschichte von Terfens"],
      intent: "knowledge",
      needsLiveFetch: null,
      sourceLabel: "Zeitreise-Archiv"
    };
  }

  return {
    text: "Dazu habe ich in meiner Terfens-Wissensbasis leider keine sichere Antwort. Ich möchte dir nichts erfinden – frag mich gerne nach Ortsteilen, Ausflügen (Maria Larch, Weißlahn, Vomper Loch, Ganalm), Geschichte, S-Bahn-Anreise, Live-Wetter oder Events & Silvester-Countdown. Für amtliche Auskünfte hilft dir die Gemeinde Terfens weiter.",
    links: [
      { label: "Gemeinde Terfens", url: "https://www.terfens.tirol.gv.at", external: true },
      { label: "Alle Events & Countdown", url: "events.html" },
      { label: "Terfens Quiz", url: "quiz.html" }
    ],
    followUps: ["Welche Ortsteile gibt es?", "Wie lange noch bis Silvester?", "Wie ist das Wetter in Terfens?"],
    intent: "knowledge",
    needsLiveFetch: null,
    isFallback: true,
    sourceLabel: "Hinweis"
  };
}

/**
 * Validate ki/knowledge.json structure.
 * @param {unknown} entries
 * @returns {{ ok: boolean, errors: string[] }}
 */
export function validateKnowledgeBase(entries) {
  const errors = [];
  if (!Array.isArray(entries) || entries.length === 0) {
    return { ok: false, errors: ["Wissensbasis muss ein nicht-leeres Array sein."] };
  }
  const seen = new Set();
  entries.forEach((e, i) => {
    const p = `Eintrag #${i + 1}`;
    if (!e || typeof e !== "object") {
      errors.push(`${p}: muss ein Objekt sein.`);
      return;
    }
    if (typeof e.id !== "string" || !/^[a-z0-9-]+$/.test(e.id)) {
      errors.push(`${p}: ungültige ID "${e.id}".`);
    } else if (seen.has(e.id)) {
      errors.push(`${p}: doppelte ID "${e.id}".`);
    } else {
      seen.add(e.id);
    }
    for (const f of ["title", "category", "answer"]) {
      if (typeof e[f] !== "string" || !e[f].trim()) {
        errors.push(`${p} (${e.id || "?"}): Feld "${f}" fehlt oder ist leer.`);
      }
    }
    if (!Array.isArray(e.keywords) || e.keywords.length === 0) {
      errors.push(`${p} (${e.id || "?"}): keywords muss ein nicht-leeres Array sein.`);
    }
  });
  return { ok: errors.length === 0, errors };
}
