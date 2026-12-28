import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { answerQuestion, detectIntent, formatWebSearchAnswer, normalizeDe, validateKnowledgeBase } from "./engine.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

const knowledge = JSON.parse(fs.readFileSync(path.join(__dirname, "knowledge.json"), "utf8"));
const eventsCatalog = JSON.parse(fs.readFileSync(path.join(repoRoot, "events/data/events.json"), "utf8"));
const photosCatalog = JSON.parse(fs.readFileSync(path.join(repoRoot, "zeitreise/data/photos.json"), "utf8"));
const nowDec26 = new Date("2026-12-26T10:00:00+01:00");

function ask(q, extra = {}) {
  return answerQuestion(q, {
    knowledge,
    eventsCatalog,
    photosCatalog,
    now: nowDec26,
    ...extra
  });
}

test("knowledge.json passes validation with >= 20 verified entries", () => {
  const res = validateKnowledgeBase(knowledge);
  assert.equal(res.ok, true, `unexpected errors: ${res.errors.join("; ")}`);
  assert.ok(knowledge.length >= 20, `expected >= 20 entries, got ${knowledge.length}`);
});

test("normalizeDe and detectIntent classify common German queries", () => {
  assert.equal(normalizeDe("Wie spät ist es in Terfens?"), "wie spaet ist es in terfens");
  assert.equal(detectIntent("Servus!"), "greeting");
  assert.equal(detectIntent("Wie ist das Wetter?"), "weather");
  assert.equal(detectIntent("Wie lange noch bis Silvester?"), "events");
  assert.equal(detectIntent("Ist der Server online?"), "status");
  assert.equal(detectIntent("Was kannst du?"), "help");
  assert.equal(detectIntent("Schau im Internet nach Kellerjoch"), "web");
  assert.equal(detectIntent("Wie groß ist der Badesee Weißlahn?"), "knowledge");
});

test("answers greetings, Silvester countdown, and movable events accurately", () => {
  const hi = ask("Hallo");
  assert.ok(hi.text.includes("Servus"));

  const sil = ask("Wie lange noch bis Silvester?");
  assert.equal(sil.intent, "events");
  assert.ok(sil.text.includes("01.01.2027"));
  assert.ok(sil.text.includes("5 Tage"));

  const hj = ask("Wann ist der nächste Herz-Jesu-Sonntag?");
  assert.equal(hj.intent, "events");
  assert.ok(hj.text.includes("06.06.2027"));

  const list = ask("Welche Events kommen als Nächstes?");
  assert.equal(list.intent, "events");
  assert.ok(list.text.includes("Silvester"));
  assert.ok(list.text.includes("Heilige Drei Könige"));
});

test("answers live weather with data, Open-Meteo label, and flags needsLiveFetch without data", () => {
  const offline = ask("Wie ist das Wetter in Terfens?");
  assert.equal(offline.needsLiveFetch, "weather");

  const online = ask("Wie ist das Wetter in Terfens?", {
    liveData: {
      source: "Open-Meteo",
      weather: {
        current: { temperature: -1.5, apparentTemperature: -4.2, weatherCode: 3, windSpeed: 8 },
        today: { sunrise: "2026-12-26T07:58", sunset: "2026-12-26T16:28" },
        forecast: [{ date: "2026-12-26", weatherCode: 3, tempMax: 2, tempMin: -4, precipitationProbability: 20 }]
      }
    }
  });
  assert.equal(online.needsLiveFetch, null);
  assert.ok(online.sourceLabel.includes("Open-Meteo"));
  assert.ok(online.text.includes("-1,5 °C"));
  assert.ok(online.text.includes("Bedeckt"));
  assert.ok(online.text.includes("07:58–16:28"));
});

test("answers Terfens facts, synonyms, Zeitreise landmarks, and honest fallback", () => {
  assert.ok(ask("Wo kann man im Sommer schwimmen?").text.includes("4,4 Hektar"));
  assert.ok(ask("Welche Ortsteile hat Terfens?").text.includes("Vomperbach"));
  assert.ok(ask("Wie komme ich mit dem Zug hin?").text.includes("Terfens-Weer"));
  assert.ok(ask("Was zeigt das Wappen?").text.includes("Eicheln"));
  assert.ok(ask("Erzähl mir von Maria Larch").text.includes("Gnadenbrunnen"));
  assert.ok(ask("Was ist der Terfner Tunnel?").text.includes("15 km"));

  const unknown = ask("Wer war der dritte Bürgermeister von Innsbruck 1812?");
  assert.equal(unknown.isFallback, true);
  assert.ok(unknown.text.includes("keine sichere Antwort"));

  const person = ask("Wer ist die berühmteste Person in terfens");
  assert.equal(person.isFallback, undefined);
  assert.ok(person.sourceLabel.includes("Persönlichkeiten"), `expected Persönlichkeiten, got ${person.sourceLabel}`);
  assert.ok(person.text.includes("Hermann Gahr"));

  const mayor = ask("Wer ist Bürgermeister von Terfens?");
  assert.ok(mayor.text.includes("Florian Gartlacher"));

  const pizza = ask("Wo gibt es die beste Pizza in Terfens?");
  assert.equal(pizza.isFallback, true);

  const spar = ask("Wann hat der Spar in Terfens offen?");
  assert.equal(spar.isFallback, true);

  const pure = ask("Was ist Terfens?");
  assert.ok(pure.sourceLabel.includes("Überblick"));
  assert.ok(pure.text.includes("2.326"));

  const pop = ask("Wie viele Einwohner hat Terfens?");
  assert.ok(pop.sourceLabel.includes("Überblick"));
  assert.ok(pop.text.includes("2.326"));
});

test("handles forced web search and formats Wikipedia/miss payloads cleanly", () => {
  const forced = ask("Schau im Internet nach Kellerjoch");
  assert.equal(forced.intent, "web");
  assert.equal(forced.forceWebSearch, true);
  assert.equal(forced.webQuery, "Kellerjoch");

  const hit = formatWebSearchAnswer("Kellerjoch", {
    ok: true,
    found: true,
    source: "Wikipedia (DE)",
    title: "Kellerjoch",
    extract: "Das Kellerjoch ist 2344 m hoch.",
    url: "https://de.wikipedia.org/wiki/Kellerjoch",
    related: ["Schwaz"]
  });
  assert.equal(hit.sourceLabel, "Internet-Suche · Wikipedia (DE)");
  assert.ok(hit.text.includes("2344 m"));
  assert.equal(hit.links[0].url, "https://de.wikipedia.org/wiki/Kellerjoch");
  assert.ok(hit.followUps[0].includes("Schwaz"));

  const sectionHit = formatWebSearchAnswer("Geschichte von Schwaz", {
    ok: true,
    found: true,
    source: "Wikipedia (DE)",
    title: "Schwaz",
    sectionTitle: "Geschichte",
    extract: "Die Stadt wurde 930 erstmals urkundlich erwähnt.",
    url: "https://de.wikipedia.org/wiki/Schwaz",
    related: []
  });
  assert.equal(sectionHit.sourceLabel, "Internet-Suche · Wikipedia (DE) · Geschichte");
  assert.ok(sectionHit.text.startsWith("Schwaz – Geschichte\n\n"));

  const miss = formatWebSearchAnswer("xyz123", { ok: true, found: false });
  assert.ok(miss.text.includes("keinen direkten Kurz-Treffer"));
  assert.ok(miss.links.some((l) => l.url.includes("duckduckgo.com")));
});

test("answers transit timetable queries with ÖBB Scotty and VVT SmartRide links", () => {
  assert.equal(detectIntent("Wann fährt die nächste S-Bahn ab Terfens-Weer?"), "transit");
  assert.equal(detectIntent("Fahrplan Pill-Vomperbach"), "transit");

  const ans = ask("Fahrplan Pill-Vomperbach");
  assert.equal(ans.intent, "transit");
  assert.equal(ans.needsLiveFetch, null);
  assert.ok(ans.sourceLabel.includes("Fahrplan"));
  assert.ok(ans.text.includes("Pill-Vomperbach"));
  assert.ok(ans.text.includes("Terfens-Weer"));
  assert.ok(ans.links.some((l) => l.url === "https://fahrplan.oebb.at/"));
  assert.ok(ans.links.some((l) => l.url === "https://smartride.vvt.at/"));
});

test("answers server status accurately with and without live payload", () => {
  const miss = ask("Ist der Server online?");
  assert.equal(miss.needsLiveFetch, "status");

  const on = ask("Ist der Server online?", { statusData: { online: true } });
  assert.equal(on.needsLiveFetch, null);
  assert.ok(on.text.includes("online"));

  const off = ask("Ist der Server online?", { statusData: { online: false } });
  assert.ok(off.text.includes("Ruhezustand"));

  const edgeOn = ask("Ist der Server online?", { statusData: { serverOnline: true } });
  assert.equal(edgeOn.needsLiveFetch, null);
  assert.ok(edgeOn.text.includes("online"));

  const edgeOff = ask("Ist der Server online?", { statusData: { serverOnline: false } });
  assert.equal(edgeOff.needsLiveFetch, null);
  assert.ok(edgeOff.text.includes("Ruhezustand"));
});

test("routes activity, Gemeindeamt, rain-activity, server-projects, and first-mention queries correctly", () => {
  const act = ask("Was kann man rund um Terfens unternehmen?");
  assert.equal(act.intent, "knowledge");
  assert.ok(act.sourceLabel.includes("Ausflüge"), `expected Ausflüge, got ${act.sourceLabel}`);
  assert.ok(act.text.includes("Weißlahn"));
  assert.ok(act.text.includes("Maria Larch"));

  const amt1 = ask("Wann öffnet das Gemeindeamt?");
  assert.equal(amt1.intent, "knowledge");
  assert.ok(amt1.text.includes("Parteienverkehr") || amt1.text.includes("Dorfplatz 1"));

  const amt2 = ask("Wann ist das Gemeindeamt offen?");
  assert.equal(amt2.intent, "knowledge");
  assert.ok(amt2.text.includes("Parteienverkehr") || amt2.text.includes("Dorfplatz 1"));

  const rain = ask("Was kann man bei Regen unternehmen?");
  assert.equal(rain.intent, "knowledge");
  assert.ok(rain.text.includes("Haus steht Kopf"));

  const proj = ask("Sind die Server-Projekte gerade online?");
  assert.equal(proj.intent, "status");
  assert.equal(proj.needsLiveFetch, "status");

  const first = ask("Wann wurde Terfens erstmals erwähnt?");
  assert.equal(first.intent, "knowledge");
  assert.ok(first.text.includes("1085") && first.text.includes("Teruanes"));
});

test("handles dailypass and briefing intents accurately", () => {
  assert.equal(detectIntent("Wie steht mein Tages-Pass?"), "dailypass");
  assert.equal(detectIntent("Was steht heute in Terfens an?"), "briefing");

  const dpEmpty = ask("Wie steht mein Tages-Pass?");
  assert.equal(dpEmpty.intent, "dailypass");
  assert.ok(dpEmpty.text.includes("0/4"));

  const dpDone = ask("Wie steht mein Tages-Pass?", {
    dailyPassData: {
      items: [
        { id: "guessr", label: "TerfensGuessr", url: "guessr.html", done: true },
        { id: "quiz", label: "Terfens Quiz", url: "quiz.html", done: true },
        { id: "wort", label: "Terfens-Wort", url: "wort.html", done: true },
        { id: "zeitreise", label: "Terfens Zeitreise", url: "zeitreise.html", done: true }
      ]
    }
  });
  assert.ok(dpDone.text.includes("4/4"));
  assert.ok(dpDone.text.includes("Tages-Pass 4/4"));

  const brOffline = ask("Was steht heute in Terfens an?");
  assert.equal(brOffline.intent, "briefing");
  assert.equal(brOffline.needsLiveFetch, "weather");

  const brLive = ask("Was steht heute in Terfens an?", {
    liveData: {
      weather: {
        current: { temperature: 3.0, weatherCode: 1, windSpeed: 10 }
      }
    },
    dailyPassData: {
      items: [
        { id: "guessr", label: "TerfensGuessr", url: "guessr.html", done: true },
        { id: "quiz", label: "Terfens Quiz", url: "quiz.html", done: false },
        { id: "wort", label: "Terfens-Wort", url: "wort.html", done: false },
        { id: "zeitreise", label: "Terfens Zeitreise", url: "zeitreise.html", done: false }
      ]
    }
  });
  assert.equal(brLive.needsLiveFetch, null);
  assert.ok(brLive.text.includes("3,0 °C"));
  assert.ok(brLive.text.includes("Silvester"));
  assert.ok(brLive.text.includes("1/4"));
});

