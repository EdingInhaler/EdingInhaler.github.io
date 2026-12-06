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
  initScrollReveal();
  initLocalImages();
  initWikimediaImages();
  initGalleryFilter();
  initLightbox();
  initMapConsent();
  initBackToTop();
  initVisitorTracker();
});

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

    // Embedded IPv4 at end of IPv6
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
  if (window.location.pathname.endsWith("admin.html")) return;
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

  // Basis-Eintrag (gekürzte IP) ausschließlich außerhalb lokaler Testumgebungen senden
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

/* ---------------------------------------------------------
   2. Dark-/Light-Mode & Mobile Navigation
--------------------------------------------------------- */
function initTheme() {
  const root = document.documentElement;
  const btn = document.getElementById("theme-toggle");
  const saved = localStorage.getItem("terfens-theme");
  const prefersLight = window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches;

  const apply = (t) => {
    root.setAttribute("data-theme", t);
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
      apply(next);
      localStorage.setItem("terfens-theme", next);
    });
  }
}

function initMobileNav() {
  const header = document.querySelector(".site-header");
  const toggle = document.getElementById("nav-toggle");
  const nav = document.getElementById("primary-nav");
  if (!header || !toggle || !nav) return;

  let isOpen = false;

  const setOpen = (open) => {
    isOpen = open;
    header.classList.toggle("is-nav-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Menü schließen" : "Menü öffnen");
  };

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
    }
  });
}

/* ---------------------------------------------------------
   3. Scroll-Reveal (Barrierefrei & Reduced Motion)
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

  const prefersReduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (prefersReduced || !("IntersectionObserver" in window)) {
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

/* ---------------------------------------------------------
   4. Wikimedia Commons Bilder (gebündelte titles=-Abfrage)
--------------------------------------------------------- */
function initLocalImages() {
  document.querySelectorAll(".img-frame img[src]").forEach((img) => {
    const frame = img.closest(".img-frame");
    if (!frame || !img.getAttribute("src")) return;
    if (img.complete && img.naturalWidth > 0) {
      frame.classList.add("is-loaded");
    } else {
      img.addEventListener("load", () => frame.classList.add("is-loaded"), { once: true });
    }
  });
}

function stripHtml(html) {
  if (!html) return "";
  const doc = new DOMParser().parseFromString(html, "text/html");
  return (doc.body.textContent || "").replace(/\s+/g, " ").trim();
}

function formatPhotoMeta(page) {
  const info = page?.imageinfo?.[0];
  if (!info || !info.thumburl) return null;
  const meta = info.extmetadata || {};
  const artistRaw = stripHtml(meta.Artist?.value || "");
  const licenseRaw = stripHtml(meta.LicenseShortName?.value || "CC-Lizenz");
  const license = /^public domain$/i.test(licenseRaw) ? "Gemeinfrei (Public Domain)" : licenseRaw;
  return {
    thumbUrl: info.thumburl,
    fullUrl: info.url || info.thumburl,
    sourceUrl: info.descriptionurl || "https://commons.wikimedia.org",
    artist: artistRaw.length > 64 ? `${artistRaw.slice(0, 61)}…` : artistRaw || "Wikimedia Commons",
    license
  };
}

async function fetchWikimediaByTitles(fileTitles) {
  const result = new Map();
  if (!fileTitles.length) return result;

  const url = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(fileTitles.join("|"))}&prop=imageinfo&iiprop=url|extmetadata|size|mime&iiurlwidth=1200&redirects=1&format=json&origin=*`;
  const res = await fetch(url);
  if (!res.ok) return result;

  const data = await res.json();
  const query = data?.query || {};
  const pages = Object.values(query.pages || {});

  const normalizedMap = new Map();
  (query.normalized || []).forEach((item) => normalizedMap.set(item.from, item.to));
  const redirectMap = new Map();
  (query.redirects || []).forEach((item) => redirectMap.set(item.from, item.to));

  const pagesByTitle = new Map();
  pages.forEach((p) => {
    if (p.title) pagesByTitle.set(p.title, p);
  });

  fileTitles.forEach((original) => {
    let resolved = original;
    if (normalizedMap.has(resolved)) resolved = normalizedMap.get(resolved);
    if (redirectMap.has(resolved)) resolved = redirectMap.get(resolved);
    const page = pagesByTitle.get(resolved) || pagesByTitle.get(original);
    const photo = formatPhotoMeta(page);
    if (photo) result.set(original, photo);
  });

  return result;
}

async function queryWikimediaPool(query) {
  const exclude = /wappen|coat[_\s-]?of[_\s-]?arms|map|karte|locator|flag|logo|diagram|plan|grundriss|stadtplan|gemeindewappen|bezirk|seal|emblem|kriegerdenkmal|denkmal|gedenktafel|friedhof|grabstein|plaque|memorial|inschrift/i;
  const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent("filetype:bitmap " + query)}&gsrnamespace=6&gsrlimit=12&prop=imageinfo&iiprop=url|extmetadata|size|mime&iiurlwidth=1200&format=json&origin=*`;
  const res = await fetch(url);
  if (!res.ok) return [];
  const data = await res.json();
  return Object.values(data?.query?.pages || {})
    .filter((p) => {
      const info = p.imageinfo?.[0];
      return info && info.thumburl && !exclude.test(p.title || "") && ["image/jpeg", "image/png", "image/webp"].includes(info.mime) && (info.width || 0) >= 500 && (info.height || 0) >= 300;
    })
    .map(formatPhotoMeta)
    .filter(Boolean);
}

function applyWikimediaPhoto(img, frame, photo) {
  img.dataset.fullUrl = photo.fullUrl;
  img.dataset.artist = photo.artist;
  img.dataset.license = photo.license;
  img.dataset.sourceUrl = photo.sourceUrl;

  img.addEventListener("load", () => frame.classList.add("is-loaded"), { once: true });
  img.addEventListener("error", () => {
    const hint = frame.querySelector(".img-placeholder-hint");
    if (hint) hint.innerHTML = `<strong>${escapeHtml(img.alt || "Terfens in Tirol")}</strong>`;
  }, { once: true });

  img.src = photo.thumbUrl;
  if (img.complete && img.naturalWidth > 0) {
    frame.classList.add("is-loaded");
  }

  let credit = frame.parentElement?.querySelector(".photo-credit");
  if (!credit) {
    credit = document.createElement("div");
    credit.className = "photo-credit";
    frame.insertAdjacentElement("afterend", credit);
  }
  credit.innerHTML = `Foto: ${escapeHtml(photo.artist)} · <a href="${escapeHtml(photo.sourceUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(photo.license)} (Wikimedia)</a>`;
}

async function initWikimediaImages() {
  const images = Array.from(document.querySelectorAll("img[data-wiki-file]:not([src]), img[data-wiki-query]:not([src])"));
  if (!images.length) return;

  const requestedFiles = Array.from(
    new Set(images.map((img) => img.dataset.wikiFile).filter(Boolean))
  );

  let titleResults = new Map();
  if (requestedFiles.length) {
    try {
      titleResults = await fetchWikimediaByTitles(requestedFiles);
    } catch (_) {}
  }

  const missingForFallback = [];
  images.forEach((img) => {
    const frame = img.closest(".img-frame");
    if (!frame) return;
    const photo = img.dataset.wikiFile ? titleResults.get(img.dataset.wikiFile) : null;
    if (photo) {
      applyWikimediaPhoto(img, frame, photo);
    } else {
      missingForFallback.push(img);
    }
  });

  if (!missingForFallback.length) return;

  const queries = new Set();
  missingForFallback.forEach((img) => {
    if (img.dataset.wikiQuery) queries.add(img.dataset.wikiQuery);
    if (img.dataset.wikiFallback) queries.add(img.dataset.wikiFallback);
  });

  const poolCache = new Map();
  await Promise.all(
    Array.from(queries).map(async (q) => {
      try {
        poolCache.set(q, await queryWikimediaPool(q));
      } catch (_) {
        poolCache.set(q, []);
      }
    })
  );

  const used = new Set();
  missingForFallback.forEach((img) => {
    const frame = img.closest(".img-frame");
    if (!frame) return;
    const p1 = poolCache.get(img.dataset.wikiQuery) || [];
    const p2 = poolCache.get(img.dataset.wikiFallback) || [];
    const pool = p1.length ? p1 : p2;
    const idx = parseInt(img.dataset.wikiIndex || "0", 10);

    if (!pool.length) {
      const hint = frame.querySelector(".img-placeholder-hint");
      if (hint) hint.innerHTML = `<strong>${escapeHtml(img.alt || "Terfens in Tirol")}</strong>`;
      return;
    }

    const unused = pool.filter((x) => !used.has(x.thumbUrl));
    const list = unused.length ? unused : pool;
    const photo = list[idx % list.length] || list[0];
    used.add(photo.thumbUrl);
    applyWikimediaPhoto(img, frame, photo);
  });
}

/* ---------------------------------------------------------
   5. Galerie-Filter (dynamische Spaltenzahl ohne Lücken)
--------------------------------------------------------- */
function initGalleryFilter() {
  const grid = document.querySelector(".grid-gallery");
  const btns = document.querySelectorAll(".filter-btn");
  const cards = document.querySelectorAll(".photo-card[data-category]");
  const statusEl = document.querySelector(".gallery-status");
  if (!grid || !btns.length || !cards.length) return;

  const applyFilter = (f) => {
    btns.forEach((b) => {
      const active = b.dataset.filter === f;
      b.classList.toggle("active", active);
      b.setAttribute("aria-pressed", String(active));
    });

    let visibleCount = 0;
    cards.forEach((card) => {
      const hidden = f !== "all" && card.dataset.category !== f;
      card.classList.toggle("is-hidden", hidden);
      if (!hidden) visibleCount += 1;
    });

    const cols = f === "all"
      ? 3
      : visibleCount === 1
        ? 1
        : (visibleCount === 2 || visibleCount === 4)
          ? 2
          : 3;

    grid.dataset.filter = f;
    grid.dataset.cols = String(cols);
    grid.style.setProperty("--gallery-cols", String(cols));

    if (statusEl) {
      statusEl.textContent = f === "all"
        ? `Alle ${visibleCount} Ansichten`
        : `${visibleCount} Ansichten in dieser Kategorie`;
    }
  };

  btns.forEach((btn) => {
    btn.addEventListener("click", () => applyFilter(btn.dataset.filter));
  });

  applyFilter("all");
}

/* ---------------------------------------------------------
   6. Tastaturbedienbare Lightbox (Dialog, Fokus-Trap, Rückgabe)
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
        (f) => !f.closest(".photo-card")?.classList.contains("is-hidden")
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
    const card = frame.closest(".photo-card, .timeline-item, .hero");

    lbImg.src = img.dataset.fullUrl || img.src;
    lbImg.alt = img.alt || "Ansicht aus Terfens";

    const heading = card?.querySelector("h2, h3, h1")?.textContent?.trim() || img.alt || "Terfens";
    lbTitle.textContent = `${heading} (${cur + 1} / ${items.length})`;
    lbDesc.textContent = card?.querySelector(".photo-caption p, .timeline-item p")?.textContent?.trim() || "";
    lbCredit.innerHTML = img.dataset.artist
      ? `Foto: ${escapeHtml(img.dataset.artist)} · <a href="${escapeHtml(img.dataset.sourceUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(img.dataset.license)} (Wikimedia)</a>`
      : "";

    const hasMultiple = items.length > 1;
    prevBtn.style.display = hasMultiple ? "flex" : "none";
    nextBtn.style.display = hasMultiple ? "flex" : "none";

    const wasClosed = !lb.classList.contains("is-open");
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
   7. Zwei-Klick-Karte & Nach oben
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

function initBackToTop() {
  const btn = document.getElementById("back-to-top");
  if (btn) {
    btn.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
  }
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
