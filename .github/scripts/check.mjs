import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const ROOT = process.cwd();
const HTML_FILES = [
  "index.html",
  "ortsteile.html",
  "ausfluege.html",
  "geschichte.html",
  "galerie.html",
  "events.html",
  "ki.html",
  "gta.html",
  "guessr.html",
  "zeitreise.html",
  "quiz.html",
  "wort.html",
  "impressum.html",
  "datenschutz.html",
  "404.html",
  "offline.html",
  "admin.html"
];
const INDEXABLE_HTML = [
  "index.html",
  "ortsteile.html",
  "ausfluege.html",
  "geschichte.html",
  "galerie.html",
  "events.html",
  "ki.html",
  "gta.html",
  "guessr.html",
  "zeitreise.html",
  "quiz.html",
  "wort.html",
  "impressum.html",
  "datenschutz.html"
];
const TRACKER_EXCLUDED_HTML = [
  "events.html",
  "ki.html",
  "gta.html",
  "zeitreise.html",
  "quiz.html",
  "wort.html",
  "impressum.html",
  "datenschutz.html",
  "404.html",
  "offline.html",
  "admin.html"
];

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

function collectIds(html) {
  const ids = [];
  for (const m of html.matchAll(/\bid="([^"]+)"/gi)) {
    ids.push(m[1]);
  }
  return new Set(ids);
}

// 1. JS-Syntax prüfen
const JS_FILES = ["script.js", "sw.js", "theme-init.js", "admin.js", "events.js", "ki.js", "gta.js", "guessr.js", "zeitreise.js", "quiz.js", "wort.js", "events/engine.mjs", "ki/engine.mjs", "gta/engine.mjs", "gta/renderer3d.mjs", "zeitreise/engine.mjs", "wort/engine.mjs"];
for (const jsFile of JS_FILES) {
  execFileSync(process.execPath, ["--check", jsFile], { stdio: "inherit" });
}
console.log(`OK: JS syntax check passed (${JS_FILES.join(", ")})`);

// Alle HTML-Dateien und ihre IDs vorladen (für Cross-Page-#Anker-Prüfung)
const htmlByFile = new Map();
const idsByFile = new Map();
for (const file of HTML_FILES) {
  const content = fs.readFileSync(path.join(ROOT, file), "utf8");
  htmlByFile.set(file, content);

  const idList = Array.from(content.matchAll(/\bid="([^"]+)"/gi)).map((m) => m[1]);
  const seen = new Set();
  for (const id of idList) {
    if (seen.has(id)) {
      fail(`${file}: doppelte ID "${id}"`);
    }
    seen.add(id);
  }
  idsByFile.set(file, collectIds(content));
}

// 2. HTML-Struktur, Überschriften, CSP, SEO, Anker & Assets prüfen
for (const file of HTML_FILES) {
  const html = htmlByFile.get(file);

  if (!/<html\b[^>]*\blang="de-AT"/i.test(html)) {
    fail(`${file}: <html lang="de-AT"> fehlt`);
  }

  if (!/<meta\s+http-equiv="Content-Security-Policy"/i.test(html)) {
    fail(`${file}: Content-Security-Policy Meta-Tag fehlt`);
  }

  if (!/<meta\s+name="referrer"/i.test(html)) {
    fail(`${file}: Referrer-Policy Meta-Tag fehlt`);
  }

  if (/<iframe\b/i.test(html)) {
    fail(`${file}: statisches <iframe> verstößt gegen Zwei-Klick-Schutz`);
  }

  if (/\bstyle="/i.test(html)) {
    fail(`${file}: Inline style="..." verstößt gegen strikte CSP`);
  }

  if (/<style\b/i.test(html)) {
    fail(`${file}: Inline <style> verstößt gegen strikte CSP`);
  }

  for (const sm of html.matchAll(/<script\b([^>]*)>/gi)) {
    const attrs = sm[1];
    const isJsonLd = /type="application\/ld\+json"/i.test(attrs);
    const hasSrc = /\bsrc="/i.test(attrs);
    if (!isJsonLd && !hasSrc) {
      fail(`${file}: Inline <script> ohne src/JSON-LD verstößt gegen strikte CSP`);
    }
  }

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

  // Alle <img> prüfen (alt-Attribut & keine ° C Fehler)
  for (const imgTag of html.matchAll(/<img\b[^>]*>/gi)) {
    if (!/\balt="[^"]+"/i.test(imgTag[0])) {
      fail(`${file}: <img> ohne aussagekräftiges alt-Attribut (${imgTag[0].slice(0, 60)})`);
    }
  }

  if (/data-wiki-(?:file|query)/i.test(html)) {
    fail(`${file}: veraltetes data-wiki-* Attribut gefunden`);
  }
  if (/Public Domain\)\s*\(Wikimedia/i.test(html)) {
    fail(`${file}: doppelte Klammerung "(Public Domain) (Wikimedia)" gefunden`);
  }
  if (/&deg;\s+C\b|°\s+C\b/.test(html)) {
    fail(`${file}: fehlerhaftes Leerzeichen in Temperatureinheit "° C"`);
  }
  if (/\bS4\/S5\b|\bS4 und S5\b|Teruines|Terfnes/.test(html)) {
    fail(`${file}: überholte Faktenangabe (S4/S5 oder Teruines/Terfnes) gefunden`);
  }

  // Alle target="_blank" auf rel="noopener noreferrer" prüfen
  for (const am of html.matchAll(/<a\b[^>]*\btarget="_blank"[^>]*>/gi)) {
    const tag = am[0];
    if (!/\brel="[^"]*\bnoopener\b[^"]*\bnoreferrer\b[^"]*"/i.test(tag)) {
      fail(`${file}: target="_blank" Link ohne rel="noopener noreferrer" (${tag})`);
    }
  }

  // Lokale src, data-full-url, srcset & href prüfen inkl. #Anker-Ziele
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
    if (/^(https?:|data:|mailto:|tel:)/i.test(val)) continue;
    if (val.startsWith("#")) {
      const frag = decodeURIComponent(val.slice(1));
      if (frag && !idsByFile.get(file)?.has(frag)) {
        fail(`${file}: fehlendes Anker-Ziel "#${frag}"`);
      }
      continue;
    }
    assertExists(val, `${file} href`);
    const [targetPath, frag] = val.split("#");
    const targetFile = targetPath.split("?")[0].replace(/^\//, "");
    if (frag && idsByFile.has(targetFile) && !idsByFile.get(targetFile).has(decodeURIComponent(frag))) {
      fail(`${file}: fehlendes Cross-Page-Anker-Ziel "${val}"`);
    }
  }

  if (TRACKER_EXCLUDED_HTML.includes(file) && !/<body\b[^>]*\bdata-no-tracker="true"/i.test(html)) {
    fail(`${file}: data-no-tracker="true" auf <body> fehlt`);
  }

  if (file !== "admin.html") {
    for (const reqRef of ["manifest.webmanifest", "apple-touch-icon.png", "theme-color", "theme-init.js", "ortsteile.html", "ausfluege.html", "impressum.html", "datenschutz.html"]) {
      if (!html.includes(reqRef)) {
        fail(`${file}: erwarteter Verweis "${reqRef}" fehlt`);
      }
    }
    if (!html.includes('href="https://github.com/EdingInhaler"')) {
      fail(`${file}: GitHub-Profil-Link (@EdingInhaler) fehlt im Footer`);
    }
  }

  if (INDEXABLE_HTML.includes(file)) {
    for (const seoTag of [
      /<title>[^<]+<\/title>/i,
      /<meta\s+name="description"\s+content="[^"]+"/i,
      /<link\s+rel="canonical"\s+href="https:\/\/terfens\.me\//i,
      /<meta\s+property="og:site_name"\s+content="terfens\.me"/i,
      /<meta\s+property="og:title"\s+content="[^"]+"/i,
      /<meta\s+property="og:description"\s+content="[^"]+"/i,
      /<meta\s+property="og:url"\s+content="https:\/\/terfens\.me\//i,
      /<meta\s+property="og:image"\s+content="https:\/\/terfens\.me\/assets\/img\/og-terfens\.jpg"/i,
      /<meta\s+name="twitter:card"\s+content="summary_large_image"/i
    ]) {
      if (!seoTag.test(html)) {
        fail(`${file}: SEO-/OG-Tag fehlt (${seoTag})`);
      }
    }

    const ldMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/i);
    if (!ldMatch) {
      fail(`${file}: JSON-LD Block fehlt`);
    } else {
      try {
        JSON.parse(ldMatch[1]);
      } catch (err) {
        fail(`${file}: ungültiges JSON-LD (${err.message})`);
      }
    }
  } else {
    if (!/<meta\s+name="robots"\s+content="noindex/i.test(html)) {
      fail(`${file}: noindex Meta-Tag fehlt`);
    }
  }
}
console.log(`OK: HTML structure, CSP, SEO, anchors, headings, and assets verified across ${HTML_FILES.length} files`);

// 3. manifest.webmanifest prüfen
try {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "manifest.webmanifest"), "utf8"));
  if (!manifest.id || !manifest.name || !manifest.short_name || !Array.isArray(manifest.icons) || manifest.icons.length < 4) {
    fail("manifest.webmanifest: unvollständige Pflichtfelder oder getrennte Icons fehlen");
  }
  const purposes = new Set();
  for (const icon of manifest.icons) {
    assertExists(icon.src, "manifest.webmanifest icon");
    if (String(icon.purpose || "").includes("any maskable")) {
      fail("manifest.webmanifest: any und maskable dürfen nicht kombiniert werden");
    }
    purposes.add(icon.purpose);
  }
  if (!purposes.has("any") || !purposes.has("maskable")) {
    fail("manifest.webmanifest: getrennte any- und maskable-Icons erforderlich");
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
  "https://terfens.me/ortsteile.html",
  "https://terfens.me/ausfluege.html",
  "https://terfens.me/geschichte.html",
  "https://terfens.me/galerie.html",
  "https://terfens.me/events.html",
  "https://terfens.me/ki.html",
  "https://terfens.me/gta.html",
  "https://terfens.me/guessr.html",
  "https://terfens.me/zeitreise.html",
  "https://terfens.me/quiz.html",
  "https://terfens.me/wort.html",
  "https://terfens.me/impressum.html",
  "https://terfens.me/datenschutz.html"
]) {
  if (!locs.includes(expected)) {
    fail(`sitemap.xml: erwartete URL "${expected}" fehlt`);
  }
}
if (locs.some((u) => u.includes("admin.html") || u.includes("404.html") || u.includes("offline.html"))) {
  fail("sitemap.xml: admin.html, 404.html oder offline.html darf nicht in Sitemap stehen");
}

const robots = fs.readFileSync(path.join(ROOT, "robots.txt"), "utf8");
if (
  /\/admin/i.test(robots) ||
  !robots.includes("Sitemap: https://terfens.me/sitemap.xml")
) {
  fail("robots.txt: darf /admin nicht verraten und muss Sitemap enthalten");
}
console.log("OK: sitemap.xml and robots.txt valid");

// 5. Service Worker Precache-Liste & Datenschutz-Sync prüfen
const swCode = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
const cacheNameMatch = swCode.match(/CACHE_NAME\s*=\s*"(terfens-static-v\d+)"/);
if (!cacheNameMatch) {
  fail("sw.js: CACHE_NAME muss dem Format terfens-static-v<N> entsprechen");
}
const currentCacheName = cacheNameMatch[1];
const datenschutzHtml = fs.readFileSync(path.join(ROOT, "datenschutz.html"), "utf8");
if (!datenschutzHtml.includes(currentCacheName)) {
  fail(`datenschutz.html: Cache-Name muss mit sw.js (${currentCacheName}) übereinstimmen`);
}
const scriptSrc = fs.readFileSync(path.join(ROOT, "script.js"), "utf8");
if (/<img\b[^>]*\bsrc=""/i.test(scriptSrc)) {
  fail("script.js: darf kein <img src=\"\"> erzeugen");
}
const precacheMatch = swCode.match(/PRECACHE_URLS\s*=\s*(\[[\s\S]*?\]);/);
if (!precacheMatch) {
  fail("sw.js: PRECACHE_URLS nicht gefunden");
} else {
  const urls = JSON.parse(precacheMatch[1]);
  for (const u of urls) {
    assertExists(u === "/" ? "index.html" : u, "sw.js PRECACHE_URLS");
  }
  for (const req of [
    "/index.html",
    "/ortsteile.html",
    "/ausfluege.html",
    "/events.html",
    "/events.css",
    "/events.js",
    "/events/engine.mjs",
    "/events/data/events.json",
    "/ki.html",
    "/ki.css",
    "/ki.js",
    "/ki/engine.mjs",
    "/ki/knowledge.json",
    "/guessr.html",
    "/guessr.css",
    "/guessr.js",
    "/zeitreise.html",
    "/zeitreise.css",
    "/zeitreise.js",
    "/zeitreise/engine.mjs",
    "/zeitreise/data/photos.json",
    "/wort.html",
    "/wort.css",
    "/wort.js",
    "/wort/engine.mjs",
    "/assets/vendor/leaflet/leaflet.css",
    "/assets/vendor/leaflet/leaflet.js",
    "/offline.html",
    "/theme-init.js",
    "/assets/fonts/fraunces-latin.woff2",
    "/assets/fonts/plus-jakarta-sans-latin.woff2"
  ]) {
    if (!urls.includes(req)) {
      fail(`sw.js: ${req} fehlt in PRECACHE_URLS`);
    }
  }
  console.log(`OK: sw.js PRECACHE_URLS verified (${urls.length} entries, ${currentCacheName})`);
}

// 5b. Bildgrößen-Budget prüfen
const imgDir = path.join(ROOT, "assets/img");
let checkedImgCount = 0;
for (const name of fs.readdirSync(imgDir)) {
  const fullPath = path.join(imgDir, name);
  if (!fs.statSync(fullPath).isFile()) continue;
  const size = fs.statSync(fullPath).size;
  let limit = null;
  if (name.endsWith("-640.webp")) limit = 90 * 1024;
  else if (name.endsWith("-1280.webp")) limit = 285 * 1024;
  else if (name.endsWith("-1600.webp")) limit = 260 * 1024;
  else if (name === "og-terfens.jpg") limit = 180 * 1024;
  if (limit !== null) {
    checkedImgCount++;
    if (size > limit) {
      fail(`Bildgröße überschritten: assets/img/${name} (${(size / 1024).toFixed(1)} KB > ${(limit / 1024).toFixed(0)} KB)`);
    }
  }
}
console.log(`OK: image asset budgets verified (${checkedImgCount} assets)`);

// 6. WCAG 2.1 AA Kontrastprüfung für style.css Tokens
function parseThemeVars(css, selectorPattern) {
  const blockMatch = css.match(selectorPattern);
  if (!blockMatch) return {};
  const vars = {};
  for (const m of blockMatch[1].matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
    vars[m[1]] = m[2].trim();
  }
  return vars;
}

function parseColor(val) {
  if (/^#[0-9a-f]{6}$/i.test(val)) {
    const n = parseInt(val.slice(1), 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: 1 };
  }
  const rgba = val.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([0-9.]+)\s*)?\)$/i);
  if (rgba) {
    return {
      r: Number(rgba[1]),
      g: Number(rgba[2]),
      b: Number(rgba[3]),
      a: rgba[4] !== undefined ? Number(rgba[4]) : 1
    };
  }
  throw new Error(`Nicht unterstützte Farbe: ${val}`);
}

function blendColor(fg, bg) {
  const fgC = typeof fg === "string" ? parseColor(fg) : fg;
  const bgC = typeof bg === "string" ? parseColor(bg) : bg;
  return {
    r: Math.round(fgC.r * fgC.a + bgC.r * (1 - fgC.a)),
    g: Math.round(fgC.g * fgC.a + bgC.g * (1 - fgC.a)),
    b: Math.round(fgC.b * fgC.a + bgC.b * (1 - fgC.a)),
    a: 1
  };
}

function contrastRatio(fg, bg) {
  const lum = (c) => {
    const ch = [c.r, c.g, c.b].map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  };
  const l1 = lum(fg);
  const l2 = lum(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

const styleCss = fs.readFileSync(path.join(ROOT, "style.css"), "utf8");
const themes = {
  dark: parseThemeVars(styleCss, /:root,\s*\[data-theme="dark"\]\s*\{([\s\S]*?)\}/),
  light: parseThemeVars(styleCss, /\[data-theme="light"\]\s*\{([\s\S]*?)\}/)
};

for (const [mode, v] of Object.entries(themes)) {
  const white = parseColor("#ffffff");
  const pri = parseColor(v["--bg-primary"]);
  const sec = parseColor(v["--bg-secondary"]);
  const card = parseColor(v["--bg-card"]);
  const elev = parseColor(v["--bg-elevated"]);
  const softElev = blendColor(v["--accent-soft"], elev);

  const checks = [
    ["#fff auf --accent", contrastRatio(white, parseColor(v["--accent"])), 4.5],
    ["#fff auf --accent-hover", contrastRatio(white, parseColor(v["--accent-hover"])), 4.5],
    ["--accent-text auf --bg-card", contrastRatio(parseColor(v["--accent-text"]), card), 4.5],
    ["--accent-text auf --accent-soft/elev", contrastRatio(parseColor(v["--accent-text"]), softElev), 4.5],
    ["--warm-text auf --bg-primary", contrastRatio(parseColor(v["--warm-text"]), pri), 4.5],
    ["--warm-text auf --bg-card", contrastRatio(parseColor(v["--warm-text"]), card), 4.5],
    ["--warm-text auf --bg-elevated", contrastRatio(parseColor(v["--warm-text"]), elev), 4.5],
    ["--text-primary auf --bg-primary", contrastRatio(parseColor(v["--text-primary"]), pri), 4.5],
    ["--text-secondary auf --bg-elevated", contrastRatio(parseColor(v["--text-secondary"]), elev), 4.5],
    ["--text-muted auf --bg-elevated", contrastRatio(parseColor(v["--text-muted"]), elev), 4.5],
    ["--control-border auf --bg-elevated", contrastRatio(parseColor(v["--control-border"]), elev), 3.0],
    ["--danger-text auf --bg-secondary", contrastRatio(parseColor(v["--danger-text"]), sec), 4.5]
  ];
  for (const [label, ratio, minRatio] of checks) {
    if (!(ratio >= minRatio)) {
      fail(`style.css (${mode}): WCAG-Kontrast zu gering für ${label} (${ratio.toFixed(2)}:1 < ${minRatio}:1)`);
    }
  }
}
console.log("OK: WCAG 2.1 AA contrast ratios verified for dark and light modes");

// 7. JS-Logik-Unit-Tests via vm (script.js, admin.js & guessr.js)
const scriptCode = fs.readFileSync(path.join(ROOT, "script.js"), "utf8");
const adminCode = fs.readFileSync(path.join(ROOT, "admin.js"), "utf8");
const guessrCode = fs.readFileSync(path.join(ROOT, "guessr.js"), "utf8");
const makeCtx = (pathname = "/") =>
  vm.createContext({
    window: {
      location: { hostname: "terfens.me", protocol: "https:", pathname },
      matchMedia: () => ({ matches: false }),
      addEventListener: () => {}
    },
    document: {
      documentElement: { classList: { add: () => {} }, setAttribute: () => {}, getAttribute: () => "dark" },
      body: { dataset: {} },
      addEventListener: () => {},
      querySelectorAll: () => [],
      querySelector: () => null,
      getElementById: () => null
    },
    navigator: { userAgent: "Node" },
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    sessionStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    URLSearchParams,
    Intl,
    console
  });

const ctx = makeCtx("/");
vm.runInContext(scriptCode, ctx);
vm.runInContext(adminCode, ctx);
vm.runInContext(guessrCode, ctx);

const unitOk = vm.runInContext(`(() => {
  if (TRACKER_CONFIG.ANONYMIZE_IP !== true) throw new Error("ANONYMIZE_IP muss true sein");

  const ipCases = [
    ["192.168.12.34", "192.168.12.0"],
    ["192.168.12.34:8080", "192.168.12.0"],
    ["2001:0db8:85a3:0000:0000:8a2e:0370:7334", "2001:db8:85a3::"],
    ["2a02:8109::1234", "2a02:8109:0::"],
    ["[2001:0db8:85a3::1]:443", "2001:db8:85a3::"],
    ["::ffff:192.0.2.128", "::ffff:192.0.2.0"],
    ["0:0:0:0:0:ffff:192.0.2.128", "::ffff:192.0.2.0"],
    ["::ffff:c000:0280", "::ffff:192.0.2.0"],
    ["2001::1::2", "Unbekannt"],
    ["999.168.1.1", "Unbekannt"],
    ["Unbekannt", "Unbekannt"]
  ];
  for (const [inp, exp] of ipCases) {
    const got = anonymizeIp(inp);
    if (got !== exp) throw new Error("anonymizeIp(" + inp + ") = " + got + ", erwartet " + exp);
  }

  for (const exPath of ["/admin", "/admin.html", "/impressum", "/datenschutz", "/404", "/offline"]) {
    window.location.pathname = exPath;
    if (!isExcludedFromTracking()) {
      throw new Error("isExcludedFromTracking() sollte für " + exPath + " true liefern");
    }
  }
  window.location.pathname = "/ausfluege.html";
  if (isExcludedFromTracking()) throw new Error("ausfluege.html darf nicht ausgeschlossen sein");

  if (safeDecodeHash("100%") !== "100%") throw new Error("safeDecodeHash hat defektes % nicht abgefangen");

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

  if (escapeHtml('<a "x" \\'y\\'>') !== '&lt;a &quot;x&quot; &#39;y&#39;&gt;') {
    throw new Error("escapeHtml fehlerhaft");
  }
  if (escapeHtml(null) !== "") throw new Error("escapeHtml(null) muss leer sein");

  if (describeWeatherCode(0).icon !== "sun" || describeWeatherCode(63).label !== "Regen" || describeWeatherCode(95).icon !== "storm") {
    throw new Error("describeWeatherCode fehlerhaft");
  }

  if (formatSunTime("2026-12-14T07:51") !== "07:51" || formatSunTime("invalid") !== "–") {
    throw new Error("formatSunTime fehlerhaft");
  }
  const wakeBase = 1798000000000;
  const prunedWake = pruneWakeTimestamps([wakeBase - 3600001, wakeBase - 1000, "bad", wakeBase + 120000], wakeBase);
  if (prunedWake.length !== 1 || prunedWake[0] !== wakeBase - 1000) {
    throw new Error("pruneWakeTimestamps fehlerhaft");
  }
  const wakeOpen = getWakeQuotaState([wakeBase - 5000, wakeBase - 2000], wakeBase);
  if (wakeOpen.used !== 2 || wakeOpen.remaining !== 1 || wakeOpen.limited !== false || wakeOpen.retryAfterSeconds !== 0) {
    throw new Error("getWakeQuotaState offen fehlerhaft");
  }
  const wakeLimited = getWakeQuotaState([wakeBase - 1200000, wakeBase - 600000, wakeBase - 1000], wakeBase);
  if (wakeLimited.used !== 3 || wakeLimited.remaining !== 0 || wakeLimited.limited !== true || wakeLimited.retryAfterSeconds !== 2400) {
    throw new Error("getWakeQuotaState limitiert fehlerhaft");
  }
  if (formatWakeRetryMinutes(0) !== "1 Min." || formatWakeRetryMinutes(2400) !== "40 Min.") {
    throw new Error("formatWakeRetryMinutes fehlerhaft");
  }
  if (sanitizeLiveServiceUrl("https://terfens.me/guessr.html").href !== "guessr.html") {
    throw new Error("sanitizeLiveServiceUrl lokal fehlerhaft");
  }
  if (sanitizeLiveServiceUrl("https://terfens.me/zeitreise.html").href !== "zeitreise.html") {
    throw new Error("sanitizeLiveServiceUrl zeitreise lokal fehlerhaft");
  }
  if (sanitizeLiveServiceUrl("https://chat.terfens.me").href !== "https://chat.terfens.me") {
    throw new Error("sanitizeLiveServiceUrl chat.terfens.me fehlerhaft");
  }
  if (sanitizeLiveServiceUrl("https://evil.example/x").href !== "#") {
    throw new Error("sanitizeLiveServiceUrl muss fremde Origins blockieren");
  }
  const mergedServices = mergeLiveServices(
    {
      items: [
        { id: "guessr", name: "TerfensGuessr", url: "https://terfens.me/guessr.html", status: "online", latencyMs: 2 },
        { id: "chat", name: "Terfens Chat", url: "https://chat.terfens.me", status: "online", latencyMs: 12 }
      ]
    },
    [
      { id: "zeitreise", name: "Terfens Zeitreise", url: "zeitreise.html", status: "online", latencyMs: 5 },
      { id: "chat", name: "Terfens Chat", url: "https://chat.terfens.me", status: "degraded", latencyMs: 99 }
    ]
  );
  if (!Array.isArray(mergedServices.items) || mergedServices.items.length !== 3) {
    throw new Error("mergeLiveServices sollte zeitreise ergänzen und chat deduplizieren");
  }
  const liveServicesHtml = renderLiveServicesHtml({
    items: [
      { id: "guessr", name: "TerfensGuessr", url: "https://terfens.me/guessr.html", status: "online", latencyMs: 2 },
      { id: "besirunner", name: "BESI Super Run", url: "https://besirunner.terfens.me", status: "degraded", latencyMs: null },
      { id: "chat", name: "Terfens Chat", url: "https://chat.terfens.me", status: "offline", latencyMs: null }
    ]
  });
  if (
    !liveServicesHtml.includes("is-online") ||
    !liveServicesHtml.includes("is-degraded") ||
    !liveServicesHtml.includes("Eingeschränkt") ||
    !liveServicesHtml.includes("is-offline") ||
    !liveServicesHtml.includes("Offline") ||
    liveServicesHtml.includes("0 ms")
  ) {
    throw new Error("renderLiveServicesHtml fehlerhaft");
  }
  const bathCheck = computeWeisslahnCheck({ temperature: 27, windSpeed: 8, weatherCode: 0 }, { precipitationProbability: 5 });
  if (bathCheck.badge !== "Top Badewetter" || bathCheck.warn !== false) {
    throw new Error("computeWeisslahnCheck Badewetter fehlerhaft");
  }
  const rainCheck = computeWeisslahnCheck({ temperature: 16, windSpeed: 12, weatherCode: 61 }, { precipitationProbability: 80 });
  if (rainCheck.badge !== "Regenjacke einpacken" || rainCheck.warn !== true) {
    throw new Error("computeWeisslahnCheck Regen fehlerhaft");
  }
  const hofHtml = renderHallOfFameHtml([
    { id: "guessr", game: "TerfensGuessr", leader: "Max", score: "24.500 Pkt.", url: "guessr.html" },
    { id: "schach", game: "Terfens Schach", leader: "Anna", score: "1650 Blitz-Elo", url: "https://schach.terfens.me" }
  ]);
  if (!hofHtml.includes("hall-of-fame") || !hofHtml.includes("Max") || !hofHtml.includes("Anna")) {
    throw new Error("renderHallOfFameHtml fehlerhaft");
  }
  if (renderHourlyChartHtml([]) !== "" || renderHourlyChartHtml([{ hour: "12:00", temperature: 2 }]) !== "") {
    throw new Error("renderHourlyChartHtml muss bei < 4 Einträgen leer zurückgeben");
  }
  const hourlySampleHtml = renderHourlyChartHtml([
    { hour: "12:00", temperature: 2, precipitationProbability: 10, weatherCode: 2 },
    { hour: "15:00", temperature: 3, precipitationProbability: 25, weatherCode: 3 },
    { hour: "18:00", temperature: 0, precipitationProbability: 45, weatherCode: 61 },
    { hour: "21:00", temperature: -1, precipitationProbability: 60, weatherCode: 71 },
    { hour: "00:00", temperature: -2, precipitationProbability: 50, weatherCode: 71 },
    { hour: "03:00", temperature: -2, precipitationProbability: 20, weatherCode: 3 }
  ]);
  if (
    !hourlySampleHtml.includes("weather-hourly") ||
    !hourlySampleHtml.includes("<polyline") ||
    !hourlySampleHtml.includes("<circle") ||
    !hourlySampleHtml.includes("Schnee") ||
    !hourlySampleHtml.includes("Frost")
  ) {
    throw new Error("renderHourlyChartHtml SVG/Warn-Badge fehlerhaft: " + hourlySampleHtml);
  }
  const emptyPass = computeExplorerPass({});
  if (emptyPass.unlockedCount !== 0 || emptyPass.totalCount !== 8 || emptyPass.rank !== "Neugieriger Gast") {
    throw new Error("computeExplorerPass(leer) fehlerhaft: " + JSON.stringify(emptyPass));
  }
  const fullPass = computeExplorerPass({
    visitedPages: ["index", "ortsteile", "ausfluege", "geschichte", "events", "ki"],
    guessrDailyDone: true,
    zeitreiseStats: { bestClassic: 18000 },
    quizBest: 15,
    wortStats: { won: 1 }
  });
  if (fullPass.unlockedCount !== 8 || fullPass.totalCount !== 8 || fullPass.rank !== "Terfens-Legende") {
    throw new Error("computeExplorerPass(voll) fehlerhaft: " + JSON.stringify(fullPass));
  }

  // CSV Formula Injection Tests
  const csvChecks = [
    ["=CMD()", '"\\x27=CMD()"'],
    ["+1+1", '"\\x27+1+1"'],
    ["-A1", '"\\x27-A1"'],
    ["@SUM(1)", '"\\x27@SUM(1)"'],
    [" =1+1", '"\\x27 =1+1"'],
    [-12.345, '"-12.345"'],
    ['Terfens "Tirol"', '"Terfens ""Tirol"""']
  ];
  for (const [inp, exp] of csvChecks) {
    const got = csvCell(inp);
    if (got !== exp) throw new Error("csvCell(" + inp + ") = " + got + ", erwartet " + exp);
  }

  // POI Map URL Builder Tests
  const validOsm = buildOsmUrls({
    lat: 47.3265,
    lon: 11.6696,
    bbox: "11.6620,47.3225,11.6770,47.3305",
    zoom: 16
  });
  if (!validOsm.embedUrl.startsWith("https://www.openstreetmap.org/export/embed.html?bbox=")) {
    throw new Error("buildOsmUrls valid embedUrl fehlerhaft: " + validOsm.embedUrl);
  }
  if (!validOsm.embedUrl.includes("47.3265%2C11.6696") || !validOsm.externalUrl.includes("#map=16/47.3265/11.6696")) {
    throw new Error("buildOsmUrls Koordinaten oder Zoom fehlen");
  }
  const fallbackOsm = buildOsmUrls({ lat: "broken", lon: null, bbox: "x,y", zoom: 99 });
  if (!fallbackOsm.externalUrl.includes("#map=15/47.3258/11.6465")) {
    throw new Error("buildOsmUrls Fallback auf Terfens-Standardwerte fehlerhaft: " + fallbackOsm.externalUrl);
  }

  // Admin Chart Aggregation Tests
  const refNow = new Date(2026, 11, 7, 15, 0, 0);
  const sampleRows = [
    { created_at: new Date(2026, 11, 7, 10, 0, 0).toISOString(), page: "/index.html" },
    { created_at: new Date(2026, 11, 7, 12, 0, 0).toISOString(), page: "/ortsteile.html" },
    { created_at: new Date(2026, 11, 5, 11, 0, 0).toISOString(), page: "/ortsteile.html" },
    { created_at: new Date(2026, 10, 24, 9, 0, 0).toISOString(), page: "/ausfluege.html" },
    { created_at: new Date(2026, 10, 20, 9, 0, 0).toISOString(), page: "/ortsteile.html" },
    { created_at: "ungueltig", page: "" }
  ];
  const daily = aggregateDailyVisits(sampleRows, 14, refNow);
  if (daily.length !== 14 || daily[0].key !== "2026-11-24" || daily[13].key !== "2026-12-07") {
    throw new Error("aggregateDailyVisits Zeitraum oder Sortierung fehlerhaft");
  }
  if (daily[0].count !== 1 || daily[11].count !== 1 || daily[13].count !== 2) {
    throw new Error("aggregateDailyVisits Tageszählung fehlerhaft");
  }
  const topPages = aggregateTopPages(sampleRows, 2);
  if (topPages.length !== 2 || topPages[0].page !== "/ortsteile.html" || topPages[0].count !== 3 || topPages[0].pct !== 100) {
    throw new Error("aggregateTopPages Ranking/Prozentwerte fehlerhaft");
  }
  if (aggregateTopPages([], 6).length !== 0) {
    throw new Error("aggregateTopPages muss für leere Liste [] liefern");
  }

  // POI Deep-Link Query-Parsing Tests
  if (typeof resolvePoiFromQuery !== "function") {
    throw new Error("resolvePoiFromQuery fehlt");
  }
  const validPoiIds = new Set(["dorf", "maria-larch", "weisslahn"]);
  if (resolvePoiFromQuery("?poi=Maria-Larch", validPoiIds) !== "maria-larch") {
    throw new Error("resolvePoiFromQuery Groß-/Kleinschreibung fehlerhaft");
  }
  if (resolvePoiFromQuery("poi=weisslahn", validPoiIds) !== "weisslahn") {
    throw new Error("resolvePoiFromQuery ohne Fragezeichen fehlerhaft");
  }
  if (resolvePoiFromQuery("?foo=1", validPoiIds) !== null) {
    throw new Error("resolvePoiFromQuery muss null bei fehlendem poi liefern");
  }
  if (resolvePoiFromQuery("?poi=unbekannt", validPoiIds) !== null) {
    throw new Error("resolvePoiFromQuery muss unbekannte IDs ablehnen");
  }

  // TerfensGuessr Logik-Tests
  if (typeof haversineMeters !== "function" || typeof calculateGuessScore !== "function") {
    throw new Error("TerfensGuessr-Funktionen fehlen in guessr.js");
  }
  if (haversineMeters(47.322949, 11.64364, 47.322949, 11.64364) !== 0) {
    throw new Error("haversineMeters(identisch) muss 0 liefern");
  }
  const dKircheLarch = haversineMeters(47.322949, 11.64364, 47.326936, 11.631457);
  if (!(dKircheLarch > 900 && dKircheLarch < 1200)) {
    throw new Error("haversineMeters(Kirche->Maria Larch) unplausibel: " + dKircheLarch);
  }
  if (calculateGuessScore(0) !== 5000 || calculateGuessScore(25) !== 5000) {
    throw new Error("calculateGuessScore muss <= 25m volle 5000 Punkte geben");
  }
  if (calculateGuessScore(15, { hintUsed: true }) !== 4600) {
    throw new Error("calculateGuessScore Hinweis-Abzug fehlerhaft");
  }
  if (calculateGuessScore(Infinity, { timedOut: true }) !== 0) {
    throw new Error("calculateGuessScore Timeout ohne Pin muss 0 geben");
  }
  if (!(calculateGuessScore(500) > calculateGuessScore(2000) && calculateGuessScore(2000) > 0)) {
    throw new Error("calculateGuessScore muss monoton mit Distanz fallen");
  }
  if (getScoreEmoji(4200) !== "🟩" || getScoreEmoji(2500) !== "🟨" || getScoreEmoji(1000) !== "🟧" || getScoreEmoji(200) !== "🟥") {
    throw new Error("getScoreEmoji fehlerhaft");
  }
  if (getRankTitle(23000) !== "Terfens-Legende" || getRankTitle(18500) !== "Dorfkenner" || getRankTitle(1000) !== "Touri auf Durchreise") {
    throw new Error("getRankTitle fehlerhaft");
  }
  if (formatDistanceDe(340) !== "340 m" || formatDistanceDe(1450) !== "1,45 km" || formatDistanceDe(Infinity) !== "Kein Tipp") {
    throw new Error("formatDistanceDe fehlerhaft");
  }
  const samplePool = Array.from({ length: 18 }, (_, idx) => ({
    id: "s-" + idx,
    panoId: "AbCdEfGhIjKlMnOpQr" + String(idx).padStart(4, "0"),
    lat: 47.312 + Math.floor(idx / 3) * 0.004,
    lng: 11.615 + (idx % 3) * 0.012,
    heading: idx * 20
  }));
  const d1 = pickRoundSpots(samplePool, 5, "terfens-daily-2026-12-13");
  const d2 = pickRoundSpots(samplePool, 5, "terfens-daily-2026-12-13");
  const d3 = pickRoundSpots(samplePool, 5, "terfens-daily-2026-12-14");
  if (d1.length !== 5 || new Set(d1.map((x) => x.spot.id)).size !== 5) {
    throw new Error("pickRoundSpots muss 5 eindeutige Orte wählen");
  }
  if (JSON.stringify(d1) !== JSON.stringify(d2)) {
    throw new Error("pickRoundSpots mit gleichem Seed muss deterministisch sein");
  }
  if (d1.map((x) => x.spot.id).join(",") === d3.map((x) => x.spot.id).join(",")) {
    throw new Error("pickRoundSpots mit anderem Seed muss variieren");
  }
  for (let i = 0; i < d1.length; i += 1) {
    if (!(d1[i].heading >= 0 && d1[i].heading < 360)) {
      throw new Error("pickRoundSpots muss Start-Blickwinkel 0-359 vergeben");
    }
    for (let j = i + 1; j < d1.length; j += 1) {
      if (haversineMeters(d1[i].spot.lat, d1[i].spot.lng, d1[j].spot.lat, d1[j].spot.lng) < 250) {
        throw new Error("pickRoundSpots Mindestabstand 250m unterschritten");
      }
    }
  }
  const recentTestSet = new Set(samplePool.slice(0, 10).map((s) => s.panoId));
  const freeNoRecent = pickRoundSpots(samplePool, 5, null, { recentPanoIds: recentTestSet });
  if (freeNoRecent.some((r) => recentTestSet.has(r.spot.panoId))) {
    throw new Error("pickRoundSpots muss kürzlich gespielte panoIds im Freien Spiel meiden");
  }
  const svUrl = buildStreetViewEmbedUrl(samplePool[0], 370);
  if (!svUrl || !svUrl.startsWith("https://www.google.com/maps/embed?pb=") || !svUrl.includes("!3f10!")) {
    throw new Error("buildStreetViewEmbedUrl fehlerhaft: " + svUrl);
  }
  if (buildStreetViewEmbedUrl({ panoId: "bad", lat: 47.3, lng: 11.6 }, 0) !== null) {
    throw new Error("buildStreetViewEmbedUrl muss ungültige panoId ablehnen");
  }
  const share = buildShareText({
    mode: "daily",
    difficulty: "normal",
    dateKey: "2026-12-13",
    totalScore: 22480,
    rounds: [{ points: 4900 }, { points: 4500 }, { points: 3200 }, { points: 4980 }, { points: 4900 }]
  });
  if (!share.includes("TerfensGuessr") || !share.includes("13.12.2026") || !share.includes("22.480 / 25.000") || !share.includes("🟩🟩🟨🟩🟩")) {
    throw new Error("buildShareText fehlerhaft: " + share);
  }
  const duelShare = buildShareText({
    mode: "duel",
    difficulty: "pro",
    totalScore: 19000,
    rounds: [{ points: 4000 }, { points: 4000 }, { points: 4000 }, { points: 4000 }, { points: 3000 }]
  });
  if (!duelShare.includes("Freunde-Duell") || !duelShare.includes("Profi")) {
    throw new Error("buildShareText Freunde-Duell fehlerhaft: " + duelShare);
  }
  if (
    normalizeGuessrRoomCode(" k7p-4m9 ") !== "K7P4M9" ||
    normalizeGuessrRoomCode("0O1IL2") !== "" ||
    formatGuessrRoomCode("k7p4m9") !== "K7P-4M9"
  ) {
    throw new Error("Room-Code-Normalisierung in guessr.js fehlerhaft");
  }
  const cleanNick = sanitizeGuessrNickname("  <b>Terfener01234567890</b>  ");
  if (cleanNick.includes("<") || cleanNick.includes(">") || Array.from(cleanNick).length > 16) {
    throw new Error("sanitizeGuessrNickname fehlerhaft: " + cleanNick);
  }
  if (sanitizeGuessrNickname("") !== "Terfner") {
    throw new Error("sanitizeGuessrNickname Fallback muss Terfner sein");
  }
  if (!Array.isArray(GUESSR_DEFAULT_NICKS) || GUESSR_DEFAULT_NICKS.length < 10 || !GUESSR_DEFAULT_NICKS.includes("Terfner")) {
    throw new Error("GUESSR_DEFAULT_NICKS fehlerhaft");
  }
  for (const nick of GUESSR_DEFAULT_NICKS) {
    if (Array.from(nick).length > 16) {
      throw new Error("GUESSR_DEFAULT_NICKS Eintrag zu lang (>16 Zeichen): " + nick);
    }
  }
  if (pickRandomGuessrNickname("Terfner") === "Terfner") {
    throw new Error("pickRandomGuessrNickname sollte ausgeschlossenen Namen überspringen");
  }
  if (buildGuessrDuelInviteUrl("k7p-4m9", "https://terfens.me/") !== "https://terfens.me/guessr.html?room=K7P4M9") {
    throw new Error("buildGuessrDuelInviteUrl fehlerhaft");
  }

  // Gewichtete Ortsteil-Ziehung & Ortsteil-Übungsmodus
  const distPool = [
    ...Array.from({ length: 20 }, (_, i) => ({
      id: "nt-" + i,
      panoId: "NeuTerfensPanoId" + String(i).padStart(4, "0"),
      lat: 47.32 + i * 0.001,
      lng: 11.65 + (i % 3) * 0.002,
      district: "Neu-Terfens"
    })),
    ...Array.from({ length: 5 }, (_, i) => ({
      id: "td-" + i,
      panoId: "TerfensDorfPano" + String(i).padStart(4, "0"),
      lat: 47.323 + i * 0.003,
      lng: 11.643 + i * 0.003,
      district: "Terfens Dorf"
    })),
    ...Array.from({ length: 5 }, (_, i) => ({
      id: "um-" + i,
      panoId: "UmlbergPanoId00" + String(i).padStart(4, "0"),
      lat: 47.34 + i * 0.003,
      lng: 11.63 + i * 0.003,
      district: "Umlberg"
    })),
    ...Array.from({ length: 5 }, (_, i) => ({
      id: "vb-" + i,
      panoId: "VomperbachPano0" + String(i).padStart(4, "0"),
      lat: 47.31 + i * 0.003,
      lng: 11.66 + i * 0.003,
      district: "Vomperbach"
    })),
    ...Array.from({ length: 5 }, (_, i) => ({
      id: "wl-" + i,
      panoId: "WeisslahnPano00" + String(i).padStart(4, "0"),
      lat: 47.315 + i * 0.003,
      lng: 11.64 + i * 0.003,
      district: "Weißlahn & Forchat"
    }))
  ];
  const balancedFree = pickRoundSpots(distPool, 5, null, {});
  const pickedDistricts = new Set(balancedFree.map((r) => r.spot.district));
  if (pickedDistricts.size < 4) {
    throw new Error("pickRoundSpots sollte im Freien Spiel verschiedene Ortsteile gewichtet ziehen");
  }
  const dorfOnly = pickRoundSpots(distPool, 5, null, { district: "Terfens Dorf" });
  if (dorfOnly.length !== 5 || !dorfOnly.every((r) => r.spot.district === "Terfens Dorf")) {
    throw new Error("pickRoundSpots Ortsteil-Filter fehlerhaft");
  }

  // Streak & Bester Ortsteil
  if (computeNextDailyStreak(0, "", "2026-12-14") !== 1) throw new Error("computeNextDailyStreak Start fehlerhaft");
  if (computeNextDailyStreak(2, "2026-12-13", "2026-12-14") !== 3) throw new Error("computeNextDailyStreak Folge fehlerhaft");
  if (computeNextDailyStreak(2, "2026-12-14", "2026-12-14") !== 2) throw new Error("computeNextDailyStreak gleicher Tag fehlerhaft");
  if (computeNextDailyStreak(5, "2026-12-10", "2026-12-14") !== 1) throw new Error("computeNextDailyStreak Reset fehlerhaft");
  if (getActiveDailyStreak({ dailyStreak: 4, lastDailyDate: "2026-12-13" }, "2026-12-14") !== 4) {
    throw new Error("getActiveDailyStreak gestern fehlerhaft");
  }
  if (getActiveDailyStreak({ dailyStreak: 4, lastDailyDate: "2026-12-11" }, "2026-12-14") !== 0) {
    throw new Error("getActiveDailyStreak abgelaufen fehlerhaft");
  }
  const bestDist = getBestDistrictStat({
    "Terfens Dorf": { pointsSum: 9000, rounds: 2 },
    "Neu-Terfens": { pointsSum: 12000, rounds: 3 }
  });
  if (!bestDist || bestDist.district !== "Terfens Dorf") {
    throw new Error("getBestDistrictStat fehlerhaft");
  }

  return true;
})()`, ctx);

// 8. Feature-Verträge für index.html (POI-Leiste & Projekte), ortsteile.html, ausfluege.html & TerfensGuessr prüfen
const indexHtml = htmlByFile.get("index.html");
const poiMatches = Array.from(indexHtml.matchAll(/class="map-poi-btn/g));
if (poiMatches.length < 8) {
  fail(`index.html: erwartet mindestens 8 .map-poi-btn Einträge, gefunden ${poiMatches.length}`);
}
if (
  !indexHtml.includes('id="projekte"') ||
  !indexHtml.includes("https://besirunner.terfens.me") ||
  !indexHtml.includes("https://github.com/EdingInhaler/besi-super-run-multiplayer") ||
  !indexHtml.includes("https://schach.terfens.me") ||
  !indexHtml.includes("https://github.com/EdingInhaler/EdingInhaler.github.io/tree/main/schach") ||
  !indexHtml.includes("https://odyssey9.terfens.me") ||
  !indexHtml.includes("https://github.com/EdingInhaler") ||
  !indexHtml.includes("https://github.com/EdingInhaler/EdingInhaler.github.io") ||
  !indexHtml.includes('id="server-wecker"') ||
  !indexHtml.includes("data-server-wake-btn") ||
  !indexHtml.includes('class="github-promo-card"')
) {
  fail("index.html: Spiele & Projekte-Sektion (#projekte), Server-Wecker, Projekt-Links oder GitHub-Showcase fehlen");
}
const ortsteileHtml = htmlByFile.get("ortsteile.html");
const settlementMatches = Array.from(ortsteileHtml.matchAll(/class="photo-card"\s+data-category="/g));
if (settlementMatches.length !== 6) {
  fail(`ortsteile.html: erwartet 6 Siedlungsraum-Karten, gefunden ${settlementMatches.length}`);
}
const ortsteilePoiLinks = Array.from(ortsteileHtml.matchAll(/href="index\.html\?poi=[a-z0-9-]+#karte"/g));
if (ortsteilePoiLinks.length < 6) {
  fail(`ortsteile.html: erwartet mindestens 6 POI-Deep-Links (?poi=...#karte), gefunden ${ortsteilePoiLinks.length}`);
}
const ausfluegeHtml = htmlByFile.get("ausfluege.html");
if (!ausfluegeHtml.includes('id="jahreslauf"')) {
  fail('ausfluege.html: Sektion id="jahreslauf" fehlt');
}
const ausfluegePoiLinks = Array.from(ausfluegeHtml.matchAll(/href="index\.html\?poi=[a-z0-9-]+#karte"/g));
if (ausfluegePoiLinks.length < 6) {
  fail(`ausfluege.html: erwartet mindestens 6 POI-Deep-Links (?poi=...#karte), gefunden ${ausfluegePoiLinks.length}`);
}

const boundaryData = JSON.parse(fs.readFileSync(path.join(ROOT, "assets/data/terfens-boundary.json"), "utf8"));
if (!Array.isArray(boundaryData) || boundaryData.length < 200) {
  fail("terfens-boundary.json: exaktes Gemeindegrenz-Polygon mit >= 200 Punkten erwartet");
}

function pointInBoundary(lat, lng, boundary) {
  let inside = false;
  for (let i = 0, j = boundary.length - 1; i < boundary.length; j = i++) {
    const yi = Number(boundary[i][0]);
    const xi = Number(boundary[i][1]);
    const yj = Number(boundary[j][0]);
    const xj = Number(boundary[j][1]);
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-15) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function minDistanceToBoundaryMeters(lat, lng, boundary) {
  const cosLat = Math.cos((lat * Math.PI) / 180);
  const px = lng * 111320 * cosLat;
  const py = lat * 110540;
  let min = Infinity;
  const n = boundary.length;
  for (let i = 0; i < n; i += 1) {
    const a = boundary[i];
    const b = boundary[(i + 1) % n];
    const ax = Number(a[1]) * 111320 * cosLat;
    const ay = Number(a[0]) * 110540;
    const bx = Number(b[1]) * 111320 * cosLat;
    const by = Number(b[0]) * 110540;
    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
    const d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
    if (d < min) min = d;
  }
  return min;
}

const HINT_STREET_SPOILER_RE =
  /\b(?:straße|dorfstraße|schmiedweg|vomper landesstraße|alte landstraße|neue landstraße|austraße|riedstraße|terfnerweg|fritznerweg|stublerfeld|hangstraßen|überführer|innstraße|spitzarche|auweg|föhrenweg|karwendelweg|bahnhofsiedlung|kirchboden)\b|\bb\s*171\b|\bl\s*222\b|\bl\s*225\b|\bl\s*389\b/i;

const spotsData = JSON.parse(fs.readFileSync(path.join(ROOT, "assets/data/terfens-spots.json"), "utf8"));
if (!Array.isArray(spotsData) || spotsData.length < 150) {
  fail(`terfens-spots.json: erwartet mindestens 150 Orte für Ganz-Terfens-Abdeckung, gefunden ${Array.isArray(spotsData) ? spotsData.length : 0}`);
} else {
  const seenPanos = new Set();
  const seenIds = new Set();
  const districtCounts = new Map();
  for (const spot of spotsData) {
    if (!spot.id || seenIds.has(spot.id)) {
      fail(`terfens-spots.json: fehlende oder doppelte id (${spot.id})`);
    }
    seenIds.add(spot.id);
    if (!spot.panoId || !/^[A-Za-z0-9_-]{15,64}$/.test(spot.panoId) || seenPanos.has(spot.panoId)) {
      fail(`terfens-spots.json: ungültige oder doppelte panoId (${spot.panoId})`);
    }
    seenPanos.add(spot.panoId);
    if (!pointInBoundary(spot.lat, spot.lng, boundaryData)) {
      fail(`terfens-spots.json: Koordinate außerhalb Gemeindegrenz-Polygon (${spot.id}: ${spot.lat}, ${spot.lng})`);
    }
    const borderDistM = minDistanceToBoundaryMeters(spot.lat, spot.lng, boundaryData);
    if (borderDistM < 45) {
      fail(`terfens-spots.json: Koordinate zu nah an Gemeindegrenze (${spot.id}: ${borderDistM.toFixed(1)}m < 45m)`);
    }
    if (!spot.district || !spot.label || !spot.hint) {
      fail(`terfens-spots.json: fehlende Metadaten bei ${spot.id}`);
    }
    if (HINT_STREET_SPOILER_RE.test(spot.hint)) {
      fail(`terfens-spots.json: Hinweis verrät Straßenname bei ${spot.id}: ${spot.hint}`);
    }
    if (/autobahn|\ba12\b|\be45\b|\be60\b/i.test(spot.label)) {
      fail(`terfens-spots.json: Autobahn-Eintrag unerwünscht (${spot.id}: ${spot.label})`);
    }
    districtCounts.set(spot.district, (districtCounts.get(spot.district) || 0) + 1);
  }
  const dorfCount = districtCounts.get("Terfens Dorf") || 0;
  if (dorfCount < 15) {
    fail(`terfens-spots.json: erwartet mindestens 15 Spots in Terfens Dorf, gefunden ${dorfCount}`);
  }
  for (const reqDist of [
    "Terfens Dorf",
    "Neu-Terfens",
    "Vomperbach",
    "Umlberg",
    "Eggen, Schlögelsbach & Mairbach",
    "Weißlahn & Forchat"
  ]) {
    const cnt = districtCounts.get(reqDist) || 0;
    if (cnt < 5) {
      fail(`terfens-spots.json: Ortsteil "${reqDist}" hat zu wenige Spots (${cnt} < 5)`);
    }
  }
}

if (unitOk) {
  console.log("OK: script.js, admin.js & guessr.js unit tests and feature assertions passed");
}

// 8. Terfens Zeitreise Foto-Katalog prüfen
execFileSync(process.execPath, [path.join(ROOT, "zeitreise/scripts/validate-photos.mjs")], { stdio: "inherit" });

// 9. OPSEC-Prüfung (keine internen Hostnamen, Tailscale-IDs, versteckten Admin-Präfixe oder privaten Repo-Links)
const OPSEC_PATTERNS = [
  /\btail[0-9a-f]{4,}\b/i,
  /\badm-[0-9a-f]{3,}\b/i,
  /\.ts\.net\b/i,
  /github\.com\/EdingInhaler\/terfens-chat/i
];
const extraBlocklist = String(process.env.OPSEC_BLOCKLIST || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
for (const token of extraBlocklist) {
  OPSEC_PATTERNS.push(new RegExp(token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"));
}
const hasOpsecViolation = (text) => OPSEC_PATTERNS.some((re) => re.test(text));

for (const file of HTML_FILES) {
  const content = htmlByFile.get(file);
  if (hasOpsecViolation(content)) {
    fail(`${file}: OPSEC-Verstoß (internes Muster oder privates Repo gefunden)`);
  }
}
if (hasOpsecViolation(scriptSrc)) {
  fail("script.js: OPSEC-Verstoß (internes Muster oder privates Repo gefunden)");
}

function collectMatchingFiles(dirRel, predicate) {
  const absDir = path.join(ROOT, dirRel);
  if (!fs.existsSync(absDir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(absDir, { withFileTypes: true })) {
    const rel = path.posix.join(dirRel, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectMatchingFiles(rel, predicate));
    } else if (predicate(rel)) {
      results.push(rel);
    }
  }
  return results;
}

const extraOpsecFiles = [
  ...collectMatchingFiles("ops", (f) => f.endsWith(".sh")),
  ...collectMatchingFiles("workers", (f) => f.endsWith(".js")),
  ...(fs.existsSync(path.join(ROOT, "ki/knowledge.json")) ? ["ki/knowledge.json"] : []),
  ...(fs.existsSync(path.join(ROOT, "schach/README.md")) ? ["schach/README.md"] : [])
];
for (const rel of extraOpsecFiles) {
  const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
  if (hasOpsecViolation(src)) {
    fail(`${rel}: OPSEC-Verstoß (internes Muster oder privates Repo gefunden)`);
  }
}

// 10. Anker-Prüfung: ki/knowledge.json -> ortsteile.html#<id>
const ortsteileAnchorHtml = htmlByFile.get("ortsteile.html") || "";
const ortsteileIds = new Set([...ortsteileAnchorHtml.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
const knowledgePath = path.join(ROOT, "ki/knowledge.json");
if (fs.existsSync(knowledgePath)) {
  const kb = JSON.parse(fs.readFileSync(knowledgePath, "utf8"));
  for (const entry of kb) {
    for (const link of entry.links || []) {
      const m = String(link?.url || "").match(/^ortsteile\.html#([a-z0-9-]+)$/i);
      if (m && !ortsteileIds.has(m[1])) {
        fail(`ki/knowledge.json (${entry.id}): fehlender Anker #${m[1]} in ortsteile.html`);
      }
    }
  }
}
console.log("OK: OPSEC check and ki/knowledge.json anchor check passed");

if (process.exitCode) {
  process.exit(process.exitCode);
}
