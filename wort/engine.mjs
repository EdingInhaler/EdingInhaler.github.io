export const WORD_LENGTH = 5;
export const MAX_ATTEMPTS = 6;
export const VIENNA_TZ = "Europe/Vienna";

export const WORD_BANK = [
  { word: "WIDUM", category: "Ortskern", fact: "Das denkmalgeschützte Widum steht direkt am Dorfplatz von Terfens neben der Pfarrkirche St. Juliana." },
  { word: "LARCH", category: "Wallfahrt", fact: "Die Wallfahrtskirche Maria Larch (1698/99) liegt oberhalb von Terfens im Lärchenwald samt Gnadenbrunnen." },
  { word: "EGGEN", category: "Ortsteil", fact: "Eggen ist eine der ruhigen Ortschaften auf der Mittelgebirgsterrasse über dem Inntal (71 Einwohner)." },
  { word: "LINDE", category: "Naturdenkmal", fact: "Bei der Pfarrkirche St. Juliana in Terfens steht eine geschützte Sommerlinde (ND-9-17)." },
  { word: "EIBEN", category: "Karwendel", fact: "Bei der Ganalm auf rund 1.190 m stehen jahrhundertealte Eiben als Tiroler Naturdenkmal." },
  { word: "TIROL", category: "Region", fact: "Terfens liegt im Bezirk Schwaz im Tiroler Unterinntal, rund 20 km östlich von Innsbruck." },
  { word: "ALPEN", category: "Gebirge", fact: "Von Terfens blickt man im Süden auf die Tuxer Alpen (Kellerjoch & Gilfert) und im Norden ins Karwendel." },
  { word: "FORST", category: "Natur", fact: "Zwischen Terfens und Vomperbach erstreckt sich das Forchat – ein größerer Talboden-Föhrenwald." },
  { word: "WIESE", category: "Freizeit", fact: "Am 4,4 Hektar großen Naturbadesee Weißlahn laden großzügige Liegewiesen zum Verweilen ein." },
  { word: "STEIN", category: "Karwendel", fact: "Steile Kalk- und Dolomitwände prägen das nahe Vomper Loch im Naturpark Karwendel." },
  { word: "SONNE", category: "Lage", fact: "Terfens liegt auf der sogenannten Sonnenterrasse am Nordufer des Inns." },
  { word: "NEBEL", category: "Wetter", fact: "Im Herbst und Winter liegt manchmal Hochnebel im Inntal, während Umlberg schon in der Sonne liegt." },
  { word: "FROST", category: "Winter", fact: "In klaren Winternächten sinken die Temperaturen im Talboden rund um die Innauen unter den Gefrierpunkt." },
  { word: "STURM", category: "Wetter", fact: "Föhn- und Westwetterlagen bringen gelegentlich kräftige Böen durch das Inntal." },
  { word: "WOLKE", category: "Wetter", fact: "Quellwolken über dem Kellerjoch kündigen im Sommer oft rasche Alpengewitter an." },
  { word: "BLUME", category: "Auszeichnung", fact: "1985 wurde Terfens bei „Entente Florale Europe“ zum „Schönsten Blumendorf Europas“ gekürt." },
  { word: "EICHE", category: "Wappen", fact: "Das Gemeindewappen (1975) zeigt fünf goldene Eicheln – Verweis auf den keltischen Namen „Eichat“." },
  { word: "TANNE", category: "Wald", fact: "Fichten, Tannen, Lärchen und Föhren prägen die Bergwälder bis hinauf Richtung Ganalm." },
  { word: "BIRKE", category: "Natur", fact: "Entlang der Innauen und Spazierwege im Talboden wachsen Birken, Weiden und Erlen." },
  { word: "AHORN", category: "Karwendel", fact: "Tief im Karwendel hinter dem Vomper Loch liegt das bekannte Ahornboden-Gebiet." },
  { word: "FLUSS", category: "Geografie", fact: "Der Inn bildet die südliche Gemeindegrenze von Terfens, der Vomper Bach die östliche." },
  { word: "BADEN", category: "Sommer", fact: "Der Naturbadesee Weißlahn ist im Sommer ein beliebter Badeplatz im Bezirk Schwaz." },
  { word: "LOIPE", category: "Winter", fact: "In schneereichen Wintern werden rund um die Mittelgebirgsterrasse und Gnadenwald Loipen gespurt." },
  { word: "RODEL", category: "Winter", fact: "Vom Weiler Umlberg hinunter Richtung Dorf führt im Winter eine beliebte Rodelstrecke." },
  { word: "GLEIS", category: "Mobilität", fact: "Zwei Haltestellen (Terfens-Weer & Pill-Vomperbach) binden Terfens an die S-Bahn Tirol an." },
  { word: "FAHRT", category: "Mobilität", fact: "Mit der S-Bahn dauert die Fahrt von Terfens-Weer nach Innsbruck Hbf rund 22 Minuten." },
  { word: "ALMEN", category: "Wandern", fact: "Oberhalb von Umlberg führt die Forststraße durch den Bergwald hinauf zur Ganalm." },
  { word: "WEIDE", category: "Almsommer", fact: "Im Sommer prägen Weiderinder und Haflinger das Landschaftsbild rund um Umlberg und Ganalm." },
  { word: "MILCH", category: "Landwirtschaft", fact: "Die Bergbauernhöfe auf der Mittelgebirgsterrasse pflegen bis heute die Tiroler Milchwirtschaft." },
  { word: "SPECK", category: "Kulinarik", fact: "Tiroler Speck und Bergkäse gehören klassisch zu einer zünftigen Almjause." },
  { word: "APFEL", category: "Garten", fact: "Alte Streuobstwiesen gehören seit jeher rund um die Bauernhöfe im Inntal dazu." },
  { word: "BIRNE", category: "Obst", fact: "Birnbäume und Obstgärten prägen das milde Klima auf der sonnigen Inntalterrasse." },
  { word: "HONIG", category: "Region", fact: "Blühende Bergwiesen und Lärchenwälder liefern würzigen Tiroler Gebirgs- und Waldhonig." },
  { word: "FEUER", category: "Brauchtum", fact: "Am Herz-Jesu-Sonntag leuchten Bergfeuer über dem Karwendel und dem Kellerjoch." },
  { word: "FUNKE", category: "Brauchtum", fact: "Funkenflug und Lichterglanz begleiten sowohl die Sonnwend- als auch die Silvesternacht." },
  { word: "LICHT", category: "Brauchtum", fact: "In den klaren Winternächten strahlen die Lichter von Terfens weit ins Unterinntal hinab." },
  { word: "NACHT", category: "Jahreswechsel", fact: "In der Silvesternacht zählen alle in Terfens gemeinsam auf das neue Jahr herunter." },
  { word: "ABEND", category: "Panorama", fact: "Wenn die Abendsonne das Kellerjoch rötet, färbt sich der Himmel über dem Inntal golden." },
  { word: "STERN", category: "Planetenweg", fact: "Im Forchat ab Vomperbach zeigt der Planetenlehrpfad unser Sonnensystem im Maßstab." },
  { word: "MUSIK", category: "Verein", fact: "Die Musikkapelle Terfens wurde bereits 1796 urkundlich erwähnt." },
  { word: "ORGEL", category: "Kultur", fact: "In der Pfarrkirche St. Juliana prägt die Orgelempore den barocken Kirchenraum." },
  { word: "MESSE", category: "Tradition", fact: "An hohen Festtagen wie Mariä Himmelfahrt (15. August) zieht es viele nach Maria Larch." },
  { word: "PLATZ", category: "Ortskern", fact: "Am Dorfplatz 1 in Terfens stehen das Gemeindeamt und der Laufbrunnen „Maria mit Kind“." },
  { word: "GASSE", category: "Dorf", fact: "Das Haufendorf Terfens ist durch enge, gewachsene Wege rund um die Kirche geprägt." },
  { word: "KARTE", category: "Website", fact: "Auf terfens.me zeigt die interaktive Karte alle Ortsteile, Badesee, Maria Larch und Bahnhalte." },
  { word: "SPIEL", category: "terfens.me", fact: "Von TerfensGuessr über Zeitreise bis Terfens-Wort laufen die Spiele direkt im Browser." },
  { word: "RUNDE", category: "Spazieren", fact: "Eine beliebte Runde führt vom Dorfplatz über Maria Larch nach Umlberg und zurück ins Dorf." },
  { word: "PUNKT", category: "Quiz", fact: "Bei TerfensGuessr und Zeitreise sammeln alle Runden zusammen bis zu 25.000 Punkte." },
  { word: "BLICK", category: "Aussicht", fact: "Vom Bergweiler Umlberg (~820 m) öffnet sich ein weiter Blick über das Inntal." },
  { word: "APRIL", category: "Brauchtum", fact: "Rund um den 23. April ziehen beim Grasausläuten Kuhglocken durch das Dorf." },
  { word: "BAUER", category: "Geschichte", fact: "Die landwirtschaftliche Prägung ist auf der Mittelgebirgsterrasse bis heute sichtbar." },
  { word: "STALL", category: "Tradition", fact: "Traditionelle Tiroler Bauernhöfe prägen Eggen, Schlögelsbach, Mairbach und Umlberg." },
  { word: "KREUZ", category: "Kultur", fact: "Zahlreiche Wegkreuze und Bildstöcke säumen die Flur- und Wanderwege rund um Terfens." },
  { word: "BERGE", category: "Alpen", fact: "Karwendel im Norden und Tuxer Alpen im Süden rahmen die Gemeinde Terfens ein." },
  { word: "GLANZ", category: "Winter", fact: "Frischer Schnee auf den Gipfeln lässt das Unterinntal im Winter klar erstrahlen." },
  { word: "STUBE", category: "Tirol", fact: "Gemütliche Tiroler Stuben gehören zum traditionellen Hausbau im Inntal." },
  { word: "FEIER", category: "Events", fact: "Im Jahreslauf warten Maibaumzeit, Bergfeuer, Almabtrieb, Christmette und Silvester." },
  { word: "PROST", category: "Silvester", fact: "Mit „Prosit Neujahr!“ begrüßt Terfens auf events.html den Jahreswechsel." },
  { word: "ADLER", category: "Tirol", fact: "Der Tiroler Adler und die goldenen Eicheln stehen symbolisch für Land und Gemeinde." },
  { word: "FUCHS", category: "Wald", fact: "In den stillen Waldgebieten des Forchat und am Karwendelhang leben zahlreiche Wildtiere." },
  { word: "REGEN", category: "Wetter", fact: "Im unteren Gemeindegebiet fallen rund 1.000 mm Niederschlag pro Jahr, in den Bergen mehr." },
  { word: "KLAMM", category: "Karwendel", fact: "Tiefe Schluchten und Felsformationen machen das Vomper Loch so beeindruckend." },
  { word: "TEICH", category: "Wasser", fact: "Quellen, Bäche und der Badesee Weißlahn prägen die Wasserlandschaft im Talboden." },
  { word: "ROUTE", category: "Ausflüge", fact: "Der Innradweg verbindet Terfens-Weer und Vomperbach flach und familienfreundlich." },
  { word: "REISE", category: "Archiv", fact: "In Terfens Zeitreise stecken 46 echte Fotos aus Terfens samt 12 Damals-vs.-Heute-Paaren." },
  { word: "KLANG", category: "Musik", fact: "Blasmusik und Chorgesang prägen seit Jahrhunderten die Feste im Ort." },
  { word: "FAHNE", category: "Brauchtum", fact: "Bei Prozessionen und Landesfesttagen wehen Fahnen entlang des Dorfplatzes." },
  { word: "GEBET", category: "Maria Larch", fact: "Der Legende nach fühlte sich eine Bäuerin vor einer Lärche zum Gebet gerufen – so entstand Maria Larch." },
  { word: "KRAUT", category: "Tradition", fact: "Am Hohen Frauentag (15. August) werden bei Mariä Himmelfahrt traditionell Kräuter geweiht." },
  { word: "KUNST", category: "Kultur", fact: "Barocke Deckenfresken und Altäre schmücken sowohl St. Juliana als auch Maria Larch." },
  { word: "SAGEN", category: "Folklore", fact: "Volkskundliche Sagen aus dem 19. Jahrhundert ranken sich rund um Terfens und die Berge." },
  { word: "MAUER", category: "Denkmal", fact: "Alte Friedhofs- und Hofmauern strukturieren den historischen Ortskern von Terfens Dorf." },
  { word: "KRAFT", category: "Energie", fact: "Schon 1992 ging in Terfens die erste Biomasse-Nahwärme-Anlage Tirols in Betrieb." },
  { word: "STROM", category: "Energie", fact: "Wasserkraft, Biomasse und Photovoltaik prägen heute die regionale Energieversorgung." },
  { word: "WELLE", category: "Sommer", fact: "An windigen Sommertagen kräuseln leichte Wellen die Wasseroberfläche des Weißlahn-Sees." }
];

export function getViennaDateKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: VIENNA_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(date);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

function dateKeyToUtcDay(dateKey) {
  const [y, m, d] = String(dateKey || "").split("-").map(Number);
  if (!y || !m || !d) return null;
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

export function getDailyWordIndex(dateKey, bankLength = WORD_BANK.length) {
  if (!bankLength || bankLength <= 0) return 0;
  let hash = 2166136261;
  const s = `terfens-wort:${String(dateKey || "")}`;
  for (let i = 0; i < s.length; i += 1) {
    hash ^= s.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash >>> 0) % bankLength;
}

export function getDailyWord(dateKey = getViennaDateKey()) {
  const idx = getDailyWordIndex(dateKey, WORD_BANK.length);
  const epochDay = dateKeyToUtcDay("2026-12-26") ?? 0;
  const curDay = dateKeyToUtcDay(dateKey) ?? epochDay;
  const dayNumber = Math.max(1, curDay - epochDay + 1);
  return {
    index: idx,
    dayNumber,
    dateKey,
    ...WORD_BANK[idx]
  };
}

export function normalizeGuess(raw) {
  return String(raw || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z]/g, "")
    .slice(0, WORD_LENGTH);
}

/**
 * Exact 2-pass Wordle evaluation handling duplicate letters accurately.
 * @param {string} guess
 * @param {string} target
 * @returns {Array<"correct" | "present" | "absent">}
 */
export function evaluateGuess(guess, target) {
  const g = normalizeGuess(guess);
  const t = normalizeGuess(target);
  const result = Array(WORD_LENGTH).fill("absent");
  if (g.length !== WORD_LENGTH || t.length !== WORD_LENGTH) return result;

  const remaining = {};
  for (let i = 0; i < WORD_LENGTH; i += 1) {
    if (g[i] === t[i]) {
      result[i] = "correct";
    } else {
      remaining[t[i]] = (remaining[t[i]] || 0) + 1;
    }
  }

  for (let i = 0; i < WORD_LENGTH; i += 1) {
    if (result[i] === "correct") continue;
    const ch = g[i];
    if (remaining[ch] > 0) {
      result[i] = "present";
      remaining[ch] -= 1;
    }
  }

  return result;
}

export function computeKeyboardStates(guesses, target) {
  const rank = { absent: 1, present: 2, correct: 3 };
  const states = {};
  for (const g of Array.isArray(guesses) ? guesses : []) {
    const clean = normalizeGuess(g);
    if (clean.length !== WORD_LENGTH) continue;
    const evals = evaluateGuess(clean, target);
    for (let i = 0; i < WORD_LENGTH; i += 1) {
      const ch = clean[i];
      const next = evals[i];
      if (!states[ch] || rank[next] > rank[states[ch]]) {
        states[ch] = next;
      }
    }
  }
  return states;
}

export function defaultWortStats() {
  return {
    played: 0,
    won: 0,
    currentStreak: 0,
    maxStreak: 0,
    lastWonDate: "",
    dist: [0, 0, 0, 0, 0, 0]
  };
}

export function computeNextWortStats(stats, { won, attempts, dateKey }) {
  const base = defaultWortStats();
  const prev = stats && typeof stats === "object" ? stats : {};
  const dist = Array.isArray(prev.dist) && prev.dist.length === MAX_ATTEMPTS
    ? prev.dist.map((n) => Math.max(0, Number(n) || 0))
    : [...base.dist];

  const played = Math.max(0, Number(prev.played) || 0) + 1;
  let wonCount = Math.max(0, Number(prev.won) || 0);
  let currentStreak = Math.max(0, Number(prev.currentStreak) || 0);
  let maxStreak = Math.max(0, Number(prev.maxStreak) || 0);
  let lastWonDate = typeof prev.lastWonDate === "string" ? prev.lastWonDate : "";

  if (won) {
    wonCount += 1;
    const idx = Math.min(MAX_ATTEMPTS - 1, Math.max(0, Number(attempts) - 1));
    dist[idx] += 1;

    const prevDay = dateKeyToUtcDay(lastWonDate);
    const curDay = dateKeyToUtcDay(dateKey);
    if (prevDay !== null && curDay !== null) {
      if (curDay === prevDay) {
        // Same day win keeps streak
      } else if (curDay - prevDay === 1) {
        currentStreak += 1;
      } else {
        currentStreak = 1;
      }
    } else {
      currentStreak = 1;
    }
    if (currentStreak > maxStreak) maxStreak = currentStreak;
    if (dateKey) lastWonDate = dateKey;
  } else {
    currentStreak = 0;
  }

  return { played, won: wonCount, currentStreak, maxStreak, lastWonDate, dist };
}

export function buildShareText({ dayNumber, dateKey, guesses, target, won, isPractice = false }) {
  const list = Array.isArray(guesses) ? guesses : [];
  const label = won ? `${list.length}/${MAX_ATTEMPTS}` : `X/${MAX_ATTEMPTS}`;
  const header = isPractice
    ? `Terfens-Wort (Freies Spiel) ${label}`
    : `Terfens-Wort #${dayNumber || 1} (${dateKey || ""}) ${label}`;
  const rows = list.map((g) =>
    evaluateGuess(g, target)
      .map((state) => (state === "correct" ? "🟩" : state === "present" ? "🟨" : "⬛"))
      .join("")
  );
  return [header, "", ...rows, "", "https://terfens.me/wort.html"].join("\n");
}

export function validateWordBank(bank) {
  const errors = [];
  if (!Array.isArray(bank) || bank.length < 60) {
    errors.push(`WORD_BANK muss mindestens 60 Wörter enthalten (aktuell ${Array.isArray(bank) ? bank.length : 0}).`);
    return { ok: false, errors };
  }
  const seen = new Set();
  bank.forEach((entry, i) => {
    const p = `Eintrag #${i + 1}`;
    if (!entry || typeof entry !== "object") {
      errors.push(`${p}: muss ein Objekt sein.`);
      return;
    }
    if (typeof entry.word !== "string" || !/^[A-Z]{5}$/.test(entry.word)) {
      errors.push(`${p}: ungültiges Wort "${entry.word}" (genau 5 Großbuchstaben A-Z).`);
    } else if (seen.has(entry.word)) {
      errors.push(`${p}: doppeltes Wort "${entry.word}".`);
    } else {
      seen.add(entry.word);
    }
    if (typeof entry.category !== "string" || !entry.category.trim()) {
      errors.push(`${p} (${entry.word}): category fehlt.`);
    }
    if (typeof entry.fact !== "string" || entry.fact.trim().length < 15) {
      errors.push(`${p} (${entry.word}): fact fehlt oder ist zu kurz.`);
    }
  });
  return { ok: errors.length === 0, errors };
}
