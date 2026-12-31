const TRACKER_CONFIG = {
  SUPABASE_URL: "https://eeefwmlwddvsluioeneg.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVlZWZ3bWx3ZGR2c2x1aW9lbmVnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY0ODMwNDcsImV4cCI6MjExMjA1OTA0N30.NoQpc_wQPBCL5pnCawTJufGqqDT0erndRsGavxtC1uk",
  ANONYMIZE_IP: true,
  TERFENS_LAT: 47.3258,
  TERFENS_LON: 11.6465
};

document.documentElement.classList.add("js-ready");

document.addEventListener("DOMContentLoaded", () => {
  initTheme();
  initMobileNav();
  initScrollEffects();
  initCardSpotlight();
  initScrollReveal();
  initStatCounters();
  initEpochScrollSpy();
  initLocalImages();
  initCategoryFilters();
  initLightbox();
  initMapConsent();
  initLeafletPoiMaps();
  initGlobalSearch();
  initDailyHub();
  trackVisitedPage();
  initExplorerPass();
  initProjectStatusBadges();
  initWeatherWidgets();
  initServerWakeButtons();
  initPrivacyOptOut();
  initBackToTop();
  initReloadButtons();
  initServiceWorker();
  initVisitorTracker();
});

function prefersReducedMotion() {
  return Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
}

function safeDecodeHash(raw) {
  const val = String(raw || "");
  try {
    return decodeURIComponent(val);
  } catch (_) {
    return val;
  }
}

function safeStorageGet(store, key) {
  try {
    return store ? store.getItem(key) : null;
  } catch (_) {
    return null;
  }
}

function safeStorageSet(store, key, value) {
  try {
    if (store) store.setItem(key, value);
  } catch (_) {}
}

function safeStorageRemove(store, key) {
  try {
    if (store) store.removeItem(key);
  } catch (_) {}
}

function getStorageSafe(name) {
  try {
    return window[name] || null;
  } catch (_) {
    return null;
  }
}

/* ---------------------------------------------------------
   1. Datenschutzfreundlicher Besucher-Tracker & Geo-Banner
--------------------------------------------------------- */
const REGION_TRANSLATIONS = {
  "tyrol": "Tirol",
  "vienna": "Wien",
  "upper austria": "Oberösterreich",
  "lower austria": "Niederösterreich",
  "styria": "Steiermark",
  "carinthia": "Kärnten",
  "salzburg": "Salzburg",
  "burgenland": "Burgenland",
  "vorarlberg": "Vorarlberg",
  "bavaria": "Bayern",
  "baden-wuerttemberg": "Baden-Württemberg",
  "baden-württemberg": "Baden-Württemberg",
  "north rhine-westphalia": "Nordrhein-Westfalen",
  "hesse": "Hessen",
  "lower saxony": "Niedersachsen",
  "saxony": "Sachsen",
  "saxony-anhalt": "Sachsen-Anhalt",
  "thuringia": "Thüringen",
  "rhineland-palatinate": "Rheinland-Pfalz",
  "south tyrol": "Südtirol",
  "trentino-alto adige": "Trentino-Südtirol",
  "trentino-south tyrol": "Trentino-Südtirol",
  "lombardy": "Lombardei",
  "veneto": "Venetien",
  "zurich": "Zürich",
  "geneva": "Genf",
  "grisons": "Graubünden",
  "valais": "Wallis",
  "basel-city": "Basel-Stadt",
  "california": "Kalifornien"
};

const CITY_TRANSLATIONS = {
  "vienna": "Wien",
  "munich": "München",
  "nuremberg": "Nürnberg",
  "cologne": "Köln",
  "zurich": "Zürich",
  "geneva": "Genf",
  "bolzano": "Bozen",
  "milan": "Mailand",
  "rome": "Rom",
  "venice": "Venedig",
  "prague": "Prag",
  "warsaw": "Warschau",
  "brussels": "Brüssel",
  "florence": "Florenz",
  "naples": "Neapel",
  "moscow": "Moskau",
  "athens": "Athen",
  "lisbon": "Lissabon"
};

const COUNTRY_FALLBACKS = {
  "AT": "Österreich",
  "DE": "Deutschland",
  "CH": "Schweiz",
  "LI": "Liechtenstein",
  "IT": "Italien",
  "FR": "Frankreich",
  "NL": "Niederlande",
  "BE": "Belgien",
  "LU": "Luxemburg",
  "GB": "Vereinigtes Königreich",
  "US": "Vereinigte Staaten",
  "CA": "Kanada",
  "ES": "Spanien",
  "PT": "Portugal",
  "PL": "Polen",
  "CZ": "Tschechien",
  "SK": "Slowakei",
  "HU": "Ungarn",
  "SI": "Slowenien",
  "HR": "Kroatien"
};

const countryDisplayNames = (() => {
  try {
    if (typeof Intl !== "undefined" && typeof Intl.DisplayNames === "function") {
      return new Intl.DisplayNames(["de-AT", "de"], { type: "region" });
    }
  } catch (_) {}
  return null;
})();

function isLocalEnvironment() {
  const host = (window.location.hostname || "").toLowerCase();
  return (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host === "127.0.0.1" ||
    /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host) ||
    host === "0.0.0.0" ||
    host === "::1" ||
    host === "[::1]" ||
    host === "" ||
    window.location.protocol === "file:"
  );
}

function isExcludedFromTracking() {
  if (document.body?.dataset?.noTracker === "true") return true;
  const path = (window.location.pathname || "").toLowerCase();
  return /(?:^|\/)(?:admin|impressum|datenschutz|404|offline)(?:\.html)?\/?$/i.test(path);
}

function isTrackingOptedOut() {
  return safeStorageGet(getStorageSafe("localStorage"), "terfens-ignore-tracking") === "true";
}

function parseValidIpv4(candidate) {
  const match = String(candidate).match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!match) return null;
  const octets = match.slice(1).map((n) => Number(n));
  if (octets.some((o) => !Number.isInteger(o) || o < 0 || o > 255)) return null;
  return octets;
}

function anonymizeIp(ip) {
  if (!ip) return "Unbekannt";
  let cleaned = String(ip).trim();
  if (!cleaned || /^unbekannt$/i.test(cleaned)) return "Unbekannt";

  const bracketed = cleaned.match(/^\[([^\]]+)\](?::\d+)?$/);
  if (bracketed) {
    cleaned = bracketed[1];
  } else {
    const v4WithPort = cleaned.match(/^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/);
    if (v4WithPort) cleaned = v4WithPort[1];
  }

  cleaned = cleaned.split("%")[0].trim();
  if (!cleaned) return "Unbekannt";

  const v4 = parseValidIpv4(cleaned);
  if (v4) {
    return `${v4[0]}.${v4[1]}.${v4[2]}.0`;
  }

  if (!cleaned.includes(":")) return "Unbekannt";

  const halves = cleaned.split("::");
  if (halves.length > 2) return "Unbekannt";

  const left = halves[0] ? halves[0].split(":") : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  if (left.some((p) => !p) || right.some((p) => !p)) return "Unbekannt";

  const lastRight = right[right.length - 1];
  const lastLeft = !halves[1] && left[left.length - 1];
  const embeddedCandidate = lastRight || lastLeft || "";
  const embeddedV4 = embeddedCandidate.includes(".") ? parseValidIpv4(embeddedCandidate) : null;
  if (embeddedCandidate.includes(".") && !embeddedV4) return "Unbekannt";

  if (embeddedV4) {
    const hi = ((embeddedV4[0] << 8) | embeddedV4[1]).toString(16);
    const lo = ((embeddedV4[2] << 8) | embeddedV4[3]).toString(16);
    if (lastRight) {
      right.splice(right.length - 1, 1, hi, lo);
    } else {
      left.splice(left.length - 1, 1, hi, lo);
    }
  }

  const hexPartRe = /^[0-9a-f]{1,4}$/i;
  if (left.some((p) => !hexPartRe.test(p)) || right.some((p) => !hexPartRe.test(p))) {
    return "Unbekannt";
  }

  const totalExplicit = left.length + right.length;
  if (halves.length === 1 && totalExplicit !== 8) return "Unbekannt";
  if (halves.length === 2 && totalExplicit > 7) return "Unbekannt";

  const missing = halves.length === 2 ? 8 - totalExplicit : 0;
  const full = [...left, ...Array(missing).fill("0"), ...right].map((part) => {
    const stripped = part.replace(/^0+/, "").toLowerCase();
    return stripped || "0";
  });

  if (full.length !== 8) return "Unbekannt";

  const isMappedV4 =
    full[0] === "0" &&
    full[1] === "0" &&
    full[2] === "0" &&
    full[3] === "0" &&
    full[4] === "0" &&
    full[5] === "ffff";

  if (isMappedV4) {
    const hiVal = parseInt(full[6], 16);
    const loVal = parseInt(full[7], 16);
    const a = (hiVal >> 8) & 255;
    const b = hiVal & 255;
    const c = (loVal >> 8) & 255;
    return `::ffff:${a}.${b}.${c}.0`;
  }

  return `${full[0]}:${full[1]}:${full[2]}::`;
}

function localizeCountry(code, fallbackName) {
  const upper = (code || "").trim().toUpperCase();
  if (/^[A-Z]{2}$/.test(upper)) {
    if (countryDisplayNames) {
      try {
        const localized = countryDisplayNames.of(upper);
        if (localized && localized !== upper) return localized;
      } catch (_) {}
    }
    if (COUNTRY_FALLBACKS[upper]) return COUNTRY_FALLBACKS[upper];
  }
  const raw = (fallbackName || "").trim();
  if (!raw || /^unknown$/i.test(raw)) return "Unbekannt";
  return raw;
}

function localizeRegion(regionName) {
  const raw = (regionName || "")
    .replace(/^(Bundesland|State of|Province of|Canton of|Kanton)\s+/i, "")
    .trim();
  if (!raw || /^unknown$/i.test(raw)) return "";
  return REGION_TRANSLATIONS[raw.toLowerCase()] || raw;
}

function localizeCity(cityName) {
  const raw = (cityName || "").trim();
  if (!raw || /^unknown$/i.test(raw)) return "";
  return CITY_TRANSLATIONS[raw.toLowerCase()] || raw;
}

function formatCountryDestination(code, countryDe) {
  const upper = (code || "").toUpperCase();
  const name = (countryDe || "").trim();
  const lower = name.toLowerCase();

  if (upper === "CH" || lower === "schweiz") return "in die Schweiz";
  if (upper === "US" || lower.includes("vereinigte staaten")) return "in die Vereinigten Staaten";
  if (upper === "NL" || lower === "niederlande") return "in die Niederlande";
  if (upper === "GB" || lower.includes("vereinigtes königreich")) return "ins Vereinigte Königreich";
  if (upper === "TR" || lower === "türkei") return "in die Türkei";
  if (upper === "UA" || lower === "ukraine") return "in die Ukraine";
  if (upper === "SK" || lower === "slowakei") return "in die Slowakei";
  if (upper === "AE" || lower.includes("arabische emirate")) return "in die Vereinigten Arabischen Emirate";
  if (upper === "VA" || lower === "vatikanstadt") return "in die Vatikanstadt";
  if (upper === "MN" || lower === "mongolei") return "in die Mongolei";
  if (upper === "PH" || lower === "philippinen") return "auf die Philippinen";
  if (upper === "BS" || lower === "bahamas") return "auf die Bahamas";
  if (upper === "MV" || lower === "malediven") return "auf die Malediven";
  if (lower.includes("republik")) return `in die ${name}`;
  return `nach ${name}`;
}

function formatAtRegionDestination(regionDe) {
  const clean = (regionDe || "").trim();
  const lower = clean.toLowerCase();
  if (lower === "burgenland") return "ins Burgenland";
  if (lower === "steiermark") return "in die Steiermark";
  return `nach ${clean}`;
}

function buildIpGreeting(geo) {
  const code = (geo.countryCode || "").toUpperCase();
  const region = geo.region || "";
  const country = geo.country || "Unbekannt";

  if (code === "AT" && region.toLowerCase().includes("tirol")) {
    return "Servus aus Tirol! Schön, dass du auf terfens.me vorbeischaust.";
  }
  if (code === "AT" && region) {
    return `Servus ${formatAtRegionDestination(region)}! Herzlich willkommen auf der Infoseite über Terfens.`;
  }
  if (code === "AT") {
    return "Servus nach Österreich! Herzlich willkommen auf der Infoseite über Terfens.";
  }
  if (["DE", "CH", "LI", "IT"].includes(code)) {
    return `Grüß Gott und herzlich willkommen in Tirol! Viele Grüße ${formatCountryDestination(code, country)}.`;
  }
  if (country && country !== "Unbekannt") {
    return `Herzlich willkommen auf terfens.me in Tirol! Viele Grüße ${formatCountryDestination(code, country)}.`;
  }
  return "Herzlich willkommen auf terfens.me – deiner Informationsseite rund um Terfens in Tirol.";
}

function buildGpsGreeting(place, distKm) {
  const city = place.city || "";
  if (city.toLowerCase().includes("terfens") || distKm < 2.2) {
    return "Servus direkt aus Terfens! Schön, dass du vor Ort auf terfens.me vorbeischaust.";
  }
  if (distKm < 35 && city) {
    return `Servus aus ${city} (nur ${distKm.toFixed(1).replace(".", ",")} km von Terfens entfernt)!`;
  }
  if (city) {
    return `Herzlich willkommen auf terfens.me! Viele Grüße nach ${city} (${Math.round(distKm)} km entfernt).`;
  }
  return `Herzlich willkommen auf terfens.me! Dein aktueller Abstand nach Terfens beträgt rund ${Math.round(distKm)} km.`;
}

async function initVisitorTracker() {
  if (isExcludedFromTracking() || isTrackingOptedOut()) return;

  const sStorage = getStorageSafe("sessionStorage");
  const device = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ? "Mobil" : "Desktop";
  let ipGeo = { country: "Unbekannt", countryCode: "", region: "", city: "" };

  try {
    const cached = safeStorageGet(sStorage, "terfens-geo-cache");
    if (cached) {
      const parsed = JSON.parse(cached);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        ipGeo = {
          country: typeof parsed.country === "string" ? parsed.country : "Unbekannt",
          countryCode: typeof parsed.countryCode === "string" ? parsed.countryCode : "",
          region: typeof parsed.region === "string" ? parsed.region : "",
          city: ""
        };
      }
    }
  } catch (_) {}

  const initialGreeting = buildIpGreeting(ipGeo);
  let anonymizedIp = "Nicht erhoben";

  let bannerCtrl = null;
  if (safeStorageGet(sStorage, "terfens-banner-dismissed") !== "true") {
    bannerCtrl = showGreetingBanner(
      initialGreeting,
      ipGeo,
      false,
      {
        onRequestIp: async () => {
          if (isTrackingOptedOut()) return;
          const fetched = await fetchVisitorGeo();
          if (fetched.ip === "Unbekannt") {
            bannerCtrl?.setStatus("Die ungefähre Region konnte gerade nicht ermittelt werden.");
            bannerCtrl?.resetButtons();
            return;
          }

          anonymizedIp = TRACKER_CONFIG.ANONYMIZE_IP ? anonymizeIp(fetched.ip) : fetched.ip;
          ipGeo = {
            country: fetched.country,
            countryCode: fetched.countryCode,
            region: fetched.region,
            city: ""
          };
          safeStorageSet(
            sStorage,
            "terfens-geo-cache",
            JSON.stringify({
              country: ipGeo.country,
              countryCode: ipGeo.countryCode,
              region: ipGeo.region
            })
          );

          const ipGreeting = buildIpGreeting(ipGeo);
          bannerCtrl?.update(ipGreeting, ipGeo, false);
          bannerCtrl?.setStatus("Ungefähre Region anhand gekürzter IP angezeigt.");
          bannerCtrl?.focusActionOrClose();

          await saveVisitToSupabase({
            ip_address: anonymizedIp,
            country: ipGeo.country,
            country_code: ipGeo.countryCode,
            region: ipGeo.region,
            city: fetched.city || "",
            page: window.location.pathname || "/",
            device,
            greeting_shown: ipGreeting,
            location_source: "IP"
          });
        },
        onRequestGps: () => requestExactGps(anonymizedIp, device, bannerCtrl)
      }
    );
  }

  await saveVisitToSupabase({
    ip_address: anonymizedIp,
    country: ipGeo.country,
    country_code: ipGeo.countryCode,
    region: ipGeo.region,
    city: "",
    page: window.location.pathname || "/",
    device,
    greeting_shown: initialGreeting,
    location_source: "IP"
  });
}

function requestExactGps(ipToStore, device, bannerCtrl) {
  if (isTrackingOptedOut()) return;
  if (!("geolocation" in navigator)) {
    bannerCtrl?.setStatus("Dein Browser unterstützt keine Standortabfrage.");
    bannerCtrl?.resetButtons();
    return;
  }

  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      if (isTrackingOptedOut()) return;
      const lat = pos.coords.latitude;
      const lon = pos.coords.longitude;
      const accuracy = Math.round(pos.coords.accuracy || 0);
      const distKm = calcDistanceKm(lat, lon, TRACKER_CONFIG.TERFENS_LAT, TRACKER_CONFIG.TERFENS_LON);

      const place = await reverseGeocodeGps(lat, lon);
      const gpsGreeting = buildGpsGreeting(place, distKm);

      if (bannerCtrl) {
        bannerCtrl.update(gpsGreeting, place, true);
        bannerCtrl.setStatus("Freiwillige Standortabfrage abgeschlossen.");
        bannerCtrl.focusActionOrClose();
      } else {
        showGreetingBanner(gpsGreeting, place, true, {});
      }

      await saveVisitToSupabase({
        ip_address: ipToStore,
        country: place.country,
        country_code: place.countryCode,
        region: place.region,
        city: place.city,
        page: window.location.pathname || "/",
        device,
        greeting_shown: gpsGreeting,
        latitude: Number(lat.toFixed(6)),
        longitude: Number(lon.toFixed(6)),
        gps_accuracy: accuracy,
        location_source: "GPS"
      });
    },
    (err) => {
      let msg = "Standortfreigabe abgebrochen oder nicht verfügbar. Es werden keine GPS-Daten gespeichert.";
      if (err && err.code === 1) {
        msg = "Standortzugriff wurde nicht erteilt. Es werden keine GPS-Daten gespeichert.";
      } else if (err && err.code === 3) {
        msg = "Zeitüberschreitung bei der Standortabfrage. Bitte versuche es bei Bedarf erneut.";
      }
      bannerCtrl?.setStatus(msg);
      bannerCtrl?.resetButtons();
      bannerCtrl?.focusActionOrClose();
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
  );
}

async function saveVisitToSupabase(payload) {
  if (isLocalEnvironment() || isExcludedFromTracking() || isTrackingOptedOut()) return;
  try {
    await fetch(`${TRACKER_CONFIG.SUPABASE_URL}/rest/v1/visitors`, {
      method: "POST",
      referrerPolicy: "no-referrer",
      headers: {
        "Content-Type": "application/json",
        apikey: TRACKER_CONFIG.SUPABASE_ANON_KEY,
        Authorization: `Bearer ${TRACKER_CONFIG.SUPABASE_ANON_KEY}`,
        Prefer: "return=minimal"
      },
      body: JSON.stringify(payload)
    });
  } catch (_) {}
}

async function reverseGeocodeGps(lat, lon) {
  try {
    const url = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&localityLanguage=de`;
    const res = await fetch(url, { referrerPolicy: "no-referrer" });
    const d = await res.json();
    const countryCode = (d.countryCode || "").toUpperCase();
    return {
      city: localizeCity(d.city || d.locality || "Aktueller Standort"),
      region: localizeRegion(d.principalSubdivision || ""),
      country: localizeCountry(countryCode, d.countryName || "Österreich"),
      countryCode
    };
  } catch (_) {
    return { city: "Aktueller Standort", region: "Tirol", country: "Österreich", countryCode: "AT" };
  }
}

function calcDistanceKm(lat1, lon1, lat2, lon2) {
  const toRad = (v) => (v * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function fetchVisitorGeo() {
  try {
    const r0 = await fetch("/api/geo", { referrerPolicy: "no-referrer" });
    if (r0.ok && (r0.headers.get("content-type") || "").includes("application/json")) {
      const g = await r0.json();
      if (g && g.ok && (g.country || g.region || g.city)) {
        const code = String(g.country || "").toUpperCase();
        return {
          ip: null,
          country: localizeCountry(code, g.country),
          countryCode: code,
          region: localizeRegion(g.region),
          city: localizeCity(g.city)
        };
      }
    }
  } catch (_) {}

  try {
    const r = await fetch("https://ipwho.is/", { referrerPolicy: "no-referrer" });
    const d = await r.json();
    if (d && d.success !== false && d.ip) {
      const code = (d.country_code || "").toUpperCase();
      return {
        ip: d.ip,
        country: localizeCountry(code, d.country),
        countryCode: code,
        region: localizeRegion(d.region),
        city: localizeCity(d.city)
      };
    }
  } catch (_) {}

  try {
    const r2 = await fetch("https://ipapi.co/json/", { referrerPolicy: "no-referrer" });
    const f = await r2.json();
    if (f && f.ip) {
      const code = (f.country_code || "").toUpperCase();
      return {
        ip: f.ip,
        country: localizeCountry(code, f.country_name),
        countryCode: code,
        region: localizeRegion(f.region),
        city: localizeCity(f.city)
      };
    }
  } catch (_) {}

  return { ip: "Unbekannt", country: "Unbekannt", countryCode: "", region: "", city: "" };
}

function formatLocationLabel(loc) {
  const parts = [];
  [loc.city, loc.region, loc.country].forEach((val) => {
    const clean = (val || "").trim();
    if (!clean || /^unbekannt$/i.test(clean)) return;
    if (!parts.some((p) => p.toLowerCase() === clean.toLowerCase())) {
      parts.push(clean);
    }
  });
  return parts;
}

function showGreetingBanner(message, geo, isGps, handlers) {
  const existing = document.querySelector(".geo-banner-slot");
  if (existing) existing.remove();

  const slot = document.createElement("aside");
  slot.className = "geo-banner-slot";
  slot.setAttribute("aria-label", "Regionaler Begrüßungshinweis");

  const banner = document.createElement("div");
  banner.className = "geo-banner";
  slot.appendChild(banner);

  let currentLoc = geo;
  let currentGps = isGps;

  const render = (msg, loc, gpsActive) => {
    currentLoc = loc;
    currentGps = gpsActive;

    const locParts = gpsActive
      ? formatLocationLabel({ city: loc.city, region: loc.region })
      : formatLocationLabel({ region: loc.region, country: loc.country });

    const tag = gpsActive
      ? `Freiwilliger GPS-Standort: ${locParts.join(" · ") || "Terfens"}`
      : locParts.length
        ? `Region erkannt: ${locParts.join(" · ")}`
        : "Willkommen auf terfens.me";

    const showIpBtn = !gpsActive && !locParts.length && typeof handlers?.onRequestIp === "function";
    const showGpsBtn = !gpsActive && "geolocation" in navigator && typeof handlers?.onRequestGps === "function";

    banner.innerHTML = `
      <div class="geo-banner-body">
        <span class="geo-banner-tag">${escapeHtml(tag)}</span>
        <p>${escapeHtml(msg)}</p>
        <div class="geo-banner-actions">
          ${showIpBtn ? '<button type="button" class="geo-action-btn geo-ip-btn">Region per IP erkennen</button>' : ""}
          ${showGpsBtn ? '<button type="button" class="geo-action-btn geo-gps-btn">Standort freiwillig per GPS prüfen</button>' : ""}
          <a class="geo-privacy-link" href="datenschutz.html#standort">Datenschutzhinweis zum Standort</a>
        </div>
        <p class="geo-status-note" role="status" aria-live="polite"></p>
      </div>
      <button type="button" class="geo-banner-close" aria-label="Begrüßungshinweis schließen">&times;</button>
    `;

    const closeBtn = banner.querySelector(".geo-banner-close");
    closeBtn.addEventListener("click", () => {
      safeStorageSet(getStorageSafe("sessionStorage"), "terfens-banner-dismissed", "true");
      slot.remove();
      const target = document.getElementById("back-to-top") || document.getElementById("main-content");
      target?.focus();
    });

    const ipBtn = banner.querySelector(".geo-ip-btn");
    if (ipBtn && handlers?.onRequestIp) {
      ipBtn.addEventListener("click", () => {
        ipBtn.disabled = true;
        ipBtn.setAttribute("aria-busy", "true");
        ipBtn.textContent = "Ermittle Region …";
        const note = banner.querySelector(".geo-status-note");
        if (note) note.textContent = "Ungefähre Region wird über IP abgefragt …";
        handlers.onRequestIp();
      });
    }

    const gpsBtn = banner.querySelector(".geo-gps-btn");
    if (gpsBtn && handlers?.onRequestGps) {
      gpsBtn.addEventListener("click", () => {
        gpsBtn.disabled = true;
        gpsBtn.setAttribute("aria-busy", "true");
        gpsBtn.textContent = "Ermittle Standort …";
        const note = banner.querySelector(".geo-status-note");
        if (note) note.textContent = "Standortabfrage wird vorbereitet …";
        handlers.onRequestGps();
      });
    }
  };

  render(message, currentLoc, currentGps);

  const footer = document.querySelector("footer");
  if (footer) {
    footer.insertAdjacentElement("beforebegin", slot);
  } else {
    document.body.appendChild(slot);
  }

  return {
    update(msg, loc, gpsActive) {
      render(msg, loc, gpsActive);
    },
    setStatus(text) {
      const note = banner.querySelector(".geo-status-note");
      if (note) note.textContent = text;
    },
    resetButtons() {
      const ipBtn = banner.querySelector(".geo-ip-btn");
      if (ipBtn) {
        ipBtn.disabled = false;
        ipBtn.removeAttribute("aria-busy");
        ipBtn.textContent = "Region per IP erkennen";
      }
      const gpsBtn = banner.querySelector(".geo-gps-btn");
      if (gpsBtn) {
        gpsBtn.disabled = false;
        gpsBtn.removeAttribute("aria-busy");
        gpsBtn.textContent = "Standort freiwillig per GPS prüfen";
      }
    },
    focusActionOrClose() {
      const nextFocus =
        banner.querySelector(".geo-gps-btn:not([disabled])") ||
        banner.querySelector(".geo-privacy-link") ||
        banner.querySelector(".geo-banner-close");
      nextFocus?.focus();
    }
  };
}

function initPrivacyOptOut() {
  const btn = document.getElementById("tracking-optout-btn");
  const statusEl = document.getElementById("tracking-optout-status");
  const badgeEl = document.getElementById("tracking-optout-badge");
  if (!btn || !statusEl) return;

  const lStorage = getStorageSafe("localStorage");
  const sStorage = getStorageSafe("sessionStorage");

  const render = () => {
    const ignored = safeStorageGet(lStorage, "terfens-ignore-tracking") === "true";
    btn.setAttribute("aria-pressed", String(ignored));
    btn.textContent = ignored
      ? "Statistik für dieses Gerät wieder aktivieren"
      : "Statistik & Begrüßungshinweis für dieses Gerät deaktivieren";
    if (badgeEl) {
      badgeEl.textContent = ignored ? "Statistik deaktiviert" : "Statistik aktiv (ohne Auto-IP-Geo)";
      badgeEl.classList.toggle("is-ignored", ignored);
    }
    statusEl.textContent = ignored
      ? "Status: Deaktiviert. Dieser Browser sendet auf terfens.me weder Zugriffsdaten noch startet er Standortfunktionen."
      : "Status: Aktiv (nur außerhalb lokaler Testumgebungen; externe IP-Regionserkennung und GPS erst nach aktivem Klick).";
  };

  btn.addEventListener("click", () => {
    const nextIgnored = safeStorageGet(lStorage, "terfens-ignore-tracking") !== "true";
    safeStorageSet(lStorage, "terfens-ignore-tracking", String(nextIgnored));
    if (nextIgnored) {
      safeStorageRemove(sStorage, "terfens-geo-cache");
      safeStorageRemove(sStorage, "terfens-banner-dismissed");
    }
    render();
  });

  render();
}

/* ---------------------------------------------------------
   2. Dark-/Light-Mode, Mobile Navigation & Scroll-Effekte
--------------------------------------------------------- */
function initTheme() {
  const root = document.documentElement;
  const btn = document.getElementById("theme-toggle");
  const lStorage = getStorageSafe("localStorage");
  const saved = safeStorageGet(lStorage, "terfens-theme");
  const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;

  const apply = (t) => {
    root.setAttribute("data-theme", t);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute("content", t === "light" ? "#f7f3eb" : "#111613");
    }
    if (!btn) return;
    btn.setAttribute("aria-label", t === "light" ? "Zum Dunkelmodus wechseln" : "Zum Hellmodus wechseln");
    btn.innerHTML = t === "light"
      ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg><span>Dunkel</span>`
      : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/></svg><span>Hell</span>`;
  };

  apply(saved === "light" || saved === "dark" ? saved : (prefersDark ? "dark" : "light"));
  if (btn) {
    btn.addEventListener("click", () => {
      const next = root.getAttribute("data-theme") === "light" ? "dark" : "light";
      btn.classList.add("is-switching");
      apply(next);
      safeStorageSet(lStorage, "terfens-theme", next);
      window.setTimeout(() => btn.classList.remove("is-switching"), 280);
    });
  }
}

function initMobileNav() {
  const header = document.querySelector(".site-header");
  const toggle = document.getElementById("nav-toggle");
  const nav = document.getElementById("primary-nav");
  if (!header || !toggle || !nav) return;

  let isOpen = false;
  let resizeTimer = 0;

  const setBackgroundInert = (inertState) => {
    document.querySelectorAll("main, footer, .geo-banner-slot").forEach((el) => {
      el.inert = Boolean(inertState);
    });
  };

  const syncInert = () => {
    const isMobile = window.innerWidth <= 1160;
    nav.inert = isMobile && !isOpen;
    setBackgroundInert(isMobile && isOpen);
  };

  const setOpen = (open) => {
    isOpen = Boolean(open);
    header.classList.toggle("is-nav-open", isOpen);
    toggle.setAttribute("aria-expanded", isOpen ? "true" : "false");
    toggle.setAttribute("aria-label", isOpen ? "Menü schließen" : "Menü öffnen");
    syncInert();
  };

  setOpen(false);

  toggle.addEventListener("click", () => setOpen(!isOpen));

  nav.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      if (isOpen) setOpen(false);
    });
  });

  document.addEventListener(
    "click",
    (e) => {
      if (isOpen && !header.contains(e.target)) {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
      }
    },
    true
  );

  header.addEventListener("focusout", () => {
    if (!isOpen) return;
    window.requestAnimationFrame(() => {
      if (isOpen && !header.contains(document.activeElement)) {
        setOpen(false);
      }
    });
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && isOpen) {
      setOpen(false);
      toggle.focus();
    }
  });

  window.addEventListener("resize", () => {
    document.body.classList.add("is-resizing");
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => document.body.classList.remove("is-resizing"), 150);

    if (window.innerWidth > 1160) {
      setOpen(false);
    } else {
      syncInert();
    }
  });
}

function initScrollEffects() {
  const header = document.querySelector(".site-header");
  if (!header) return;

  let bar = header.querySelector(".scroll-progress");
  if (!bar) {
    bar = document.createElement("div");
    bar.className = "scroll-progress";
    bar.setAttribute("aria-hidden", "true");
    header.appendChild(bar);
  }

  const heroFrame = document.querySelector(".hero .img-frame.panorama");

  let ticking = false;
  const update = () => {
    ticking = false;
    const scrollY = window.scrollY || window.pageYOffset || 0;
    header.classList.toggle("is-scrolled", scrollY > 12);

    if (!prefersReducedMotion()) {
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const ratio = docHeight > 0 ? Math.min(1, Math.max(0, scrollY / docHeight)) : 0;
      bar.style.clipPath = `inset(0 ${((1 - ratio) * 100).toFixed(2)}% 0 0)`;

      if (heroFrame) {
        const rect = heroFrame.getBoundingClientRect();
        if (rect.bottom > 0 && rect.top < window.innerHeight) {
          const offset = Math.min(28, Math.max(0, scrollY * 0.065));
          heroFrame.style.setProperty("--hero-parallax", `${offset.toFixed(1)}px`);
        }
      }
    }
  };

  const schedule = () => {
    if (!ticking) {
      ticking = true;
      window.requestAnimationFrame(update);
    }
  };

  update();
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule, { passive: true });
}

function initCardSpotlight() {
  if (prefersReducedMotion()) return;
  if (!window.matchMedia || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;

  const selector = [
    ".projects-grid .tip-card",
    ".photo-card",
    ".tour-card",
    ".server-wake-card",
    ".github-promo-card",
    ".guessr-hero-card",
    ".zr-mode-card"
  ].join(", ");

  let rafId = 0;
  let lastEvent = null;

  document.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerType && e.pointerType !== "mouse" && e.pointerType !== "pen") return;
      lastEvent = e;
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        const ev = lastEvent;
        if (!ev || !ev.target || typeof ev.target.closest !== "function") return;
        const card = ev.target.closest(selector);
        if (!card) return;
        const rect = card.getBoundingClientRect();
        const x = ev.clientX - rect.left;
        const y = ev.clientY - rect.top;
        card.style.setProperty("--mx", `${x.toFixed(1)}px`);
        card.style.setProperty("--my", `${y.toFixed(1)}px`);
      });
    },
    { passive: true }
  );
}

/* ---------------------------------------------------------
   3. Scroll-Reveal, Kennzahlen-Counter & Epochen-ScrollSpy
--------------------------------------------------------- */
function initScrollReveal() {
  const els = document.querySelectorAll(".reveal");
  if (!els.length) return;

  const revealTree = (target) => {
    if (!target) return;
    if (target.classList?.contains("reveal")) {
      target.classList.add("is-visible");
    }
    const parentReveal = target.closest?.(".reveal");
    if (parentReveal) parentReveal.classList.add("is-visible");
    target.querySelectorAll?.(".reveal").forEach((el) => el.classList.add("is-visible"));
  };

  const revealAll = () => {
    els.forEach((el) => el.classList.add("is-visible"));
  };

  const revealHashTarget = () => {
    const hash = window.location.hash;
    if (!hash || hash.length < 2) return;
    const id = safeDecodeHash(hash.slice(1));
    const target = document.getElementById(id);
    if (target) revealTree(target);
  };

  if (prefersReducedMotion() || !("IntersectionObserver" in window)) {
    revealAll();
    return;
  }

  const obs = new IntersectionObserver(
    (entries, observer) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          revealTree(entry.target);
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.08 }
  );

  els.forEach((el) => obs.observe(el));

  revealHashTarget();
  window.addEventListener("hashchange", revealHashTarget);

  document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
    anchor.addEventListener("click", () => {
      const href = anchor.getAttribute("href");
      if (!href || href.length < 2) return;
      const target = document.getElementById(safeDecodeHash(href.slice(1)));
      if (target) revealTree(target);
    });
  });

  document.addEventListener("focusin", (e) => {
    const revealParent = e.target.closest?.(".reveal");
    if (revealParent) revealTree(revealParent);
  });

  window.addEventListener("beforeprint", revealAll);
}

function initStatCounters() {
  const stats = document.querySelectorAll("[data-count-to]");
  if (!stats.length) return;
  if (prefersReducedMotion() || !("IntersectionObserver" in window)) return;

  const animateStat = (el) => {
    const target = parseFloat(el.dataset.countTo || "0");
    const decimals = parseInt(el.dataset.countDecimals || "0", 10);
    const suffix = el.dataset.countSuffix || "";
    const duration = 750;
    const start = performance.now();

    const formatVal = (val) => {
      const fixed = val.toFixed(decimals);
      return `${decimals > 0 ? fixed.replace(".", ",") : fixed}${suffix}`;
    };

    const tick = (now) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      el.textContent = formatVal(target * eased);
      if (progress < 1) {
        window.requestAnimationFrame(tick);
      } else {
        el.textContent = formatVal(target);
      }
    };

    window.requestAnimationFrame(tick);
  };

  const obs = new IntersectionObserver(
    (entries, observer) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          animateStat(entry.target);
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.25 }
  );

  stats.forEach((el) => obs.observe(el));
}

function initEpochScrollSpy() {
  const links = Array.from(document.querySelectorAll('.epoch-nav a[href^="#"]'));
  if (!links.length) return;

  const linkById = new Map();
  links.forEach((link) => {
    const id = link.getAttribute("href").slice(1);
    if (id) linkById.set(id, link);
  });

  const sections = Array.from(linkById.keys())
    .map((id) => document.getElementById(id))
    .filter(Boolean);
  if (!sections.length) return;

  const setActive = (id) => {
    links.forEach((link) => {
      const isCurrent = link.getAttribute("href") === `#${id}`;
      link.classList.toggle("is-current", isCurrent);
      if (isCurrent) {
        link.setAttribute("aria-current", "location");
      } else {
        link.removeAttribute("aria-current");
      }
    });
  };

  const initialHash = safeDecodeHash((window.location.hash || "").slice(1));
  if (linkById.has(initialHash)) {
    setActive(initialHash);
  } else {
    setActive(sections[0].id);
  }

  links.forEach((link) => {
    link.addEventListener("click", () => {
      const id = link.getAttribute("href").slice(1);
      if (id) setActive(id);
    });
  });

  if ("IntersectionObserver" in window) {
    const obs = new IntersectionObserver(
      (entries) => {
        const atBottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 24;
        if (atBottom) {
          setActive(sections[sections.length - 1].id);
          return;
        }
        const visible = entries.filter((e) => e.isIntersecting);
        if (!visible.length) return;
        visible.sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        setActive(visible[0].target.id);
      },
      { rootMargin: "-25% 0px -60% 0px", threshold: 0 }
    );
    sections.forEach((sec) => obs.observe(sec));
  }

  let endTicking = false;
  window.addEventListener(
    "scroll",
    () => {
      if (endTicking) return;
      endTicking = true;
      window.requestAnimationFrame(() => {
        endTicking = false;
        if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 24) {
          setActive(sections[sections.length - 1].id);
        }
      });
    },
    { passive: true }
  );
}

/* ---------------------------------------------------------
   4. Lokale Bilder & Ladezustände
--------------------------------------------------------- */
function initLocalImages() {
  document.querySelectorAll(".img-frame img[src]").forEach((img) => {
    const frame = img.closest(".img-frame");
    const trigger = frame?.querySelector(".img-trigger");
    if (!frame || !img.getAttribute("src")) return;

    const markLoaded = () => {
      frame.classList.remove("is-loading", "is-error");
      frame.classList.add("is-loaded");
      if (trigger) {
        trigger.disabled = false;
        trigger.removeAttribute("aria-disabled");
      }
    };

    const markError = () => {
      frame.classList.remove("is-loading", "is-loaded");
      frame.classList.add("is-error");
      if (trigger) {
        trigger.disabled = true;
        trigger.setAttribute("aria-disabled", "true");
      }
      const hint = frame.querySelector(".img-placeholder-hint");
      if (hint) hint.innerHTML = `<strong>${escapeHtml(img.alt || "Terfens in Tirol")}</strong>`;
    };

    if (img.complete) {
      if (img.naturalWidth > 0) markLoaded();
      else markError();
      return;
    }

    if (img.getAttribute("fetchpriority") !== "high") {
      frame.classList.add("is-loading");
    }
    img.addEventListener("load", markLoaded, { once: true });
    img.addEventListener("error", markError, { once: true });
  });
}

/* ---------------------------------------------------------
   5. Kategorie-Filter (Galerie & Ausflüge mit URL-Hash)
--------------------------------------------------------- */
function initCategoryFilters() {
  const grids = Array.from(document.querySelectorAll("[data-filter-grid], .grid-gallery"));
  const uniqueGrids = Array.from(new Set(grids));
  if (!uniqueGrids.length) return;

  uniqueGrids.forEach((grid) => {
    const scope = grid.closest("section") || document;
    const btns = Array.from(scope.querySelectorAll(".filter-btn"));
    const cards = Array.from(grid.querySelectorAll(".photo-card[data-category], .tour-card[data-category]"));
    const statusEl = scope.querySelector("[data-filter-status], .gallery-status");
    if (!btns.length || !cards.length) return;

    const validFilters = new Set(btns.map((b) => b.dataset.filter));
    const noun = grid.dataset.filterNoun || "Ansichten";

    const applyFilter = (f, { animate = false, updateHash = false } = {}) => {
      const filter = validFilters.has(f) ? f : "all";

      btns.forEach((b) => {
        const active = b.dataset.filter === filter;
        b.classList.toggle("active", active);
        b.setAttribute("aria-pressed", String(active));
      });

      let visibleCount = 0;
      let firstVisibleCard = null;
      cards.forEach((card) => {
        const hidden = filter !== "all" && card.dataset.category !== filter;
        card.classList.toggle("is-hidden", hidden);
        card.classList.remove("is-entering", "is-tablet-lead");

        if (!hidden) {
          if (!firstVisibleCard) firstVisibleCard = card;
          if (animate && !prefersReducedMotion()) {
            const delayMs = Math.min(180, visibleCount * 35);
            card.style.setProperty("--enter-delay", `${delayMs}ms`);
            void card.offsetWidth;
            card.classList.add("is-entering");
            card.addEventListener("animationend", () => card.classList.remove("is-entering"), { once: true });
          }
          visibleCount += 1;
        }
      });

      if (grid.classList.contains("grid-gallery") && filter !== "all" && firstVisibleCard && visibleCount >= 3 && visibleCount % 2 === 1) {
        firstVisibleCard.classList.add("is-tablet-lead");
      }

      const cols = filter === "all"
        ? 3
        : visibleCount === 1
          ? 1
          : (visibleCount === 2 || visibleCount === 4)
            ? 2
            : 3;

      grid.dataset.filter = filter;
      grid.dataset.cols = String(cols);
      grid.style.setProperty("--gallery-cols", String(cols));
      grid.style.setProperty("--grid-cols", String(cols));

      if (statusEl) {
        statusEl.textContent = filter === "all"
          ? `Alle ${visibleCount} ${noun}`
          : `${visibleCount} ${noun} in dieser Kategorie`;
      }

      if (updateHash && window.history?.replaceState) {
        const targetUrl = filter === "all"
          ? `${window.location.pathname}${window.location.search}`
          : `#${filter}`;
        window.history.replaceState(null, "", targetUrl);
      }
    };

    btns.forEach((btn) => {
      btn.addEventListener("click", () => {
        applyFilter(btn.dataset.filter, { animate: true, updateHash: true });
      });
    });

    window.addEventListener("hashchange", () => {
      const hashFilter = safeDecodeHash((window.location.hash || "").slice(1));
      applyFilter(validFilters.has(hashFilter) ? hashFilter : "all", { animate: true, updateHash: false });
    });

    const initialHash = safeDecodeHash((window.location.hash || "").slice(1));
    applyFilter(validFilters.has(initialHash) ? initialHash : "all", { animate: false, updateHash: false });
  });
}

/* ---------------------------------------------------------
   6. Tastatur- & Touch-bedienbare Lightbox
--------------------------------------------------------- */
function initLightbox() {
  const triggers = document.querySelectorAll(".img-trigger");
  if (!triggers.length) return;

  const lb = document.createElement("div");
  lb.className = "lightbox";
  lb.setAttribute("role", "dialog");
  lb.setAttribute("aria-modal", "true");
  lb.setAttribute("aria-labelledby", "lightbox-title");
  lb.setAttribute("aria-describedby", "lightbox-desc");
  lb.setAttribute("aria-hidden", "true");
  lb.inert = true;
  lb.innerHTML = `
    <span class="sr-only lightbox-live" aria-live="polite"></span>
    <button type="button" class="lightbox-btn lightbox-close" aria-label="Vollansicht schließen">&times;</button>
    <button type="button" class="lightbox-btn lightbox-prev" aria-label="Vorheriges Bild">&#8249;</button>
    <div class="lightbox-content">
      <img class="lightbox-img" alt="">
      <div class="lightbox-meta">
        <h2 id="lightbox-title" class="lightbox-title"></h2>
        <p id="lightbox-desc" class="lightbox-desc"></p>
        <div class="lightbox-credit"></div>
      </div>
    </div>
    <button type="button" class="lightbox-btn lightbox-next" aria-label="Nächstes Bild">&#8250;</button>
  `;
  document.body.appendChild(lb);

  const lbLive = lb.querySelector(".lightbox-live");
  const lbImg = lb.querySelector(".lightbox-img");
  const lbTitle = lb.querySelector(".lightbox-title");
  const lbDesc = lb.querySelector(".lightbox-desc");
  const lbCredit = lb.querySelector(".lightbox-credit");
  const closeBtn = lb.querySelector(".lightbox-close");
  const prevBtn = lb.querySelector(".lightbox-prev");
  const nextBtn = lb.querySelector(".lightbox-next");

  let items = [];
  let cur = 0;
  let lastTrigger = null;
  let touchStartX = 0;
  let touchStartY = 0;
  let touchTracking = false;
  let switchToken = 0;
  let switchFallbackTimer = 0;
  const savedInertStates = new Map();

  const setSiblingsInert = (active) => {
    if (active) {
      savedInertStates.clear();
      Array.from(document.body.children).forEach((el) => {
        if (el === lb) return;
        savedInertStates.set(el, el.inert);
        el.inert = true;
      });
    } else {
      savedInertStates.forEach((prevInert, el) => {
        if (el.isConnected) el.inert = prevInert;
      });
      savedInertStates.clear();
    }
  };

  triggers.forEach((trigger) => {
    const frame = trigger.closest(".img-frame");
    if (!frame) return;

    const badge = document.createElement("span");
    badge.className = "zoom-badge";
    badge.setAttribute("aria-hidden", "true");
    badge.textContent = "Vergrößern";
    trigger.appendChild(badge);

    trigger.addEventListener("click", () => {
      if (frame.classList.contains("is-error")) return;
      items = Array.from(document.querySelectorAll(".img-frame:not(.is-error)")).filter(
        (f) => f.querySelector("img[src]") && !f.closest(".photo-card, .tour-card")?.classList.contains("is-hidden")
      );
      const idx = items.indexOf(frame);
      if (idx !== -1) {
        lastTrigger = trigger;
        openAt(idx);
      }
    });
  });

  function getFocusable() {
    return Array.from(lb.querySelectorAll("button:not([disabled]), a[href]")).filter((el) => {
      const style = window.getComputedStyle(el);
      return style.display !== "none" && style.visibility !== "hidden" && el.getClientRects().length > 0;
    });
  }

  function openAt(i) {
    cur = (i + items.length) % items.length;
    const frame = items[cur];
    const img = frame.querySelector("img");
    const card = frame.closest(".photo-card, .tour-card, .timeline-item, .hero");
    const wasClosed = !lb.classList.contains("is-open");

    switchToken += 1;
    const activeToken = switchToken;
    window.clearTimeout(switchFallbackTimer);

    const nextSrc = img.dataset.fullUrl || img.currentSrc || img.src;

    if (!wasClosed && !prefersReducedMotion()) {
      lbImg.classList.add("is-switching");
      const finishFade = () => {
        if (activeToken !== switchToken) return;
        lbImg.classList.remove("is-switching");
      };
      lbImg.addEventListener("load", finishFade, { once: true });
      lbImg.addEventListener("error", finishFade, { once: true });
      switchFallbackTimer = window.setTimeout(finishFade, 1800);
    } else {
      lbImg.classList.remove("is-switching");
    }

    lbImg.src = nextSrc;
    lbImg.alt = img.alt || "Ansicht aus Terfens";

    const isHero = Boolean(card?.classList.contains("hero"));
    const heading = isHero
      ? frame.querySelector(".img-placeholder-hint strong")?.textContent?.trim() || img.alt || "Terfens"
      : card?.querySelector("h2, h3, h1")?.textContent?.trim() || img.alt || "Terfens";
    const desc = isHero
      ? card.querySelector(".hero-text p")?.textContent?.trim() || ""
      : card?.querySelector(".photo-caption p, .tour-desc, .timeline-item p")?.textContent?.trim() || "";

    lbTitle.textContent = `${heading} (${cur + 1} / ${items.length})`;
    lbDesc.textContent = desc;

    const srcUrl = img.dataset.sourceUrl || "";
    const safeUrl = /^https?:\/\//i.test(srcUrl) ? srcUrl : "";
    if (img.dataset.artist && safeUrl) {
      lbCredit.innerHTML = `Foto: ${escapeHtml(img.dataset.artist)} · <a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(img.dataset.license)} (Wikimedia)</a>`;
    } else if (img.dataset.artist) {
      lbCredit.textContent = `Foto: ${img.dataset.artist}`;
    } else {
      lbCredit.textContent = "";
    }

    const hasMultiple = items.length > 1;
    prevBtn.style.display = hasMultiple ? "flex" : "none";
    nextBtn.style.display = hasMultiple ? "flex" : "none";

    if (wasClosed) {
      setSiblingsInert(true);
      lb.inert = false;
      lb.setAttribute("aria-hidden", "false");
      lb.classList.add("is-open");
      document.body.style.overflow = "hidden";
      lb.scrollTop = 0;
      void lb.offsetHeight;
      closeBtn.focus();
      window.requestAnimationFrame(() => {
        if (lb.classList.contains("is-open") && !lb.contains(document.activeElement)) {
          closeBtn.focus();
        }
      });
    }

    if (lbLive) {
      lbLive.textContent = `Bild ${cur + 1} von ${items.length}: ${heading}`;
    }
  }

  function close() {
    switchToken += 1;
    window.clearTimeout(switchFallbackTimer);
    lb.classList.remove("is-open");
    lb.setAttribute("aria-hidden", "true");
    lb.inert = true;
    setSiblingsInert(false);
    document.body.style.overflow = "";
    lbImg.classList.remove("is-switching");
    lbImg.removeAttribute("src");
    lbImg.alt = "";

    if (lastTrigger && lastTrigger.isConnected && !lastTrigger.disabled) {
      lastTrigger.focus();
    }
    lastTrigger = null;
  }

  closeBtn.addEventListener("click", close);
  prevBtn.addEventListener("click", () => openAt(cur - 1));
  nextBtn.addEventListener("click", () => openAt(cur + 1));
  lb.addEventListener("click", (e) => {
    if (e.target === lb || e.target === lb.querySelector(".lightbox-content")) {
      close();
    }
  });

  lb.addEventListener(
    "touchstart",
    (e) => {
      if (!lb.classList.contains("is-open") || e.touches.length !== 1) {
        touchTracking = false;
        return;
      }
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
      touchTracking = true;
    },
    { passive: true }
  );

  lb.addEventListener(
    "touchend",
    (e) => {
      if (!touchTracking || !lb.classList.contains("is-open") || !e.changedTouches.length) return;
      touchTracking = false;
      const dx = e.changedTouches[0].clientX - touchStartX;
      const dy = e.changedTouches[0].clientY - touchStartY;

      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.2 && items.length > 1) {
        openAt(dx < 0 ? cur + 1 : cur - 1);
      } else if (lb.scrollTop <= 0 && dy > 90 && dy > Math.abs(dx) * 1.4) {
        close();
      }
    },
    { passive: true }
  );

  document.addEventListener("keydown", (e) => {
    if (!lb.classList.contains("is-open")) return;
    if (e.key === "Escape") {
      e.preventDefault();
      close();
      return;
    }
    if (e.key === "ArrowLeft" && items.length > 1) {
      e.preventDefault();
      openAt(cur - 1);
      return;
    }
    if (e.key === "ArrowRight" && items.length > 1) {
      e.preventDefault();
      openAt(cur + 1);
      return;
    }
    if (e.key === "Tab") {
      const focusable = getFocusable();
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  });
}

/* ---------------------------------------------------------
   7. Zwei-Klick-Wetter-Widget (Open-Meteo für Terfens)
--------------------------------------------------------- */
function describeWeatherCode(code) {
  const n = Number(code);
  if (n === 0) return { label: "Klarer Himmel", icon: "sun" };
  if (n === 1) return { label: "Überwiegend klar", icon: "partly" };
  if (n === 2) return { label: "Teilweise bewölkt", icon: "partly" };
  if (n === 3) return { label: "Bedeckt", icon: "cloud" };
  if (n === 45 || n === 48) return { label: "Nebel", icon: "fog" };
  if ([51, 53, 55].includes(n)) return { label: "Nieselregen", icon: "rain" };
  if ([56, 57].includes(n)) return { label: "Gefrierender Nieselregen", icon: "rain" };
  if ([61, 63, 65].includes(n)) return { label: "Regen", icon: "rain" };
  if ([66, 67].includes(n)) return { label: "Gefrierender Regen", icon: "rain" };
  if ([71, 73, 75, 77].includes(n)) return { label: "Schneefall", icon: "snow" };
  if ([80, 81, 82].includes(n)) return { label: "Regenschauer", icon: "rain" };
  if ([85, 86].includes(n)) return { label: "Schneeschauer", icon: "snow" };
  if ([95, 96, 99].includes(n)) return { label: "Gewitter", icon: "storm" };
  return { label: "Wechselhaft", icon: "partly" };
}

function renderWeatherIcon(iconType) {
  switch (iconType) {
    case "sun":
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>`;
    case "cloud":
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.5 19H7a4 4 0 0 1-.5-7.97A5.5 5.5 0 0 1 17.2 9.5 4.5 4.5 0 0 1 17.5 19z"/></svg>`;
    case "fog":
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 10h16M3 14h18M5 18h14M7 7a5 5 0 0 1 10 0"/></svg>`;
    case "rain":
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 15H7a4 4 0 0 1-.5-7.97A5.5 5.5 0 0 1 17.1 5.6 4 4 0 0 1 17 15z"/><path d="M8 18l-1 3M12 18l-1 3M16 18l-1 3"/></svg>`;
    case "snow":
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 15H7a4 4 0 0 1-.5-7.97A5.5 5.5 0 0 1 17.1 5.6 4 4 0 0 1 17 15z"/><path d="M8 19h.01M12 19h.01M16 19h.01M10 21h.01M14 21h.01"/></svg>`;
    case "storm":
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 14H7a4 4 0 0 1-.5-7.97A5.5 5.5 0 0 1 17.1 4.6 4 4 0 0 1 17 14z"/><path d="M13 14l-3 5h4l-2 4"/></svg>`;
    default:
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3"/><path d="M9 2v1M3 8h1M4.8 3.8l.7.7M17.5 19H8a4 4 0 0 1-.4-7.98A5 5 0 0 1 17 10.5a4 4 0 0 1 .5 8.5z"/></svg>`;
  }
}

function formatNumberDe(val, decimals = 1) {
  const num = Number(val);
  if (!Number.isFinite(num)) return "–";
  return num.toFixed(decimals).replace(".", ",");
}

const TERFENS_LIVE_ENDPOINT = "https://guessr-api.terfens.me/api/terfens-live";
const EDGE_WEATHER_ENDPOINT = "/api/web-search?type=weather";

function renderHourlyChartHtml(hourly) {
  if (!Array.isArray(hourly)) return "";
  const valid = hourly
    .slice(0, 24)
    .map((item) => {
      const temp = Number(item?.temperature);
      if (!Number.isFinite(temp)) return null;
      const rawHour = String(item?.hour || "").trim();
      const match = String(item?.time || "").match(/T(\d{2}:\d{2})/);
      const hour = rawHour || (match ? match[1] : "");
      const rain = item?.precipitationProbability === null || item?.precipitationProbability === undefined
        ? null
        : Number(item.precipitationProbability);
      const code = Number(item?.weatherCode) || 0;
      return {
        hour: hour || "–",
        temperature: temp,
        precipitationProbability: Number.isFinite(rain) ? rain : null,
        weatherCode: code
      };
    })
    .filter(Boolean);

  if (valid.length < 4) return "";

  const temps = valid.map((p) => p.temperature);
  const minTemp = Math.min(...temps);
  const maxTemp = Math.max(...temps);
  const span = Math.max(1, maxTemp - minTemp);

  const hasFrost = minTemp <= 0;
  const hasSnow = valid.some((p) => (p.weatherCode >= 71 && p.weatherCode <= 77) || (p.weatherCode >= 85 && p.weatherCode <= 86));
  const maxRain = valid.reduce((acc, p) => Math.max(acc, p.precipitationProbability || 0), 0);

  let pillText = "Trocken & ruhig";
  let pillWarn = false;
  if (hasSnow) {
    pillText = hasFrost ? "Schnee & Frost" : "Schnee möglich";
    pillWarn = true;
  } else if (hasFrost) {
    pillText = maxRain >= 30 ? `Frost · Regen ${Math.round(maxRain)} %` : "Frostgefahr";
    pillWarn = true;
  } else if (maxRain >= 30) {
    pillText = `Niederschlag bis ${Math.round(maxRain)} %`;
    pillWarn = true;
  }

  const w = 600;
  const h = 120;
  const padX = 20;
  const padTop = 18;
  const padBot = 18;
  const usableW = w - padX * 2;
  const usableH = h - padTop - padBot;

  const coords = valid.map((p, idx) => {
    const x = padX + (valid.length === 1 ? usableW / 2 : (idx / (valid.length - 1)) * usableW);
    const y = padTop + (1 - (p.temperature - minTemp) / span) * usableH;
    return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)), item: p };
  });

  const linePoints = coords.map((c) => `${c.x},${c.y}`).join(" ");
  const firstX = coords[0].x;
  const lastX = coords[coords.length - 1].x;
  const areaPoints = `${firstX},${h - 4} ${linePoints} ${lastX},${h - 4}`;

  const tickCount = Math.min(6, coords.length);
  const tickIndices = [];
  for (let i = 0; i < tickCount; i += 1) {
    const idx = tickCount === 1 ? 0 : Math.round((i * (coords.length - 1)) / (tickCount - 1));
    if (!tickIndices.includes(idx)) tickIndices.push(idx);
  }

  const dotsSvg = tickIndices
    .map((idx) => {
      const c = coords[idx];
      return `<circle class="weather-hourly-dot" cx="${c.x}" cy="${c.y}" r="4.5" />`;
    })
    .join("");

  const ticksHtml = tickIndices
    .map((idx) => {
      const item = coords[idx].item;
      const rainLabel = Number.isFinite(item.precipitationProbability) && item.precipitationProbability >= 20
        ? ` · ${Math.round(item.precipitationProbability)}%`
        : "";
      return `
        <li class="weather-hourly-tick">
          <span class="weather-hourly-time">${escapeHtml(item.hour)}</span>
          <span class="weather-hourly-temp">${escapeHtml(formatNumberDe(item.temperature, 0))}&nbsp;&deg;C</span>
          <span class="weather-hourly-rain">${escapeHtml(rainLabel ? rainLabel.slice(3) : "–")}</span>
        </li>
      `;
    })
    .join("");

  const pillCls = pillWarn ? "weather-hourly-pill is-warn" : "weather-hourly-pill";
  const ariaLabel = `24-Stunden-Temperaturverlauf zwischen ${formatNumberDe(minTemp, 0)} und ${formatNumberDe(maxTemp, 0)} Grad Celsius`;

  return `
    <div class="weather-hourly" aria-label="24-Stunden-Wetterverlauf für Terfens">
      <div class="weather-hourly-head">
        <span class="live-services-title">24-Stunden-Verlauf (${escapeHtml(formatNumberDe(minTemp, 0))}&ndash;${escapeHtml(formatNumberDe(maxTemp, 0))}&nbsp;&deg;C)</span>
        <span class="${pillCls}">${escapeHtml(pillText)}</span>
      </div>
      <svg class="weather-hourly-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${escapeHtml(ariaLabel)}">
        <polygon class="weather-hourly-area" points="${areaPoints}" />
        <polyline class="weather-hourly-line" points="${linePoints}" />
        ${dotsSvg}
      </svg>
      <ol class="weather-hourly-ticks">
        ${ticksHtml}
      </ol>
    </div>
  `;
}

function formatSunTime(isoStr) {
  const match = String(isoStr || "").match(/T(\d{2}:\d{2})/);
  return match ? match[1] : "–";
}

function sanitizeLiveServiceUrl(rawUrl) {
  const val = String(rawUrl || "").trim();
  if (val === "guessr.html" || val === "https://terfens.me/guessr.html") {
    return { href: "guessr.html", external: false };
  }
  if (val === "zeitreise.html" || val === "https://terfens.me/zeitreise.html") {
    return { href: "zeitreise.html", external: false };
  }
  if (/^https:\/\/[a-z0-9.-]+\.terfens\.me(?:\/.*)?$/i.test(val)) {
    return { href: val, external: true };
  }
  return { href: "#", external: false };
}

function mergeLiveServices(apiServices, extraItems) {
  const combined = [];
  const seenIds = new Set();
  const seenUrls = new Set();
  const addItem = (svc) => {
    if (!svc || typeof svc !== "object") return;
    const idKey = String(svc.id || "").trim().toLowerCase();
    const normUrl = sanitizeLiveServiceUrl(svc.url).href.toLowerCase();
    if ((idKey && seenIds.has(idKey)) || (normUrl && normUrl !== "#" && seenUrls.has(normUrl))) {
      return;
    }
    if (idKey) seenIds.add(idKey);
    if (normUrl && normUrl !== "#") seenUrls.add(normUrl);
    combined.push(svc);
  };
  const primaryItems = Array.isArray(apiServices?.items) ? apiServices.items : [];
  primaryItems.forEach(addItem);
  if (Array.isArray(extraItems)) {
    extraItems.forEach(addItem);
  }
  return { items: combined };
}

async function timedHealthFetch(url, options = {}, timeoutMs = 4000) {
  const startedAt = typeof performance !== "undefined" && typeof performance.now === "function"
    ? performance.now()
    : Date.now();
  const controller = typeof AbortController === "function" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetch(url, {
      ...options,
      signal: controller ? controller.signal : undefined
    });
    const elapsed = (typeof performance !== "undefined" && typeof performance.now === "function"
      ? performance.now()
      : Date.now()) - startedAt;
    return { ok: Boolean(res && res.ok), latencyMs: Math.max(1, Math.round(elapsed)) };
  } catch {
    return { ok: false, latencyMs: null };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function probeExtraLiveServices() {
  const zeitreisePromise = timedHealthFetch("zeitreise/data/photos.json", { cache: "no-cache" }).then((r) => ({
    id: "zeitreise",
    name: "Terfens Zeitreise",
    url: "zeitreise.html",
    status: r.ok ? "online" : "offline",
    latencyMs: r.latencyMs
  }));

  const chatPromise = (async () => {
    const direct = await timedHealthFetch("https://chat.terfens.me/api/health", {
      mode: "cors",
      referrerPolicy: "no-referrer"
    });
    if (direct.ok) {
      return {
        id: "chat",
        name: "Terfens Chat",
        url: "https://chat.terfens.me",
        status: "online",
        latencyMs: direct.latencyMs
      };
    }
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const t0 = typeof performance !== "undefined" && performance.now ? performance.now() : Date.now();
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 4000) : null;
    let fallbackOnline = false;
    let fallbackLatency = null;
    try {
      const res = await fetch("/api/status", {
        referrerPolicy: "no-referrer",
        signal: ctrl ? ctrl.signal : undefined
      });
      if (res.ok) {
        const payload = await res.json();
        fallbackOnline = Boolean(payload?.serverOnline);
        const t1 = typeof performance !== "undefined" && performance.now ? performance.now() : Date.now();
        fallbackLatency = Math.max(1, Math.round(t1 - t0));
      }
    } catch {
      fallbackOnline = false;
    } finally {
      if (timer) clearTimeout(timer);
    }
    return {
      id: "chat",
      name: "Terfens Chat",
      url: "https://chat.terfens.me",
      status: fallbackOnline ? "online" : "offline",
      latencyMs: fallbackOnline ? fallbackLatency : null
    };
  })();

  return Promise.all([zeitreisePromise, chatPromise]);
}

function renderLiveServicesHtml(services) {
  const items = Array.isArray(services?.items) ? services.items : [];
  if (!items.length) return "";

  const chips = items
    .map((svc) => {
      const isOnline = svc.status === "online";
      const isOffline = svc.status === "offline";
      const statusLabel = isOnline ? "Online" : isOffline ? "Offline" : "Eingeschränkt";
      const statusClass = isOnline ? "is-online" : isOffline ? "is-offline" : "is-degraded";
      const hasLatency =
        isOnline &&
        svc.latencyMs !== null &&
        svc.latencyMs !== undefined &&
        svc.latencyMs !== "" &&
        Number.isFinite(Number(svc.latencyMs)) &&
        Number(svc.latencyMs) > 0;
      const latencyText = hasLatency ? ` · ${Math.round(Number(svc.latencyMs))} ms` : "";
      const link = sanitizeLiveServiceUrl(svc.url);
      const linkAttrs = link.external ? ' target="_blank" rel="noopener noreferrer"' : "";
      return `
        <a class="live-service-chip ${statusClass}" href="${escapeHtml(link.href)}"${linkAttrs}>
          <span class="live-service-name">${escapeHtml(svc.name || svc.id)}</span>
          <span class="live-service-state">
            <span class="live-status-dot" aria-hidden="true"></span>
            <span>${escapeHtml(statusLabel)}${escapeHtml(latencyText)}</span>
          </span>
        </a>
      `;
    })
    .join("");

  return `
    <div class="live-services" aria-label="Live-Status aller Terfens-Projekte">
      <div class="live-services-head">
        <span class="live-services-title">Live-Status aller Projekte</span>
        <span class="live-services-note">Server-Check (60&nbsp;s Cache)</span>
      </div>
      <div class="live-services-grid">
        ${chips}
      </div>
    </div>
  `;
}

function computeWeisslahnCheck(cur, todayForecast) {
  const temp = Number(cur?.temperature);
  const wind = Number(cur?.windSpeed) || 0;
  const code = Number(cur?.weatherCode);
  const rainProb = Number(todayForecast?.precipitationProbability) || 0;
  const isStorm = code >= 95;
  const isRain = (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || rainProb >= 65;
  const isSnow = (code >= 71 && code <= 77) || (code >= 85 && code <= 86);

  if (isStorm) {
    return { badge: "Gewitterwarnung", text: "Am Badesee Weißlahn & am Berg heute lieber Schutz suchen.", warn: true };
  }
  if (isSnow) {
    return { badge: "Winterwetter", text: "Schneefall oder Glätte – perfekt für einen gemütlichen Spaziergang mit fester Kleidung.", warn: true };
  }
  if (isRain) {
    return { badge: "Regenjacke einpacken", text: `Niederschlagsrisiko ${Math.round(rainProb)} % – heute eher nass rund um die Weißlahn.`, warn: true };
  }
  if (Number.isFinite(temp) && temp >= 24 && wind < 25 && rainProb < 35) {
    return { badge: "Top Badewetter", text: "Sonnig und warm – ideale Bedingungen für den Badesee Weißlahn.", warn: false };
  }
  if (Number.isFinite(temp) && temp >= 12 && temp < 24 && wind < 30 && rainProb < 40) {
    return { badge: "Ideal zum Wandern", text: "Angenehme Temperaturen für Maria Larch, Umlberg oder den Innradweg.", warn: false };
  }
  return { badge: "Frisch & ruhig", text: "Kühles Wetter in Terfens – warm anziehen für Ausflüge im Inntal.", warn: false };
}

function renderWeisslahnHtml(cur, todayForecast) {
  const info = computeWeisslahnCheck(cur, todayForecast);
  const cls = info.warn ? "weisslahn-chip weisslahn-chip--warn" : "weisslahn-chip";
  return `
    <div class="${cls}" aria-label="Weißlahn- und Ausflugswetter">
      <div><strong>Weißlahn &amp; Ausflug:</strong> ${escapeHtml(info.text)}</div>
      <span class="weisslahn-chip-badge">${escapeHtml(info.badge)}</span>
    </div>
  `;
}

function readZeitreiseLocalRecord() {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem("terfens_zeitreise_stats_v1") : null;
    const obj = raw ? JSON.parse(raw) : {};
    const best = Number(obj?.bestClassic) || 0;
    const streak = Number(obj?.dailyStreak) || 0;
    return {
      id: "zeitreise",
      game: "Terfens Zeitreise",
      leader: best > 0 ? "Dein Rekord" : "Noch offen",
      score: best > 0 ? `${Math.round(best).toLocaleString("de-AT")} Pkt. · Streak ${streak}` : "Jetzt spielen",
      url: "zeitreise.html"
    };
  } catch {
    return {
      id: "zeitreise",
      game: "Terfens Zeitreise",
      leader: "Noch offen",
      score: "Jetzt spielen",
      url: "zeitreise.html"
    };
  }
}

async function fetchJsonWithTimeout(url, timeoutMs = 4000) {
  const controller = typeof AbortController === "function" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetch(url, {
      mode: "cors",
      referrerPolicy: "no-referrer",
      signal: controller ? controller.signal : undefined
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function readLocalMiniGameStats() {
  const safeJson = (key) => {
    try {
      const raw = typeof localStorage !== "undefined" ? localStorage.getItem(key) : null;
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  };
  const guessr = safeJson("terfens-guessr-stats-v1") || {};
  const guessrBest = Number(guessr.bestScore ?? guessr.best ?? guessr.highScore ?? 0) || 0;
  const guessrGames = Number(guessr.gamesPlayed ?? guessr.played ?? 0) || 0;

  let quizBest = 0;
  try {
    quizBest = Number.parseInt(typeof localStorage !== "undefined" ? (localStorage.getItem("terfens_quiz_best_v1") || "0") : "0", 10) || 0;
  } catch { quizBest = 0; }
  const quizDaily = safeJson("terfens_quiz_daily_v1") || {};
  const quizStreak = Number(quizDaily.streak || 0) || 0;

  const wort = safeJson("terfens_wort_stats_v1") || {};
  const wortWins = Number(wort.wins ?? wort.won ?? 0) || 0;
  const wortStreak = Number(wort.streak ?? wort.currentStreak ?? 0) || 0;

  const zeit = safeJson("terfens_zeitreise_stats_v1") || {};
  const zeitBest = Number(zeit.bestClassic || 0) || 0;
  const zeitStreak = Number(zeit.dailyStreak || 0) || 0;

  return { guessrBest, guessrGames, quizBest, quizStreak, wortWins, wortStreak, zeitBest, zeitStreak };
}

function readQuizWortLocalRecord() {
  const s = readLocalMiniGameStats();
  const hasQuiz = s.quizBest > 0;
  const hasWort = s.wortWins > 0;
  if (!hasQuiz && !hasWort) {
    return {
      id: "quizwort",
      game: "Quiz & Wort",
      leader: "Noch offen",
      score: "Jetzt spielen",
      url: "quiz.html"
    };
  }
  const parts = [];
  if (hasQuiz) parts.push(`Quiz ${s.quizBest}`);
  if (hasWort) parts.push(`Wort ${s.wortWins}S`);
  return {
    id: "quizwort",
    game: "Quiz & Wort",
    leader: "Dein Rekord",
    score: parts.join(" · "),
    url: hasQuiz ? "quiz.html" : "wort.html"
  };
}

function getViennaTodayKey() {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Vienna",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).formatToParts(new Date());
    const map = {};
    for (const p of parts) map[p.type] = p.value;
    if (map.year && map.month && map.day) return `${map.year}-${map.month}-${map.day}`;
  } catch {}
  return new Date().toISOString().slice(0, 10);
}

function readDailyPassStatus() {
  const today = getViennaTodayKey();
  const safeJson = (key) => {
    try {
      const raw = typeof localStorage !== "undefined" ? localStorage.getItem(key) : null;
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  };
  const guessr = safeJson("terfens-guessr-daily-v1");
  const quiz = safeJson("terfens_quiz_daily_v1");
  const wort = safeJson("terfens_wort_daily_v1");
  const zeit = safeJson("terfens_zeitreise_daily_v1");

  const items = [
    { id: "guessr", label: "Guessr", url: "guessr.html", done: Boolean(guessr && guessr.dateKey === today) },
    { id: "quiz", label: "Quiz", url: "quiz.html", done: Boolean(quiz && quiz.dateKey === today) },
    { id: "wort", label: "Wort", url: "wort.html", done: Boolean(wort && wort.dateKey === today && (wort.status === "won" || wort.status === "lost")) },
    { id: "zeitreise", label: "Zeitreise", url: "zeitreise.html", done: Boolean(zeit && zeit.dateKey === today) }
  ];
  const doneCount = items.filter((i) => i.done).length;
  return { today, items, doneCount, total: items.length, complete: doneCount === items.length };
}

function computeWeeklyLeague(lists) {
  const rankPts = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
  const byPlayer = new Map();

  const addEntry = (rawName, gameLabel, points) => {
    const clean = String(rawName || "").trim();
    if (!clean || clean === "–" || clean === "Noch offen" || clean === "Dein Rekord") return;
    const key = clean.toLowerCase();
    let rec = byPlayer.get(key);
    if (!rec) {
      rec = { name: clean, basePoints: 0, games: [], gameSet: new Set() };
      byPlayer.set(key, rec);
    }
    if (points > 0) rec.basePoints += points;
    if (!rec.gameSet.has(gameLabel)) {
      rec.gameSet.add(gameLabel);
      rec.games.push(gameLabel);
    }
  };

  for (const src of lists || []) {
    const arr = Array.isArray(src?.items) ? src.items : [];
    const seenInGame = new Set();
    let rankIdx = 0;
    for (const item of arr) {
      const name = String(src.getName(item) || "").trim();
      if (!name || name === "–") continue;
      const key = name.toLowerCase();
      if (seenInGame.has(key)) continue;
      seenInGame.add(key);
      if (rankIdx >= rankPts.length) break;
      addEntry(name, src.game, rankPts[rankIdx]);
      rankIdx += 1;
    }
  }

  try {
    const authUser = typeof window !== "undefined" && window.TerfensAuth && typeof window.TerfensAuth.getUser === "function"
      ? window.TerfensAuth.getUser()
      : null;
    if (authUser && authUser.username && typeof readDailyPassStatus === "function") {
      const daily = readDailyPassStatus();
      if (daily && daily.doneCount > 0) {
        const bonus = daily.doneCount * 3 + (daily.complete ? 3 : 0);
        addEntry(authUser.username, "Tages-Pass", bonus);
      }
    }
  } catch {}

  return [...byPlayer.values()]
    .map((p) => {
      const multiBonus = Math.max(0, p.games.length - 1) * 5;
      return {
        name: p.name,
        points: p.basePoints + multiBonus,
        games: p.games
      };
    })
    .sort((a, b) => b.points - a.points || b.games.length - a.games.length || a.name.localeCompare(b.name, "de"))
    .slice(0, 5);
}

async function fetchHallOfFame() {
  const today = getViennaTodayKey();
  const [guessrData, schachData, besiData, odysseyData] = await Promise.all([
    fetchJsonWithTimeout(`https://guessr-api.terfens.me/api/daily-leaderboard?date=${encodeURIComponent(today)}`),
    fetchJsonWithTimeout("https://schach.terfens.me/api/leaderboard?category=blitz"),
    fetchJsonWithTimeout("https://besirunner.terfens.me/api/leaderboard"),
    fetchJsonWithTimeout("https://odyssey9.terfens.me/api/highscores")
  ]);

  const guessrList = Array.isArray(guessrData?.entries)
    ? guessrData.entries
    : (Array.isArray(guessrData?.items) ? guessrData.items : (Array.isArray(guessrData) ? guessrData : []));
  const schachList = Array.isArray(schachData?.items) ? schachData.items : [];
  const besiList = Array.isArray(besiData?.solo) ? besiData.solo : [];
  const odysseyList = Array.isArray(odysseyData?.items) ? odysseyData.items : [];

  const guessrTop = guessrList[0] || null;
  const schachTop = schachList[0] || null;
  const besiTop = besiList[0] || null;
  const odysseyTop = odysseyList[0] || null;

  const entries = [
    {
      id: "guessr",
      game: "TerfensGuessr",
      leader: guessrTop?.nickname || guessrTop?.name || guessrTop?.username || "–",
      score: Number.isFinite(Number(guessrTop?.score)) ? `${Math.round(Number(guessrTop.score)).toLocaleString("de-AT")} Pkt.` : "Kein Abruf",
      url: "guessr.html"
    },
    {
      id: "schach",
      game: "Terfens Schach",
      leader: schachTop?.username || "–",
      score: Number.isFinite(Number(schachTop?.eloBlitz)) ? `${Math.round(Number(schachTop.eloBlitz))} Blitz-Elo` : "Kein Abruf",
      url: "https://schach.terfens.me"
    },
    {
      id: "besirunner",
      game: "BESI Super Run",
      leader: besiTop?.name || "–",
      score: Number.isFinite(Number(besiTop?.score)) ? `${Math.round(Number(besiTop.score)).toLocaleString("de-AT")} Pkt.` : "Kein Abruf",
      url: "https://besirunner.terfens.me"
    },
    {
      id: "odyssey9",
      game: "Odyssey 9",
      leader: odysseyTop?.name || "–",
      score: Number.isFinite(Number(odysseyTop?.score)) ? `${Math.round(Number(odysseyTop.score)).toLocaleString("de-AT")} Pkt.` : "Kein Abruf",
      url: "https://odyssey9.terfens.me"
    },
    readZeitreiseLocalRecord(),
    readQuizWortLocalRecord()
  ];

  entries.league = computeWeeklyLeague([
    { game: "Schach", items: schachList, getName: (x) => x?.username },
    { game: "BESI", items: besiList, getName: (x) => x?.name },
    { game: "Odyssey 9", items: odysseyList, getName: (x) => x?.name },
    { game: "Guessr", items: guessrList, getName: (x) => x?.nickname || x?.name || x?.username }
  ]);
  return entries;
}

function buildChampionSummary(entries) {
  const counts = new Map();
  for (const e of entries) {
    if (!e || e.id === "zeitreise" || e.id === "quizwort") continue;
    const raw = String(e.leader || "").trim();
    if (!raw || raw === "–" || raw === "Noch offen" || raw === "Dein Rekord") continue;
    const key = raw.toLowerCase();
    const prev = counts.get(key) || { name: raw, titles: [] };
    prev.titles.push(e.game);
    counts.set(key, prev);
  }
  const ranked = [...counts.values()].sort((a, b) => b.titles.length - a.titles.length);
  const top = ranked[0] || null;
  const activeCount = entries.filter((e) => e && e.leader && e.leader !== "–" && e.leader !== "Noch offen").length;
  if (top && top.titles.length >= 2) {
    return {
      title: top.name,
      sub: `Führt in ${top.titles.length} Spielen (${top.titles.join(", ")})`
    };
  }
  if (top) {
    return {
      title: top.name,
      sub: `Aktueller #1 in ${top.titles[0]} · ${activeCount}/${entries.length} Disziplinen besetzt`
    };
  }
  return {
    title: "Noch offen",
    sub: "Sichere dir den #1-Titel in Schach, BESI, Odyssey 9, Guessr, Zeitreise & Quiz/Wort"
  };
}

function renderHallOfFameHtml(entries) {
  if (!Array.isArray(entries) || !entries.length) return "";
  const champion = buildChampionSummary(entries);
  const daily = readDailyPassStatus();
  const dailyPills = daily.items
    .map((item) => `<a class="daily-pass-pill${item.done ? " is-done" : ""}" href="${escapeHtml(item.url)}">${item.done ? "&#10003;" : "&#9675;"} ${escapeHtml(item.label)}</a>`)
    .join("");
  const league = Array.isArray(entries.league) ? entries.league : [];
  const leagueHtml = league.length
    ? `
      <div class="hof-league-card" role="region" aria-label="Terfens Wochen-Liga">
        <div class="hof-league-head">
          <span class="hof-league-title">🏅 Terfens Wochen-Liga (Top 5)</span>
          <span class="live-services-note">Kombi-Wertung (+5 Bonus je Spiel)</span>
        </div>
        <ol class="hof-league-list">
          ${league
            .map(
              (row, idx) => `
            <li class="hof-league-row">
              <span class="hof-league-rank">${idx === 0 ? "👑" : `#${idx + 1}`}</span>
              <div class="hof-league-main">
                <strong class="hof-league-name">${escapeHtml(row.name)}</strong>
                <span class="hof-league-tags">${escapeHtml(row.games.join(" · "))}</span>
              </div>
              <span class="hof-league-pts">${Math.round(row.points)} Pkt.</span>
            </li>`
            )
            .join("")}
        </ol>
      </div>
    `
    : "";
  const cards = entries
    .map((entry) => {
      const link = sanitizeLiveServiceUrl(entry.url);
      const attrs = link.external ? ' target="_blank" rel="noopener noreferrer"' : "";
      return `
        <a class="hof-card" href="${escapeHtml(link.href)}"${attrs}>
          <span class="hof-game">${escapeHtml(entry.game || "")}</span>
          <span class="hof-leader">${escapeHtml(entry.leader || "–")}</span>
          <span class="hof-score">${escapeHtml(entry.score || "")}</span>
        </a>
      `;
    })
    .join("");
  return `
    <div class="hall-of-fame" aria-label="Terfens Hall of Fame">
      <div class="live-services-head">
        <span class="live-services-title">Terfens Hall of Fame (#1 Rekorde)</span>
        <span class="live-services-note">First-Party-Abruf</span>
      </div>
      <div class="daily-pass-bar" role="region" aria-label="Terfens Tages-Pass">
        <span class="daily-pass-title">🗓️ Terfens Tages-Pass (${daily.doneCount}/${daily.total})</span>
        <div class="daily-pass-pills">${dailyPills}</div>
      </div>
      <div class="hof-champion-card" role="region" aria-label="Terfens-Champion">
        <span class="hof-champion-label">🏆 Terfens-Champion</span>
        <strong class="hof-champion-name">${escapeHtml(champion.title)}</strong>
        <span class="hof-champion-sub">${escapeHtml(champion.sub)}</span>
      </div>
      ${leagueHtml}
      <div class="hall-of-fame-grid">
        ${cards}
      </div>
    </div>
  `;
}

function initWeatherWidgets() {
  const widgets = Array.from(document.querySelectorAll("[data-weather-widget]"));
  if (!widgets.length) return;

  const dayFmt = new Intl.DateTimeFormat("de-AT", { weekday: "short", day: "2-digit", month: "2-digit" });
  const timeFmt = new Intl.DateTimeFormat("de-AT", { hour: "2-digit", minute: "2-digit" });

  widgets.forEach((widget) => {
    const isFullMode = widget.dataset.liveMode === "full";

    const loadWeather = async () => {
      const loadBtn = widget.querySelector("[data-weather-load]");
      const hasLive = Boolean(widget.querySelector(".weather-live"));
      if (loadBtn) {
        loadBtn.disabled = true;
        loadBtn.setAttribute("aria-busy", "true");
        loadBtn.textContent = hasLive ? "Aktualisiere …" : "Lade Live-Daten …";
      }

      const fetchJsonWithTimeout = (url, timeoutMs = 4000) => {
        const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
        const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
        return fetch(url, {
          referrerPolicy: "no-referrer",
          signal: ctrl ? ctrl.signal : undefined
        })
          .then((res) => (res.ok ? res.json() : null))
          .catch(() => null)
          .finally(() => {
            if (timer) clearTimeout(timer);
          });
      };

      const extraPromise = isFullMode ? probeExtraLiveServices() : Promise.resolve([]);
      const primaryPromise = fetchJsonWithTimeout(TERFENS_LIVE_ENDPOINT, 4000);
      const edgePromise = fetchJsonWithTimeout(EDGE_WEATHER_ENDPOINT, 4000);

      try {
        const [primaryData, edgeData, extraItems] = await Promise.all([
          primaryPromise,
          edgePromise,
          extraPromise
        ]);

        const primaryValid = Boolean(
          primaryData?.ok && primaryData?.weather?.current && Array.isArray(primaryData?.weather?.forecast)
        );
        const edgeValid = Boolean(
          edgeData?.ok && edgeData?.weather?.current && Array.isArray(edgeData?.weather?.forecast)
        );
        const hofEntries = isFullMode && primaryValid ? await fetchHallOfFame().catch(() => []) : [];

        let weather = null;
        let usedEdgeFallback = false;
        let dataServices = null;

        if (primaryValid) {
          weather = { ...primaryData.weather };
          dataServices = primaryData.services;
          if ((!Array.isArray(weather.hourly) || weather.hourly.length < 4) && Array.isArray(edgeData?.weather?.hourly)) {
            weather.hourly = edgeData.weather.hourly;
          }
        } else if (edgeValid) {
          weather = edgeData.weather;
          usedEdgeFallback = true;
        } else {
          throw new Error("Ungültige Live-Daten");
        }

        const cur = weather.current;
        const forecast = weather.forecast;
        const curInfo = describeWeatherCode(cur.weatherCode);
        const updatedStr = timeFmt.format(new Date());
        const sunriseStr = formatSunTime(weather.today?.sunrise);
        const sunsetStr = formatSunTime(weather.today?.sunset);
        const staleBadge = weather.stale
          ? `<span class="weather-stale-badge">Zwischenspeicher (Fallback)</span>`
          : usedEdgeFallback
            ? `<span class="weather-stale-badge">24/7 Edge-Wetter</span>`
            : "";

        const forecastHtml = forecast
          .slice(0, 3)
          .map((day) => {
            const dInfo = describeWeatherCode(day.weatherCode);
            const dateObj = new Date(`${day.date}T12:00:00`);
            const label = Number.isNaN(dateObj.getTime()) ? String(day.date || "") : dayFmt.format(dateObj);
            const rainText = Number.isFinite(Number(day.precipitationProbability))
              ? `Niederschlag: ${Math.round(Number(day.precipitationProbability))} %`
              : "Niederschlag: –";
            return `
              <li class="weather-day">
                <div class="weather-day-header">
                  <span class="weather-day-name">${escapeHtml(label)}</span>
                  <span class="weather-day-icon">${renderWeatherIcon(dInfo.icon)}</span>
                </div>
                <span class="weather-day-desc">${escapeHtml(dInfo.label)}</span>
                <span class="weather-day-temps">${escapeHtml(formatNumberDe(day.tempMax, 0))}&nbsp;&deg;C <span>/ ${escapeHtml(formatNumberDe(day.tempMin, 0))}&nbsp;&deg;C</span></span>
                <span class="weather-day-rain">${escapeHtml(rainText)}</span>
              </li>
            `;
          })
          .join("");

        const isOffline = typeof navigator !== "undefined" && navigator.onLine === false;
        const hourlyHtml = renderHourlyChartHtml(weather.hourly);
        const weisslahnHtml = isFullMode ? renderWeisslahnHtml(cur, forecast[0]) : "";
        const fallbackServerItems = [
          { id: "guessr", name: "TerfensGuessr", url: "guessr.html", status: "degraded", latencyMs: null },
          { id: "schach", name: "Terfens Schach", url: "https://schach.terfens.me", status: "offline", latencyMs: null },
          { id: "besirunner", name: "BESI Super Run", url: "https://besirunner.terfens.me", status: "offline", latencyMs: null },
          { id: "odyssey9", name: "Odyssey 9", url: "https://odyssey9.terfens.me", status: "offline", latencyMs: null }
        ];
        const mergedServices = usedEdgeFallback
          ? mergeLiveServices({ items: extraItems }, fallbackServerItems)
          : mergeLiveServices(dataServices, extraItems);
        const servicesHtml = isFullMode ? renderLiveServicesHtml(mergedServices) : "";
        const hofHtml = isFullMode && !usedEdgeFallback ? renderHallOfFameHtml(hofEntries) : "";
        const sleepNoteHtml = usedEdgeFallback && isFullMode && !isOffline
          ? `
            <div class="weather-sleep-note" role="status" aria-live="polite">
              <span>Wetter läuft 24/7 über Cloudflare Edge. Der Homelab-Server für Chat, Schach &amp; Ranglisten ist gerade im Ruhemodus.</span>
              <button type="button" class="btn btn-primary" data-server-wake-btn data-wake-source="live-offline">Server einschalten anfragen</button>
              <p class="server-wake-status" data-server-wake-status role="status" aria-live="polite"></p>
            </div>
          `
          : "";

        const sourceHtml = usedEdgeFallback
          ? `24/7-First-Party-Abruf über Cloudflare Edge (Wetterdaten: <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo</a>, 15&nbsp;Min. zwischengespeichert).`
          : `First-Party-Abruf über <code>guessr-api.terfens.me</code> &amp; Cloudflare Edge (Wetterdaten: <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo</a>, serverseitig zwischengespeichert).`;

        widget.innerHTML = `
          <div class="weather-live">
            <div class="weather-current">
              <div class="weather-current-main">
                <span class="weather-icon-badge" aria-hidden="true">${renderWeatherIcon(curInfo.icon)}</span>
                <div>
                  <div class="weather-temp">${escapeHtml(formatNumberDe(cur.temperature, 1))}&nbsp;&deg;C ${staleBadge}</div>
                  <div class="weather-summary">${escapeHtml(curInfo.label)} in Terfens</div>
                  <div class="weather-details">Gefühlt ${escapeHtml(formatNumberDe(cur.apparentTemperature, 1))}&nbsp;&deg;C &middot; Wind ${escapeHtml(String(Math.round(cur.windSpeed || 0)))}&nbsp;km/h &middot; Sonne ${escapeHtml(sunriseStr)}&ndash;${escapeHtml(sunsetStr)}&nbsp;Uhr</div>
                </div>
              </div>
              <div class="weather-current-meta">
                <span role="status" aria-live="polite">Aktualisiert: ${escapeHtml(updatedStr)}&nbsp;Uhr</span>
                <button type="button" class="btn btn-secondary weather-refresh-btn" data-weather-load>Aktualisieren</button>
              </div>
            </div>
            <p class="weather-inline-error is-hidden" role="status" aria-live="polite"></p>
            <ul class="weather-forecast" aria-label="3-Tage-Wettervorschau für Terfens">
              ${forecastHtml}
            </ul>
            ${hourlyHtml}
            ${weisslahnHtml}
            ${sleepNoteHtml}
            ${servicesHtml}
            ${hofHtml}
            <p class="weather-source">
              ${sourceHtml}
            </p>
          </div>
        `;

        const refreshBtn = widget.querySelector("[data-weather-load]");
        refreshBtn?.addEventListener("click", loadWeather);
        if (usedEdgeFallback && isFullMode && !isOffline) {
          bindServerWakeButton(widget);
        }
        refreshBtn?.focus();
      } catch (_) {
        const isOffline = typeof navigator !== "undefined" && navigator.onLine === false;
        const offlineMsg = isOffline
          ? "Du bist aktuell offline. Sobald wieder eine Verbindung besteht, kannst du die Live-Daten erneut laden."
          : "Die Live-Wetterdaten für Terfens konnten gerade weder über guessr-api.terfens.me noch über den Edge-Fallback geladen werden. Bitte versuche es in einem Moment erneut.";

        const inlineErr = widget.querySelector(".weather-inline-error");
        if (hasLive && inlineErr) {
          if (loadBtn) {
            loadBtn.disabled = false;
            loadBtn.removeAttribute("aria-busy");
            loadBtn.textContent = "Aktualisieren";
          }
          inlineErr.textContent = isOffline
            ? "Offline: Aktualisierung nicht möglich. Die zuletzt geladenen Daten bleiben sichtbar."
            : "Aktualisierung fehlgeschlagen. Die zuletzt geladenen Daten bleiben sichtbar.";
          inlineErr.classList.remove("is-hidden");
          loadBtn?.focus();
        } else {
          const fallbackItems = !isOffline && isFullMode ? await extraPromise.catch(() => []) : [];
          const fallbackServicesHtml = fallbackItems.length ? renderLiveServicesHtml({ items: fallbackItems }) : "";
          const wakeBlock = !isOffline
            ? `
              <button type="button" class="btn btn-primary" data-server-wake-btn data-wake-source="live-offline">Server einschalten anfragen</button>
            `
            : "";
          const wakeStatus = !isOffline
            ? `<p class="server-wake-status" data-server-wake-status role="status" aria-live="polite"></p>`
            : "";
          widget.innerHTML = `
            <div class="weather-error" role="status" aria-live="polite">
              <p>${escapeHtml(offlineMsg)}</p>
              <div class="weather-error-actions">
                <button type="button" class="btn btn-secondary" data-weather-load>Erneut versuchen</button>
                ${wakeBlock}
              </div>
              ${wakeStatus}
              ${fallbackServicesHtml}
            </div>
          `;
          const retryBtn = widget.querySelector("[data-weather-load]");
          retryBtn?.addEventListener("click", loadWeather);
          if (!isOffline) {
            bindServerWakeButton(widget);
          }
          retryBtn?.focus();
        }
      }
    };

    widget.querySelector("[data-weather-load]")?.addEventListener("click", loadWeather);
  });
}

const SERVER_WAKE_ENDPOINT = "/api/wake";
const SERVER_WAKE_STORAGE_KEY = "terfens-server-wake-v1";
const SERVER_WAKE_LIMIT = 3;
const SERVER_WAKE_WINDOW_MS = 60 * 60 * 1000;
let wakeRequestInFlight = false;

function pruneWakeTimestamps(list, now = Date.now(), windowMs = SERVER_WAKE_WINDOW_MS) {
  if (!Array.isArray(list)) return [];
  const cutoff = now - windowMs;
  return list
    .map((val) => Number(val))
    .filter((ts) => Number.isFinite(ts) && ts > cutoff && ts <= now + 60000)
    .sort((a, b) => a - b);
}

function getWakeQuotaState(timestamps, now = Date.now(), limit = SERVER_WAKE_LIMIT, windowMs = SERVER_WAKE_WINDOW_MS) {
  const active = pruneWakeTimestamps(timestamps, now, windowMs);
  const used = active.length;
  const remaining = Math.max(0, limit - used);
  const limited = used >= limit;
  const retryAfterSeconds = limited && active.length > 0
    ? Math.max(1, Math.ceil((active[0] + windowMs - now) / 1000))
    : 0;
  return { used, remaining, limited, retryAfterSeconds, timestamps: active };
}

function formatWakeRetryMinutes(seconds) {
  const sec = Number(seconds);
  if (!Number.isFinite(sec) || sec <= 0) return "1 Min.";
  return `${Math.max(1, Math.ceil(sec / 60))} Min.`;
}

function readLocalWakeTimestamps() {
  const raw = safeStorageGet(getStorageSafe("localStorage"), SERVER_WAKE_STORAGE_KEY);
  if (!raw) return [];
  try {
    return pruneWakeTimestamps(JSON.parse(raw));
  } catch (_) {
    return [];
  }
}

function writeLocalWakeTimestamps(timestamps) {
  const clean = pruneWakeTimestamps(timestamps);
  safeStorageSet(
    getStorageSafe("localStorage"),
    SERVER_WAKE_STORAGE_KEY,
    JSON.stringify(clean)
  );
  return clean;
}

function updateAllWakeUI({ message = "", tone = "", disabled = false, busy = false, label = "Server einschalten anfragen" } = {}) {
  document.querySelectorAll("[data-server-wake-btn]").forEach((btn) => {
    btn.disabled = disabled;
    if (busy) {
      btn.setAttribute("aria-busy", "true");
    } else {
      btn.removeAttribute("aria-busy");
    }
    btn.textContent = label;
  });
  document.querySelectorAll("[data-server-wake-status]").forEach((el) => {
    el.classList.remove("is-success", "is-warning", "is-error");
    if (tone) el.classList.add(`is-${tone}`);
    if (message) el.textContent = message;
  });
}

function syncWakeUIFromLocalState() {
  const quota = getWakeQuotaState(readLocalWakeTimestamps());
  if (quota.limited) {
    updateAllWakeUI({
      message: `Stundenlimit erreicht (${SERVER_WAKE_LIMIT}/${SERVER_WAKE_LIMIT}). Nächste Anfrage in ca. ${formatWakeRetryMinutes(quota.retryAfterSeconds)} möglich.`,
      tone: "warning",
      disabled: true,
      label: "Limit erreicht (3/3)"
    });
  } else if (quota.used > 0) {
    updateAllWakeUI({
      message: `Noch ${quota.remaining} von ${SERVER_WAKE_LIMIT} Anfragen diese Stunde frei.`,
      tone: "",
      disabled: false,
      label: "Server einschalten anfragen"
    });
  } else {
    updateAllWakeUI({
      message: `Max. ${SERVER_WAKE_LIMIT} Anfragen pro Stunde (Schutz vor Spam).`,
      tone: "",
      disabled: false,
      label: "Server einschalten anfragen"
    });
  }
}

async function handleServerWakeClick(event) {
  const trigger = event.currentTarget;
  if (!trigger || wakeRequestInFlight) return;

  const localQuota = getWakeQuotaState(readLocalWakeTimestamps());
  if (localQuota.limited) {
    syncWakeUIFromLocalState();
    return;
  }

  const source = trigger.dataset.wakeSource === "live-offline" ? "live-offline" : "projects";
  wakeRequestInFlight = true;
  updateAllWakeUI({
    message: "Sende Benachrichtigung …",
    tone: "",
    disabled: true,
    busy: true,
    label: "Sende Nachricht …"
  });

  try {
    const res = await fetch(SERVER_WAKE_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ source }),
      referrerPolicy: "no-referrer"
    });
    let data = null;
    try {
      data = await res.json();
    } catch (_) {
      data = null;
    }

    if (res.ok && data?.ok) {
      const now = Date.now();
      const localList = readLocalWakeTimestamps();
      localList.push(now);
      const serverRemaining = Number.isFinite(Number(data.remaining))
        ? Math.max(0, Math.min(SERVER_WAKE_LIMIT, Math.round(Number(data.remaining))))
        : Math.max(0, SERVER_WAKE_LIMIT - localList.length);
      const neededCount = SERVER_WAKE_LIMIT - serverRemaining;
      while (localList.length < neededCount) {
        localList.unshift(now);
      }
      writeLocalWakeTimestamps(localList.slice(-SERVER_WAKE_LIMIT));

      if (serverRemaining === 0) {
        updateAllWakeUI({
          message: `Nachricht gesendet! Stundenlimit (${SERVER_WAKE_LIMIT}/${SERVER_WAKE_LIMIT}) erreicht.`,
          tone: "success",
          disabled: true,
          label: "Limit erreicht (3/3)"
        });
      } else {
        updateAllWakeUI({
          message: `Nachricht gesendet! Johannes wurde benachrichtigt (noch ${serverRemaining} von ${SERVER_WAKE_LIMIT} Anfragen diese Stunde frei).`,
          tone: "success",
          disabled: false,
          label: "Server einschalten anfragen"
        });
      }
      return;
    }

    if (res.status === 429) {
      const retrySec = Number(data?.retryAfterSeconds) || 3600;
      const syntheticStart = Date.now() - Math.max(0, SERVER_WAKE_WINDOW_MS - retrySec * 1000);
      writeLocalWakeTimestamps(Array(SERVER_WAKE_LIMIT).fill(syntheticStart));
      updateAllWakeUI({
        message: `Stundenlimit erreicht (${SERVER_WAKE_LIMIT}/${SERVER_WAKE_LIMIT}). Nächste Anfrage in ca. ${formatWakeRetryMinutes(retrySec)} möglich.`,
        tone: "warning",
        disabled: true,
        label: "Limit erreicht (3/3)"
      });
      return;
    }

    updateAllWakeUI({
      message: "Benachrichtigungsdienst ist aktuell noch nicht aktiv oder nicht erreichbar.",
      tone: "error",
      disabled: false,
      label: "Server einschalten anfragen"
    });
  } catch (_) {
    updateAllWakeUI({
      message: "Benachrichtigungsdienst ist aktuell noch nicht aktiv oder nicht erreichbar.",
      tone: "error",
      disabled: false,
      label: "Server einschalten anfragen"
    });
  } finally {
    wakeRequestInFlight = false;
  }
}

function bindServerWakeButton(rootEl) {
  const scope = rootEl || document;
  scope.querySelectorAll("[data-server-wake-btn]").forEach((btn) => {
    if (btn.dataset.wakeBound === "1") return;
    btn.dataset.wakeBound = "1";
    btn.addEventListener("click", handleServerWakeClick);
  });
  if (!wakeRequestInFlight) {
    syncWakeUIFromLocalState();
  }
}

function initServerWakeButtons() {
  if (!document.querySelector("[data-server-wake-btn]")) return;
  bindServerWakeButton(document);

  const kicker = document.querySelector("#server-wecker .tip-kicker");
  if (!kicker) return;
  fetch("/api/status", { headers: { Accept: "application/json" } })
    .then((res) => {
      if (!res.ok || !(res.headers.get("content-type") || "").includes("application/json")) return null;
      return res.json();
    })
    .then((data) => {
      if (!data || typeof data.serverOnline !== "boolean") return;
      kicker.textContent = data.serverOnline
        ? "Homelab-Server · Terfens · Online"
        : "Homelab-Server · Terfens · Schläft";
    })
    .catch(() => {});
}

/* ---------------------------------------------------------
   8. Zwei-Klick-Karte, Offline Service Worker & Nach oben
--------------------------------------------------------- */
function resolvePoiFromQuery(search, validIds) {
  const rawSearch = String(search || "").trim();
  if (!rawSearch) return null;
  let candidate = "";
  try {
    const params = new URLSearchParams(rawSearch.startsWith("?") ? rawSearch : `?${rawSearch}`);
    candidate = String(params.get("poi") || "").trim().toLowerCase();
  } catch (_) {
    return null;
  }
  if (!candidate) return null;
  if (validIds && typeof validIds.has === "function" && !validIds.has(candidate)) {
    return null;
  }
  return candidate;
}

function buildOsmUrls(poi = {}) {
  const defaultLat = TRACKER_CONFIG.TERFENS_LAT;
  const defaultLon = TRACKER_CONFIG.TERFENS_LON;
  const defaultBbox = [11.615, 47.31, 11.678, 47.342];

  const parseCoord = (raw, maxAbs) => {
    if (raw === null || raw === undefined) return null;
    if (typeof raw === "string" && raw.trim() === "") return null;
    const num = Number(raw);
    return Number.isFinite(num) && Math.abs(num) <= maxAbs ? num : null;
  };

  const latNum = parseCoord(poi.lat, 90);
  const lonNum = parseCoord(poi.lon, 180);
  const lat = latNum !== null ? latNum : defaultLat;
  const lon = lonNum !== null ? lonNum : defaultLon;

  const zoomRaw = poi.zoom !== null && poi.zoom !== undefined && String(poi.zoom).trim() !== "" ? Number(poi.zoom) : NaN;
  const zoom = Number.isInteger(zoomRaw) && zoomRaw >= 1 && zoomRaw <= 19 ? zoomRaw : 15;

  let bboxParts = defaultBbox;
  if (typeof poi.bbox === "string" && poi.bbox.trim()) {
    const rawParts = poi.bbox.split(",").map((part) => part.trim());
    const parsed = rawParts.map((p) => (p === "" ? NaN : Number(p)));
    if (parsed.length === 4 && parsed.every((n) => Number.isFinite(n))) {
      bboxParts = parsed;
    }
  } else if (
    Array.isArray(poi.bbox) &&
    poi.bbox.length === 4 &&
    poi.bbox.every((n) => n !== null && n !== undefined && String(n).trim() !== "" && Number.isFinite(Number(n)))
  ) {
    bboxParts = poi.bbox.map((n) => Number(n));
  } else if (latNum !== null && lonNum !== null) {
    const dLon = 0.008;
    const dLat = 0.0045;
    bboxParts = [
      Number((lon - dLon).toFixed(4)),
      Number((lat - dLat).toFixed(4)),
      Number((lon + dLon).toFixed(4)),
      Number((lat + dLat).toFixed(4))
    ];
  }

  const bboxParam = encodeURIComponent(bboxParts.map((n) => n.toFixed(4)).join(","));
  const markerParam = encodeURIComponent(`${lat.toFixed(4)},${lon.toFixed(4)}`);
  const latStr = lat.toFixed(4);
  const lonStr = lon.toFixed(4);

  return {
    embedUrl: `https://www.openstreetmap.org/export/embed.html?bbox=${bboxParam}&layer=mapnik&marker=${markerParam}`,
    externalUrl: `https://www.openstreetmap.org/?mlat=${encodeURIComponent(latStr)}&mlon=${encodeURIComponent(lonStr)}#map=${zoom}/${encodeURIComponent(latStr)}/${encodeURIComponent(lonStr)}`
  };
}

function initMapConsent() {
  const wrapper = document.querySelector(".map-wrapper[data-map-src]");
  const btn = document.getElementById("load-map-btn");
  if (!wrapper || !btn) return;

  const poiBtns = Array.from(document.querySelectorAll(".map-poi-btn"));
  const poiById = new Map(poiBtns.map((b) => [(b.dataset.poiId || "").toLowerCase(), b]));
  const detailEl = document.getElementById("map-poi-detail");
  const coordsEl = document.getElementById("map-coords-text");
  const footerLink = document.getElementById("map-external-footer-link");
  const consentExtLink = document.getElementById("map-external-consent-link");
  const consentTitle = document.getElementById("map-consent-title");

  let activeIframe = null;
  let activeTitle = "Terfens in Tirol";

  const selectPoi = (poiBtn, { updateUrl = false } = {}) => {
    if (!poiBtn) return;
    const poiId = poiBtn.dataset.poiId || "ueberblick";
    const poiTitle = poiBtn.dataset.poiTitle || "Terfens";
    const poiDesc = poiBtn.dataset.poiDesc || "";
    const poiCoords = poiBtn.dataset.poiCoords || "";
    const { embedUrl, externalUrl } = buildOsmUrls({
      lat: poiBtn.dataset.poiLat,
      lon: poiBtn.dataset.poiLon,
      bbox: poiBtn.dataset.poiBbox,
      zoom: poiBtn.dataset.poiZoom
    });

    activeTitle = poiTitle;
    wrapper.dataset.poiActive = poiId;
    wrapper.dataset.mapSrc = embedUrl;

    poiBtns.forEach((b) => {
      const isCurrent = b === poiBtn;
      b.classList.toggle("active", isCurrent);
      b.setAttribute("aria-pressed", String(isCurrent));
    });

    if (detailEl) {
      detailEl.innerHTML = "";
      const strong = document.createElement("strong");
      strong.textContent = poiTitle;
      detailEl.appendChild(strong);
      if (poiDesc) {
        const span = document.createElement("span");
        span.textContent = ` – ${poiDesc}`;
        detailEl.appendChild(span);
      }
    }

    if (coordsEl && poiCoords) {
      coordsEl.textContent = `Koordinaten: ${poiCoords}`;
    }
    if (footerLink) footerLink.href = externalUrl;
    if (consentExtLink) consentExtLink.href = externalUrl;
    if (consentTitle) {
      consentTitle.textContent =
        poiId === "ueberblick"
          ? "Interaktive Karte von Terfens"
          : `Interaktive Karte: ${poiTitle}`;
    }
    if (btn && btn.isConnected) {
      btn.textContent =
        poiId === "ueberblick" ? "Karte laden" : `${poiBtn.textContent.trim()} auf Karte laden`;
    }

    if (activeIframe && activeIframe.isConnected) {
      activeIframe.title = `OpenStreetMap Karte: ${poiTitle}`;
      activeIframe.src = embedUrl;
    }

    if (updateUrl && window.history?.replaceState) {
      try {
        const params = new URLSearchParams(window.location.search || "");
        if (poiId === "ueberblick") {
          params.delete("poi");
        } else {
          params.set("poi", poiId);
        }
        const qs = params.toString();
        const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash || ""}`;
        window.history.replaceState(null, "", nextUrl);
      } catch (_) {}
    }
  };

  poiBtns.forEach((poiBtn) => {
    poiBtn.addEventListener("click", () => selectPoi(poiBtn, { updateUrl: true }));
  });

  const initialPoiId = resolvePoiFromQuery(window.location.search, poiById);
  if (initialPoiId && poiById.has(initialPoiId)) {
    selectPoi(poiById.get(initialPoiId), { updateUrl: false });
  }

  btn.addEventListener("click", () => {
    const src = wrapper.dataset.mapSrc;
    const consentBox = wrapper.querySelector(".map-consent");
    if (!src || !consentBox) return;

    const iframe = document.createElement("iframe");
    iframe.title = `OpenStreetMap Karte: ${activeTitle}`;
    iframe.loading = "lazy";
    iframe.referrerPolicy = "strict-origin-when-cross-origin";
    iframe.tabIndex = -1;
    iframe.src = src;

    activeIframe = iframe;
    consentBox.replaceWith(iframe);
    iframe.focus();
  });
}

function initServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  if (window.location.protocol === "file:") return;
  const path = (window.location.pathname || "").toLowerCase();
  if (/^\/admin(?:\.html)?\/?$/i.test(path)) return;

  const register = () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  };

  if (document.readyState === "complete") {
    register();
  } else {
    window.addEventListener("load", register, { once: true });
  }
}

function initBackToTop() {
  const btn = document.getElementById("back-to-top");
  if (btn) {
    btn.addEventListener("click", () => {
      window.scrollTo({
        top: 0,
        behavior: prefersReducedMotion() ? "auto" : "smooth"
      });
      const main = document.getElementById("main-content");
      main?.focus({ preventScroll: true });
    });
  }
}

function initReloadButtons() {
  document.querySelectorAll("[data-reload-page]").forEach((btn) => {
    btn.addEventListener("click", () => {
      window.location.reload();
    });
  });
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/* ---------------------------------------------------------
   Interaktive 2-Klick-Leaflet-Karten (Ausflüge & Ortsteile)
   --------------------------------------------------------- */
const TERFENS_POIS = [
  { name: "Terfens Dorf & St. Juliana", elev: "591 m ü. A.", lat: 47.3222, lon: 11.6423, desc: "Ortskern mit Pfarrkirche, Gemeindeamt und Dorfplatz.", url: "ortsteile.html#dorf", type: "ort" },
  { name: "Wallfahrtskirche Maria Larch", elev: "655 m ü. A.", lat: 47.3271, lon: 11.6308, desc: "Barocke Wallfahrtskirche mit Gnadenbrunnen am Waldrand.", url: "ausfluege.html", type: "ausflug" },
  { name: "Badesee & Freizeitpark Weißlahn", elev: "540 m ü. A.", lat: 47.3220, lon: 11.6570, desc: "4,4 ha Naturbadesee mit Liegewiese und Innradweg-Anschluss.", url: "ortsteile.html#weisslahn", type: "both" },
  { name: "Ortsteil Vomperbach", elev: "564 m ü. A.", lat: 47.3265, lon: 11.6696, desc: "Größter Ortsteil mit Christuskirche und Planetenlehrpfad.", url: "ortsteile.html#vomperbach", type: "ort" },
  { name: "Weiler Umlberg", elev: "820 m ü. A.", lat: 47.3352, lon: 11.6396, desc: "Sonniger Bergweiler mit Weitblick Richtung Ganalm.", url: "ortsteile.html#umlberg", type: "both" },
  { name: "Neu-Terfens", elev: "550 m ü. A.", lat: 47.3192, lon: 11.6495, desc: "Wohn- und Freizeitgebiet im Talboden nahe A12 und Inn.", url: "ortsteile.html#neu-terfens", type: "ort" },
  { name: "Vomper Loch / Ganalm-Zustieg", elev: "1.190 m ü. A.", lat: 47.3490, lon: 11.6350, desc: "Einstieg ins wildromantische Karwendeltal („Grand Canyon Tirols“).", url: "ausfluege.html", type: "ausflug" },
  { name: "S-Bahn Terfens-Weer", elev: "544 m ü. A.", lat: 47.3156, lon: 11.6337, desc: "Halbstundentakt nach Innsbruck und Schwaz/Jenbach.", url: "index.html?poi=sbahn-terfens-weer#karte", type: "both" },
  { name: "S-Bahn Pill-Vomperbach", elev: "546 m ü. A.", lat: 47.3237, lon: 11.6769, desc: "Östliche S-Bahn-Haltestelle nahe Vomperbach und Forchat.", url: "index.html?poi=sbahn-pill-vomperbach#karte", type: "both" }
];

function initLeafletPoiMaps() {
  const boxes = document.querySelectorAll("[data-leaflet-map]");
  if (!boxes.length) return;

  boxes.forEach((box) => {
    const loadBtn = box.querySelector("[data-leaflet-load]");
    const consent = box.querySelector(".map-consent");
    const canvas = box.querySelector("[data-leaflet-canvas]");
    if (!loadBtn || !canvas) return;

    loadBtn.addEventListener("click", () => {
      if (!window.L) {
        loadBtn.textContent = "Karte konnte nicht geladen werden";
        loadBtn.disabled = true;
        return;
      }
      if (consent) consent.hidden = true;
      canvas.hidden = false;

      const mapType = box.dataset.leafletMap || "all";
      const pois = TERFENS_POIS.filter((p) => mapType === "all" || p.type === "both" || (mapType === "ausfluege" ? p.type === "ausflug" : p.type === "ort"));

      const map = window.L.map(canvas, { scrollWheelZoom: false }).setView([47.3258, 11.6465], 13);
      window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 18,
        attribution: "&copy; OpenStreetMap-Mitwirkende"
      }).addTo(map);

      const bounds = [];
      const poiIcon = window.L.divIcon({
        className: "leaflet-poi-pin",
        html: '<span class="leaflet-poi-pin-dot"></span>',
        iconSize: [20, 20],
        iconAnchor: [10, 10],
        popupAnchor: [0, -12]
      });
      pois.forEach((poi) => {
        const popup = document.createElement("div");
        const title = document.createElement("strong");
        title.textContent = poi.name;
        const meta = document.createElement("div");
        meta.textContent = `${poi.elev} · ${poi.desc}`;
        popup.append(title, meta);
        const marker = window.L.marker([poi.lat, poi.lon], { icon: poiIcon }).addTo(map).bindPopup(popup);
        bounds.push(marker.getLatLng());
      });
      if (bounds.length > 1) {
        map.fitBounds(window.L.latLngBounds(bounds), { padding: [32, 32] });
      }
      setTimeout(() => map.invalidateSize(), 120);
    });
  });
}

/* ---------------------------------------------------------
   Globale Schnellsuche (100 % lokal & offlinefähig)
   --------------------------------------------------------- */
const SITE_SEARCH_INDEX = [
  { title: "Startseite", desc: "Überblick, Kennzahlen, Live-Wetter & Projekte", tag: "Seite", url: "/index.html" },
  { title: "Ortsteile & Wappen", desc: "Dorf, Vomperbach, Neu-Terfens, Umlberg, Forchat & Weißlahn", tag: "Seite", url: "/ortsteile.html" },
  { title: "Ausflüge & Wandern", desc: "Maria Larch, Badesee Weißlahn, Vomper Loch & Ganalm", tag: "Seite", url: "/ausfluege.html" },
  { title: "Geschichte & Chronik", desc: "Von Teruanes (1085) bis zur Gegenwart", tag: "Seite", url: "/geschichte.html" },
  { title: "Fotogalerie", desc: "Impressionen rund um Terfens und das Inntal", tag: "Seite", url: "/galerie.html" },
  { title: "TerfensGuessr", desc: "Street-View-Ortsquiz mit Tages-Challenge & Duell", tag: "Spiel", url: "/guessr.html" },
  { title: "Terfens Zeitreise", desc: "Jahr historischer Fotos erraten & Damals-vs.-Heute-Entdecker", tag: "Spiel", url: "/zeitreise.html" },
  { title: "Terfens Quiz", desc: "20 Fragen zu Terfens – Klassik & Schnellrunde, 100 % offline", tag: "Spiel", url: "/quiz.html" },
  { title: "Terfens-Wort", desc: "Tägliches 5-Buchstaben-Wortspiel rund um Terfens & Tirol (Tiroler Wordle)", tag: "Spiel", url: "/wort.html" },
  { title: "Events & Silvester-Countdown", desc: "Nächste Termine in Terfens, Silvester, Bergfeuer, Grasausläuten & Feiertage (.ics)", tag: "Live", url: "/events.html" },
  { title: "Terfens KI-Assistent (KI-Chat)", desc: "Chatbot für Fragen zu Ortsteilen, Ausflügen, Geschichte, Live-Wetter & Events", tag: "KI", url: "/ki.html" },
  { title: "Terfens Chat", desc: "Ende-zu-Ende-verschlüsselter Community-Chat (PWA)", tag: "Projekt", url: "https://chat.terfens.me", external: true },
  { title: "Terfens Schach", desc: "Online-Schach, Bots, 120+ Taktiken & Stockfish WASM", tag: "Projekt", url: "https://schach.terfens.me", external: true },
  { title: "BESI Super Run", desc: "Multiplayer 2D-Jump-&-Run mit Livekurs", tag: "Projekt", url: "https://besirunner.terfens.me", external: true },
  { title: "Odyssey 9 – Jupiter Incident", desc: "Retro-Sci-Fi-FPS mit Handy-Steuerung & Online Co-op/PvP", tag: "Projekt", url: "https://odyssey9.terfens.me", external: true },
  { title: "Wallfahrtskirche Maria Larch", desc: "Barocke Wallfahrtskirche & Gnadenbrunnen im Lärchenwald", tag: "Ort", url: "/ausfluege.html" },
  { title: "Badesee Weißlahn", desc: "4,4 ha Naturbadesee mit Liegewiese & Innradweg", tag: "Ort", url: "/index.html?poi=weisslahn#karte" },
  { title: "Vomper Loch & Ganalm", desc: "Längstes Karwendeltal & beliebtes Wanderziel", tag: "Ausflug", url: "/ausfluege.html" },
  { title: "Terfens Dorf & St. Juliana", desc: "Ortskern auf 591 m ü. A. mit Pfarrkirche & Gemeindeamt", tag: "Ortsteil", url: "/ortsteile.html#dorf" },
  { title: "Vomperbach", desc: "Größter Ortsteil & Startpunkt des Planetenlehrpfads", tag: "Ortsteil", url: "/ortsteile.html#vomperbach" },
  { title: "Umlberg", desc: "Sonniger Bergweiler auf rund 820 m ü. A.", tag: "Ortsteil", url: "/ortsteile.html#umlberg" },
  { title: "Neu-Terfens", desc: "Wohn- und Freizeitgebiet im Talboden", tag: "Ortsteil", url: "/ortsteile.html#neu-terfens" },
  { title: "S-Bahn Terfens-Weer", desc: "Halbstundentakt nach Innsbruck & Schwaz", tag: "Mobilität", url: "/index.html?poi=sbahn-terfens-weer#karte" },
  { title: "S-Bahn Pill-Vomperbach", desc: "Östliche S-Bahn-Haltestelle Richtung Schwaz", tag: "Mobilität", url: "/index.html?poi=sbahn-pill-vomperbach#karte" },
  { title: "Live-Wetter & Server-Status", desc: "Aktuelles Terfens-Wetter & Projekt-Ampel", tag: "Live", url: "/index.html#wetter" },
  { title: "Server-Wecker", desc: "Betreiber per Push bitten, den Server einzuschalten", tag: "Hilfe", url: "/index.html#server-wecker" },
  { title: "Impressum", desc: "Rechtliche Angaben zu terfens.me", tag: "Info", url: "/impressum.html" },
  { title: "Datenschutz", desc: "Datenschutzhinweise, CSP & Opt-out", tag: "Info", url: "/datenschutz.html" }
];

function initGlobalSearch() {
  const path = (window.location.pathname || "").toLowerCase();
  if (/^\/admin(?:\.html)?\/?$/i.test(path)) return;
  const utils = document.querySelector(".header-utilities");
  if (!utils || document.getElementById("site-search-btn")) return;

  const btn = document.createElement("button");
  btn.type = "button";
  btn.id = "site-search-btn";
  btn.className = "search-toggle";
  btn.setAttribute("aria-label", "Schnellsuche öffnen (Strg+K oder /)");
  btn.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">' +
    '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>' +
    '</svg><span class="search-toggle-label">Suche</span><kbd class="search-kbd">/</kbd>';
  utils.insertBefore(btn, utils.firstChild);

  const modal = document.createElement("div");
  modal.id = "site-search-modal";
  modal.className = "search-modal";
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.setAttribute("aria-label", "Schnellsuche auf terfens.me");
  modal.hidden = true;
  modal.innerHTML =
    '<div class="search-dialog">' +
    '<div class="search-dialog-head">' +
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">' +
    '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>' +
    "</svg>" +
    '<input type="search" id="site-search-input" class="search-input" placeholder="Ortsteile, Spiele, Ausflüge suchen…" autocomplete="off" spellcheck="false" aria-label="Suchbegriff eingeben">' +
    '<button type="button" class="search-close-btn" id="site-search-close">Esc</button>' +
    "</div>" +
    '<ul class="search-results" id="site-search-results" role="listbox"></ul>' +
    "</div>";
  document.body.appendChild(modal);

  const input = modal.querySelector("#site-search-input");
  const resultsEl = modal.querySelector("#site-search-results");
  const closeBtn = modal.querySelector("#site-search-close");
  let activeIdx = 0;

  const render = (query) => {
    const q = String(query || "").trim().toLowerCase();
    const matches = q
      ? SITE_SEARCH_INDEX.filter(
          (item) =>
            item.title.toLowerCase().includes(q) ||
            item.desc.toLowerCase().includes(q) ||
            item.tag.toLowerCase().includes(q)
        )
      : SITE_SEARCH_INDEX.slice(0, 8);
    resultsEl.textContent = "";
    activeIdx = 0;
    if (!matches.length) {
      const li = document.createElement("li");
      li.className = "search-empty";
      li.textContent = "Keine Treffer gefunden.";
      resultsEl.appendChild(li);
      return;
    }
    matches.slice(0, 12).forEach((item, idx) => {
      const li = document.createElement("li");
      li.className = "search-result-item";
      const a = document.createElement("a");
      a.href = item.url;
      if (item.external) {
        a.target = "_blank";
        a.rel = "noopener noreferrer";
      }
      if (idx === 0) a.classList.add("is-selected");
      const main = document.createElement("span");
      main.className = "search-result-main";
      const t = document.createElement("span");
      t.className = "search-result-title";
      t.textContent = item.title;
      const d = document.createElement("span");
      d.className = "search-result-desc";
      d.textContent = item.desc;
      main.append(t, d);
      const tag = document.createElement("span");
      tag.className = "search-result-tag";
      tag.textContent = item.tag;
      a.append(main, tag);
      a.addEventListener("click", () => close());
      li.appendChild(a);
      resultsEl.appendChild(li);
    });
  };

  const open = () => {
    modal.hidden = false;
    input.value = "";
    render("");
    setTimeout(() => input.focus(), 10);
  };

  const close = () => {
    modal.hidden = true;
    btn.focus();
  };

  btn.addEventListener("click", open);
  closeBtn.addEventListener("click", close);
  modal.addEventListener("click", (e) => {
    if (e.target === modal) close();
  });
  input.addEventListener("input", () => render(input.value));
  input.addEventListener("keydown", (e) => {
    const links = Array.from(resultsEl.querySelectorAll("a"));
    if (e.key === "ArrowDown" && links.length) {
      e.preventDefault();
      links[activeIdx]?.classList.remove("is-selected");
      activeIdx = (activeIdx + 1) % links.length;
      links[activeIdx]?.classList.add("is-selected");
      links[activeIdx]?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "ArrowUp" && links.length) {
      e.preventDefault();
      links[activeIdx]?.classList.remove("is-selected");
      activeIdx = (activeIdx - 1 + links.length) % links.length;
      links[activeIdx]?.classList.add("is-selected");
      links[activeIdx]?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter" && links[activeIdx]) {
      e.preventDefault();
      links[activeIdx].click();
    } else if (e.key === "Escape") {
      e.preventDefault();
      close();
    }
  });

  document.addEventListener("keydown", (e) => {
    const tag = (e.target?.tagName || "").toLowerCase();
    const typing = tag === "input" || tag === "textarea" || tag === "select" || e.target?.isContentEditable;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (modal.hidden) open();
      else close();
    } else if (e.key === "/" && !typing && modal.hidden) {
      e.preventDefault();
      open();
    } else if (e.key === "Escape" && !modal.hidden) {
      close();
    }
  });
}

/* ---------------------------------------------------------
   Tages-Challenge-Widget & Live-Status-Badges (Startseite)
   --------------------------------------------------------- */
function initDailyHub() {
  const hub = document.getElementById("daily-hub");
  if (!hub) return;
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const todayKey = `${y}-${m}-${d}`;
  const store = getStorageSafe("localStorage");

  const readJson = (key) => {
    try {
      const raw = safeStorageGet(store, key);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  };

  // TerfensGuessr
  const gDaily = readJson("terfens-guessr-daily-v1");
  const gStats = readJson("terfens-guessr-stats-v1");
  const gStatus = hub.querySelector('[data-daily-status="guessr"]');
  const gMeta = hub.querySelector('[data-daily-meta="guessr"]');
  const gItem = hub.querySelector('[data-daily-item="guessr"]');
  if (gStatus && gDaily && gDaily.dateKey === todayKey) {
    const pts = Number(gDaily.totalScore ?? gDaily.score);
    gStatus.textContent = Number.isFinite(pts) ? `${pts.toLocaleString("de-AT")} Pkt.` : "Erledigt";
    gItem?.classList.add("is-done");
  }
  if (gMeta && gStats) {
    gMeta.textContent = `Streak: ${Number(gStats.dailyStreak) || 0}`;
  }

  // Terfens Zeitreise
  const zDaily = readJson("terfens_zeitreise_daily_v1");
  const zStats = readJson("terfens_zeitreise_stats_v1");
  const zStatus = hub.querySelector('[data-daily-status="zeitreise"]');
  const zMeta = hub.querySelector('[data-daily-meta="zeitreise"]');
  const zItem = hub.querySelector('[data-daily-item="zeitreise"]');
  if (zStatus && zDaily && zDaily.dateKey === todayKey) {
    const pts = Number(zDaily.totalScore);
    zStatus.textContent = Number.isFinite(pts) ? `${pts.toLocaleString("de-AT")} Pkt.` : "Erledigt";
    zItem?.classList.add("is-done");
  }
  if (zMeta && zStats) {
    zMeta.textContent = `Streak: ${Number(zStats.dailyStreak) || 0}`;
  }

  // Terfens Quiz
  const qBestRaw = safeStorageGet(store, "terfens_quiz_best_v1");
  const qBest = qBestRaw !== null ? Number.parseInt(qBestRaw, 10) : NaN;
  const qMeta = hub.querySelector('[data-daily-meta="quiz"]');
  if (qMeta && Number.isFinite(qBest) && qBest >= 0) {
    qMeta.textContent = `Bestwert: ${qBest} / 20`;
  }

  // Terfens-Wort
  const wDaily = readJson("terfens_wort_daily_v1");
  const wStats = readJson("terfens_wort_stats_v1");
  const wStatus = hub.querySelector('[data-daily-status="wort"]');
  const wMeta = hub.querySelector('[data-daily-meta="wort"]');
  const wItem = hub.querySelector('[data-daily-item="wort"]');
  let viennaKey = todayKey;
  try {
    viennaKey = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Vienna",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).format(now);
  } catch (_) {}
  if (wStatus && wDaily && (wDaily.dateKey === viennaKey || wDaily.dateKey === todayKey)) {
    if (wDaily.status === "won" || wDaily.won === true) {
      const tries = Number(wDaily.attempts) || (Array.isArray(wDaily.guesses) ? wDaily.guesses.length : 0);
      wStatus.textContent = tries > 0 ? `${tries} / 6 Vers.` : "Gelöst";
      wItem?.classList.add("is-done");
    } else if (wDaily.status === "lost") {
      wStatus.textContent = "Gespielt";
      wItem?.classList.add("is-done");
    } else if (Array.isArray(wDaily.guesses) && wDaily.guesses.length > 0) {
      wStatus.textContent = `${wDaily.guesses.length} / 6 offen`;
    }
  }
  if (wMeta && wStats) {
    wMeta.textContent = `Streak: ${Number(wStats.currentStreak) || 0}`;
  }
}

const VISITED_PAGES_STORAGE_KEY = "terfens_visited_pages_v1";

function trackVisitedPage() {
  const path = String(window.location?.pathname || "").toLowerCase();
  const slug = path.replace(/^\/+|\/+$/g, "").replace(/\.html$/, "") || "index";
  if (slug === "admin" || slug === "404" || slug === "offline") return;
  const store = getStorageSafe("localStorage");
  let list = [];
  try {
    const raw = safeStorageGet(store, VISITED_PAGES_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) {
      list = parsed.filter((s) => typeof s === "string" && /^[a-z0-9_-]{1,32}$/.test(s));
    }
  } catch (_) {
    list = [];
  }
  if (!list.includes(slug)) {
    list.push(slug);
    safeStorageSet(store, VISITED_PAGES_STORAGE_KEY, JSON.stringify(list.slice(0, 40)));
  }
}

function computeExplorerPass(state = {}) {
  const visited = new Set(Array.isArray(state.visitedPages) ? state.visitedPages.map((v) => String(v || "").toLowerCase()) : []);
  const infoPages = ["ortsteile", "ausfluege", "geschichte", "galerie"];
  const visitedInfoCount = infoPages.filter((p) => visited.has(p)).length;

  const guessrStats = state.guessrStats && typeof state.guessrStats === "object" ? state.guessrStats : {};
  const zeitreiseStats = state.zeitreiseStats && typeof state.zeitreiseStats === "object" ? state.zeitreiseStats : {};
  const wortStats = state.wortStats && typeof state.wortStats === "object" ? state.wortStats : {};
  const quizBest = Number.isFinite(Number(state.quizBest)) ? Number(state.quizBest) : -1;
  const customEventsCount = Math.max(0, Number(state.customEventsCount) || 0);
  const kiHistoryCount = Math.max(0, Number(state.kiHistoryCount) || 0);

  const hasGuessr =
    Number(guessrStats.gamesPlayed || guessrStats.roundsPlayed || guessrStats.dailyStreak || 0) > 0 ||
    Number(guessrStats.bestScore || guessrStats.highScore || 0) > 0 ||
    Boolean(state.guessrDailyDone);
  const hasZeitreise =
    Number(zeitreiseStats.gamesPlayed || zeitreiseStats.dailyStreak || 0) > 0 ||
    Number(zeitreiseStats.bestClassic || 0) > 0 ||
    Boolean(state.zeitreiseDailyDone);
  const hasQuiz = quizBest >= 10;
  const hasWort =
    Number(wortStats.won || wortStats.played || wortStats.currentStreak || 0) > 0 ||
    Boolean(state.wortDailyDone);
  const hasEvents = visited.has("events") || customEventsCount > 0;
  const hasKi = visited.has("ki") || kiHistoryCount > 0;
  const hasStammgast =
    visited.size >= 5 ||
    Number(guessrStats.dailyStreak || 0) >= 2 ||
    Number(zeitreiseStats.dailyStreak || 0) >= 2 ||
    Number(wortStats.currentStreak || 0) >= 2;

  const badges = [
    {
      id: "ortskenner",
      icon: "🏔",
      name: "Ortskenner",
      hint: `${visitedInfoCount} / 4 Info-Seiten besucht`,
      unlocked: visitedInfoCount >= 3
    },
    {
      id: "guessr",
      icon: "📍",
      name: "Guessr-Spürhund",
      hint: hasGuessr ? "Runde abgeschlossen" : "TerfensGuessr spielen",
      unlocked: hasGuessr
    },
    {
      id: "zeitreise",
      icon: "🕰",
      name: "Zeitreise-Archivar",
      hint: hasZeitreise ? "Zeitreise gespielt" : "Zeitreise starten",
      unlocked: hasZeitreise
    },
    {
      id: "quiz",
      icon: "🎓",
      name: "Quiz-Profi",
      hint: quizBest >= 0 ? `Bestwert: ${quizBest} / 20` : "10+ Punkte im Quiz",
      unlocked: hasQuiz
    },
    {
      id: "wort",
      icon: "🔤",
      name: "Wort-Meister",
      hint: hasWort ? "Terfens-Wort gespielt" : "Wortspiel starten",
      unlocked: hasWort
    },
    {
      id: "events",
      icon: "🎆",
      name: "Event-Planer",
      hint: hasEvents ? "Countdowns entdeckt" : "Events-Seite öffnen",
      unlocked: hasEvents
    },
    {
      id: "ki",
      icon: "🤖",
      name: "KI-Entdecker",
      hint: hasKi ? "KI-Chat ausprobiert" : "KI-Chat besuchen",
      unlocked: hasKi
    },
    {
      id: "stammgast",
      icon: "⭐",
      name: "Stammgast",
      hint: `${visited.size} Seiten erkundet`,
      unlocked: hasStammgast
    }
  ];

  const unlockedCount = badges.filter((b) => b.unlocked).length;
  const totalCount = badges.length;
  let rank = "Neugieriger Gast";
  if (unlockedCount >= 8) rank = "Terfens-Legende";
  else if (unlockedCount >= 6) rank = "Heimat-Profi";
  else if (unlockedCount >= 4) rank = "Dorf-Entdecker";
  else if (unlockedCount >= 2) rank = "Inntal-Wanderer";

  return { unlockedCount, totalCount, rank, badges };
}

function initExplorerPass() {
  const passEl = document.getElementById("entdecker-pass");
  if (!passEl) return;

  const store = getStorageSafe("localStorage");
  const readJson = (key) => {
    try {
      const raw = safeStorageGet(store, key);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  };

  const visitedRaw = readJson(VISITED_PAGES_STORAGE_KEY);
  const visitedPages = Array.isArray(visitedRaw) ? visitedRaw : [];
  const guessrStats = readJson("terfens-guessr-stats-v1");
  const guessrDaily = readJson("terfens-guessr-daily-v1");
  const zeitreiseStats = readJson("terfens_zeitreise_stats_v1");
  const zeitreiseDaily = readJson("terfens_zeitreise_daily_v1");
  const wortStats = readJson("terfens_wort_stats_v1");
  const wortDaily = readJson("terfens_wort_daily_v1");
  const customEvents = readJson("terfens_custom_events_v1");
  const kiHistory = readJson("terfens_ki_history_v1");
  const qBestRaw = safeStorageGet(store, "terfens_quiz_best_v1");
  const quizBest = qBestRaw !== null ? Number.parseInt(qBestRaw, 10) : NaN;

  const state = {
    visitedPages,
    guessrStats,
    guessrDailyDone: Boolean(guessrDaily && guessrDaily.dateKey),
    zeitreiseStats,
    zeitreiseDailyDone: Boolean(zeitreiseDaily && zeitreiseDaily.dateKey),
    wortStats,
    wortDailyDone: Boolean(wortDaily && (wortDaily.status === "won" || wortDaily.status === "lost" || wortDaily.won)),
    quizBest,
    customEventsCount: Array.isArray(customEvents) ? customEvents.length : 0,
    kiHistoryCount: Array.isArray(kiHistory?.messages) ? kiHistory.messages.length : (Array.isArray(kiHistory) ? kiHistory.length : 0)
  };

  const result = computeExplorerPass(state);
  const rankTitle = document.getElementById("explorer-rank-title");
  const pill = document.getElementById("explorer-progress-pill");
  const bar = document.getElementById("explorer-progress-bar");
  const grid = document.getElementById("explorer-badges-grid");
  const shareBtn = document.getElementById("explorer-share-btn");
  const shareStatus = document.getElementById("explorer-share-status");

  if (rankTitle) rankTitle.textContent = `Rang: ${result.rank}`;
  if (pill) pill.textContent = `${result.unlockedCount} / ${result.totalCount} Abzeichen`;
  if (bar) {
    bar.max = result.totalCount;
    bar.value = result.unlockedCount;
    bar.textContent = `${result.unlockedCount} von ${result.totalCount}`;
  }

  if (grid) {
    grid.textContent = "";
    const frag = document.createDocumentFragment();
    result.badges.forEach((b) => {
      const card = document.createElement("div");
      card.className = b.unlocked ? "explorer-badge-card is-unlocked" : "explorer-badge-card";
      card.setAttribute("aria-label", `${b.name}: ${b.unlocked ? "freigeschaltet" : "noch offen"} (${b.hint})`);

      const icon = document.createElement("span");
      icon.className = "explorer-badge-icon";
      icon.setAttribute("aria-hidden", "true");
      icon.textContent = b.unlocked ? b.icon : "○";

      const title = document.createElement("span");
      title.className = "explorer-badge-name";
      title.textContent = b.name;

      const hint = document.createElement("span");
      hint.className = "explorer-badge-hint";
      hint.textContent = b.hint;

      card.append(icon, title, hint);
      frag.appendChild(card);
    });
    grid.appendChild(frag);
  }

  shareBtn?.addEventListener("click", async () => {
    const boxes = result.badges.map((b) => (b.unlocked ? "🟩" : "⬜")).join("");
    const text = `Terfens-Entdecker-Pass: ${result.unlockedCount}/${result.totalCount} (${result.rank})\n${boxes}\nhttps://terfens.me`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "Terfens-Entdecker-Pass", text });
        if (shareStatus) shareStatus.textContent = "Entdecker-Pass geteilt!";
        return;
      }
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(text);
        if (shareStatus) shareStatus.textContent = "Pass-Status in die Zwischenablage kopiert!";
        return;
      }
      throw new Error("unavailable");
    } catch (_) {
      if (shareStatus) shareStatus.textContent = "Teilen abgebrochen oder nicht verfügbar.";
    }
  });

  const cardBtn = document.getElementById("explorer-card-btn");
  cardBtn?.addEventListener("click", async () => {
    if (!window.TerfensShareCard) return;
    const unlockedNames = result.badges.filter((b) => b.unlocked).map((b) => b.name);
    const boxes = result.badges.map((b) => (b.unlocked ? "🟩" : "⬜")).join("");
    const outcome = await window.TerfensShareCard.shareOrDownload({
      kicker: "Terfens-Entdecker-Pass · 100 % lokal",
      title: `Rang: ${result.rank}`,
      score: `${result.unlockedCount} / ${result.totalCount} Abzeichen`,
      emojis: boxes,
      badges: unlockedNames.length ? unlockedNames : ["Erstes Abzeichen wartet auf dich!"],
      subtitle: "Entdecke alle Ortsteile, Ausflüge & Spiele auf terfens.me",
      filename: "terfens-entdecker-pass.png",
      footer: "terfens.me — Sonnenterrasse im Tiroler Inntal"
    });
    if (shareStatus) {
      if (outcome === "shared") shareStatus.textContent = "Sammelpass geteilt!";
      else if (outcome === "downloaded") shareStatus.textContent = "Sammelpass als PNG gespeichert!";
      else if (outcome === "error") shareStatus.textContent = "Bild-Export nicht verfügbar.";
    }
  });
}

function initProjectStatusBadges() {
  const badges = Array.from(document.querySelectorAll('[data-project-status="homelab"]'));
  if (!badges.length || isLocalEnvironment()) return;
  const controller = typeof AbortController === "function" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 3000) : null;

  fetch("/api/status", {
    method: "GET",
    cache: "no-store",
    signal: controller?.signal
  })
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      const online = typeof data?.serverOnline === "boolean"
        ? data.serverOnline
        : typeof data?.online === "boolean"
          ? data.online
          : null;
      if (online === null) return;
      badges.forEach((badge) => {
        badge.hidden = false;
        badge.classList.toggle("is-online", online);
        badge.classList.toggle("is-offline", !online);
        badge.textContent = online ? "Online" : "Ruhemodus";
        badge.title = online
          ? "Server ist erreichbar"
          : "Server schläft gerade – unten auf „Server einschalten anfragen“ tippen";
      });
    })
    .catch(() => {})
    .finally(() => {
      if (timer) clearTimeout(timer);
    });
}

/* ==================== Cross-Project SSO Account Button & Modal ==================== */
(() => {
  const API_BASE = "https://schach.terfens.me";
  let currentUser = null;
  let authMode = "login";
  let modalEl = null;
  let accountBtn = null;

  const mk = (tag, attrs = {}, children = []) => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "text") node.textContent = String(v ?? "");
      else if (k === "className") node.className = v;
      else if (k === "onClick") node.addEventListener("click", v);
      else if (v !== undefined && v !== null) node.setAttribute(k, String(v));
    }
    for (const c of children) {
      if (c === null || c === undefined) continue;
      node.appendChild(typeof c === "string" || typeof c === "number" ? document.createTextNode(String(c)) : c);
    }
    return node;
  };

  const dispatchChange = () => {
    try {
      window.dispatchEvent(new CustomEvent("terfens:auth-change", { detail: { user: currentUser } }));
    } catch (_) {}
  };

  const createUserIcon = () => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "sso-user-icon");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    circle.setAttribute("cx", "12");
    circle.setAttribute("cy", "8");
    circle.setAttribute("r", "4");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", "M4 20c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5");
    svg.appendChild(circle);
    svg.appendChild(path);
    return svg;
  };

  const updateButton = () => {
    if (!accountBtn) return;
    accountBtn.replaceChildren();
    accountBtn.appendChild(createUserIcon());
    if (currentUser) {
      accountBtn.classList.add("is-logged-in");
      accountBtn.classList.toggle("is-admin", Boolean(currentUser.isAdmin));
      accountBtn.setAttribute("aria-label", `Konto: ${currentUser.username}${currentUser.isAdmin ? " (Admin)" : ""}`);
      accountBtn.appendChild(mk("span", { className: "sso-btn-label", text: currentUser.username }));
      if (currentUser.isAdmin) {
        accountBtn.appendChild(mk("span", { className: "sso-admin-pill", text: "ADMIN" }));
      }
      accountBtn.appendChild(mk("span", { className: "sso-status-dot", "aria-hidden": "true" }));
    } else {
      accountBtn.classList.remove("is-logged-in", "is-admin");
      accountBtn.setAttribute("aria-label", "Anmelden");
      accountBtn.appendChild(mk("span", { className: "sso-btn-label", text: "Anmelden" }));
    }
  };

  const fetchAuth = async (path, options = {}) => {
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 5000) : null;
    try {
      const res = await fetch(`${API_BASE}${path}`, {
        credentials: "include",
        headers: {
          ...(options.body ? { "Content-Type": "application/json" } : {}),
          ...(options.headers || {})
        },
        signal: controller ? controller.signal : undefined,
        ...options
      });
      const data = await res.json().catch(() => ({}));
      return { ok: res.ok, status: res.status, data };
    } finally {
      if (timer) clearTimeout(timer);
    }
  };

  const refresh = async () => {
    try {
      const { ok, data } = await fetchAuth("/api/auth/me");
      currentUser = ok && data && data.user ? data.user : null;
    } catch (_) {
      currentUser = null;
    }
    updateButton();
    if (modalEl && !modalEl.hidden) renderModalContent();
    dispatchChange();
    return currentUser;
  };

  const closeModal = () => {
    if (modalEl) modalEl.hidden = true;
  };

  const renderModalContent = () => {
    if (!modalEl) return;
    const body = modalEl.querySelector(".sso-modal-body");
    if (!body) return;
    body.replaceChildren();

    if (currentUser) {
      const local = typeof readLocalMiniGameStats === "function"
        ? readLocalMiniGameStats()
        : { guessrBest: 0, guessrGames: 0, quizBest: 0, quizStreak: 0, wortWins: 0, wortStreak: 0, zeitBest: 0, zeitStreak: 0 };
      const gamesPlayed = Number(currentUser.gamesPlayed ?? 0);
      const wins = Number(currentUser.wins ?? 0);
      const draws = Number(currentUser.draws ?? 0);
      const losses = Number(currentUser.losses ?? 0);
      const bestElo = Math.max(Number(currentUser.eloBullet ?? 1200), Number(currentUser.eloBlitz ?? 1200), Number(currentUser.eloRapid ?? 1200));

      const nameRow = mk("div", { className: "sso-profile-head" }, [
        mk("strong", { text: currentUser.username }),
        currentUser.isAdmin ? mk("span", { className: "sso-admin-pill", text: "ADMIN" }) : null
      ]);
      const elos = mk("div", { className: "sso-elo-grid" }, [
        mk("div", { className: "sso-elo-box" }, [mk("span", { text: "Bullet" }), mk("strong", { text: String(currentUser.eloBullet ?? 1200) })]),
        mk("div", { className: "sso-elo-box" }, [mk("span", { text: "Blitz" }), mk("strong", { text: String(currentUser.eloBlitz ?? 1200) })]),
        mk("div", { className: "sso-elo-box" }, [mk("span", { text: "Rapid" }), mk("strong", { text: String(currentUser.eloRapid ?? 1200) })])
      ]);
      const bilanz = gamesPlayed > 0
        ? mk("p", { className: "sso-sub", text: `Schach-Bilanz: ${gamesPlayed} Partien (${wins}S / ${draws}U / ${losses}N)` })
        : null;

      const localGrid = mk("div", { className: "sso-stats-grid" }, [
        mk("div", { className: "sso-elo-box" }, [mk("span", { text: "Guessr" }), mk("strong", { text: local.guessrBest > 0 ? local.guessrBest.toLocaleString("de-AT") : "–" })]),
        mk("div", { className: "sso-elo-box" }, [mk("span", { text: "Quiz" }), mk("strong", { text: local.quizBest > 0 ? `${local.quizBest}` : "–" })]),
        mk("div", { className: "sso-elo-box" }, [mk("span", { text: "Wort" }), mk("strong", { text: local.wortWins > 0 ? `${local.wortWins}S` : "–" })]),
        mk("div", { className: "sso-elo-box" }, [mk("span", { text: "Zeitreise" }), mk("strong", { text: local.zeitBest > 0 ? local.zeitBest.toLocaleString("de-AT") : "–" })])
      ]);

      const daily = typeof readDailyPassStatus === "function"
        ? readDailyPassStatus()
        : { items: [], doneCount: 0, total: 4, complete: false };
      const dailyWrap = mk("div", { className: "sso-badges-section" }, [
        mk("h3", { className: "sso-section-title", text: `🗓️ Tages-Pass (${daily.doneCount}/${daily.total})` }),
        mk("div", { className: "daily-pass-pills" }, daily.items.map((item) =>
          mk("a", {
            href: item.url,
            className: `daily-pass-pill${item.done ? " is-done" : ""}`,
            text: `${item.done ? "✓" : "○"} ${item.label}`
          })
        ))
      ]);

      const badges = [
        { icon: "🌟", label: "Terfens-Mitglied", unlocked: true },
        { icon: "♟️", label: "Erste Partie", unlocked: gamesPlayed >= 1 },
        { icon: "🏅", label: "Elo 1300+", unlocked: bestElo >= 1300 },
        { icon: "🗺️", label: "Ortskenner", unlocked: local.guessrBest >= 10000 || local.guessrGames >= 3 },
        { icon: "🧠", label: "Quiz-Profi", unlocked: local.quizBest >= 8 || local.quizStreak >= 3 },
        { icon: "🔤", label: "Wort-Fuchs", unlocked: local.wortWins >= 1 },
        { icon: "🕰️", label: "Zeitreisender", unlocked: local.zeitBest > 0 },
        { icon: "🔥", label: "Tages-Pass 4/4", unlocked: Boolean(daily.complete) },
        { icon: "🛡️", label: "Admin", unlocked: Boolean(currentUser.isAdmin) }
      ];
      const badgeWrap = mk("div", { className: "sso-badges-section" }, [
        mk("h3", { className: "sso-section-title", text: `Abzeichen (${badges.filter((b) => b.unlocked).length}/${badges.length})` }),
        mk("div", { className: "sso-badges-grid" }, badges.map((b) =>
          mk("span", { className: `sso-badge${b.unlocked ? " is-unlocked" : ""}`, text: `${b.icon} ${b.label}` })
        ))
      ]);

      const shareProfileCard = async () => {
        const canvas = document.createElement("canvas");
        canvas.width = 900;
        canvas.height = 520;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        // Alpine night gradient background
        const grad = ctx.createLinearGradient(0, 0, 900, 520);
        grad.addColorStop(0, "#0b1914");
        grad.addColorStop(0.55, "#112820");
        grad.addColorStop(1, "#0e1d2a");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 900, 520);

        // Subtle mountain silhouette
        ctx.fillStyle = "rgba(108, 217, 173, 0.08)";
        ctx.beginPath();
        ctx.moveTo(0, 520);
        ctx.lineTo(180, 340);
        ctx.lineTo(360, 420);
        ctx.lineTo(580, 290);
        ctx.lineTo(790, 400);
        ctx.lineTo(900, 330);
        ctx.lineTo(900, 520);
        ctx.closePath();
        ctx.fill();

        // Border frame
        ctx.strokeStyle = "rgba(108, 217, 173, 0.45)";
        ctx.lineWidth = 3;
        ctx.strokeRect(20, 20, 860, 480);

        // Brand & Header
        ctx.fillStyle = "#6cd9ad";
        ctx.font = "bold 22px system-ui, -apple-system, sans-serif";
        ctx.fillText("terfens.me · PROFIL-KARTE", 48, 68);

        ctx.fillStyle = "#f4f7f5";
        ctx.font = "bold 48px system-ui, -apple-system, sans-serif";
        ctx.fillText(String(currentUser.username || "Spieler"), 48, 130);

        if (currentUser.isAdmin) {
          ctx.fillStyle = "#ebb061";
          ctx.font = "bold 18px system-ui, -apple-system, sans-serif";
          ctx.fillText("ADMIN", 48, 162);
        }

        // Elo boxes
        const eloItems = [
          ["BULLET", String(currentUser.eloBullet ?? 1200)],
          ["BLITZ", String(currentUser.eloBlitz ?? 1200)],
          ["RAPID", String(currentUser.eloRapid ?? 1200)],
          ["TAGES-PASS", `${daily.doneCount}/${daily.total}`]
        ];
        eloItems.forEach(([lbl, val], idx) => {
          const x = 48 + idx * 204;
          ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
          ctx.fillRect(x, 200, 186, 108);
          ctx.strokeStyle = "rgba(235, 176, 97, 0.35)";
          ctx.lineWidth = 1.5;
          ctx.strokeRect(x, 200, 186, 108);
          ctx.fillStyle = "#9ab0a5";
          ctx.font = "bold 15px system-ui, -apple-system, sans-serif";
          ctx.fillText(lbl, x + 18, 232);
          ctx.fillStyle = "#f4f7f5";
          ctx.font = "bold 36px system-ui, -apple-system, sans-serif";
          ctx.fillText(val, x + 18, 282);
        });

        // Unlocked badges
        const unlockedList = badges.filter((b) => b.unlocked).map((b) => `${b.icon} ${b.label}`);
        ctx.fillStyle = "#ebb061";
        ctx.font = "bold 18px system-ui, -apple-system, sans-serif";
        ctx.fillText(`FREIGESCHALTETE ABZEICHEN (${unlockedList.length}/${badges.length})`, 48, 360);
        ctx.fillStyle = "#dce7e2";
        ctx.font = "22px system-ui, -apple-system, sans-serif";
        ctx.fillText(unlockedList.slice(0, 4).join("  ·  ") || "–", 48, 400);
        if (unlockedList.length > 4) {
          ctx.fillText(unlockedList.slice(4, 8).join("  ·  "), 48, 434);
        }

        // Watermark
        ctx.fillStyle = "rgba(244, 247, 245, 0.5)";
        ctx.font = "16px system-ui, -apple-system, sans-serif";
        ctx.fillText("terfens.me · Tirol im Inntal", 48, 476);

        await new Promise((resolve) => {
          canvas.toBlob(async (blob) => {
            if (!blob) { resolve(); return; }
            const fileName = `terfens-profil-${String(currentUser.username || "spieler").replace(/[^a-zA-Z0-9_-]/g, "")}.png`;
            try {
              const file = typeof File === "function" ? new File([blob], fileName, { type: "image/png" }) : null;
              if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
                await navigator.share({ title: `Terfens Profil: ${currentUser.username}`, files: [file] });
                resolve();
                return;
              }
            } catch {}
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = fileName;
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 1200);
            resolve();
          }, "image/png");
        });
      };

      const links = mk("div", { className: "sso-links" }, [
        mk("button", { type: "button", className: "sso-btn sso-btn-secondary", text: "📸 Profil-Karte teilen", onClick: shareProfileCard }),
        mk("a", { href: "https://schach.terfens.me", className: "sso-btn sso-btn-secondary", text: "Terfens Schach öffnen" }),
        currentUser.isAdmin
          ? mk("a", { href: "admin.html", className: "sso-btn sso-btn-primary", text: "Admin-Zentrale öffnen" })
          : null
      ]);
      const logoutBtn = mk("button", {
        type: "button",
        className: "sso-btn sso-btn-danger",
        text: "Abmelden",
        onClick: async () => {
          try { await fetchAuth("/api/auth/logout", { method: "POST" }); } catch (_) {}
          currentUser = null;
          updateButton();
          dispatchChange();
          closeModal();
        }
      });
      body.appendChild(nameRow);
      body.appendChild(mk("p", { className: "sso-sub", text: "Dein Profil & Erfolge für terfens.me und Terfens Schach." }));
      body.appendChild(elos);
      if (bilanz) body.appendChild(bilanz);
      body.appendChild(dailyWrap);
      body.appendChild(mk("h3", { className: "sso-section-title", text: "Lokale Mini-Game-Rekorde" }));
      body.appendChild(localGrid);
      body.appendChild(badgeWrap);
      body.appendChild(links);
      body.appendChild(logoutBtn);
      return;
    }

    const tabs = mk("div", { className: "sso-tabs" }, [
      mk("button", {
        type: "button",
        className: `sso-tab${authMode === "login" ? " is-active" : ""}`,
        text: "Anmelden",
        onClick: () => { authMode = "login"; renderModalContent(); }
      }),
      mk("button", {
        type: "button",
        className: `sso-tab${authMode === "register" ? " is-active" : ""}`,
        text: "Registrieren",
        onClick: () => { authMode = "register"; renderModalContent(); }
      })
    ]);

    const userInput = mk("input", {
      type: "text",
      className: "sso-input",
      placeholder: "Benutzername (3–20 Zeichen)",
      autocomplete: "username",
      minlength: "3",
      maxlength: "20",
      required: "required"
    });
    const pwInput = mk("input", {
      type: "password",
      className: "sso-input",
      placeholder: "Passwort (min. 6 Zeichen)",
      autocomplete: authMode === "login" ? "current-password" : "new-password",
      minlength: "6",
      maxlength: "128",
      required: "required"
    });
    const errEl = mk("p", { className: "sso-error", role: "alert" });
    const submitBtn = mk("button", {
      type: "submit",
      className: "sso-btn sso-btn-primary",
      text: authMode === "login" ? "Anmelden" : "Konto erstellen"
    });

    const form = mk("form", { className: "sso-form" }, [userInput, pwInput, submitBtn, errEl]);
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      errEl.textContent = "";
      submitBtn.disabled = true;
      try {
        const endpoint = authMode === "login" ? "/api/auth/login" : "/api/auth/register";
        const { ok, data } = await fetchAuth(endpoint, {
          method: "POST",
          body: JSON.stringify({ username: userInput.value.trim(), password: pwInput.value })
        });
        if (!ok) {
          errEl.textContent = (data && data.error) || "Anmeldung fehlgeschlagen.";
          return;
        }
        currentUser = data.user || null;
        updateButton();
        dispatchChange();
        renderModalContent();
      } catch (_) {
        errEl.textContent = "Server aktuell nicht erreichbar (evtl. im Schlafmodus).";
      } finally {
        submitBtn.disabled = false;
      }
    });

    const guestDaily = typeof readDailyPassStatus === "function"
      ? readDailyPassStatus()
      : { items: [], doneCount: 0, total: 4 };
    const guestLocal = typeof readLocalMiniGameStats === "function"
      ? readLocalMiniGameStats()
      : { guessrBest: 0, quizBest: 0, wortWins: 0, zeitBest: 0 };

    const guestDailyWrap = mk("div", { className: "sso-badges-section" }, [
      mk("h3", { className: "sso-section-title", text: `🗓️ Dein Tages-Pass (${guestDaily.doneCount}/${guestDaily.total})` }),
      mk("div", { className: "daily-pass-pills" }, guestDaily.items.map((item) =>
        mk("a", {
          href: item.url,
          className: `daily-pass-pill${item.done ? " is-done" : ""}`,
          text: `${item.done ? "✓" : "○"} ${item.label}`
        })
      ))
    ]);
    const guestLocalGrid = mk("div", { className: "sso-stats-grid" }, [
      mk("div", { className: "sso-elo-box" }, [mk("span", { text: "Guessr" }), mk("strong", { text: guestLocal.guessrBest > 0 ? guestLocal.guessrBest.toLocaleString("de-AT") : "–" })]),
      mk("div", { className: "sso-elo-box" }, [mk("span", { text: "Quiz" }), mk("strong", { text: guestLocal.quizBest > 0 ? `${guestLocal.quizBest}` : "–" })]),
      mk("div", { className: "sso-elo-box" }, [mk("span", { text: "Wort" }), mk("strong", { text: guestLocal.wortWins > 0 ? `${guestLocal.wortWins}S` : "–" })]),
      mk("div", { className: "sso-elo-box" }, [mk("span", { text: "Zeitreise" }), mk("strong", { text: guestLocal.zeitBest > 0 ? guestLocal.zeitBest.toLocaleString("de-AT") : "–" })])
    ]);

    body.appendChild(mk("p", { className: "sso-sub", text: "Ein Konto für ganz terfens.me & Terfens Schach." }));
    body.appendChild(tabs);
    body.appendChild(form);
    body.appendChild(guestDailyWrap);
    body.appendChild(mk("h3", { className: "sso-section-title", text: "Deine lokalen Rekorde" }));
    body.appendChild(guestLocalGrid);
  };

  const ensureModal = () => {
    if (modalEl) return modalEl;
    modalEl = mk("div", {
      id: "terfens-account-modal",
      className: "sso-modal-backdrop",
      hidden: "hidden",
      role: "dialog",
      "aria-modal": "true",
      "aria-labelledby": "sso-modal-title"
    }, [
      mk("div", { className: "sso-modal-card" }, [
        mk("div", { className: "sso-modal-head" }, [
          mk("h2", { id: "sso-modal-title", text: "terfens.me Konto" }),
          mk("button", { type: "button", className: "sso-close-btn", "aria-label": "Schließen", text: "×", onClick: closeModal })
        ]),
        mk("div", { className: "sso-modal-body" })
      ])
    ]);
    modalEl.addEventListener("click", (e) => {
      if (e.target === modalEl) closeModal();
    });
    document.body.appendChild(modalEl);
    return modalEl;
  };

  const openModal = () => {
    const m = ensureModal();
    m.hidden = false;
    renderModalContent();
  };

  const initTerfensAccountSSO = () => {
    const utils = document.querySelector(".header-utilities");
    if (!utils || document.getElementById("terfens-account-btn")) return;
    accountBtn = mk("button", {
      type: "button",
      id: "terfens-account-btn",
      className: "terfens-account-btn",
      "aria-label": "Anmelden",
      onClick: openModal
    }, [createUserIcon(), mk("span", { className: "sso-btn-label", text: "Anmelden" })]);
    const themeBtn = document.getElementById("theme-toggle");
    if (themeBtn && themeBtn.parentNode === utils) utils.insertBefore(accountBtn, themeBtn);
    else utils.appendChild(accountBtn);
    refresh();
  };

  window.TerfensAuth = {
    getUser: () => currentUser,
    refresh,
    openModal,
    openProfileModal: openModal,
    apiBase: API_BASE
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initTerfensAccountSSO);
  } else {
    initTerfensAccountSSO();
  }
})();

/* ==================== Global Live Announcement Banner ==================== */
(() => {
  const DISMISS_KEY = "terfens-announcement-dismissed";
  const initAnnouncementBanner = async () => {
    if (!document.body || typeof document.body.hasAttribute !== "function" || document.body.hasAttribute("data-no-tracker")) return;
    const header = typeof document.querySelector === "function" ? document.querySelector(".site-header") : null;
    if (!header || document.querySelector(".site-announcement-banner")) return;
    let data = null;
    try {
      data = await fetchJsonWithTimeout("https://schach.terfens.me/api/announcement", 3500);
    } catch {
      return;
    }
    if (!data || typeof data !== "object") return;
    const rawMsg = String(data.announcement || "").trim();
    const isMaint = Boolean(data.maintenanceMode);
    if (!rawMsg && !isMaint) return;
    const text = isMaint
      ? (rawMsg ? `⚠️ Wartungsmodus: ${rawMsg}` : "⚠️ Wartungsmodus aktiv – einige Live-Dienste sind kurzzeitig pausiert.")
      : `📢 ${rawMsg}`;
    try {
      if (window.sessionStorage.getItem(DISMISS_KEY) === text) return;
    } catch {}

    const banner = document.createElement("div");
    banner.className = `site-announcement-banner${isMaint ? " is-maintenance" : ""}`;
    banner.setAttribute("role", "status");
    const msgEl = document.createElement("span");
    msgEl.className = "site-announcement-text";
    msgEl.textContent = text;
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "site-announcement-close";
    closeBtn.setAttribute("aria-label", "Hinweis schließen");
    closeBtn.textContent = "×";
    closeBtn.addEventListener("click", () => {
      try { window.sessionStorage.setItem(DISMISS_KEY, text); } catch {}
      banner.remove();
    });
    banner.append(msgEl, closeBtn);
    header.insertAdjacentElement("afterend", banner);
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initAnnouncementBanner);
  } else {
    initAnnouncementBanner();
  }
})();
