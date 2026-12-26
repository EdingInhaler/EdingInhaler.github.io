import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  HINT_PENALTY,
  MAX_LOCATION_BONUS,
  MAX_ROUND_SCORE,
  buildShareText,
  calculateLocationBonus,
  calculateYearScore,
  filterPhotosByLocation,
  formatTargetYear,
  generateDuelCode,
  getDailyNumber,
  getDailyPhotos,
  getDuelPhotos,
  getYearDiff,
  normalizeDuelCode,
  scoreEmoji,
  selectDiversePhotos,
  validatePhotosCatalog
} from "./engine.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

test("calculateYearScore handles exact match, yearRange, 1y, 5y, 15y, 50y, and hint penalty", () => {
  const single = { year: 1963, yearRange: null };
  assert.equal(getYearDiff(1963, single), 0);
  assert.equal(calculateYearScore(1963, single), MAX_ROUND_SCORE);
  assert.equal(calculateYearScore(1963, single, { usedHint: true }), MAX_ROUND_SCORE - HINT_PENALTY);

  assert.equal(getYearDiff(1964, single), 1);
  assert.equal(calculateYearScore(1964, single), 4850);

  const score5 = calculateYearScore(1968, single);
  assert.ok(score5 > 3500 && score5 < 4200, `expected 5y score >3500, got ${score5}`);

  const score15 = calculateYearScore(1978, single);
  assert.ok(score15 > 1800 && score15 < 2500, `expected 15y score ~2173, got ${score15}`);

  const score50 = calculateYearScore(2013, single);
  assert.ok(score50 >= 0 && score50 < 500, `expected 50y score near 0, got ${score50}`);

  assert.equal(calculateYearScore(2026, single, { usedHint: true }), Math.max(0, calculateYearScore(2026, single) - HINT_PENALTY));

  const ranged = { year: 2009, yearRange: [2007, 2012] };
  assert.equal(getYearDiff(2007, ranged), 0);
  assert.equal(getYearDiff(2010, ranged), 0);
  assert.equal(getYearDiff(2012, ranged), 0);
  assert.equal(calculateYearScore(2010, ranged), MAX_ROUND_SCORE);
  assert.equal(getYearDiff(2013, ranged), 1);
  assert.equal(getYearDiff(2005, ranged), 2);
  assert.equal(formatTargetYear(ranged), "2007–2012");
});

test("calculateLocationBonus rewards nearby coordinates and drops off with distance", () => {
  const target = [47.3222, 11.6423];
  const exact = calculateLocationBonus(target, target);
  assert.equal(exact.bonus, MAX_LOCATION_BONUS);
  assert.equal(exact.distanceKm, 0);

  const far = calculateLocationBonus([48.2082, 16.3738], target);
  assert.equal(far.bonus, 0);

  const none = calculateLocationBonus(null, target);
  assert.equal(none.bonus, 0);
  assert.equal(none.distanceKm, null);
});

test("getDailyPhotos is deterministic per dateKey and differs across dates", () => {
  const catalog = JSON.parse(fs.readFileSync(path.join(repoRoot, "zeitreise/data/photos.json"), "utf8"));
  const a1 = getDailyPhotos(catalog, "2026-12-25", 5).map((p) => p.id);
  const a2 = getDailyPhotos(catalog, "2026-12-25", 5).map((p) => p.id);
  const b = getDailyPhotos(catalog, "2026-12-26", 5).map((p) => p.id);

  assert.deepEqual(a1, a2);
  assert.equal(a1.length, 5);
  assert.equal(new Set(a1).size, 5);
  assert.notDeepEqual(a1, b);
  assert.equal(getDailyNumber("2026-12-25", "2026-12-25"), 1);
  assert.equal(getDailyNumber("2026-12-27", "2026-12-25"), 3);
});

test("duel codes normalize, generate valid 6-char codes, and produce deterministic photo decks", () => {
  assert.equal(normalizeDuelCode("tr-84k2"), "TR84K2");
  assert.equal(normalizeDuelCode("TR 84 K2"), "TR84K2");
  assert.equal(normalizeDuelCode("invalid"), null);
  assert.equal(normalizeDuelCode("OOOOOO"), null);

  const generated = generateDuelCode();
  assert.equal(normalizeDuelCode(generated), generated);

  const catalog = JSON.parse(fs.readFileSync(path.join(repoRoot, "zeitreise/data/photos.json"), "utf8"));
  const d1 = getDuelPhotos(catalog, "TR-84K2", 5).map((p) => p.id);
  const d2 = getDuelPhotos(catalog, "tr84k2", 5).map((p) => p.id);
  const d3 = getDuelPhotos(catalog, "AB23CD", 5).map((p) => p.id);
  assert.deepEqual(d1, d2);
  assert.equal(d1.length, 5);
  assert.notDeepEqual(d1, d3);

  const share = buildShareText({
    mode: "duel",
    duelCode: "TR84K2",
    rounds: [{ diff: 0 }, { diff: 2 }, { diff: 10 }, { diff: 0 }, { diff: 30 }],
    totalScore: 19400,
    maxScore: 25000
  });
  assert.ok(share.includes("Duell (TR84K2)"));
  assert.ok(share.includes("https://terfens.me/zeitreise.html?duel=TR84K2"));
});

test("buildShareText formats score and emoji summary cleanly", () => {
  assert.equal(scoreEmoji(0), "🟩");
  assert.equal(scoreEmoji(3), "🟨");
  assert.equal(scoreEmoji(10), "🟧");
  assert.equal(scoreEmoji(25), "🟥");

  const text = buildShareText({
    mode: "daily",
    dailyNumber: 1,
    dateKey: "2026-12-25",
    rounds: [{ diff: 0 }, { diff: 3 }, { diff: 0 }, { diff: 12 }, { diff: 30 }],
    totalScore: 21850,
    maxScore: 25000
  });
  assert.ok(text.includes("Terfens Zeitreise #1"));
  assert.ok(text.includes("🟩🟨🟩🟧🟥"));
  assert.ok(text.includes("https://terfens.me/zeitreise.html"));
});

test("validatePhotosCatalog passes for zeitreise/data/photos.json and rejects invalid entries", () => {
  const catalog = JSON.parse(fs.readFileSync(path.join(repoRoot, "zeitreise/data/photos.json"), "utf8"));
  const existsFn = (relPath) => fs.existsSync(path.join(repoRoot, relPath));
  const okRes = validatePhotosCatalog(catalog, existsFn);
  assert.equal(okRes.ok, true, `unexpected errors: ${okRes.errors.join("; ")}`);

  const badRes = validatePhotosCatalog([
    { id: "BAD ID", title: "", year: 1700, location: "X", story: "Y", credit: "Z", image: "missing.webp" }
  ], () => false);
  assert.equal(badRes.ok, false);
  assert.ok(badRes.errors.length >= 4);
});

test("selectDiversePhotos prioritizes distinct locations and years and filterPhotosByLocation filters cleanly", () => {
  const sample = [
    { id: "a1", location: "Terfens Dorf", year: 2016 },
    { id: "a2", location: "Terfens Dorf", year: 2016 },
    { id: "a3", location: "Terfens Dorf", year: 2011 },
    { id: "b1", location: "Vomperbach", year: 2016 },
    { id: "b2", location: "Vomperbach", year: 2012 },
    { id: "c1", location: "Maria Larch", year: 2010 },
    { id: "d1", location: "Weißlahn & Mitterhart", year: 2013 },
    { id: "e1", location: "Umlberg & Ganalm", year: 2014 }
  ];

  const picked = selectDiversePhotos(sample, 5);
  assert.equal(picked.length, 5);
  assert.equal(new Set(picked.map((p) => p.location)).size, 5);
  assert.equal(new Set(picked.map((p) => p.year)).size, 5);

  assert.equal(filterPhotosByLocation(sample, "all").length, sample.length);
  assert.equal(filterPhotosByLocation(sample, "").length, sample.length);
  assert.equal(filterPhotosByLocation(sample, "Terfens Dorf").length, 3);
  assert.equal(filterPhotosByLocation(sample, "Vomperbach").length, 2);
});

test("photos.json includes at least 12 valid Damals-vs.-Heute comparison pairs", () => {
  const catalog = JSON.parse(fs.readFileSync(path.join(repoRoot, "zeitreise/data/photos.json"), "utf8"));
  const pairs = catalog.filter((p) => typeof p.todayImage === "string" && p.todayImage.trim().length > 0);
  assert.ok(pairs.length >= 12, `expected at least 12 comparison pairs, got ${pairs.length}`);

  for (const pair of pairs) {
    assert.notEqual(pair.todayImage, pair.image, `${pair.id}: todayImage must differ from image`);
    const cleanRel = pair.todayImage.split("#")[0].split("?")[0].replace(/^\//, "");
    assert.equal(
      fs.existsSync(path.join(repoRoot, cleanRel)),
      true,
      `${pair.id}: todayImage file missing (${pair.todayImage})`
    );
  }
});

