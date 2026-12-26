import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  buildAnnualIcsFile,
  buildIcsFile,
  formatCountdownSummary,
  formatRelativeDays,
  getCountdownParts,
  getEasterSunday,
  getUpcomingEvents,
  getYearProgress,
  resolveEventOccurrence,
  validateEventsCatalog,
  viennaDateToUtcMs
} from "./engine.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const catalog = JSON.parse(fs.readFileSync(path.join(__dirname, "data/events.json"), "utf8"));

test("getEasterSunday computes accurate Gregorian Easter dates for 2025–2028", () => {
  assert.deepEqual(getEasterSunday(2025), { year: 2025, month: 4, day: 20 });
  assert.deepEqual(getEasterSunday(2026), { year: 2026, month: 4, day: 5 });
  assert.deepEqual(getEasterSunday(2027), { year: 2027, month: 3, day: 28 });
  assert.deepEqual(getEasterSunday(2028), { year: 2028, month: 4, day: 16 });
});

test("viennaDateToUtcMs handles CET (winter) and CEST (summer) accurately", () => {
  // Winter: 2027-01-01 00:00:00 CET (UTC+1) === 2026-12-31T23:00:00.000Z
  assert.equal(new Date(viennaDateToUtcMs(2027, 1, 1, 0, 0, 0)).toISOString(), "2026-12-31T23:00:00.000Z");
  // Summer: 2026-06-21 12:00:00 CEST (UTC+2) === 2026-06-21T10:00:00.000Z
  assert.equal(new Date(viennaDateToUtcMs(2026, 6, 21, 12, 0, 0)).toISOString(), "2026-06-21T10:00:00.000Z");
});

test("events/data/events.json passes validation with >= 15 authentic events", () => {
  const res = validateEventsCatalog(catalog);
  assert.equal(res.ok, true, `unexpected validation errors: ${res.errors.join("; ")}`);
  assert.ok(catalog.length >= 15, `expected >= 15 events, got ${catalog.length}`);

  const bad = validateEventsCatalog([{ id: "BAD ID", title: "", category: "nope", rule: { type: "magic" } }]);
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.length >= 4);
});

test("Silvester, New Year celebration mode, and rollover work across year boundaries", () => {
  const silvesterDef = catalog.find((e) => e.id === "silvester");
  assert.ok(silvesterDef);

  // 26.12.2026 10:00 CET -> Silvester targets 01.01.2027 00:00 CET
  const dec26 = new Date("2026-12-26T10:00:00+01:00");
  const dec26Sil = resolveEventOccurrence(silvesterDef, dec26);
  assert.equal(dec26Sil.targetYear, 2027);
  assert.equal(dec26Sil.isLiveCelebration, false);
  assert.equal(dec26Sil.daysUntil, 6);
  const dec26Parts = getCountdownParts(dec26Sil.targetMs, dec26.getTime());
  assert.equal(dec26Parts.days, 5);
  assert.equal(dec26Parts.hours, 14);
  assert.equal(dec26Parts.minutes, 0);
  assert.equal(getUpcomingEvents(catalog, dec26)[0].id, "silvester");

  // 01.01.2027 00:05 CET -> Live celebration mode!
  const jan1 = new Date("2027-01-01T00:05:00+01:00");
  const jan1Sil = resolveEventOccurrence(silvesterDef, jan1);
  assert.equal(jan1Sil.targetYear, 2027);
  assert.equal(jan1Sil.isLiveCelebration, true);
  assert.equal(formatRelativeDays(jan1Sil.daysUntil, jan1Sil.isToday, jan1Sil.isLiveCelebration), "Jetzt live!");
  assert.equal(getUpcomingEvents(catalog, jan1)[0].id, "silvester");

  // 02.01.2027 10:00 CET -> Rolls over to 2028, Heilige Drei Könige is next!
  const jan2 = new Date("2027-01-02T10:00:00+01:00");
  const jan2Sil = resolveEventOccurrence(silvesterDef, jan2);
  assert.equal(jan2Sil.targetYear, 2028);
  assert.equal(jan2Sil.isLiveCelebration, false);
  assert.equal(getUpcomingEvents(catalog, jan2)[0].id, "heilige-drei-koenige");
});

test("movable Tyrolean holidays like Herz-Jesu-Sonntag resolve accurately", () => {
  const herzJesu = catalog.find((e) => e.id === "herz-jesu-bergfeuer");
  assert.ok(herzJesu);

  const occ2026 = resolveEventOccurrence(herzJesu, new Date("2026-01-10T12:00:00+01:00"));
  assert.equal(occ2026.targetYear, 2026);
  assert.equal(occ2026.targetMonth, 6);
  assert.equal(occ2026.targetDay, 14);

  const occ2027 = resolveEventOccurrence(herzJesu, new Date("2026-06-15T12:00:00+02:00"));
  assert.equal(occ2027.targetYear, 2027);
  assert.equal(occ2027.targetMonth, 6);
  assert.equal(occ2027.targetDay, 6);
});

test("getYearProgress reports sane Vienna year percentage", () => {
  const p = getYearProgress(new Date("2026-12-26T00:00:00+01:00"));
  assert.equal(p.year, 2026);
  assert.ok(p.percent > 98 && p.percent < 99);
  assert.ok(p.permille > 980 && p.permille < 990);
});

test("formatCountdownSummary aligns pill text precisely with live countdown parts", () => {
  assert.equal(formatCountdownSummary({ days: 5, hours: 12, minutes: 3, seconds: 1, finished: false }), "Noch 5 Tage · 12 Std.");
  assert.equal(formatCountdownSummary({ days: 1, hours: 2, minutes: 0, seconds: 0, finished: false }), "Noch 1 Tag · 2 Std.");
  assert.equal(formatCountdownSummary({ days: 0, hours: 4, minutes: 15, seconds: 0, finished: false }), "Noch 4 Std. · 15 Min.");
  assert.equal(formatCountdownSummary({ days: 0, hours: 0, minutes: 7, seconds: 42, finished: false }), "Noch 7 Min. · 42 Sek.");
  assert.equal(formatCountdownSummary({ days: 0, hours: 0, minutes: 0, seconds: 0, finished: true }), "Heute");
  assert.equal(formatCountdownSummary({ days: 0, hours: 0, minutes: 0, seconds: 0, finished: true }, true), "Jetzt live!");
});

test("buildIcsFile and buildAnnualIcsFile produce valid RFC 5545 VCALENDAR output", () => {
  const now = new Date("2026-12-26T10:00:00+01:00");
  const silvester = resolveEventOccurrence(catalog.find((e) => e.id === "silvester"), now);
  const ics = buildIcsFile(silvester, now);
  assert.ok(ics.includes("BEGIN:VCALENDAR\r\n"));
  assert.ok(ics.includes("BEGIN:VEVENT\r\n"));
  assert.ok(ics.includes("DTSTART:20261231T230000Z\r\n"));
  assert.ok(ics.includes("SUMMARY:Silvester & Neujahrswechsel\r\n"));
  assert.ok(ics.includes("END:VEVENT\r\n"));
  assert.ok(ics.includes("END:VCALENDAR\r\n"));

  const allUpcoming = getUpcomingEvents(catalog, now);
  const annualIcs = buildAnnualIcsFile(allUpcoming, now);
  assert.equal((annualIcs.match(/BEGIN:VEVENT/g) || []).length, allUpcoming.length);
  assert.equal((annualIcs.match(/END:VEVENT/g) || []).length, allUpcoming.length);
  assert.ok(annualIcs.includes("X-WR-CALNAME:Terfens Events & Feiertage\r\n"));

  const escapedEvent = resolveEventOccurrence({
    id: "test-esc",
    title: "Fest, Musik; Tanz",
    category: "feiern",
    location: "Dorfplatz, Mitte",
    description: "Zeile 1\nZeile 2",
    rule: { type: "fixed", month: 5, day: 1 }
  }, now);
  const ics2 = buildIcsFile(escapedEvent, now);
  assert.ok(ics2.includes("SUMMARY:Fest\\, Musik\\; Tanz\r\n"));
  assert.ok(ics2.includes("DTSTART;VALUE=DATE:20270501\r\n"));
  assert.ok(ics2.includes("Zeile 1\\nZeile 2"));
});
