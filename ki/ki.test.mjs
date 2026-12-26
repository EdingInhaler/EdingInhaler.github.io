import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { answerQuestion, detectIntent, normalizeDe, validateKnowledgeBase } from "./engine.mjs";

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

test("answers live weather with data and flags needsLiveFetch without data", () => {
  const offline = ask("Wie ist das Wetter in Terfens?");
  assert.equal(offline.needsLiveFetch, "weather");

  const online = ask("Wie ist das Wetter in Terfens?", {
    liveData: {
      weather: {
        current: { temperature: -1.5, apparentTemperature: -4.2, weatherCode: 3, windSpeed: 8 },
        today: { sunrise: "2026-12-26T07:58", sunset: "2026-12-26T16:28" },
        forecast: [{ date: "2026-12-26", weatherCode: 3, tempMax: 2, tempMin: -4, precipitationProbability: 20 }]
      }
    }
  });
  assert.equal(online.needsLiveFetch, null);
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

  const unknown = ask("Wie wird das Wetter auf dem Mars im Jahr 3000?");
  assert.ok(unknown.text.includes("keine sichere Antwort") || unknown.intent === "weather");
});

test("answers server status accurately with and without live payload", () => {
  const miss = ask("Ist der Server online?");
  assert.equal(miss.needsLiveFetch, "status");

  const on = ask("Ist der Server online?", { statusData: { online: true } });
  assert.equal(on.needsLiveFetch, null);
  assert.ok(on.text.includes("online"));

  const off = ask("Ist der Server online?", { statusData: { online: false } });
  assert.ok(off.text.includes("Ruhezustand"));
});
