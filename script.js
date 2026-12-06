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
  initScrollReveal();
  initStatCounters();
  initEpochScrollSpy();
  initLocalImages();
  initCategoryFilters();
  initLightbox();
  initMapConsent();
  initWeatherWidgets();
  initPrivacyOptOut();
  initBackToTop();
  initServiceWorker();
  initVisitorTracker();
});

function prefersReducedMotion() {
  return Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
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
    host === "127.0.0.1" ||
    host === "::1" ||
    host === "[::1]" ||
    host === "" ||
    window.location.protocol === "file:"
  );
}

function isExcludedFromTracking() {
  if (document.body?.dataset.noTracker === "true") return true;
  const path = (window.location.pathname || "").toLowerCase();
  return (
    path.endsWith("/admin.html") ||
    path.endsWith("admin.html") ||
    path.endsWith("/impressum.html") ||
    path.endsWith("impressum.html") ||
    path.endsWith("/datenschutz.html") ||
    path.endsWith("datenschutz.html") ||
    path.endsWith("/404.html") ||
    path.endsWith("404.html")
  );
}

function anonymizeIp(ip) {
  if (!ip) return "Unbekannt";
  const cleaned = String(ip).trim().split("%")[0];
  if (!cleaned || /^unbekannt$/i.test(cleaned)) return "Unbekannt";

  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(cleaned)) {
    return cleaned.replace(/\.\d{1,3}$/, ".0");
  }

  const v4Mapped = cleaned.match(/^::ffff:(\d{1,3}\.\d{1,3}\.\d{1,3})\.\d{1,3}$/i);
  if (v4Mapped) {
    return `::ffff:${v4Mapped[1]}.0`;
  }

  if (cleaned.includes(":")) {
    const halves = cleaned.split("::");
    if (halves.length > 2) return "::";
    const left = halves[0] ? halves[0].split(":").filter(Boolean) : [];
    const right = halves[1] ? halves[1].split(":").filter(Boolean) : [];

    const lastPart = right[right.length - 1] || left[left.length - 1] || "";
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(lastPart)) {
      const octets = lastPart.split(".").map((n) => parseInt(n, 10));
      const hi = ((octets[0] << 8) | octets[1]).toString(16);
      const lo = ((octets[2] << 8) | octets[3]).toString(16);
      if (right.length) {
        right.splice(right.length - 1, 1, hi, lo);
      } else {
        left.splice(left.length - 1, 1, hi, lo);
      }
    }

    const missing = Math.max(0, 8 - (left.length + right.length));
    const full = halves.length === 2
      ? [...left, ...Array(missing).fill("0"), ...right]
      : left;

    const normalized = full.slice(0, 8).map((part) => {
      const stripped = part.replace(/^0+/, "").toLowerCase();
      return stripped || "0";
    });
    while (normalized.length < 3) normalized.push("0");
    return `${normalized[0]}:${normalized[1]}:${normalized[2]}::`;
  }

  return "Unbekannt";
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
    return `Servus aus ${city} (nur ${distKm.toFixed(1).replace(".", ",")} km von Terfens entfernt)!`;
  }
  if (city) {
    return `Herzlich willkommen auf terfens.me! Viele Grüße nach ${city} (${Math.round(distKm)} km entfernt).`;
  }
  return `Herzlich willkommen auf terfens.me! Dein aktueller Abstand nach Terfens beträgt rund ${Math.round(distKm)} km.`;
}

async function initVisitorTracker() {
  if (isExcludedFromTracking()) return;
  if (localStorage.getItem("terfens-ignore-tracking") === "true") return;

  const device = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ? "Mobil" : "Desktop";
  let ipGeo = { ip: "Unbekannt", country: "Unbekannt", countryCode: "", region: "", city: "" };

  try {
    const cached = sessionStorage.getItem("terfens-geo-cache");
    if (cached) {
      ipGeo = JSON.parse(cached);
    } else {
      ipGeo = await fetchVisitorGeo();
      if (ipGeo.ip !== "Unbekannt") {
        sessionStorage.setItem("terfens-geo-cache", JSON.stringify(ipGeo));
      }
    }
  } catch (_) {}

  const ipToStore = TRACKER_CONFIG.ANONYMIZE_IP ? anonymizeIp(ipGeo.ip) : ipGeo.ip;
  const initialGreeting = buildIpGreeting(ipGeo);

  let bannerCtrl = null;
  if (sessionStorage.getItem("terfens-banner-dismissed") !== "true") {
    bannerCtrl = showGreetingBanner(
      initialGreeting,
      ipGeo,
      false,
      () => requestExactGps(ipToStore, device, bannerCtrl)
    );
  }

  await saveVisitToSupabase({
    ip_address: ipToStore,
    country: ipGeo.country,
    country_code: ipGeo.countryCode,
    region: ipGeo.region,
    city: ipGeo.city,
    page: window.location.pathname || "/",
    device,
    greeting_shown: initialGreeting,
    location_source: "IP"
  });
}

function requestExactGps(ipToStore, device, bannerCtrl) {
  if (!("geolocation" in navigator)) {
    bannerCtrl?.setStatus("Dein Browser unterstützt keine Standortabfrage.");
    return;
  }

  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      const lat = pos.coords.latitude;
      const lon = pos.coords.longitude;
      const accuracy = Math.round(pos.coords.accuracy || 0);
      const distKm = calcDistanceKm(lat, lon, TRACKER_CONFIG.TERFENS_LAT, TRACKER_CONFIG.TERFENS_LON);

      const place = await reverseGeocodeGps(lat, lon);
      const gpsGreeting = buildGpsGreeting(place, distKm);

      if (bannerCtrl) {
        bannerCtrl.update(gpsGreeting, place, true);
      } else {
        showGreetingBanner(gpsGreeting, place, true, null);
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
      bannerCtrl?.resetGpsButton();
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
  );
}

async function saveVisitToSupabase(payload) {
  if (isLocalEnvironment()) return;
  try {
    await fetch(`${TRACKER_CONFIG.SUPABASE_URL}/rest/v1/visitors`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "apikey": TRACKER_CONFIG.SUPABASE_ANON_KEY,
        "Authorization": `Bearer ${TRACKER_CONFIG.SUPABASE_ANON_KEY}`,
        "Prefer": "return=minimal"
      },
      body: JSON.stringify(payload)
    });
  } catch (_) {}
}

async function reverseGeocodeGps(lat, lon) {
  try {
    const url = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=de`;
    const res = await fetch(url);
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
    const r = await fetch("https://ipwho.is/");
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
    const r2 = await fetch("https://ipapi.co/json/");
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

function showGreetingBanner(message, geo, isGps, onRequestGps) {
  const existing = document.querySelector(".geo-banner-slot");
  if (existing) existing.remove();

  const slot = document.createElement("aside");
  slot.className = "geo-banner-slot";
  slot.setAttribute("aria-label", "Regionaler Begrüßungshinweis");

  const banner = document.createElement("div");
  banner.className = "geo-banner";
  slot.appendChild(banner);

  let statusText = "";

  const render = (msg, loc, gpsActive) => {
    const locParts = gpsActive
      ? formatLocationLabel({ city: loc.city, region: loc.region })
      : formatLocationLabel({ region: loc.region, country: loc.country });

    const tag = gpsActive
      ? `Freiwilliger GPS-Standort: ${locParts.join(" · ") || "Terfens"}`
      : locParts.length
        ? `Region erkannt: ${locParts.join(" · ")}`
        : "Willkommen auf terfens.me";

    const gpsControls = !gpsActive && "geolocation" in navigator
      ? `
        <div class="geo-banner-actions">
          <button type="button" class="geo-gps-btn">Standort freiwillig per GPS prüfen</button>
          <a class="geo-privacy-link" href="datenschutz.html#standort">Datenschutzhinweis zum Standort</a>
        </div>
      `
      : `
        <div class="geo-banner-actions">
          <a class="geo-privacy-link" href="datenschutz.html#standort">Datenschutzhinweis zum Standort</a>
        </div>
      `;

    const statusHtml = statusText
      ? `<p class="geo-status-note" role="status">${escapeHtml(statusText)}</p>`
      : "";

    banner.innerHTML = `
      <div class="geo-banner-body">
        <span class="geo-banner-tag">${escapeHtml(tag)}</span>
        <p>${escapeHtml(msg)}</p>
        ${gpsControls}
        ${statusHtml}
      </div>
      <button type="button" class="geo-banner-close" aria-label="Begrüßungshinweis schließen">&times;</button>
    `;

    banner.querySelector(".geo-banner-close").addEventListener("click", () => {
      sessionStorage.setItem("terfens-banner-dismissed", "true");
      slot.remove();
    });

    const gpsBtn = banner.querySelector(".geo-gps-btn");
    if (gpsBtn && onRequestGps) {
      gpsBtn.addEventListener("click", () => {
        statusText = "Standortabfrage wird vorbereitet …";
        gpsBtn.disabled = true;
        gpsBtn.textContent = "Ermittle Standort …";
        onRequestGps();
      });
    }
  };

  render(message, geo, isGps);

  const footer = document.querySelector("footer");
  if (footer) {
    footer.insertAdjacentElement("beforebegin", slot);
  } else {
    document.body.appendChild(slot);
  }

  return {
    update(msg, loc, gpsActive) {
      statusText = "";
      render(msg, loc, gpsActive);
    },
    setStatus(text) {
      statusText = text;
      let note = banner.querySelector(".geo-status-note");
      if (!note) {
        note = document.createElement("p");
        note.className = "geo-status-note";
        note.setAttribute("role", "status");
        banner.querySelector(".geo-banner-body").appendChild(note);
      }
      note.textContent = text;
    },
    resetGpsButton() {
      const gpsBtn = banner.querySelector(".geo-gps-btn");
      if (gpsBtn) {
        gpsBtn.disabled = false;
        gpsBtn.textContent = "Standort freiwillig per GPS prüfen";
      }
    }
  };
}

function initPrivacyOptOut() {
  const btn = document.getElementById("tracking-optout-btn");
  const statusEl = document.getElementById("tracking-optout-status");
  const badgeEl = document.getElementById("tracking-optout-badge");
  if (!btn || !statusEl) return;

  const render = () => {
    const ignored = localStorage.getItem("terfens-ignore-tracking") === "true";
    btn.setAttribute("aria-pressed", String(ignored));
    btn.textContent = ignored
      ? "Anonymisierte Statistik für dieses Gerät wieder aktivieren"
      : "Anonymisierte Statistik & Begrüßungshinweis für dieses Gerät deaktivieren";
    if (badgeEl) {
      badgeEl.textContent = ignored ? "Statistik deaktiviert" : "Statistik aktiv (gekürzte IP)";
      badgeEl.classList.toggle("is-ignored", ignored);
    }
    statusEl.textContent = ignored
      ? "Status: Deaktiviert. Dieser Browser sendet auf terfens.me weder gekürzte Zugriffsdaten noch fragt er eine Region ab."
      : "Status: Aktiv (nur außerhalb lokaler Testumgebungen, mit gekürzter IP und ohne automatische GPS-Abfrage).";
  };

  btn.addEventListener("click", () => {
    const nextIgnored = localStorage.getItem("terfens-ignore-tracking") !== "true";
    localStorage.setItem("terfens-ignore-tracking", String(nextIgnored));
    if (nextIgnored) {
      sessionStorage.removeItem("terfens-geo-cache");
      sessionStorage.removeItem("terfens-banner-dismissed");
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
  const saved = localStorage.getItem("terfens-theme");
  const prefersLight = window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches;

  const apply = (t) => {
    root.setAttribute("data-theme", t);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute("content", t === "light" ? "#f6f8fa" : "#0e1116");
    }
    if (!btn) return;
    btn.setAttribute("aria-label", t === "light" ? "Zum Dunkelmodus wechseln" : "Zum Hellmodus wechseln");
    btn.innerHTML = t === "light"
      ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg><span>Dunkel</span>`
      : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/></svg><span>Hell</span>`;
  };

  apply(saved || (prefersLight ? "light" : "dark"));
  if (btn) {
    btn.addEventListener("click", () => {
      const next = root.getAttribute("data-theme") === "light" ? "dark" : "light";
      btn.classList.add("is-switching");
      apply(next);
      localStorage.setItem("terfens-theme", next);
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

  const syncInert = () => {
    const isMobile = window.innerWidth <= 720;
    nav.inert = isMobile && !isOpen;
  };

  const setOpen = (open) => {
    isOpen = open;
    header.classList.toggle("is-nav-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Menü schließen" : "Menü öffnen");
    syncInert();
  };

  syncInert();

  toggle.addEventListener("click", () => setOpen(!isOpen));

  nav.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      if (isOpen) setOpen(false);
    });
  });

  document.addEventListener("click", (e) => {
    if (isOpen && !header.contains(e.target)) {
      setOpen(false);
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && isOpen) {
      setOpen(false);
      toggle.focus();
    }
  });

  window.addEventListener("resize", () => {
    if (window.innerWidth > 720 && isOpen) {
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

  let ticking = false;
  const update = () => {
    ticking = false;
    const scrollY = window.scrollY || window.pageYOffset || 0;
    header.classList.toggle("is-scrolled", scrollY > 12);

    if (!prefersReducedMotion()) {
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const ratio = docHeight > 0 ? Math.min(1, Math.max(0, scrollY / docHeight)) : 0;
      bar.style.transform = `scaleX(${ratio.toFixed(4)})`;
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
    const id = decodeURIComponent(hash.slice(1));
    const target = document.getElementById(id);
    if (target) revealTree(target);
  };

  if (prefersReducedMotion() || !("IntersectionObserver" in window)) {
    revealAll();
    return;
  }

  const obs = new IntersectionObserver((entries, observer) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        revealTree(entry.target);
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.08 });

  els.forEach((el) => obs.observe(el));

  revealHashTarget();
  window.addEventListener("hashchange", revealHashTarget);

  document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
    anchor.addEventListener("click", () => {
      const href = anchor.getAttribute("href");
      if (!href || href.length < 2) return;
      const target = document.getElementById(decodeURIComponent(href.slice(1)));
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

  const obs = new IntersectionObserver((entries, observer) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        animateStat(entry.target);
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.25 });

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

  const initialHash = decodeURIComponent((window.location.hash || "").slice(1));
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

  if (!("IntersectionObserver" in window)) return;

  const obs = new IntersectionObserver((entries) => {
    const visible = entries.filter((e) => e.isIntersecting);
    if (!visible.length) return;
    visible.sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
    setActive(visible[0].target.id);
  }, { rootMargin: "-25% 0px -60% 0px", threshold: 0 });

  sections.forEach((sec) => obs.observe(sec));
}

/* ---------------------------------------------------------
   4. Lokale Bilder & Wikimedia Commons Fallback
--------------------------------------------------------- */
function initLocalImages() {
  document.querySelectorAll(".img-frame img[src]").forEach((img) => {
    const frame = img.closest(".img-frame");
    if (!frame || !img.getAttribute("src")) return;

    if (img.complete && img.naturalWidth > 0) {
      frame.classList.remove("is-loading");
      frame.classList.add("is-loaded");
    } else {
      frame.classList.add("is-loading");
      img.addEventListener("load", () => {
        frame.classList.remove("is-loading");
        frame.classList.add("is-loaded");
      }, { once: true });
      img.addEventListener("error", () => {
        frame.classList.remove("is-loading");
        const hint = frame.querySelector(".img-placeholder-hint");
        if (hint) hint.innerHTML = `<strong>${escapeHtml(img.alt || "Terfens in Tirol")}</strong>`;
      }, { once: true });
    }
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
      cards.forEach((card) => {
        const hidden = filter !== "all" && card.dataset.category !== filter;
        card.classList.toggle("is-hidden", hidden);
        card.classList.remove("is-entering");

        if (!hidden) {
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
      const hashFilter = decodeURIComponent((window.location.hash || "").slice(1));
      applyFilter(validFilters.has(hashFilter) ? hashFilter : "all", { animate: true, updateHash: false });
    });

    const initialHash = decodeURIComponent((window.location.hash || "").slice(1));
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
    <button type="button" class="lightbox-btn lightbox-close" aria-label="Vollansicht schließen">&times;</button>
    <button type="button" class="lightbox-btn lightbox-prev" aria-label="Vorheriges Bild">&#8249;</button>
    <div class="lightbox-content">
      <img class="lightbox-img" src="" alt="">
      <div class="lightbox-meta">
        <h2 id="lightbox-title" class="lightbox-title"></h2>
        <p id="lightbox-desc" class="lightbox-desc"></p>
        <div class="lightbox-credit"></div>
      </div>
    </div>
    <button type="button" class="lightbox-btn lightbox-next" aria-label="Nächstes Bild">&#8250;</button>
  `;
  document.body.appendChild(lb);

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

  triggers.forEach((trigger) => {
    const frame = trigger.closest(".img-frame");
    if (!frame) return;

    const badge = document.createElement("span");
    badge.className = "zoom-badge";
    badge.setAttribute("aria-hidden", "true");
    badge.textContent = "Vergrößern";
    trigger.appendChild(badge);

    trigger.addEventListener("click", () => {
      if (!frame.classList.contains("is-loaded")) return;
      items = Array.from(document.querySelectorAll(".img-frame.is-loaded")).filter(
        (f) => !f.closest(".photo-card, .tour-card")?.classList.contains("is-hidden")
      );
      const idx = items.indexOf(frame);
      if (idx !== -1) {
        lastTrigger = trigger;
        openAt(idx);
      }
    });
  });

  function getFocusable() {
    return Array.from(
      lb.querySelectorAll("button:not([disabled]), a[href]")
    ).filter((el) => {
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

    if (!wasClosed && !prefersReducedMotion()) {
      lbImg.classList.add("is-switching");
      lbImg.addEventListener("load", () => lbImg.classList.remove("is-switching"), { once: true });
      window.setTimeout(() => lbImg.classList.remove("is-switching"), 250);
    }

    lbImg.src = img.dataset.fullUrl || img.currentSrc || img.src;
    lbImg.alt = img.alt || "Ansicht aus Terfens";

    const heading = card?.querySelector("h2, h3, h1")?.textContent?.trim() || img.alt || "Terfens";
    lbTitle.textContent = `${heading} (${cur + 1} / ${items.length})`;
    lbDesc.textContent = card?.querySelector(".photo-caption p, .tour-desc, .timeline-item p")?.textContent?.trim() || "";
    lbCredit.innerHTML = img.dataset.artist
      ? `Foto: ${escapeHtml(img.dataset.artist)} · <a href="${escapeHtml(img.dataset.sourceUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(img.dataset.license)} (Wikimedia)</a>`
      : "";

    const hasMultiple = items.length > 1;
    prevBtn.style.display = hasMultiple ? "flex" : "none";
    nextBtn.style.display = hasMultiple ? "flex" : "none";

    lb.inert = false;
    lb.setAttribute("aria-hidden", "false");
    lb.classList.add("is-open");
    document.body.style.overflow = "hidden";

    if (wasClosed) {
      void lb.offsetHeight;
      closeBtn.focus();
      requestAnimationFrame(() => {
        if (lb.classList.contains("is-open") && !lb.contains(document.activeElement)) {
          closeBtn.focus();
        }
      });
    }
  }

  function close() {
    lb.classList.remove("is-open");
    lb.setAttribute("aria-hidden", "true");
    lb.inert = true;
    document.body.style.overflow = "";
    lbImg.classList.remove("is-switching");
    lbImg.removeAttribute("src");
    lbImg.alt = "";

    if (lastTrigger && lastTrigger.isConnected) {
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

  lb.addEventListener("touchstart", (e) => {
    if (!lb.classList.contains("is-open") || e.touches.length !== 1) {
      touchTracking = false;
      return;
    }
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
    touchTracking = true;
  }, { passive: true });

  lb.addEventListener("touchend", (e) => {
    if (!touchTracking || !lb.classList.contains("is-open") || !e.changedTouches.length) return;
    touchTracking = false;
    const dx = e.changedTouches[0].clientX - touchStartX;
    const dy = e.changedTouches[0].clientY - touchStartY;

    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.2 && items.length > 1) {
      openAt(dx < 0 ? cur + 1 : cur - 1);
    } else if (dy > 90 && dy > Math.abs(dx) * 1.4) {
      close();
    }
  }, { passive: true });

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

function initWeatherWidgets() {
  const widgets = Array.from(document.querySelectorAll("[data-weather-widget]"));
  if (!widgets.length) return;

  const endpoint = `https://api.open-meteo.com/v1/forecast?latitude=${TRACKER_CONFIG.TERFENS_LAT}&longitude=${TRACKER_CONFIG.TERFENS_LON}&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Europe%2FVienna&forecast_days=4`;
  const dayFmt = new Intl.DateTimeFormat("de-AT", { weekday: "short", day: "2-digit", month: "2-digit" });
  const timeFmt = new Intl.DateTimeFormat("de-AT", { hour: "2-digit", minute: "2-digit" });

  widgets.forEach((widget) => {
    const loadWeather = async () => {
      const loadBtn = widget.querySelector("[data-weather-load]");
      if (loadBtn) {
        loadBtn.disabled = true;
        loadBtn.textContent = "Lade Wetterdaten für Terfens …";
      }

      try {
        const res = await fetch(endpoint);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        const cur = data?.current;
        const daily = data?.daily;
        if (!cur || !daily || !Array.isArray(daily.time)) {
          throw new Error("Ungültige Wetterdaten");
        }

        const curInfo = describeWeatherCode(cur.weather_code);
        const updatedStr = timeFmt.format(new Date());

        const forecastDays = daily.time
          .map((dateStr, idx) => ({
            dateStr,
            code: daily.weather_code?.[idx],
            tmax: daily.temperature_2m_max?.[idx],
            tmin: daily.temperature_2m_min?.[idx],
            rain: daily.precipitation_probability_max?.[idx]
          }))
          .slice(1, 4);

        const forecastHtml = forecastDays.map((day) => {
          const dInfo = describeWeatherCode(day.code);
          const dateObj = new Date(`${day.dateStr}T12:00:00`);
          const label = Number.isNaN(dateObj.getTime()) ? day.dateStr : dayFmt.format(dateObj);
          const rainText = Number.isFinite(Number(day.rain)) ? `Niederschlag: ${Math.round(day.rain)} %` : "Niederschlag: –";
          return `
            <div class="weather-day">
              <div class="weather-day-header">
                <span class="weather-day-name">${escapeHtml(label)}</span>
                <span class="weather-day-icon">${renderWeatherIcon(dInfo.icon)}</span>
              </div>
              <span class="weather-day-desc">${escapeHtml(dInfo.label)}</span>
              <span class="weather-day-temps">${escapeHtml(formatNumberDe(day.tmax, 0))}&deg; <span>/ ${escapeHtml(formatNumberDe(day.tmin, 0))}&deg; C</span></span>
              <span class="weather-day-rain">${escapeHtml(rainText)}</span>
            </div>
          `;
        }).join("");

        widget.innerHTML = `
          <div class="weather-live">
            <div class="weather-current">
              <div class="weather-current-main">
                <span class="weather-icon-badge">${renderWeatherIcon(curInfo.icon)}</span>
                <div>
                  <div class="weather-temp">${escapeHtml(formatNumberDe(cur.temperature_2m, 1))} &deg;C</div>
                  <div class="weather-summary">${escapeHtml(curInfo.label)} in Terfens</div>
                  <div class="weather-details">Gefühlt ${escapeHtml(formatNumberDe(cur.apparent_temperature, 1))} &deg;C &middot; Wind ${escapeHtml(String(Math.round(cur.wind_speed_10m || 0)))} km/h</div>
                </div>
              </div>
              <div class="weather-current-meta">
                <span>Aktualisiert: ${escapeHtml(updatedStr)} Uhr</span>
                <button type="button" class="btn btn-secondary weather-refresh-btn" data-weather-load>Aktualisieren</button>
              </div>
            </div>
            <div class="weather-forecast" aria-label="3-Tage-Wettervorschau für Terfens">
              ${forecastHtml}
            </div>
            <p class="weather-source">
              Wetterdaten für Terfens (591 m ü. A.) via
              <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo</a>.
            </p>
          </div>
        `;

        widget.querySelector("[data-weather-load]")?.addEventListener("click", loadWeather);
      } catch (_) {
        widget.innerHTML = `
          <div class="weather-error" role="status">
            <p>Die aktuellen Wetterdaten für Terfens konnten gerade nicht abgerufen werden. Bitte prüfe deine Verbindung.</p>
            <button type="button" class="btn btn-secondary" data-weather-load>Erneut versuchen</button>
          </div>
        `;
        widget.querySelector("[data-weather-load]")?.addEventListener("click", loadWeather);
      }
    };

    widget.querySelector("[data-weather-load]")?.addEventListener("click", loadWeather);
  });
}

/* ---------------------------------------------------------
   8. Zwei-Klick-Karte, Offline Service Worker & Nach oben
--------------------------------------------------------- */
function initMapConsent() {
  const wrapper = document.querySelector(".map-wrapper[data-map-src]");
  const btn = document.getElementById("load-map-btn");
  if (!wrapper || !btn) return;

  btn.addEventListener("click", () => {
    const src = wrapper.dataset.mapSrc;
    const consentBox = wrapper.querySelector(".map-consent");
    if (!src || !consentBox) return;

    const iframe = document.createElement("iframe");
    iframe.title = "OpenStreetMap Karte von Terfens in Tirol";
    iframe.loading = "lazy";
    iframe.referrerPolicy = "no-referrer-when-downgrade";
    iframe.src = src;

    consentBox.replaceWith(iframe);
  });
}

function initServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  if (window.location.protocol === "file:") return;
  const path = (window.location.pathname || "").toLowerCase();
  if (path.endsWith("/admin.html") || path.endsWith("admin.html")) return;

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
    });
  }
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

