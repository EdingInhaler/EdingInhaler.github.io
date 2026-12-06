import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const ROOT = process.cwd();
const HTML_FILES = [
  "index.html",
  "ausfluege.html",
  "geschichte.html",
  "galerie.html",
  "impressum.html",
  "datenschutz.html",
  "404.html",
  "admin.html"
];
const PUBLIC_HTML = HTML_FILES.filter((f) => f !== "admin.html");

function fail(msg) {
  console.error(`FAIL: ${msg}`);
  process.exitCode = 1;
}

function assertExists(relPath, context) {
  const clean = relPath.split("#")[0].split("?")[0].replace(/^\//, "");
  if (!clean) return;
  const full = path.join(ROOT, clean);
  if (!fs.existsSync(full)) {
    fail(`${context}: fehlende Datei "${relPath}" (${full})`);
  }
}

// 1. JS-Syntax prüfen
for (const jsFile of ["script.js", "sw.js"]) {
  execFileSync(process.execPath, ["--check", jsFile], { stdio: "inherit" });
}
console.log("OK: JS syntax check passed (script.js, sw.js)");

// 2. HTML-Struktur, Überschriften, Assets & Links prüfen
for (const file of HTML_FILES) {
  const html = fs.readFileSync(path.join(ROOT, file), "utf8");

  // Genau ein <h1> und keine Überschriftensprünge
  const headings = Array.from(html.matchAll(/<h([1-6])\b[^>]*>/gi)).map((m) => Number(m[1]));
  const h1Count = headings.filter((n) => n === 1).length;
  if (h1Count !== 1) {
    fail(`${file}: erwartet genau 1 <h1>, gefunden ${h1Count}`);
  }
  for (let i = 1; i < headings.length; i += 1) {
    if (headings[i] > headings[i - 1] + 1) {
      fail(`${file}: Überschriftensprung von <h${headings[i - 1]}> auf <h${headings[i]}>`);
    }
  }

  // Lokale src, data-full-url, srcset & href prüfen
  for (const m of html.matchAll(/\b(?:src|data-full-url)="([^"]+)"/gi)) {
    const val = m[1];
    if (/^(https?:|data:|mailto:|tel:|#)/i.test(val)) continue;
    assertExists(val, `${file} src`);
  }

  for (const m of html.matchAll(/\bsrcset="([^"]+)"/gi)) {
    for (const part of m[1].split(",")) {
      const url = part.trim().split(/\s+/)[0];
      if (url && !/^(https?:|data:)/i.test(url)) {
        assertExists(url, `${file} srcset`);
      }
    }
  }

  for (const m of html.matchAll(/\bhref="([^"]+)"/gi)) {
    const val = m[1];
    if (/^(https?:|data:|mailto:|tel:|#)/i.test(val)) continue;
    assertExists(val, `${file} href`);
  }

  if (file !== "admin.html") {
    for (const reqRef of ["manifest.webmanifest", "apple-touch-icon.png", "theme-color", "ausfluege.html", "impressum.html", "datenschutz.html"]) {
      if (!html.includes(reqRef)) {
        fail(`${file}: erwarteter Verweis "${reqRef}" fehlt`);
      }
    }
    if (/data-wiki-(?:file|query)/i.test(html)) {
      fail(`${file}: veraltetes data-wiki-* Attribut gefunden`);
    }
  }

  if (file === "index.html") {
    if (/<iframe\b/i.test(html)) {
      fail("index.html: statisches <iframe> verstößt gegen Zwei-Klick-Schutz");
    }
    const ldMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/i);
    if (!ldMatch) {
      fail("index.html: JSON-LD Block fehlt");
    } else {
      try {
        JSON.parse(ldMatch[1]);
      } catch (err) {
        fail(`index.html: ungültiges JSON-LD (${err.message})`);
      }
    }
  }
}
console.log(`OK: HTML structure, headings, and local assets verified across ${HTML_FILES.length} files`);

// 3. manifest.webmanifest prüfen
try {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "manifest.webmanifest"), "utf8"));
  if (!manifest.name || !manifest.short_name || !Array.isArray(manifest.icons) || !manifest.icons.length) {
    fail("manifest.webmanifest: unvollständige Pflichtfelder");
  }
  for (const icon of manifest.icons) {
    assertExists(icon.src, "manifest.webmanifest icon");
  }
  console.log("OK: manifest.webmanifest valid");
} catch (err) {
  fail(`manifest.webmanifest: ungültiges JSON (${err.message})`);
}

// 4. sitemap.xml & robots.txt prüfen
const sitemap = fs.readFileSync(path.join(ROOT, "sitemap.xml"), "utf8");
const locs = Array.from(sitemap.matchAll(/<loc>(.*?)<\/loc>/g)).map((m) => m[1].trim());
for (const expected of [
  "https://terfens.me/",
  "https://terfens.me/ausfluege.html",
  "https://terfens.me/geschichte.html",
  "https://terfens.me/galerie.html",
  "https://terfens.me/impressum.html",
  "https://terfens.me/datenschutz.html"
]) {
  if (!locs.includes(expected)) {
    fail(`sitemap.xml: erwartete URL "${expected}" fehlt`);
  }
}
if (locs.some((u) => u.includes("admin.html") || u.includes("404.html"))) {
  fail("sitemap.xml: admin.html oder 404.html darf nicht in Sitemap stehen");
}

const robots = fs.readFileSync(path.join(ROOT, "robots.txt"), "utf8");
if (!robots.includes("Disallow: /admin.html") || !robots.includes("Sitemap: https://terfens.me/sitemap.xml")) {
  fail("robots.txt: erwartete Disallow-/Sitemap-Regeln fehlen");
}
console.log("OK: sitemap.xml and robots.txt valid");

// 5. Service Worker Precache-Liste prüfen
const swCode = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
const precacheMatch = swCode.match(/PRECACHE_URLS\s*=\s*(\[[\s\S]*?\]);/);
if (!precacheMatch) {
  fail("sw.js: PRECACHE_URLS nicht gefunden");
} else {
  const urls = JSON.parse(precacheMatch[1]);
  for (const u of urls) {
    assertExists(u === "/" ? "index.html" : u, "sw.js PRECACHE_URLS");
  }
  if (!urls.includes("/ausfluege.html")) {
    fail("sw.js: /ausfluege.html fehlt in PRECACHE_URLS");
  }
  console.log(`OK: sw.js PRECACHE_URLS verified (${urls.length} entries)`);
}

// 6. JS-Logik-Unit-Tests via vm
const scriptCode = fs.readFileSync(path.join(ROOT, "script.js"), "utf8");
const ctx = vm.createContext({
  window: {
    location: { hostname: "localhost", protocol: "http:", pathname: "/" },
    matchMedia: () => ({ matches: false }),
    addEventListener: () => {}
  },
  document: {
    documentElement: { classList: { add: () => {} }, setAttribute: () => {}, getAttribute: () => "dark" },
    body: { dataset: {} },
    addEventListener: () => {},
    querySelectorAll: () => [],
    querySelector: () => null
  },
  navigator: { userAgent: "Node" },
  localStorage: { getItem: () => null, setItem: () => {} },
  sessionStorage: { getItem: () => null, setItem: () => {} },
  Intl,
  console
});
vm.runInContext(scriptCode, ctx);

const unitOk = vm.runInContext(`(() => {
  if (TRACKER_CONFIG.ANONYMIZE_IP !== true) throw new Error("ANONYMIZE_IP muss true sein");
  const ipCases = [
    ["192.168.12.34", "192.168.12.0"],
    ["2001:0db8:85a3:0000:0000:8a2e:0370:7334", "2001:db8:85a3::"],
    ["2a02:8109::1234", "2a02:8109:0::"],
    ["::ffff:192.0.2.128", "::ffff:192.0.2.0"],
    ["Unbekannt", "Unbekannt"]
  ];
  for (const [inp, exp] of ipCases) {
    const got = anonymizeIp(inp);
    if (got !== exp) throw new Error("anonymizeIp(" + inp + ") = " + got + ", erwartet " + exp);
  }
  const greetings = [
    buildIpGreeting({ countryCode: "AT", region: localizeRegion("Tyrol"), country: "Österreich" }),
    buildIpGreeting({ countryCode: "AT", region: localizeRegion("Burgenland"), country: "Österreich" }),
    buildIpGreeting({ countryCode: "AT", region: localizeRegion("Styria"), country: "Österreich" }),
    buildIpGreeting({ countryCode: "CH", region: "", country: localizeCountry("CH", "Switzerland") }),
    buildIpGreeting({ countryCode: "US", region: "", country: localizeCountry("US", "United States") }),
    buildIpGreeting({ countryCode: "GB", region: "", country: localizeCountry("GB", "United Kingdom") }),
    buildIpGreeting({ countryCode: "NL", region: "", country: localizeCountry("NL", "Netherlands") }),
    buildIpGreeting({ countryCode: "", region: "", country: "Unbekannt" })
  ];
  for (const g of greetings) {
    if (/welcome|tyrol|austria|united|switzerland/i.test(g)) {
      throw new Error("Englischer Text in Begrüßung: " + g);
    }
  }
  if (escapeHtml('<a "x">') !== '&lt;a &quot;x&quot;&gt;') throw new Error("escapeHtml fehlerhaft");
  if (describeWeatherCode(0).icon !== "sun" || describeWeatherCode(63).label !== "Regen" || describeWeatherCode(95).icon !== "storm") {
    throw new Error("describeWeatherCode fehlerhaft");
  }
  return true;
})()`, ctx);

if (unitOk) {
  console.log("OK: script.js unit tests passed");
}

if (process.exitCode) {
  process.exit(process.exitCode);
}
