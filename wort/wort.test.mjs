import assert from "node:assert/strict";
import test from "node:test";
import {
  WORD_BANK,
  buildShareText,
  computeKeyboardStates,
  computeNextWortStats,
  evaluateGuess,
  getDailyWord,
  validateWordBank
} from "./engine.mjs";

test("WORD_BANK passes validation with >= 60 unique 5-letter words", () => {
  const res = validateWordBank(WORD_BANK);
  assert.equal(res.ok, true, `unexpected errors: ${res.errors.join("; ")}`);
  assert.ok(WORD_BANK.length >= 60, `expected >= 60 words, got ${WORD_BANK.length}`);
});

test("evaluateGuess handles exact matches, absent letters, and duplicate letters accurately", () => {
  assert.deepEqual(evaluateGuess("WIDUM", "WIDUM"), ["correct", "correct", "correct", "correct", "correct"]);
  assert.deepEqual(evaluateGuess("PROST", "WIDUM"), ["absent", "absent", "absent", "absent", "absent"]);
  // target EICHE has two E's (index 0, 4); guess FEIER has two E's (index 1, 3) -> both present
  assert.deepEqual(evaluateGuess("FEIER", "EICHE"), ["absent", "present", "present", "present", "absent"]);
  // target EICHE (E at 0, 4); guess EBENN -> first E correct, second E present
  assert.deepEqual(evaluateGuess("EEEEE", "EICHE"), ["correct", "absent", "absent", "absent", "correct"]);
  // target ALPEN; guess APFEL -> A correct, P present, F absent, E correct, L present
  assert.deepEqual(evaluateGuess("APFEL", "ALPEN"), ["correct", "present", "absent", "correct", "present"]);
});

test("computeKeyboardStates upgrades absent -> present -> correct without downgrading", () => {
  const states = computeKeyboardStates(["PROST", "WIDUM"], "WIDUM");
  assert.equal(states.P, "absent");
  assert.equal(states.W, "correct");
  assert.equal(states.M, "correct");

  const dupStates = computeKeyboardStates(["EEEEE", "EICHE"], "EICHE");
  assert.equal(dupStates.E, "correct");
});

test("getDailyWord is deterministic per dateKey and differs across consecutive days", () => {
  const a1 = getDailyWord("2026-12-26");
  const a2 = getDailyWord("2026-12-26");
  const b = getDailyWord("2026-12-27");
  assert.equal(a1.word, a2.word);
  assert.equal(a1.dayNumber, 1);
  assert.equal(b.dayNumber, 2);
  assert.notEqual(a1.word, b.word);
});

test("computeNextWortStats tracks streaks, maxStreak, and attempt distribution", () => {
  const s1 = computeNextWortStats(null, { won: true, attempts: 3, dateKey: "2026-12-26" });
  assert.equal(s1.played, 1);
  assert.equal(s1.won, 1);
  assert.equal(s1.currentStreak, 1);
  assert.equal(s1.maxStreak, 1);
  assert.equal(s1.dist[2], 1);

  const s2 = computeNextWortStats(s1, { won: true, attempts: 2, dateKey: "2026-12-27" });
  assert.equal(s2.currentStreak, 2);
  assert.equal(s2.maxStreak, 2);
  assert.equal(s2.dist[1], 1);

  const s3 = computeNextWortStats(s2, { won: false, attempts: 6, dateKey: "2026-12-28" });
  assert.equal(s3.currentStreak, 0);
  assert.equal(s3.maxStreak, 2);

  const s4 = computeNextWortStats(s3, { won: true, attempts: 4, dateKey: "2026-12-30" });
  assert.equal(s4.currentStreak, 1);
  assert.equal(s4.maxStreak, 2);
});

test("buildShareText formats emoji grid and terfens.me/wort.html link cleanly", () => {
  const txt = buildShareText({
    dayNumber: 1,
    dateKey: "2026-12-26",
    guesses: ["PROST", "WIDUM"],
    target: "WIDUM",
    won: true
  });
  assert.ok(txt.includes("Terfens-Wort #1 (2026-12-26) 2/6"));
  assert.ok(txt.includes("⬛⬛⬛⬛⬛"));
  assert.ok(txt.includes("🟩🟩🟩🟩🟩"));
  assert.ok(txt.includes("https://terfens.me/wort.html"));
});
